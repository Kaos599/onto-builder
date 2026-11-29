import { sharedAssetManager } from '@/engine/assets';
import { usePresetStore } from './preset-store';
import { useGraphStore, type WorkflowNode } from './graph-store';
import { useBatchStore, type BatchReviewRow } from './batch-store';
import { useEditorStore, type StudioMode } from './editor-store';
import type { Edge } from '@xyflow/react';
import type { ParsedCsvDataset } from '@/batch/csv-runner';

const DB_NAME = 'onto-studio-db';
const DB_VERSION = 1;
const STORE_WORKSPACE = 'workspace';
const STORE_ASSETS = 'assets';
const WORKSPACE_KEY = 'current';
const WORKSPACE_LS_KEY = 'onto-studio-workspace-v1';

interface PersistedWorkspaceSnapshot {
  version: 1;
  savedAt: number;
  activePresetId: string;
  studioMode: StudioMode;
  lastWorkspaceMode: 'flow' | 'editor';
  selectedLayerId: string | null;
  graph: {
    nodes: WorkflowNode[];
    edges: Edge[];
  };
  batch: {
    csvFilename: string;
    dataset: ParsedCsvDataset | null;
    columnMap: Record<string, string>;
    selectedRowIndex: number;
    reviewRows: Omit<BatchReviewRow, 'previewDataUrl'>[];
  };
}

interface PersistedAssetRecord {
  key: string;
  name: string;
  type: string;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_WORKSPACE)) {
        db.createObjectStore(STORE_WORKSPACE);
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveUploadedAssetBlob(key: string, file: File): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).put({
      key,
      name: file.name,
      type: file.type,
      blob: file,
    } satisfies PersistedAssetRecord);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage quota/unavailable errors
  }
}

async function restoreUploadedAssets(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const req = tx.objectStore(STORE_ASSETS).getAll();
    const records = await new Promise<PersistedAssetRecord[]>((resolve, reject) => {
      req.onsuccess = () => resolve((req.result as PersistedAssetRecord[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    for (const rec of records) {
      const file = new File([rec.blob], rec.name, { type: rec.type });
      sharedAssetManager.registerFile(file, rec.key);
    }
  } catch {
    // Ignore IndexedDB read errors
  }
}

function buildSnapshot(): PersistedWorkspaceSnapshot {
  const presetState = usePresetStore.getState();
  const graphState = useGraphStore.getState();
  const batchState = useBatchStore.getState();
  const editorState = useEditorStore.getState();

  return {
    version: 1,
    savedAt: Date.now(),
    activePresetId: presetState.preset.id,
    studioMode: editorState.studioMode,
    lastWorkspaceMode: editorState.lastWorkspaceMode,
    selectedLayerId: editorState.selectedLayerId,
    graph: {
      nodes: graphState.nodes,
      edges: graphState.edges,
    },
    batch: {
      csvFilename: batchState.csvFilename,
      dataset: batchState.dataset,
      columnMap: batchState.columnMap,
      selectedRowIndex: batchState.selectedRowIndex,
      reviewRows: batchState.reviewRows.map(({ previewDataUrl: _omit, ...rest }) => rest),
    },
  };
}

function saveWorkspaceSync(snap?: PersistedWorkspaceSnapshot): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const payload = snap ?? buildSnapshot();
    localStorage.setItem(WORKSPACE_LS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/unavailable errors
  }
}

function loadWorkspaceSync(): PersistedWorkspaceSnapshot | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined;
    const raw = localStorage.getItem(WORKSPACE_LS_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as PersistedWorkspaceSnapshot;
    return parsed?.version === 1 ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export async function persistWorkspaceNow(): Promise<void> {
  const snap = buildSnapshot();
  saveWorkspaceSync(snap);
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_WORKSPACE, 'readwrite');
    tx.objectStore(STORE_WORKSPACE).put(snap, WORKSPACE_KEY);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage errors
  }
}

export async function hydrateWorkspace(): Promise<boolean> {
  await sharedAssetManager.loadManifest('/sample-pack/manifest.json').catch(() => {});
  await restoreUploadedAssets();

  try {
    let idbSnap: PersistedWorkspaceSnapshot | undefined;
    try {
      const db = await openDb();
      const tx = db.transaction(STORE_WORKSPACE, 'readonly');
      const req = tx.objectStore(STORE_WORKSPACE).get(WORKSPACE_KEY);
      idbSnap = await new Promise<PersistedWorkspaceSnapshot | undefined>(
        (resolve, reject) => {
          req.onsuccess = () =>
            resolve(req.result as PersistedWorkspaceSnapshot | undefined);
          req.onerror = () => reject(req.error);
        }
      );
      db.close();
    } catch {
      idbSnap = undefined;
    }

    const lsSnap = loadWorkspaceSync();
    const snap =
      idbSnap && lsSnap
        ? lsSnap.savedAt > idbSnap.savedAt
          ? lsSnap
          : idbSnap
        : idbSnap ?? lsSnap;

    if (!snap || snap.version !== 1) {
      return false;
    }

    const presetStore = usePresetStore.getState();
    if (presetStore.savedPresets.some((p) => p.id === snap.activePresetId)) {
      presetStore.applyPreset(snap.activePresetId);
    }

    if (snap.graph?.nodes?.length > 0) {
      useGraphStore.setState({
        nodes: snap.graph.nodes,
        edges: snap.graph.edges ?? [],
      });
    }

    if (snap.batch) {
      useBatchStore.setState({
        csvFilename: snap.batch.csvFilename ?? '',
        csvName: snap.batch.csvFilename ?? '',
        dataset: snap.batch.dataset ?? null,
        columnMap: snap.batch.columnMap ?? {},
        selectedRowIndex: snap.batch.selectedRowIndex ?? 0,
        reviewRows: (snap.batch.reviewRows ?? []).map((r) => ({ ...r })),
      });
    }

    const urlMode = new URLSearchParams(window.location.search).get('mode');
    if (!urlMode) {
      useEditorStore.setState({
        studioMode: snap.studioMode ?? 'home',
        lastWorkspaceMode: snap.lastWorkspaceMode ?? 'flow',
        selectedLayerId: snap.selectedLayerId ?? null,
      });
    }

    return (snap.batch?.reviewRows?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;
let autoSaveUnsubscribers: (() => void)[] = [];

export function startAutoSave(onSaveState?: (saving: boolean) => void): () => void {
  if (autoSaveUnsubscribers.length > 0) {
    return () => {};
  }

  const scheduleSave = () => {
    onSaveState?.(true);
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      void persistWorkspaceNow().finally(() => onSaveState?.(false));
    }, 250);
  };

  const unsubPreset = usePresetStore.subscribe(scheduleSave);
  const unsubGraph = useGraphStore.subscribe(scheduleSave);
  const unsubBatch = useBatchStore.subscribe(scheduleSave);
  const unsubEditor = useEditorStore.subscribe((state, prev) => {
    if (
      state.studioMode !== prev.studioMode ||
      state.lastWorkspaceMode !== prev.lastWorkspaceMode ||
      state.selectedLayerId !== prev.selectedLayerId
    ) {
      scheduleSave();
    }
  });

  const handleBeforeUnload = () => {
    saveWorkspaceSync();
    void persistWorkspaceNow();
  };
  window.addEventListener('beforeunload', handleBeforeUnload);

  autoSaveUnsubscribers = [
    unsubPreset,
    unsubGraph,
    unsubBatch,
    unsubEditor,
    () => window.removeEventListener('beforeunload', handleBeforeUnload),
  ];

  return () => {
    for (const unsub of autoSaveUnsubscribers) unsub();
    autoSaveUnsubscribers = [];
    if (autoSaveTimer) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
  };
}
