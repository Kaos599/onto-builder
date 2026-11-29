import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileUp,
  Filter,
  Layers,
  LayoutGrid,
  Plus,
  TableProperties,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { sharedAssetManager } from '@/engine/assets';
import { ImageFileMetaSchema } from '@/engine/validation';
import { saveUploadedAssetBlob } from '@/store/persistence';
import { usePresetStore } from '@/store/preset-store';
import { useEditorStore } from '@/store/editor-store';
import {
  formatExportFilename,
  getRowPrimaryText,
  useBatchStore,
  type BatchReviewRow,
  type ExportFormat,
  type ExportNaming,
  type ReviewFilter,
  type RowReviewStatus,
} from '@/store/batch-store';
import type { SlotDefinition } from '@/engine/schema';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const StatusPill: React.FC<{ status: RowReviewStatus }> = ({ status }) => {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
        <CheckCircle2 className="w-3 h-3" />
        <span>Approved</span>
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[#BA1A1A]/10 text-[#BA1A1A] border border-[#BA1A1A]/30">
        <XCircle className="w-3 h-3" />
        <span>Not Approved</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[#EFEEEA] text-[#5E5F5C] border border-[#E3E2DF]">
      <span>Pending</span>
    </span>
  );
};

const RowPreviewThumbnail: React.FC<{
  row: BatchReviewRow;
  slots: SlotDefinition[];
}> = ({ row, slots }) => {
  if (row.previewDataUrl) {
    return (
      <img
        src={row.previewDataUrl}
        alt={getRowPrimaryText(row, slots)}
        className="w-full h-full object-contain bg-[#F5F4F0]"
      />
    );
  }

  return (
    <div className="w-full h-full bg-[#F5F4F0] flex flex-col items-center justify-center p-3 text-center gap-1">
      <span className="font-mono text-[11px] text-[#7E7570]">
        Rendering…
      </span>
    </div>
  );
};

export const BatchOutputReview: React.FC = () => {
  const preset = usePresetStore((s) => s.preset);
  const setStudioMode = useEditorStore((s) => s.setStudioMode);
  const returnToStudio = useEditorStore((s) => s.returnToStudio);

  const reviewRows = useBatchStore((s) => s.reviewRows);
  const selectedRowIndex = useBatchStore((s) => s.selectedRowIndex);
  const reviewFilter = useBatchStore((s) => s.reviewFilter);
  const reviewView = useBatchStore((s) => s.reviewView);
  const csvFilename = useBatchStore((s) => s.csvFilename);
  const dataset = useBatchStore((s) => s.dataset);
  const columnMap = useBatchStore((s) => s.columnMap);
  const lastExportSummary = useBatchStore((s) => s.lastExportSummary);
  const lastExportManifest = useBatchStore((s) => s.lastExportManifest);
  const isRenderingBatch = useBatchStore((s) => s.isRenderingBatch);
  const datasetError = useBatchStore((s) => s.datasetError);

  const selectRow = useBatchStore((s) => s.selectRow);
  const stepRow = useBatchStore((s) => s.stepRow);
  const updateRowSlotValue = useBatchStore((s) => s.updateRowSlotValue);
  const addEmptyRow = useBatchStore((s) => s.addEmptyRow);
  const deleteRow = useBatchStore((s) => s.deleteRow);
  const downloadExportReportCsv = useBatchStore(
    (s) => s.downloadExportReportCsv
  );
  const toggleRowDecision = useBatchStore((s) => s.toggleRowDecision);
  const setReviewFilter = useBatchStore((s) => s.setReviewFilter);
  const setReviewView = useBatchStore((s) => s.setReviewView);
  const validateAndLoadCsvFile = useBatchStore(
    (s) => s.validateAndLoadCsvFile
  );
  const loadSampleCsv = useBatchStore((s) => s.loadSampleCsv);
  const setColumnMappingAndRemap = useBatchStore(
    (s) => s.setColumnMappingAndRemap
  );
  const renderAllReviewRows = useBatchStore((s) => s.renderAllReviewRows);
  const exportApprovedRows = useBatchStore((s) => s.exportApprovedRows);

  const [exportOpen, setExportOpen] = React.useState(false);
  const [exportCompleteOpen, setExportCompleteOpen] = React.useState(false);
  const [exportFormat, setExportFormat] = React.useState<ExportFormat>('png');
  const [exportNaming, setExportNaming] =
    React.useState<ExportNaming>('row-title');
  const [isExporting, setIsExporting] = React.useState(false);
  const [assetCatalogVersion, setAssetCatalogVersion] = React.useState(0);

  const [replaceCsvOpen, setReplaceCsvOpen] = React.useState(false);
  const [isDragOver, setIsDragOver] = React.useState(false);
  const csvFileInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (reviewRows.length > 0) {
      void renderAllReviewRows(preset);
    }
  }, [preset, renderAllReviewRows]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() ?? '';
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'a') {
        e.preventDefault();
        toggleRowDecision(selectedRowIndex, 'approved', preset.slots);
      } else if (key === 'x') {
        e.preventDefault();
        toggleRowDecision(selectedRowIndex, 'rejected', preset.slots);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        stepRow(-1, preset.slots);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        stepRow(1, preset.slots);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRowIndex, stepRow, toggleRowDecision, preset.slots]);

  const counts = React.useMemo(() => {
    const c = { all: reviewRows.length, pending: 0, approved: 0, rejected: 0 };
    for (const r of reviewRows) {
      c[r.status]++;
    }
    return c;
  }, [reviewRows]);

  const filteredEntries = React.useMemo(
    () =>
      reviewRows
        .map((row, idx) => ({ row, idx }))
        .filter(({ row }) =>
          reviewFilter === 'all' ? true : row.status === reviewFilter
        ),
    [reviewRows, reviewFilter]
  );

  const activeRow = reviewRows[selectedRowIndex] ?? reviewRows[0];
  const approvedRows = React.useMemo(
    () => reviewRows.filter((r) => r.status === 'approved'),
    [reviewRows]
  );

  const firstApproved = approvedRows[0] ?? reviewRows[0];
  const previewFilename = firstApproved
    ? formatExportFilename(
        firstApproved,
        preset.slots,
        exportNaming,
        exportFormat
      )
    : `row-01_output.${exportFormat}`;

  const handleConfirmExport = async () => {
    if (counts.approved === 0) return;
    setIsExporting(true);
    try {
      const exported = await exportApprovedRows(
        preset,
        exportFormat,
        exportNaming
      );
      setExportOpen(false);
      setExportCompleteOpen(true);
      toast.success(
        `Exported ${exported} ${exportFormat.toUpperCase()}${
          exported === 1 ? '' : 's'
        }`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setIsExporting(false);
    }
  };

  const handleCsvFileUpload = async (file: File) => {
    const res = await validateAndLoadCsvFile(file, preset.slots, preset);
    if (!res.ok) {
      toast.error(res.errors[0] ?? 'CSV validation failed');
      return;
    }
    setReplaceCsvOpen(false);
    toast.success(`Loaded ${file.name} (${res.rowCount} rows)`);
  };

  const csvHeaders = dataset?.headers ?? [];

  const effectiveSlots = React.useMemo<SlotDefinition[]>(() => {
    if (preset.slots.length > 0) return preset.slots;
    const keys =
      csvHeaders.length > 0
        ? csvHeaders.filter(
            (h) => !['output_name', 'row_id'].includes(h.trim().toLowerCase())
          )
        : Object.keys(reviewRows[0]?.values ?? {});
    return keys.map((rawKey) => {
      const id = rawKey.trim().toLowerCase();
      const sampleVal = reviewRows[0]?.values[id] ?? '';
      const looksLikeImage =
        /^(backdrop|product|image|bg|photo|hero)/i.test(id) ||
        /\.(png|jpe?g|webp|gif|svg)$/i.test(sampleVal);
      return {
        id,
        label: rawKey.charAt(0).toUpperCase() + rawKey.slice(1),
        kind: looksLikeImage ? 'image' : 'text',
        required: false,
      };
    });
  }, [preset.slots, csvHeaders, reviewRows]);

  const textSlots = React.useMemo(
    () => effectiveSlots.filter((s) => s.kind === 'text'),
    [effectiveSlots]
  );
  const imageSlots = React.useMemo(
    () => effectiveSlots.filter((s) => s.kind === 'image'),
    [effectiveSlots]
  );

  return (
    <div className="h-screen flex flex-col bg-[#FAF9F5] overflow-hidden">
      {/* CONTEXTUAL TOP BAR (48px) */}
      <header className="h-12 shrink-0 bg-white border-b border-[#E3E2DF] px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 z-30">
        <div className="flex items-center gap-3 justify-self-start">
          <button
            id="studio-back-link"
            type="button"
            onClick={() => returnToStudio()}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] bg-[#F5F4F0] border border-[#E3E2DF] text-[#1B1C1A] text-[12px] font-medium hover:bg-[#EFEEEA] transition-colors duration-150 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Studio</span>
          </button>

          <span className="font-mono text-[11px] px-2 py-1 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] text-[#5E5F5C] whitespace-nowrap">
            {preset.name} {preset.canvas.width}×{preset.canvas.height}
          </span>
        </div>

        {/* Center: Filter Tabs with Live Counts */}
        <div className="justify-self-center">
          <div
            role="tablist"
            aria-label="Filter batch outputs"
            className="inline-flex items-center p-0.5 rounded-[8px] bg-[#EFEEEA] border border-[#E3E2DF]"
          >
            {(
              [
                { id: 'all', label: `All (${counts.all})` },
                { id: 'pending', label: `Pending (${counts.pending})` },
                { id: 'approved', label: `Approved (${counts.approved})` },
                { id: 'rejected', label: `Not Approved (${counts.rejected})` },
              ] as { id: ReviewFilter; label: string }[]
            ).map((tab) => {
              const active = reviewFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  data-filter={tab.id}
                  aria-selected={active}
                  onClick={() => setReviewFilter(tab.id)}
                  className={`h-7 px-2.5 rounded-[6px] text-[12px] font-medium transition-colors duration-150 whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#1B1C1A] studio-shadow'
                      : 'text-[#5E5F5C] hover:text-[#1B1C1A]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Export Completion Pill + Export Approved Popover */}
        <div className="flex items-center gap-2 justify-self-end">
          {lastExportSummary && (
            <button
              id="export-status-pill"
              type="button"
              onClick={() => setExportCompleteOpen(true)}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-[12px] font-medium whitespace-nowrap hover:bg-[#DCFCE7] transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{lastExportSummary}</span>
            </button>
          )}

          <Popover open={exportOpen} onOpenChange={setExportOpen}>
            <PopoverTrigger asChild>
              <button
                id="export-approved-btn"
                type="button"
                disabled={counts.approved === 0}
                className="inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-[6px] bg-[#1C1917] text-white border border-[#1C1917] text-[12px] font-medium hover:bg-[#292524] disabled:opacity-50 disabled:pointer-events-none transition-colors duration-150 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Approved ({counts.approved})</span>
              </button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              sideOffset={8}
              className="w-[320px] p-4 flex flex-col gap-3 bg-white border border-[#E3E2DF] canvas-shadow"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-medium text-[#1B1C1A]">
                  Export Approved
                </h2>
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
                  {counts.approved} ready
                </span>
              </div>

              {counts.pending > 0 && (
                <div className="px-2.5 py-2 rounded-[6px] bg-[#FFFBEB] border border-[#D97706]/40 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-[#904D00] shrink-0" />
                    <span className="text-[12px] text-[#904D00]">
                      {counts.pending}{' '}
                      {counts.pending === 1
                        ? 'row is still Pending.'
                        : 'rows are still Pending.'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      setReviewFilter('pending');
                    }}
                    className="text-[11px] font-medium text-[#904D00] underline hover:text-[#1B1C1A] shrink-0 whitespace-nowrap"
                  >
                    Review Pending
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[#5E5F5C]">
                    Format
                  </span>
                  <select
                    aria-label="Export format"
                    value={exportFormat}
                    onChange={(e) =>
                      setExportFormat(e.target.value as ExportFormat)
                    }
                    className="h-8 px-2 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] font-mono text-[11px] text-[#1B1C1A] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="png">
                      PNG · {preset.canvas.width}×{preset.canvas.height} (Lossless)
                    </option>
                    <option value="jpg">
                      JPG · {preset.canvas.width}×{preset.canvas.height} (90%)
                    </option>
                    <option value="webp">
                      WebP · {preset.canvas.width}×{preset.canvas.height}
                    </option>
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[#5E5F5C]">
                    File Naming
                  </span>
                  <select
                    aria-label="File naming pattern"
                    value={exportNaming}
                    onChange={(e) =>
                      setExportNaming(e.target.value as ExportNaming)
                    }
                    className="h-8 px-2 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] font-mono text-[11px] text-[#1B1C1A] focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="row-title">row-01_{'{title}'}</option>
                    <option value="title-only">{'{title}'}</option>
                    <option value="campaign-row">campaign_01</option>
                  </select>
                </label>

                <div className="px-2 py-1.5 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#5E5F5C] shrink-0">
                    Preview
                  </span>
                  <span className="font-mono text-[11px] text-[#1B1C1A] truncate">
                    {previewFilename}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E3E2DF]">
                <button
                  type="button"
                  onClick={() => setExportOpen(false)}
                  className="h-7 px-2.5 rounded-[6px] bg-white border border-[#E3E2DF] text-[12px] font-medium text-[#5E5F5C] hover:text-[#1B1C1A]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isExporting || counts.approved === 0}
                  onClick={handleConfirmExport}
                  className="inline-flex items-center gap-1 h-7 px-3 rounded-[6px] bg-[#1C1917] text-white text-[12px] font-medium hover:bg-[#292524] disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isExporting
                      ? 'Exporting…'
                      : `Export ${counts.approved} ${exportFormat.toUpperCase()}${
                          counts.approved === 1 ? '' : 's'
                        }`}
                  </span>
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {/* MAIN 2-COLUMN WORKSPACE: OUTPUTS / LIST + DETAIL INSPECTOR */}
      <input
        ref={csvFileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleCsvFileUpload(f);
          e.target.value = '';
        }}
      />
      <main className="flex-1 min-h-0 flex bg-[#F5F4F0]">
        {/* Left: Unified Outputs Grid & CSV List View */}
        <section
          aria-label="Batch Review Workspace"
          className="flex-1 p-6 overflow-y-auto"
        >
          <div className="max-w-[860px] mx-auto flex flex-col gap-4">
            {datasetError && (
              <div className="px-3 py-2 rounded-[6px] bg-[#BA1A1A]/10 border border-[#BA1A1A]/30 text-[#BA1A1A] text-[12px] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{datasetError}</span>
              </div>
            )}

            {/* Toolbar: View Toggle (Outputs <-> List & Slots) + Count */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  role="tablist"
                  aria-label="Review view mode"
                  className="inline-flex items-center p-0.5 rounded-[8px] bg-[#EFEEEA] border border-[#E3E2DF]"
                >
                  <button
                    type="button"
                    id="view-tab-outputs"
                    role="tab"
                    aria-selected={reviewView === 'outputs'}
                    onClick={() => setReviewView('outputs')}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] text-[12px] font-medium transition-colors duration-150 whitespace-nowrap ${
                      reviewView === 'outputs'
                        ? 'bg-white text-[#1B1C1A] studio-shadow'
                        : 'text-[#5E5F5C] hover:text-[#1B1C1A]'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Outputs</span>
                  </button>
                  <button
                    type="button"
                    id="view-tab-list"
                    role="tab"
                    aria-selected={reviewView === 'list'}
                    onClick={() => setReviewView('list')}
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] text-[12px] font-medium transition-colors duration-150 whitespace-nowrap ${
                      reviewView === 'list'
                        ? 'bg-white text-[#1B1C1A] studio-shadow'
                        : 'text-[#5E5F5C] hover:text-[#1B1C1A]'
                    }`}
                  >
                    <TableProperties className="w-3.5 h-3.5" />
                    <span>List &amp; Slots</span>
                  </button>
                </div>
                <p className="text-[12px] text-[#5E5F5C]">
                  Select a row to approve, disapprove, or edit copy before export.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  id="add-batch-row-btn"
                  type="button"
                  onClick={() => addEmptyRow(preset)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] bg-white border border-[#E3E2DF] text-[11px] font-medium text-[#1B1C1A] hover:border-[#2563EB] transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Row</span>
                </button>
                <span className="font-mono text-[11px] text-[#5E5F5C] tabular-nums whitespace-nowrap">
                  {isRenderingBatch
                    ? 'Rendering…'
                    : `Showing ${filteredEntries.length} of ${reviewRows.length}`}
                </span>
              </div>
            </div>

            {/* Empty Filter / No Dataset State */}
            {reviewRows.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 rounded-[8px] border border-dashed border-[#7E7570] bg-white text-center">
                <FileUp className="w-6 h-6 text-[#5E5F5C]" />
                <p className="text-[12px] text-[#5E5F5C]">
                  No CSV dataset loaded. Upload a .csv file or load the sample pack.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => csvFileInputRef.current?.click()}
                    className="h-7 px-3 rounded-[6px] bg-[#1C1917] text-white text-[12px] font-medium hover:bg-[#292524]"
                  >
                    Upload CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadSampleCsv(preset.slots, preset)}
                    className="h-7 px-3 rounded-[6px] bg-white border border-[#E3E2DF] text-[#1B1C1A] text-[12px] font-medium hover:bg-[#F5F4F0]"
                  >
                    Load sample CSV
                  </button>
                </div>
              </div>
            ) : filteredEntries.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-12 px-4 rounded-[8px] border border-dashed border-[#7E7570] bg-white text-center">
                <Filter className="w-6 h-6 text-[#5E5F5C]" />
                <p className="text-[12px] text-[#5E5F5C]">
                  No rows match this filter.
                </p>
              </div>
            ) : reviewView === 'outputs' ? (
              /* VIEW 1: OUTPUTS THUMBNAIL GRID */
              <div className="grid grid-cols-3 gap-4 items-stretch">
                {filteredEntries.map(({ row, idx }) => {
                  const isSelected = idx === selectedRowIndex;
                  const primaryText = getRowPrimaryText(row, effectiveSlots);
                  const secondarySlot = textSlots[1];
                  const secondaryText = secondarySlot
                    ? row.values[secondarySlot.id] ?? ''
                    : '';
                  return (
                    <article
                      key={row.id}
                      data-row-card={idx}
                      onClick={() => selectRow(idx, preset.slots)}
                      className={`bg-white rounded-[8px] node-shadow p-3 flex flex-col gap-2 cursor-pointer transition-colors duration-150 ${
                        isSelected
                          ? 'border border-[#2563EB] ring-1 ring-[#2563EB]'
                          : 'border border-[#E3E2DF] hover:border-[#7E7570]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] text-[#1B1C1A] tabular-nums">
                          Row {row.rowNumber}
                        </span>
                        <StatusPill status={row.status} />
                      </div>
                      <div className="relative aspect-square w-full rounded-[4px] overflow-hidden border border-[#E3E2DF]">
                        <RowPreviewThumbnail row={row} slots={preset.slots} />
                      </div>
                      <div className="flex flex-col gap-0.5 pt-0.5">
                        <span className="text-[12px] font-medium text-[#1B1C1A] truncate">
                          {primaryText}
                        </span>
                        {secondaryText && (
                          <span className="text-[12px] text-[#5E5F5C] truncate">
                            {secondaryText}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* VIEW 2: LIST & SLOT MAPPING TABLE (Driven by preset.slots) */
              <div className="flex flex-col gap-4">
                <div className="bg-white border border-[#E3E2DF] rounded-[8px] node-shadow overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E3E2DF] bg-[#F5F4F0]">
                        <th className="py-2.5 px-3 text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider w-14">
                          Row
                        </th>
                        {textSlots.map((slot) => (
                          <th
                            key={slot.id}
                            className="py-2.5 px-3 text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider"
                          >
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                              <span>{slot.id}</span>
                            </span>
                          </th>
                        ))}
                        {imageSlots.length > 0 && (
                          <th className="py-2.5 px-3 text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                              <span>images</span>
                            </span>
                          </th>
                        )}
                        <th className="py-2.5 px-3 text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider text-right">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3E2DF]">
                      {filteredEntries.map(({ row, idx }) => {
                        const isSelected = idx === selectedRowIndex;
                        return (
                          <tr
                            key={row.id}
                            data-list-row={idx}
                            onClick={() => selectRow(idx, preset.slots)}
                            className={`cursor-pointer transition-colors duration-150 ${
                              isSelected
                                ? 'bg-[#EFF6FF]/60'
                                : 'hover:bg-[#F5F4F0]'
                            }`}
                          >
                            <td className="py-3 px-3 font-mono text-[11px] text-[#1B1C1A] tabular-nums">
                              {row.rowNumber}
                            </td>
                            {textSlots.map((slot) => (
                              <td
                                key={slot.id}
                                className="py-3 px-3 text-[12px] text-[#1B1C1A] max-w-[200px] truncate"
                              >
                                {row.values[slot.id] || '—'}
                              </td>
                            ))}
                            {imageSlots.length > 0 && (
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-1.5">
                                  {imageSlots.map((slot) => {
                                    const thumb =
                                      sharedAssetManager.getThumbnailUrl(
                                        row.values[slot.id] ?? ''
                                      );
                                    return (
                                      <div
                                        key={slot.id}
                                        title={`${slot.label}: ${row.values[slot.id] ?? ''}`}
                                        className="w-7 h-7 rounded-[4px] border border-[#E3E2DF] overflow-hidden bg-[#F5F4F0] flex items-center justify-center"
                                      >
                                        {thumb ? (
                                          <img
                                            src={thumb}
                                            alt={slot.label}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <span className="font-mono text-[9px] text-[#7E7570]">
                                            —
                                          </span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            )}
                            <td className="py-3 px-3 text-right">
                              <StatusPill status={row.status} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* CSV Column-to-Port Mapping Strip */}
                <div className="bg-white border border-[#E3E2DF] rounded-[8px] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[13px] font-medium text-[#1B1C1A]">
                        CSV Column Mapping
                      </h2>
                      <span
                        id="csv-filename-label"
                        className="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] text-[#5E5F5C]"
                      >
                        {csvFilename || 'No CSV loaded'}
                      </span>
                    </div>
                    <button
                      id="replace-csv-btn"
                      type="button"
                      aria-expanded={replaceCsvOpen}
                      onClick={() => setReplaceCsvOpen((v) => !v)}
                      className="inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[6px] bg-white text-[#1B1C1A] border border-[#E3E2DF] text-[12px] font-medium hover:bg-[#F5F4F0] transition-colors duration-150 whitespace-nowrap"
                    >
                      <FileUp className="w-3.5 h-3.5 text-[#5E5F5C]" />
                      <span>Replace CSV</span>
                    </button>
                  </div>

                  {/* Inline Replace CSV Confirmation & Dropzone */}
                  {replaceCsvOpen && (
                    <div
                      id="replace-csv-panel"
                      className="flex flex-col gap-2 p-3 rounded-[6px] bg-[#F5F4F0] border border-[#E3E2DF]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-[#904D00] shrink-0" />
                          <span className="text-[12px] text-[#904D00]">
                            Replacing this CSV will reset your {reviewRows.length}{' '}
                            current row decisions.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplaceCsvOpen(false)}
                          className="text-[11px] font-medium text-[#5E5F5C] hover:text-[#1B1C1A]"
                        >
                          Cancel
                        </button>
                      </div>

                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setIsDragOver(true);
                        }}
                        onDragLeave={() => setIsDragOver(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setIsDragOver(false);
                          const f = e.dataTransfer.files?.[0];
                          if (f) void handleCsvFileUpload(f);
                        }}
                        className={`w-full py-3 px-3 rounded-[4px] border border-dashed bg-white flex items-center justify-between gap-2 transition-colors ${
                          isDragOver
                            ? 'border-[#2563EB] bg-[#EFF6FF]/40'
                            : 'border-[#7E7570]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => csvFileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 text-[12px] font-medium text-[#1B1C1A] hover:text-[#2563EB]"
                        >
                          <FileUp className="w-4 h-4 text-[#2563EB]" />
                          <span>Drop new .csv or click to browse file</span>
                        </button>
                        <button
                          id="load-sample-csv-btn"
                          type="button"
                          onClick={async () => {
                            await loadSampleCsv(preset.slots, preset);
                            setReplaceCsvOpen(false);
                            toast.success('Reloaded /sample-pack/inputs.csv');
                          }}
                          className="text-[11px] font-mono px-2 py-1 rounded-[4px] bg-[#EFF6FF] text-[#2563EB] border border-[#2563EB]/30 hover:bg-[#2563EB] hover:text-white transition-colors"
                        >
                          Reload sample CSV
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {preset.slots.map((slot) => (
                      <label key={slot.id} className="flex flex-col gap-1">
                        <span className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-[#5E5F5C]">
                            {slot.label}
                          </span>
                          <span
                            className={`w-2 h-2 rounded-full ${
                              slot.kind === 'image'
                                ? 'bg-[#2563EB]'
                                : 'bg-[#D97706]'
                            }`}
                          />
                        </span>
                        <select
                          aria-label={`Map ${slot.label} column`}
                          value={columnMap[slot.id] ?? ''}
                          onChange={(e) =>
                            setColumnMappingAndRemap(
                              slot.id,
                              e.target.value,
                              preset
                            )
                          }
                          className="h-7 px-2 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] font-mono text-[11px] text-[#1B1C1A] focus:outline-none focus:border-[#2563EB]"
                        >
                          {csvHeaders.length === 0 && (
                            <option value="">—</option>
                          )}
                          {csvHeaders.map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Selected Row Detail Inspector (360px) */}
        <aside className="w-[360px] shrink-0 bg-white border-l border-[#E3E2DF] flex flex-col divide-y divide-[#E3E2DF] overflow-y-auto">
          {!activeRow ? (
            <div className="p-6 text-center text-[12px] text-[#5E5F5C]">
              Load a CSV dataset to inspect and review individual rows.
            </div>
          ) : (
            <>
              <div className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-[13px] font-medium text-[#1B1C1A]">
                    Row {activeRow.rowNumber} Output
                  </h2>
                  <span
                    className={`font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] ${
                      activeRow.isShrunk
                        ? 'bg-[#FFFBEB] text-[#904D00]'
                        : 'bg-[#EFF6FF] text-[#2563EB]'
                    }`}
                  >
                    {activeRow.computedFontSize}px
                    {activeRow.isShrunk ? ' (shrunk)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div
                    className="inline-flex items-center gap-1 bg-[#EFEEEA] rounded-[4px] p-0.5 border border-[#E3E2DF]"
                    title="Use Left / Right arrow keys to step"
                  >
                    <button
                      id="detail-prev-btn"
                      type="button"
                      aria-label="Previous row (Left arrow)"
                      onClick={() => stepRow(-1, preset.slots)}
                      className="w-6 h-6 inline-flex items-center justify-center rounded-[4px] hover:bg-white text-[#5E5F5C] hover:text-[#1B1C1A]"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      id="detail-next-btn"
                      type="button"
                      aria-label="Next row (Right arrow)"
                      onClick={() => stepRow(1, preset.slots)}
                      className="w-6 h-6 inline-flex items-center justify-center rounded-[4px] hover:bg-white text-[#5E5F5C] hover:text-[#1B1C1A]"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    id="detail-delete-row-btn"
                    type="button"
                    aria-label="Delete row"
                    title="Delete row"
                    onClick={() => deleteRow(selectedRowIndex, preset)}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-[4px] border border-[#E3E2DF] bg-white text-[#5E5F5C] hover:bg-[#BA1A1A]/10 hover:text-[#BA1A1A] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Large 1:1 Inspection Stage + Decision Status Banner + Approve / Disapprove */}
              <div className="p-4 bg-[#F5F4F0] flex flex-col items-center gap-3">
                {activeRow.status === 'approved' ? (
                  <div className="w-full px-2.5 py-1.5 rounded-[6px] border bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[12px] font-medium truncate">
                        Approved for export
                      </span>
                    </div>
                    <span className="font-mono text-[11px] shrink-0">Ready</span>
                  </div>
                ) : activeRow.status === 'rejected' ? (
                  <div className="w-full px-2.5 py-1.5 rounded-[6px] border bg-[#BA1A1A]/10 border-[#BA1A1A]/30 text-[#BA1A1A] flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[12px] font-medium truncate">
                        Not Approved — needs revision
                      </span>
                    </div>
                    <span className="font-mono text-[11px] shrink-0">
                      Excluded
                    </span>
                  </div>
                ) : (
                  <div className="w-full px-2.5 py-1.5 rounded-[6px] border bg-[#EFEEEA] border-[#E3E2DF] text-[#5E5F5C] flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[12px] font-medium truncate">
                        Pending review
                      </span>
                    </div>
                    <span className="font-mono text-[11px] shrink-0">
                      Press A or X
                    </span>
                  </div>
                )}

                {(activeRow.validationErrors.length > 0 ||
                  activeRow.validationWarnings.length > 0) && (
                  <div className="w-full px-2.5 py-1.5 rounded-[6px] border bg-[#FFFBEB] border-[#D97706]/40 text-[#904D00] text-[11px] flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="leading-snug">
                      {activeRow.validationErrors[0] ??
                        activeRow.validationWarnings[0]}
                    </span>
                  </div>
                )}

                <div className="relative w-[264px] h-[264px] aspect-square bg-white canvas-shadow overflow-hidden border border-[#E3E2DF]">
                  <RowPreviewThumbnail row={activeRow} slots={preset.slots} />
                </div>

                {/* Approve / Disapprove decision bar */}
                <div
                  className="w-full grid grid-cols-2 gap-2"
                  role="group"
                  aria-label="Review decision"
                >
                  <button
                    id="detail-approve-btn"
                    type="button"
                    aria-pressed={activeRow.status === 'approved'}
                    onClick={() =>
                      toggleRowDecision(
                        selectedRowIndex,
                        'approved',
                        preset.slots
                      )
                    }
                    className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-[6px] text-[12px] font-medium transition-colors duration-150 ${
                      activeRow.status === 'approved'
                        ? 'bg-[#15803D] border border-[#15803D] text-white studio-shadow'
                        : 'bg-white border border-[#E3E2DF] text-[#15803D] hover:bg-[#F0FDF4] hover:border-[#BBF7D0]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve</span>
                    <kbd
                      className={`ml-0.5 px-1 py-0.5 text-[10px] font-mono leading-none rounded-[4px] ${
                        activeRow.status === 'approved'
                          ? 'bg-black/20 text-white'
                          : 'bg-[#EFEEEA] text-[#5E5F5C]'
                      }`}
                    >
                      A
                    </kbd>
                  </button>

                  <button
                    id="detail-reject-btn"
                    type="button"
                    aria-pressed={activeRow.status === 'rejected'}
                    onClick={() =>
                      toggleRowDecision(
                        selectedRowIndex,
                        'rejected',
                        preset.slots
                      )
                    }
                    className={`inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-[6px] text-[12px] font-medium transition-colors duration-150 ${
                      activeRow.status === 'rejected'
                        ? 'bg-[#BA1A1A] border border-[#BA1A1A] text-white studio-shadow'
                        : 'bg-white border border-[#E3E2DF] text-[#BA1A1A] hover:bg-[#BA1A1A]/10 hover:border-[#BA1A1A]/40'
                    }`}
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Disapprove</span>
                    <kbd
                      className={`ml-0.5 px-1 py-0.5 text-[10px] font-mono leading-none rounded-[4px] ${
                        activeRow.status === 'rejected'
                          ? 'bg-black/20 text-white'
                          : 'bg-[#EFEEEA] text-[#5E5F5C]'
                      }`}
                    >
                      X
                    </kbd>
                  </button>
                </div>
              </div>

              {/* Inputs for this Row (Driven dynamically by preset.slots) */}
              <div className="p-4 flex flex-col gap-3 flex-1">
                <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
                  Inputs for this Row
                </h3>

                {imageSlots.length > 0 && (
                  <div className="grid grid-cols-2 gap-2" data-catalog-version={assetCatalogVersion}>
                    {imageSlots.map((slot) => {
                      const currentVal = activeRow.values[slot.id] ?? '';
                      const thumbUrl =
                        sharedAssetManager.getThumbnailUrl(currentVal);
                      const registeredAssets =
                        sharedAssetManager.listRegistered();
                      return (
                        <div
                          key={slot.id}
                          className="rounded-[6px] border border-[#E3E2DF] bg-[#F5F4F0] p-1.5 flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between px-0.5">
                            <span className="text-[11px] font-medium text-[#5E5F5C]">
                              {slot.label}
                            </span>
                            <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                          </div>
                          <div className="h-14 rounded-[4px] overflow-hidden border border-[#E3E2DF] bg-white flex items-center justify-center">
                            {thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={slot.label}
                                className="w-full h-full object-contain"
                              />
                            ) : (
                              <span className="font-mono text-[10px] text-[#7E7570]">
                                Missing
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <select
                              aria-label={`Select ${slot.label} image`}
                              value={currentVal}
                              onChange={(e) => {
                                updateRowSlotValue(
                                  selectedRowIndex,
                                  slot.id,
                                  e.target.value,
                                  preset
                                );
                                void renderAllReviewRows(preset);
                              }}
                              className="h-6 flex-1 min-w-0 px-1 rounded-[4px] bg-white border border-[#E3E2DF] font-mono text-[10px] text-[#1B1C1A] focus:outline-none focus:border-[#2563EB]"
                            >
                              {!registeredAssets.some(
                                (a) => a.key === currentVal
                              ) &&
                                currentVal && (
                                  <option value={currentVal}>
                                    {currentVal} (missing)
                                  </option>
                                )}
                              {registeredAssets.map((a) => (
                                <option key={a.key} value={a.key}>
                                  {a.key}
                                </option>
                              ))}
                            </select>
                            <label
                              title={`Upload ${slot.label} image`}
                              className="h-6 w-6 shrink-0 inline-flex items-center justify-center rounded-[4px] bg-white border border-[#E3E2DF] hover:border-[#2563EB] cursor-pointer"
                            >
                              <Upload className="w-3 h-3 text-[#5E5F5C]" />
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (!f) return;
                                  const check = ImageFileMetaSchema.safeParse({
                                    name: f.name,
                                    type: f.type,
                                    size: f.size,
                                  });
                                  if (!check.success) {
                                    toast.error(
                                      check.error.issues[0]?.message ??
                                        'Invalid image'
                                    );
                                    e.target.value = '';
                                    return;
                                  }
                                  const key = sharedAssetManager.registerFile(f);
                                  void saveUploadedAssetBlob(key, f);
                                  setAssetCatalogVersion((v) => v + 1);
                                  updateRowSlotValue(
                                    selectedRowIndex,
                                    slot.id,
                                    key,
                                    preset
                                  );
                                  void renderAllReviewRows(preset);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {textSlots.map((slot) => (
                  <label key={slot.id} className="flex flex-col gap-1">
                    <span className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#5E5F5C]">
                        {slot.label}
                      </span>
                      <span className="w-2 h-2 rounded-full bg-[#D97706]" />
                    </span>
                    <input
                      id={`detail-input-${slot.id}`}
                      type="text"
                      value={activeRow.values[slot.id] ?? ''}
                      onChange={(e) => {
                        updateRowSlotValue(
                          selectedRowIndex,
                          slot.id,
                          e.target.value,
                          preset
                        );
                        void renderAllReviewRows(preset);
                      }}
                      className="h-8 px-2.5 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] text-[12px] text-[#1B1C1A] focus:outline-none focus:border-[#D97706]"
                    />
                  </label>
                ))}
              </div>

              {/* Bottom Action: Open in Layout Editor */}
              <div className="p-4 flex items-center">
                <button
                  id="open-layout-editor-link"
                  type="button"
                  onClick={() => setStudioMode('editor')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[6px] bg-white border border-[#E3E2DF] text-[12px] font-medium text-[#1B1C1A] hover:border-[#2563EB] transition-colors duration-150"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Open in Layout Editor</span>
                </button>
              </div>
            </>
          )}
        </aside>
      </main>

      {/* Export Complete & CSV Report Summary Dialog (Clean Exit Point) */}
      <Dialog open={exportCompleteOpen} onOpenChange={setExportCompleteOpen}>
        <DialogContent className="sm:max-w-[540px] p-5">
          <DialogHeader className="pb-1">
            <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold text-[#1B1C1A]">
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
              <span>Export Complete</span>
              <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
                {lastExportManifest.length}{' '}
                {lastExportManifest.length === 1 ? 'file' : 'files'}
              </span>
            </DialogTitle>
            <p className="text-[12px] text-[#5E5F5C]">
              Deterministic renders verified with SHA-256 checksums.
            </p>
          </DialogHeader>

          <div className="flex flex-col gap-1.5 py-2 max-h-[260px] overflow-y-auto">
            {lastExportManifest.map((item) => (
              <div
                key={item.row_number}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-[6px] bg-[#F5F4F0] border border-[#E3E2DF]"
              >
                <div className="min-w-0 flex flex-col gap-0.5">
                  <span className="font-mono text-[12px] font-medium text-[#1B1C1A] truncate">
                    {item.output_filename}
                  </span>
                  <span className="font-mono text-[11px] text-[#5E5F5C] tabular-nums">
                    {(item.byte_size / 1024).toFixed(1)} KB · SHA{' '}
                    {item.sha256.slice(0, 8)}
                  </span>
                </div>
                <span className="font-mono text-[10px] font-medium px-2 py-0.5 rounded-[4px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] shrink-0">
                  {item.format.toUpperCase()}
                </span>
              </div>
            ))}
          </div>

          <DialogFooter className="pt-3 border-t border-[#E3E2DF] flex flex-row items-center justify-between gap-2 sm:justify-between">
            <button
              type="button"
              onClick={() => {
                try {
                  downloadExportReportCsv(preset.id);
                  toast.success('Downloaded validated export report CSV');
                } catch (err) {
                  toast.error(
                    err instanceof Error ? err.message : 'Report export failed'
                  );
                }
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[6px] bg-white border border-[#E3E2DF] text-[12px] font-medium text-[#1B1C1A] hover:border-[#2563EB] whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#5E5F5C]" />
              <span>Download CSV Report</span>
            </button>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setExportCompleteOpen(false)}
                className="inline-flex items-center justify-center h-8 px-3 rounded-[6px] bg-white border border-[#E3E2DF] text-[12px] font-medium text-[#5E5F5C] hover:text-[#1B1C1A] whitespace-nowrap transition-colors"
              >
                Keep Reviewing
              </button>
              <button
                id="export-done-home-btn"
                type="button"
                onClick={() => {
                  setExportCompleteOpen(false);
                  setStudioMode('home');
                }}
                className="inline-flex items-center justify-center h-8 px-3.5 rounded-[6px] bg-[#1C1917] text-white text-[12px] font-medium hover:bg-[#292524] whitespace-nowrap transition-colors"
              >
                Done · Home
              </button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
