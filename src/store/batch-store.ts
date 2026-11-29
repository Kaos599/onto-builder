import { create } from 'zustand';
import { zipSync } from 'fflate';
import {
  inferColumnMapping,
  parseCsvText,
  type ParsedCsvDataset,
} from '@/batch/csv-runner';
import { sharedAssetManager } from '@/engine/assets';
import { sharedFontRegistry } from '@/engine/fonts';
import { renderComposition } from '@/engine/renderer';
import { solveTextLayout } from '@/engine/text-layout';
import {
  TextLayerPropsSchema,
  type PresetDoc,
  type ResolvedInputs,
  type SlotDefinition,
} from '@/engine/schema';
import {
  buildValidatedOutputCsv,
  CsvFileMetaSchema,
  ExportConfigSchema,
  ParsedCsvDatasetSchema,
  validateAndTriggerDownload,
  validateColumnMappingForSlots,
  validateCsvRawText,
  validateRenderOutput,
  validateRowInputs,
  validateZipBytes,
  type CsvOutputRow,
} from '@/engine/validation';
import { useGraphStore } from './graph-store';

export type RowReviewStatus = 'pending' | 'approved' | 'rejected';
export type ReviewFilter = 'all' | 'pending' | 'approved' | 'rejected';
export type ReviewViewMode = 'outputs' | 'list';
export type ExportFormat = 'png' | 'jpg' | 'webp';
export type ExportNaming = 'row-title' | 'title-only' | 'campaign-row';

export interface BatchReviewRow {
  id: string;
  rowNumber: number;
  values: Record<string, string>;
  status: RowReviewStatus;
  computedFontSize: number;
  isShrunk: boolean;
  validationErrors: string[];
  validationWarnings: string[];
  previewDataUrl?: string;
  sha256?: string;
  rawRow: Record<string, string>;
}

let measureCanvas: HTMLCanvasElement | null = null;

function computePrimaryTextMetrics(
  preset: PresetDoc,
  values: Record<string, string>
): { computedFontSize: number; isShrunk: boolean } {
  const textLayer =
    preset.layers.find((l) => l.type === 'text' && l.slotId && l.visible) ??
    preset.layers.find((l) => l.type === 'text');
  if (!textLayer) {
    return { computedFontSize: 72, isShrunk: false };
  }
  const parsed = TextLayerPropsSchema.safeParse(textLayer.props);
  const props = parsed.success ? parsed.data : TextLayerPropsSchema.parse({});
  const textValue = textLayer.slotId
    ? values[textLayer.slotId] ?? props.staticText
    : props.staticText;

  if (typeof document === 'undefined') {
    return { computedFontSize: props.fontSize, isShrunk: false };
  }
  if (!measureCanvas) {
    measureCanvas = document.createElement('canvas');
    measureCanvas.width = 64;
    measureCanvas.height = 64;
  }
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) {
    return { computedFontSize: props.fontSize, isShrunk: false };
  }
  const solved = solveTextLayout(
    ctx,
    textValue || 'Untitled',
    textLayer.transform.width,
    textLayer.transform.height,
    props,
    props.fontFamily,
    props.fontWeight,
    textLayer.id
  );
  const computedFontSize = Math.round(solved.fontSize);
  return {
    computedFontSize,
    isShrunk: computedFontSize < props.fontSize - 0.5,
  };
}

function getInitialSelectedRowIndex(): number {
  if (typeof window === 'undefined') return 0;
  const rowParam = new URLSearchParams(window.location.search).get('row');
  if (rowParam) {
    const idx = parseInt(rowParam, 10) - 1;
    if (!Number.isNaN(idx) && idx >= 0) {
      return idx;
    }
  }
  return 0;
}

function syncRowToGraphNodes(row: BatchReviewRow, slots: SlotDefinition[]) {
  const { nodes, edges, updateInputNodeData } = useGraphStore.getState();

  const syncedIds = new Set<string>();
  const syncKey = (key: string, val: string, kindHint?: 'image' | 'text') => {
    const connectedEdge = edges.find(
      (e) => e.targetHandle === `slot:${key}`
    );
    const targetNode =
      (connectedEdge && nodes.find((n) => n.id === connectedEdge.source)) ||
      nodes.find((n) => n.id === `in-${key}`);
    if (!targetNode || syncedIds.has(targetNode.id)) return;
    syncedIds.add(targetNode.id);

    if (
      (kindHint === 'image' || targetNode.type === 'imageInput') &&
      targetNode.type === 'imageInput'
    ) {
      updateInputNodeData(targetNode.id, { assetKey: val });
    } else if (
      (kindHint === 'text' || targetNode.type === 'textInput') &&
      targetNode.type === 'textInput'
    ) {
      updateInputNodeData(targetNode.id, { value: val });
    }
  };

  for (const slot of slots) {
    if (slot.id in row.values) {
      syncKey(slot.id, row.values[slot.id] ?? '', slot.kind);
    }
  }

  // Also sync any CSV-backed keys present on row.values (e.g. when active preset is a blank canvas with 0 slots)
  for (const [key, val] of Object.entries(row.values)) {
    syncKey(key, val ?? '');
  }
}

function buildResolvedInputsForRow(
  row: BatchReviewRow,
  slots: SlotDefinition[]
): ResolvedInputs {
  const resolved: ResolvedInputs = {};
  for (const slot of slots) {
    const val = row.values[slot.id] ?? '';
    if (slot.kind === 'image') {
      resolved[slot.id] = { kind: 'image', assetKey: val };
    } else {
      resolved[slot.id] = { kind: 'text', value: val };
    }
  }
  return resolved;
}

function buildRowFromRecord(
  rawRow: Record<string, string>,
  index: number,
  columnMap: Record<string, string>,
  slots: SlotDefinition[],
  preset?: PresetDoc
): BatchReviewRow {
  const values: Record<string, string> = {};
  const mappedCols = new Set<string>();
  for (const slot of slots) {
    const col = columnMap[slot.id];
    if (col) mappedCols.add(col);
    values[slot.id] = col ? rawRow[col] ?? '' : '';
  }
  // Preserve unmapped CSV columns (e.g., when active preset has 0 slots) so row data & graph nodes still populate
  for (const [col, val] of Object.entries(rawRow)) {
    if (mappedCols.has(col)) continue;
    const normKey = col.trim().toLowerCase();
    if (!normKey || normKey === 'output_name' || normKey === 'row_id') continue;
    if (!(normKey in values)) {
      values[normKey] = val ?? '';
    }
  }

  const registeredKeys = new Set(
    sharedAssetManager.listRegistered().map((a) => a.key)
  );
  const validation = validateRowInputs(values, slots, registeredKeys);
  const metrics = preset
    ? computePrimaryTextMetrics(preset, values)
    : { computedFontSize: 72, isShrunk: false };

  return {
    id: `row-${index + 1}`,
    rowNumber: index + 1,
    values,
    status: 'pending',
    computedFontSize: metrics.computedFontSize,
    isShrunk: metrics.isShrunk,
    validationErrors: validation.errors,
    validationWarnings: validation.warnings,
    rawRow,
  };
}

function inferSmartColumnMapping(
  headers: string[],
  slots: SlotDefinition[]
): Record<string, string> {
  const base = inferColumnMapping(headers, slots);
  const lowerHeaders = new Map(headers.map((h) => [h.toLowerCase(), h]));

  for (const slot of slots) {
    if (base[slot.id]) continue;
    const bySubstring = headers.find((h) =>
      h.toLowerCase().includes(slot.id.toLowerCase())
    );
    if (bySubstring) {
      base[slot.id] = bySubstring;
      continue;
    }
    const exactLabel = lowerHeaders.get(slot.label.toLowerCase());
    if (exactLabel) {
      base[slot.id] = exactLabel;
    }
  }
  return base;
}

export function slugifyFilename(str: string): string {
  return (
    (str || 'output')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'output'
  );
}

export function getRowPrimaryText(
  row: BatchReviewRow,
  slots: SlotDefinition[]
): string {
  const firstTextSlot = slots.find((s) => s.kind === 'text');
  if (firstTextSlot && row.values[firstTextSlot.id]) {
    return row.values[firstTextSlot.id];
  }
  const anyText = Object.values(row.values).find((v) => v.trim().length > 0);
  return anyText || `row-${row.rowNumber}`;
}

export function formatExportFilename(
  row: BatchReviewRow,
  slots: SlotDefinition[],
  naming: ExportNaming,
  format: ExportFormat
): string {
  const padIdx = String(row.rowNumber).padStart(2, '0');
  const slug = slugifyFilename(getRowPrimaryText(row, slots));
  const base =
    naming === 'title-only'
      ? slug
      : naming === 'campaign-row'
      ? `campaign_${padIdx}`
      : `row-${padIdx}_${slug}`;
  return `${base}.${format}`;
}

export interface BatchStoreState {
  dataset: ParsedCsvDataset | null;
  csvFilename: string;
  csvName: string;
  columnMap: Record<string, string>;
  reviewRows: BatchReviewRow[];
  selectedRowIndex: number;
  reviewFilter: ReviewFilter;
  reviewView: ReviewViewMode;
  lastExportSummary: string | null;
  lastExportManifest: CsvOutputRow[];
  isRenderingBatch: boolean;
  isLoadingDataset: boolean;
  datasetError: string | null;
  extraAssetCount: number;

  selectRow: (index: number, slots?: SlotDefinition[]) => void;
  stepRow: (delta: number, slots?: SlotDefinition[]) => void;
  updateRowSlotValue: (
    index: number,
    slotId: string,
    value: string,
    preset: PresetDoc
  ) => void;
  syncFromGraphInput: (slotId: string, value: string, preset: PresetDoc) => void;
  setRowStatus: (index: number, status: RowReviewStatus) => void;
  toggleRowDecision: (
    index: number,
    decision: 'approved' | 'rejected',
    slots?: SlotDefinition[]
  ) => void;
  setReviewFilter: (filter: ReviewFilter) => void;
  setReviewView: (view: ReviewViewMode) => void;
  setLastExportSummary: (summary: string | null) => void;
  addEmptyRow: (preset: PresetDoc) => void;
  deleteRow: (index: number, preset: PresetDoc) => void;
  downloadExportReportCsv: (presetId: string) => void;

  validateAndLoadCsvFile: (
    file: File,
    slots: SlotDefinition[],
    preset?: PresetDoc
  ) => Promise<{ ok: boolean; errors: string[]; rowCount: number }>;
  replaceCsvDataset: (
    filename: string,
    csvText: string,
    slots: SlotDefinition[],
    preset?: PresetDoc
  ) => { ok: boolean; errors: string[]; parsed: ParsedCsvDataset };
  setColumnMappingAndRemap: (
    slotId: string,
    csvHeader: string,
    preset: PresetDoc
  ) => void;
  reconcileWithPreset: (preset: PresetDoc) => void;
  renderAllReviewRows: (preset: PresetDoc) => Promise<void>;
  exportApprovedRows: (
    preset: PresetDoc,
    format: ExportFormat,
    naming: ExportNaming
  ) => Promise<number>;

  loadSampleCsv: (slots: SlotDefinition[], preset?: PresetDoc) => Promise<void>;
  loadCsvText: (name: string, text: string, slots: SlotDefinition[]) => ParsedCsvDataset;
  reconcileColumnMap: (slots: SlotDefinition[]) => void;
  setColumnMapping: (slotId: string, csvHeader: string) => void;
  registerExtraAssets: (files: FileList | File[]) => string[];
}

let reviewRenderEpoch = 0;

export const useBatchStore = create<BatchStoreState>((set, get) => {
  return {
    dataset: null,
    csvFilename: '',
    csvName: '',
    columnMap: {},
    reviewRows: [],
    selectedRowIndex: getInitialSelectedRowIndex(),
    reviewFilter: 'all',
    reviewView: 'outputs',
    lastExportSummary: null,
    lastExportManifest: [],
    isRenderingBatch: false,
    isLoadingDataset: false,
    datasetError: null,
    extraAssetCount: 0,

    selectRow: (index, slots) => {
      const rows = get().reviewRows;
      if (rows.length === 0) return;
      const wrapped = ((index % rows.length) + rows.length) % rows.length;
      set({ selectedRowIndex: wrapped });
      if (slots) {
        syncRowToGraphNodes(rows[wrapped], slots);
      }
    },

    stepRow: (delta, slots) => {
      const { selectedRowIndex, reviewRows } = get();
      if (reviewRows.length === 0) return;
      const wrapped =
        (((selectedRowIndex + delta) % reviewRows.length) + reviewRows.length) %
        reviewRows.length;
      set({ selectedRowIndex: wrapped });
      if (slots) {
        syncRowToGraphNodes(reviewRows[wrapped], slots);
      }
    },

    updateRowSlotValue: (index, slotId, value, preset) => {
      const rows = get().reviewRows;
      if (!rows[index]) return;
      const registeredKeys = new Set(
        sharedAssetManager.listRegistered().map((a) => a.key)
      );
      const updated = rows.map((r, i) => {
        if (i !== index) return r;
        const nextValues = { ...r.values, [slotId]: value };
        const validation = validateRowInputs(
          nextValues,
          preset.slots,
          registeredKeys
        );
        const metrics = computePrimaryTextMetrics(preset, nextValues);
        return {
          ...r,
          values: nextValues,
          computedFontSize: metrics.computedFontSize,
          isShrunk: metrics.isShrunk,
          validationErrors: validation.errors,
          validationWarnings: validation.warnings,
        };
      });
      set({ reviewRows: updated });
      if (index === get().selectedRowIndex) {
        syncRowToGraphNodes(updated[index], preset.slots);
      }
    },

    syncFromGraphInput: (slotId, value, preset) => {
      const idx = get().selectedRowIndex;
      let rows = get().reviewRows;
      const registeredKeys = new Set(
        sharedAssetManager.listRegistered().map((a) => a.key)
      );

      // If no batch rows exist yet (e.g. Blank Composition), auto-create Row 1 from graph inputs
      if (rows.length === 0) {
        const values: Record<string, string> = {};
        for (const slot of preset.slots) {
          values[slot.id] = slot.id === slotId ? value : '';
        }
        const validation = validateRowInputs(values, preset.slots, registeredKeys);
        const metrics = computePrimaryTextMetrics(preset, values);
        const firstRow: BatchReviewRow = {
          id:
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? `row-${crypto.randomUUID()}`
              : 'row-1',
          rowNumber: 1,
          values,
          status: 'pending',
          computedFontSize: metrics.computedFontSize,
          isShrunk: metrics.isShrunk,
          validationErrors: validation.errors,
          validationWarnings: validation.warnings,
          rawRow: values,
        };
        set({ reviewRows: [firstRow], selectedRowIndex: 0 });
        return;
      }

      if (!rows[idx]) return;
      const updated = rows.map((r, i) => {
        if (i !== idx) return r;
        const nextValues = { ...r.values, [slotId]: value };
        const validation = validateRowInputs(
          nextValues,
          preset.slots,
          registeredKeys
        );
        const metrics = computePrimaryTextMetrics(preset, nextValues);
        return {
          ...r,
          values: nextValues,
          computedFontSize: metrics.computedFontSize,
          isShrunk: metrics.isShrunk,
          validationErrors: validation.errors,
          validationWarnings: validation.warnings,
        };
      });
      set({ reviewRows: updated });
    },

    setRowStatus: (index, status) => {
      set((s) => ({
        reviewRows: s.reviewRows.map((r, i) =>
          i === index ? { ...r, status } : r
        ),
      }));
    },

    toggleRowDecision: (index, decision, slots) => {
      const { reviewRows, reviewFilter } = get();
      const target = reviewRows[index];
      if (!target) return;
      const nextStatus: RowReviewStatus =
        target.status === decision ? 'pending' : decision;
      const updated = reviewRows.map((r, i) =>
        i === index ? { ...r, status: nextStatus } : r
      );

      let nextSelected = index;
      if (reviewFilter !== 'all' && nextStatus !== reviewFilter) {
        for (let offset = 1; offset <= updated.length; offset++) {
          const cand = (index + offset) % updated.length;
          if (updated[cand].status === reviewFilter) {
            nextSelected = cand;
            break;
          }
        }
      }

      set({ reviewRows: updated, selectedRowIndex: nextSelected });
      if (updated[nextSelected] && slots) {
        syncRowToGraphNodes(updated[nextSelected], slots);
      }
    },

    setReviewFilter: (filter) => set({ reviewFilter: filter }),
    setReviewView: (view) => set({ reviewView: view }),
    setLastExportSummary: (summary) => set({ lastExportSummary: summary }),

    addEmptyRow: (preset) => {
      const existing = get().reviewRows;
      const nextNum = existing.length + 1;
      const values: Record<string, string> = {};
      for (const slot of preset.slots) {
        if (slot.kind === 'image') {
          values[slot.id] =
            existing[0]?.values[slot.id] ??
            sharedAssetManager.listRegistered()[0]?.key ??
            '';
        } else {
          values[slot.id] = `Row ${nextNum} ${slot.label}`;
        }
      }
      const registeredKeys = new Set(
        sharedAssetManager.listRegistered().map((a) => a.key)
      );
      const validation = validateRowInputs(
        values,
        preset.slots,
        registeredKeys
      );
      const metrics = computePrimaryTextMetrics(preset, values);
      const rowId =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? `row-${crypto.randomUUID()}`
          : `row-${nextNum}`;
      const newRow: BatchReviewRow = {
        id: rowId,
        rowNumber: nextNum,
        values,
        status: 'pending',
        computedFontSize: metrics.computedFontSize,
        isShrunk: metrics.isShrunk,
        validationErrors: validation.errors,
        validationWarnings: validation.warnings,
        rawRow: values,
      };
      const nextRows = [...existing, newRow];
      const nextIdx = nextRows.length - 1;
      set({ reviewRows: nextRows, selectedRowIndex: nextIdx });
      syncRowToGraphNodes(newRow, preset.slots);
      void get().renderAllReviewRows(preset);
    },

    deleteRow: (index, preset) => {
      const existing = get().reviewRows;
      if (index < 0 || index >= existing.length) return;
      const nextRows = existing
        .filter((_, i) => i !== index)
        .map((r, i) => ({ ...r, rowNumber: i + 1 }));
      const nextIdx =
        nextRows.length === 0
          ? 0
          : Math.min(get().selectedRowIndex, nextRows.length - 1);
      set({ reviewRows: nextRows, selectedRowIndex: nextIdx });
      if (nextRows[nextIdx]) {
        syncRowToGraphNodes(nextRows[nextIdx], preset.slots);
      }
    },

    downloadExportReportCsv: (presetId) => {
      const manifest = get().lastExportManifest;
      const res = buildValidatedOutputCsv(manifest);
      if (!res.ok) {
        throw new Error(res.error);
      }
      const blob = new Blob([res.csvText], { type: 'text/csv' });
      const dl = validateAndTriggerDownload(
        blob,
        `${presetId}-export-report.csv`,
        'text/csv'
      );
      if (!dl.ok) {
        throw new Error(dl.error);
      }
    },

    validateAndLoadCsvFile: async (file, slots, preset) => {
      const metaCheck = CsvFileMetaSchema.safeParse({
        name: file.name,
        size: file.size,
      });
      if (!metaCheck.success) {
        const errors = metaCheck.error.issues.map((i) => i.message);
        set({ datasetError: errors[0] });
        return { ok: false, errors, rowCount: 0 };
      }

      const text = await file.text();
      const result = get().replaceCsvDataset(file.name, text, slots, preset);
      return {
        ok: result.ok,
        errors: result.errors,
        rowCount: result.parsed.rows.length,
      };
    },

    replaceCsvDataset: (filename, csvText, slots, preset) => {
      const rawCheck = validateCsvRawText(csvText);
      if (!rawCheck.ok) {
        const emptyParsed: ParsedCsvDataset = {
          headers: [],
          rows: [],
          errors: [rawCheck.error],
        };
        set({ datasetError: rawCheck.error });
        return { ok: false, errors: [rawCheck.error], parsed: emptyParsed };
      }

      const parsed = parseCsvText(csvText);
      const schemaCheck = ParsedCsvDatasetSchema.safeParse(parsed);

      if (!schemaCheck.success) {
        const errors = schemaCheck.error.issues.map((i) => i.message);
        set({ datasetError: errors[0] });
        return { ok: false, errors, parsed };
      }

      const nextMap = inferSmartColumnMapping(parsed.headers, slots);
      const mappingCheck = validateColumnMappingForSlots(
        nextMap,
        parsed.headers,
        slots
      );
      const errors = [
        ...parsed.errors,
        ...(mappingCheck.ok ? [] : mappingCheck.errors),
      ];

      const nextRows = parsed.rows.map((raw, i) =>
        buildRowFromRecord(raw, i, nextMap, slots, preset)
      );

      const currentIdx = get().selectedRowIndex;
      const safeIdx =
        currentIdx >= 0 && currentIdx < nextRows.length ? currentIdx : 0;

      set({
        dataset: parsed,
        csvFilename: filename,
        csvName: filename,
        columnMap: nextMap,
        reviewRows: nextRows,
        selectedRowIndex: safeIdx,
        lastExportSummary: null,
        datasetError: errors[0] ?? null,
      });

      if (nextRows[safeIdx]) {
        syncRowToGraphNodes(nextRows[safeIdx], slots);
      }
      if (preset) {
        void get().renderAllReviewRows(preset);
      }
      return { ok: errors.length === 0, errors, parsed };
    },

    setColumnMappingAndRemap: (slotId, csvHeader, preset) => {
      const nextMap = { ...get().columnMap, [slotId]: csvHeader };
      const { dataset, reviewRows } = get();
      const updatedRows = reviewRows.map((row, idx) => {
        const raw = dataset?.rows[idx] ?? row.rawRow;
        const nextRow = buildRowFromRecord(
          raw,
          idx,
          nextMap,
          preset.slots,
          preset
        );
        return {
          ...nextRow,
          status: row.status,
        };
      });
      set({ columnMap: nextMap, reviewRows: updatedRows });
      if (updatedRows[get().selectedRowIndex]) {
        syncRowToGraphNodes(updatedRows[get().selectedRowIndex], preset.slots);
      }
      void get().renderAllReviewRows(preset);
    },

    reconcileWithPreset: (preset) => {
      const { dataset, reviewRows, columnMap, selectedRowIndex } = get();
      if (!dataset || reviewRows.length === 0) return;

      const inferred = inferSmartColumnMapping(dataset.headers, preset.slots);
      const validHeaders = new Set(dataset.headers);
      const nextMap: Record<string, string> = {};
      for (const slot of preset.slots) {
        const existing = columnMap[slot.id];
        if (existing && validHeaders.has(existing)) {
          nextMap[slot.id] = existing;
        } else if (inferred[slot.id]) {
          nextMap[slot.id] = inferred[slot.id];
        }
      }

      const updatedRows = reviewRows.map((row, idx) => {
        const raw = dataset.rows[idx] ?? row.rawRow;
        const rebuilt = buildRowFromRecord(
          raw,
          idx,
          nextMap,
          preset.slots,
          preset
        );
        return {
          ...rebuilt,
          status: row.status,
        };
      });

      set({ columnMap: nextMap, reviewRows: updatedRows });
      if (updatedRows[selectedRowIndex]) {
        syncRowToGraphNodes(updatedRows[selectedRowIndex], preset.slots);
      }
    },

    renderAllReviewRows: async (preset) => {
      if (typeof document === 'undefined') return;
      const epoch = ++reviewRenderEpoch;
      const rows = get().reviewRows;
      if (rows.length === 0) return;

      set({ isRenderingBatch: true });

      try {
        const canvas = document.createElement('canvas');
        const scratch = document.createElement('canvas');
        const updatedRows = [...rows];
        const registeredKeys = new Set(
          sharedAssetManager.listRegistered().map((a) => a.key)
        );

        for (let i = 0; i < updatedRows.length; i++) {
          if (epoch !== reviewRenderEpoch) return;
          const row = updatedRows[i];
          const resolvedInputs = buildResolvedInputsForRow(row, preset.slots);

          const result = await renderComposition(
            canvas,
            preset,
            resolvedInputs,
            sharedAssetManager,
            sharedFontRegistry,
            { scratchCanvas: scratch }
          );

          if (epoch !== reviewRenderEpoch) return;
          const previewDataUrl = canvas.toDataURL('image/png');
          const outputCheck = validateRenderOutput({
            sha256: result.sha256,
            durationMs: result.durationMs,
            preset,
            diagnostics: result.diagnostics,
            previewDataUrl,
          });
          if (!outputCheck.ok) {
            throw new Error(outputCheck.error);
          }

          const metrics = computePrimaryTextMetrics(preset, row.values);
          const inputCheck = validateRowInputs(
            row.values,
            preset.slots,
            registeredKeys
          );

          const renderedPatch = {
            computedFontSize: metrics.computedFontSize,
            isShrunk: metrics.isShrunk,
            validationErrors: [
              ...inputCheck.errors,
              ...result.diagnostics
                .filter((d) => d.level === 'error')
                .map((d) => d.message),
            ],
            validationWarnings: [
              ...inputCheck.warnings,
              ...result.diagnostics
                .filter((d) => d.level === 'warning')
                .map((d) => d.message),
            ],
            previewDataUrl,
            sha256: result.sha256,
          };

          // Merge only render telemetry onto the latest store rows so concurrent edits/decisions are never clobbered
          set((s) => ({
            reviewRows: s.reviewRows.map((cur) =>
              cur.id === row.id ? { ...cur, ...renderedPatch } : cur
            ),
          }));
        }

        if (epoch === reviewRenderEpoch) {
          set({ isRenderingBatch: false });
        }
      } catch (err) {
        if (epoch === reviewRenderEpoch) {
          set({
            isRenderingBatch: false,
            datasetError:
              err instanceof Error ? err.message : 'Batch render failed',
          });
        }
      }
    },

    exportApprovedRows: async (preset, format, naming) => {
      const approved = get().reviewRows.filter((r) => r.status === 'approved');
      const configCheck = ExportConfigSchema.safeParse({
        format,
        naming,
        approvedCount: approved.length,
      });
      if (!configCheck.success) {
        throw new Error(
          configCheck.error.issues[0]?.message ?? 'Invalid export configuration'
        );
      }

      const mimeType =
        format === 'jpg'
          ? ('image/jpeg' as const)
          : format === 'webp'
          ? ('image/webp' as const)
          : ('image/png' as const);
      const quality =
        format === 'jpg' ? 0.9 : format === 'webp' ? 0.92 : undefined;

      const canvas = document.createElement('canvas');
      const scratch = document.createElement('canvas');
      const filesForZip: Record<string, Uint8Array> = {};
      const manifest: CsvOutputRow[] = [];

      for (const row of approved) {
        const resolvedInputs = buildResolvedInputsForRow(row, preset.slots);
        const result = await renderComposition(
          canvas,
          preset,
          resolvedInputs,
          sharedAssetManager,
          sharedFontRegistry,
          { scratchCanvas: scratch }
        );

        const renderCheck = validateRenderOutput({
          sha256: result.sha256,
          durationMs: result.durationMs,
          preset,
          diagnostics: result.diagnostics,
        });
        if (!renderCheck.ok) {
          throw new Error(
            `Row ${row.rowNumber} output validation failed: ${renderCheck.error}`
          );
        }

        // Flatten transparent canvas onto white when exporting opaque JPG
        if (
          format === 'jpg' &&
          preset.canvas.background.type === 'transparent'
        ) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
          }
        }

        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('canvas.toBlob returned null'))),
            mimeType,
            quality
          );
        });

        if (blob.size === 0) {
          throw new Error(`Row ${row.rowNumber} produced an empty image blob.`);
        }

        const filename = formatExportFilename(row, preset.slots, naming, format);
        manifest.push({
          row_number: row.rowNumber,
          output_filename: filename,
          format,
          byte_size: blob.size,
          sha256: result.sha256,
          computed_font_size: row.computedFontSize,
          status: 'approved',
        });

        if (approved.length === 1) {
          const dl = validateAndTriggerDownload(blob, filename, mimeType);
          if (!dl.ok) {
            throw new Error(dl.error);
          }
        } else {
          const buf = new Uint8Array(await blob.arrayBuffer());
          filesForZip[filename] = buf;
        }
      }

      // Validate CSV output manifest schema for all exported rows
      const csvOut = buildValidatedOutputCsv(manifest);
      if (!csvOut.ok) {
        throw new Error(`Export manifest validation failed: ${csvOut.error}`);
      }

      if (approved.length > 1) {
        filesForZip['export_report.csv'] = new TextEncoder().encode(
          csvOut.csvText
        );
        const zipBytes = zipSync(filesForZip, { level: 6 });
        const zipCheck = validateZipBytes(zipBytes);
        if (!zipCheck.ok) {
          throw new Error(zipCheck.error);
        }
        const zipBlob = new Blob([new Uint8Array(zipBytes)], {
          type: 'application/zip',
        });
        const dl = validateAndTriggerDownload(
          zipBlob,
          `${preset.id}-approved-${approved.length}.zip`,
          'application/zip'
        );
        if (!dl.ok) {
          throw new Error(dl.error);
        }
      }

      const ext = format.toUpperCase() + (approved.length === 1 ? '' : 's');
      const summary = `${approved.length} ${ext} exported`;
      set({ lastExportSummary: summary, lastExportManifest: manifest });
      return approved.length;
    },

    loadSampleCsv: async (slots, preset) => {
      set({ isLoadingDataset: true, datasetError: null });
      try {
        await sharedAssetManager.loadManifest('/sample-pack/manifest.json');
        const resp = await fetch('/sample-pack/inputs.csv');
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status} loading /sample-pack/inputs.csv`);
        }
        const text = await resp.text();
        const res = get().replaceCsvDataset('inputs.csv', text, slots, preset);
        if (!res.ok && res.errors.length > 0) {
          set({ datasetError: res.errors[0] });
        }
      } catch (err) {
        set({
          datasetError:
            err instanceof Error ? err.message : 'Failed to load sample CSV',
        });
      } finally {
        set({ isLoadingDataset: false });
      }
    },

    loadCsvText: (name, text, slots) => {
      return get().replaceCsvDataset(name, text, slots).parsed;
    },

    reconcileColumnMap: (slots) => {
      const dataset = get().dataset;
      if (!dataset) return;
      const inferred = inferSmartColumnMapping(dataset.headers, slots);
      const validHeaders = new Set(dataset.headers);
      const next: Record<string, string> = {};
      for (const slot of slots) {
        const existing = get().columnMap[slot.id];
        if (existing && validHeaders.has(existing)) {
          next[slot.id] = existing;
        } else if (inferred[slot.id]) {
          next[slot.id] = inferred[slot.id];
        }
      }
      set({ columnMap: next });
    },

    setColumnMapping: (slotId, csvHeader) => {
      set((s) => ({
        columnMap: { ...s.columnMap, [slotId]: csvHeader },
      }));
    },

    registerExtraAssets: (files) => {
      const keys = sharedAssetManager.registerFiles(files);
      set((s) => ({ extraAssetCount: s.extraAssetCount + keys.length }));
      return keys;
    },
  };
});
