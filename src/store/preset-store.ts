import { create } from 'zustand';
import { temporal } from 'zundo';
import {
  parsePreset,
  type LayerRecord,
  type LayerTransform,
  type PresetDoc,
  type SlotDefinition,
} from '../engine/schema';
import { getLayerPlugin } from '../plugins';
import { useEditorStore } from './editor-store';
import { useGraphStore } from './graph-store';
import { useBatchStore } from './batch-store';

export const HERO_SQUARE_PRESET: PresetDoc = {
  schemaVersion: 1,
  id: 'hero-square',
  name: 'Hero Square',
  canvas: {
    width: 1080,
    height: 1080,
    background: { type: 'solid', color: '#EAE2D6' },
  },
  slots: [
    { id: 'backdrop', label: 'Backdrop', kind: 'image', required: true },
    { id: 'product', label: 'Product', kind: 'image', required: true },
    { id: 'title', label: 'Title', kind: 'text', required: true },
    { id: 'tagline', label: 'Tagline', kind: 'text', required: true },
  ],
  layers: [
    {
      id: 'layer-backdrop',
      type: 'image',
      name: 'Backdrop',
      slotId: 'backdrop',
      visible: true,
      locked: false,
      transform: { x: 0, y: 0, width: 1080, height: 1080 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fit: 'cover',
        anchor: 'center',
        trimTransparentBounds: false,
      },
    },
    {
      id: 'layer-product',
      type: 'image',
      name: 'Product',
      slotId: 'product',
      visible: true,
      locked: false,
      transform: { x: 265, y: 315, width: 550, height: 555 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fit: 'contain',
        anchor: 'bottom-center',
        trimTransparentBounds: true,
      },
    },
    {
      id: 'layer-title',
      type: 'text',
      name: 'Title',
      slotId: 'title',
      visible: true,
      locked: false,
      transform: { x: 110, y: 78, width: 860, height: 136 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fontFamily: 'Instrument Serif',
        fontSize: 108,
        fontWeight: 400,
        color: '#231F20',
        align: 'center',
        lineHeight: 1.02,
        letterSpacing: -1.5,
        overflow: 'shrink-to-fit',
        minFontSize: 28,
        staticText: '',
      },
    },
    {
      id: 'layer-tagline',
      type: 'text',
      name: 'Tagline',
      slotId: 'tagline',
      visible: true,
      locked: false,
      transform: { x: 180, y: 214, width: 720, height: 54 },
      opacity: 0.85,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fontFamily: 'Instrument Sans',
        fontSize: 30,
        fontWeight: 500,
        color: '#231F20',
        align: 'center',
        lineHeight: 1.2,
        letterSpacing: 0.4,
        overflow: 'shrink-to-fit',
        minFontSize: 16,
        staticText: '',
      },
    },
  ],
};

export const EDITORIAL_ASYMMETRIC_PRESET: PresetDoc = {
  schemaVersion: 1,
  id: 'editorial-asymmetric',
  name: 'Editorial Left',
  canvas: {
    width: 1080,
    height: 1080,
    background: { type: 'solid', color: '#E4EBE2' },
  },
  slots: [
    { id: 'backdrop', label: 'Backdrop', kind: 'image', required: true },
    { id: 'product', label: 'Product', kind: 'image', required: true },
    { id: 'title', label: 'Title', kind: 'text', required: true },
    { id: 'tagline', label: 'Tagline', kind: 'text', required: true },
  ],
  layers: [
    {
      id: 'layer-backdrop',
      type: 'image',
      name: 'Backdrop',
      slotId: 'backdrop',
      visible: true,
      locked: false,
      transform: { x: 0, y: 0, width: 1080, height: 1080 },
      opacity: 0.92,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fit: 'cover',
        anchor: 'center',
        trimTransparentBounds: false,
      },
    },
    {
      id: 'layer-product',
      type: 'image',
      name: 'Product',
      slotId: 'product',
      visible: true,
      locked: false,
      transform: { x: 480, y: 270, width: 520, height: 630 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fit: 'contain',
        anchor: 'bottom-center',
        trimTransparentBounds: true,
      },
    },
    {
      id: 'layer-title',
      type: 'text',
      name: 'Title',
      slotId: 'title',
      visible: true,
      locked: false,
      transform: { x: 76, y: 92, width: 540, height: 220 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fontFamily: 'Playfair Display',
        fontSize: 82,
        fontWeight: 600,
        color: '#1C1917',
        align: 'left',
        lineHeight: 1.06,
        letterSpacing: -1,
        overflow: 'shrink-to-fit',
        minFontSize: 24,
        staticText: '',
      },
    },
    {
      id: 'layer-tagline',
      type: 'text',
      name: 'Tagline',
      slotId: 'tagline',
      visible: true,
      locked: false,
      transform: { x: 76, y: 320, width: 440, height: 84 },
      opacity: 0.85,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fontFamily: 'DM Sans',
        fontSize: 28,
        fontWeight: 500,
        color: '#292524',
        align: 'left',
        lineHeight: 1.25,
        letterSpacing: 0,
        overflow: 'wrap-clamp',
        minFontSize: 16,
        staticText: '',
      },
    },
  ],
};

export const STORY_VERTICAL_PRESET: PresetDoc = {
  schemaVersion: 1,
  id: 'story-vertical',
  name: 'Story Vertical 9:16',
  canvas: {
    width: 1080,
    height: 1920,
    background: { type: 'solid', color: '#EFE5DA' },
  },
  slots: [
    { id: 'backdrop', label: 'Backdrop', kind: 'image', required: true },
    { id: 'product', label: 'Product', kind: 'image', required: true },
    { id: 'title', label: 'Title', kind: 'text', required: true },
    { id: 'tagline', label: 'Tagline', kind: 'text', required: true },
  ],
  layers: [
    {
      id: 'layer-backdrop',
      type: 'image',
      name: 'Backdrop',
      slotId: 'backdrop',
      visible: true,
      locked: false,
      transform: { x: 0, y: 0, width: 1080, height: 1920 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fit: 'cover',
        anchor: 'center',
        trimTransparentBounds: false,
      },
    },
    {
      id: 'layer-product',
      type: 'image',
      name: 'Product',
      slotId: 'product',
      visible: true,
      locked: false,
      transform: { x: 180, y: 740, width: 720, height: 860 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fit: 'contain',
        anchor: 'bottom-center',
        trimTransparentBounds: true,
      },
    },
    {
      id: 'layer-title',
      type: 'text',
      name: 'Title',
      slotId: 'title',
      visible: true,
      locked: false,
      transform: { x: 96, y: 210, width: 888, height: 220 },
      opacity: 1,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fontFamily: 'Instrument Serif',
        fontSize: 124,
        fontWeight: 400,
        color: '#231F20',
        align: 'center',
        lineHeight: 1.02,
        letterSpacing: -1.5,
        overflow: 'shrink-to-fit',
        minFontSize: 32,
        staticText: '',
      },
    },
    {
      id: 'layer-tagline',
      type: 'text',
      name: 'Tagline',
      slotId: 'tagline',
      visible: true,
      locked: false,
      transform: { x: 140, y: 450, width: 800, height: 80 },
      opacity: 0.85,
      blendMode: 'source-over',
      borderRadius: 0,
      props: {
        fontFamily: 'Instrument Sans',
        fontSize: 36,
        fontWeight: 500,
        color: '#231F20',
        align: 'center',
        lineHeight: 1.2,
        letterSpacing: 0.4,
        overflow: 'shrink-to-fit',
        minFontSize: 18,
        staticText: '',
      },
    },
  ],
};

const STORAGE_KEY = 'onto.composer.savedPresets.v1';

function loadSavedPresets(): PresetDoc[] {
  const defaults = [
    HERO_SQUARE_PRESET,
    EDITORIAL_ASYMMETRIC_PRESET,
    STORY_VERTICAL_PRESET,
  ];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;
    const valid: PresetDoc[] = [];
    for (const item of parsed) {
      const check = parsePreset(item);
      if (check.ok) valid.push(check.data);
    }
    return valid.length > 0 ? valid : defaults;
  } catch {
    return defaults;
  }
}

function persistPresets(presets: PresetDoc[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage quota errors
  }
}

function reconcileEditorAndGraph(preset: PresetDoc) {
  const editor = useEditorStore.getState();
  if (
    editor.selectedLayerId &&
    !preset.layers.some((l) => l.id === editor.selectedLayerId)
  ) {
    const fallback = preset.layers[preset.layers.length - 1]?.id ?? null;
    editor.setSelectedLayerId(fallback);
  }
  useGraphStore.getState().reconcileEdgesWithSlots(preset.slots);
}

function syncPresetToSaved(
  state: { preset: PresetDoc; savedPresets: PresetDoc[] },
  nextPreset: PresetDoc
): { preset: PresetDoc; savedPresets: PresetDoc[] } {
  const exists = state.savedPresets.some((p) => p.id === nextPreset.id);
  const nextList = exists
    ? state.savedPresets.map((p) => (p.id === nextPreset.id ? nextPreset : p))
    : [nextPreset, ...state.savedPresets];
  persistPresets(nextList);
  return { preset: nextPreset, savedPresets: nextList };
}

export interface PresetStoreState {
  preset: PresetDoc;
  savedPresets: PresetDoc[];
  applyPreset: (presetId: string) => void;
  createBlankPreset: (name: string, width: number, height: number) => PresetDoc;
  duplicatePreset: (presetId: string) => PresetDoc | null;
  deletePreset: (presetId: string) => void;
  loadExternalPreset: (preset: PresetDoc) => void;
  saveCurrentAsPreset: (name: string) => PresetDoc;
  updateCanvas: (patch: Partial<PresetDoc['canvas']>) => void;
  addSlot: (slot: SlotDefinition) => void;
  addLayer: (type: string, slotId?: string) => LayerRecord;
  updateLayer: (
    layerId: string,
    updater: (layer: LayerRecord) => LayerRecord
  ) => void;
  updateLayerTransform: (layerId: string, transform: LayerTransform) => void;
  reorderLayer: (fromIndex: number, toIndex: number) => void;
  moveLayerDirection: (layerId: string, direction: 'up' | 'down') => void;
  deleteLayer: (layerId: string) => void;
}

export const usePresetStore = create<PresetStoreState>()(
  temporal(
    (set, get) => ({
      preset: structuredClone(HERO_SQUARE_PRESET),
      savedPresets: loadSavedPresets(),

      applyPreset: (presetId) => {
        const found = get().savedPresets.find((p) => p.id === presetId);
        if (!found) return;
        const copy = structuredClone(found);
        set({ preset: copy });
        reconcileEditorAndGraph(copy);
        useBatchStore.getState().reconcileWithPreset(copy);
      },

      createBlankPreset: (name, width, height) => {
        const trimmed = name.trim() || 'Untitled Composition';
        const safeW = Math.min(4096, Math.max(64, Math.round(width) || 1080));
        const safeH = Math.min(4096, Math.max(64, Math.round(height) || 1080));
        const baseId =
          trimmed
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '') || 'untitled';
        const existingIds = new Set(get().savedPresets.map((p) => p.id));
        let id = baseId;
        let suffix = 2;
        while (existingIds.has(id)) {
          id = `${baseId}-${suffix++}`;
        }
        const blank: PresetDoc = {
          schemaVersion: 1,
          id,
          name: trimmed,
          canvas: {
            width: safeW,
            height: safeH,
            background: { type: 'solid', color: '#FAF9F5' },
          },
          slots: [],
          layers: [],
        };
        set((state) => {
          const nextList = [blank, ...state.savedPresets];
          persistPresets(nextList);
          return { preset: blank, savedPresets: nextList };
        });
        reconcileEditorAndGraph(blank);
        return blank;
      },

      duplicatePreset: (presetId) => {
        const found = get().savedPresets.find((p) => p.id === presetId);
        if (!found) return null;
        const existingIds = new Set(get().savedPresets.map((p) => p.id));
        let id = `${found.id}-copy`;
        let suffix = 2;
        while (existingIds.has(id)) {
          id = `${found.id}-copy-${suffix++}`;
        }
        const clone: PresetDoc = {
          ...structuredClone(found),
          id,
          name: `${found.name} Copy`,
        };
        set((state) => {
          const idx = state.savedPresets.findIndex((p) => p.id === presetId);
          const nextList = [...state.savedPresets];
          nextList.splice(idx + 1, 0, clone);
          persistPresets(nextList);
          return { savedPresets: nextList };
        });
        return clone;
      },

      deletePreset: (presetId) => {
        set((state) => {
          const nextList = state.savedPresets.filter((p) => p.id !== presetId);
          persistPresets(nextList);
          if (state.preset.id === presetId && nextList.length > 0) {
            const fallback = structuredClone(nextList[0]);
            reconcileEditorAndGraph(fallback);
            return { preset: fallback, savedPresets: nextList };
          }
          return { savedPresets: nextList };
        });
      },

      loadExternalPreset: (preset) => {
        const copy = structuredClone(preset);
        set((state) => {
          const exists = state.savedPresets.some((p) => p.id === copy.id);
          const nextList = exists
            ? state.savedPresets.map((p) => (p.id === copy.id ? copy : p))
            : [...state.savedPresets, copy];
          persistPresets(nextList);
          return { preset: copy, savedPresets: nextList };
        });
        reconcileEditorAndGraph(copy);
      },

      saveCurrentAsPreset: (name) => {
        const trimmed = name.trim() || 'Untitled Preset';
        const id =
          trimmed
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/(^-|-$)/g, '') || `preset-${Date.now()}`;
        const snapshot: PresetDoc = {
          ...structuredClone(get().preset),
          id,
          name: trimmed,
        };
        set((state) => {
          const exists = state.savedPresets.some((p) => p.id === snapshot.id);
          const nextList = exists
            ? state.savedPresets.map((p) => (p.id === snapshot.id ? snapshot : p))
            : [...state.savedPresets, snapshot];
          persistPresets(nextList);
          return { preset: snapshot, savedPresets: nextList };
        });
        return snapshot;
      },

      updateCanvas: (patch) => {
        set((state) =>
          syncPresetToSaved(state, {
            ...state.preset,
            canvas: { ...state.preset.canvas, ...patch },
          })
        );
      },

      addSlot: (slot) => {
        set((state) => {
          if (state.preset.slots.some((s) => s.id === slot.id)) {
            return state;
          }
          return syncPresetToSaved(state, {
            ...state.preset,
            slots: [...state.preset.slots, slot],
          });
        });
      },

      addLayer: (type, slotId) => {
        const plugin = getLayerPlugin(type);
        if (!plugin) {
          throw new Error(`Unknown layer plugin "${type}"`);
        }
        const count = get().preset.layers.filter((l) => l.type === type).length + 1;
        const created = plugin.createDefaultLayer({
          name: `${plugin.label.replace(' Layer', '')} ${count}`,
          slotId,
        });
        set((state) =>
          syncPresetToSaved(state, {
            ...state.preset,
            layers: [...state.preset.layers, created],
          })
        );
        return created;
      },

      updateLayer: (layerId, updater) => {
        set((state) =>
          syncPresetToSaved(state, {
            ...state.preset,
            layers: state.preset.layers.map((l) =>
              l.id === layerId ? updater(l) : l
            ),
          })
        );
      },

      updateLayerTransform: (layerId, transform) => {
        set((state) =>
          syncPresetToSaved(state, {
            ...state.preset,
            layers: state.preset.layers.map((l) =>
              l.id === layerId ? { ...l, transform: { ...transform } } : l
            ),
          })
        );
      },

      reorderLayer: (fromIndex, toIndex) => {
        set((state) => {
          const next = [...state.preset.layers];
          if (
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= next.length ||
            toIndex >= next.length
          ) {
            return state;
          }
          const [moved] = next.splice(fromIndex, 1);
          next.splice(toIndex, 0, moved);
          return syncPresetToSaved(state, { ...state.preset, layers: next });
        });
      },

      moveLayerDirection: (layerId, direction) => {
        const layers = get().preset.layers;
        const idx = layers.findIndex((l) => l.id === layerId);
        if (idx === -1) return;
        const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
        if (targetIdx < 0 || targetIdx >= layers.length) return;
        get().reorderLayer(idx, targetIdx);
      },

      deleteLayer: (layerId) => {
        set((state) =>
          syncPresetToSaved(state, {
            ...state.preset,
            layers: state.preset.layers.filter((l) => l.id !== layerId),
          })
        );
      },
    }),
    {
      partialize: (state) => ({ preset: state.preset }),
      limit: 80,
    }
  )
);

// General snapshot-based atomic transaction helpers (supports Transform, Slider, BorderRadius, Opacity)
let activeTransactionBefore: PresetDoc | null = null;

export function beginPresetTransaction() {
  if (activeTransactionBefore) return;
  activeTransactionBefore = structuredClone(usePresetStore.getState().preset);
  usePresetStore.temporal.getState().pause();
}

export function commitPresetTransaction() {
  const before = activeTransactionBefore;
  activeTransactionBefore = null;
  if (!before) {
    usePresetStore.temporal.getState().resume();
    return;
  }

  const after = structuredClone(usePresetStore.getState().preset);
  const changed = JSON.stringify(before) !== JSON.stringify(after);

  if (changed) {
    usePresetStore.setState({ preset: before });
    usePresetStore.temporal.getState().resume();
    usePresetStore.setState({ preset: after });
  } else {
    usePresetStore.temporal.getState().resume();
  }
}

export function rollbackPresetTransaction() {
  const before = activeTransactionBefore;
  activeTransactionBefore = null;
  if (before) {
    usePresetStore.setState({ preset: before });
  }
  usePresetStore.temporal.getState().resume();
}
