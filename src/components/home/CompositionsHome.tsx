import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Crop,
  FileUp,
  FolderOpen,
  History,
  LayoutGrid,
  Pencil,
  Plus,
  Search,
  Table2,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import type { PresetDoc } from '@/engine/schema';
import { sharedAssetManager } from '@/engine/assets';
import { usePresetStore } from '@/store/preset-store';
import { useEditorStore } from '@/store/editor-store';
import { useBatchStore } from '@/store/batch-store';

type RatioChoice = '1:1' | '9:16' | '16:9' | 'custom';

const RATIO_DIMS: Record<Exclude<RatioChoice, 'custom'>, { w: number; h: number }> = {
  '1:1': { w: 1080, h: 1080 },
  '9:16': { w: 1080, h: 1920 },
  '16:9': { w: 1600, h: 900 },
};

const PresetMiniaturePreview: React.FC<{ preset: PresetDoc }> = ({ preset }) => {
  if (preset.layers.length === 0) {
    return (
      <div className="relative aspect-[4/3] w-full rounded-[4px] overflow-hidden border border-dashed border-[#7E7570] bg-[#F5F4F0] flex flex-col items-center justify-center gap-1 text-[#5E5F5C]">
        <Crop className="w-5 h-5" />
        <span className="font-mono text-[11px]">Empty canvas</span>
      </div>
    );
  }

  const ratio = preset.canvas.width / preset.canvas.height;
  const bgStyle: React.CSSProperties =
    preset.canvas.background.type === 'solid'
      ? { backgroundColor: preset.canvas.background.color }
      : {};

  return (
    <div className="relative aspect-[4/3] w-full rounded-[4px] overflow-hidden border border-[#E3E2DF] bg-[#F5F4F0] flex items-center justify-center p-2">
      <div
        style={{
          aspectRatio: `${preset.canvas.width} / ${preset.canvas.height}`,
          maxHeight: '100%',
          maxWidth: '100%',
          height: ratio < 1 ? '100%' : 'auto',
          width: ratio >= 1 ? '100%' : 'auto',
          ...bgStyle,
        }}
        className={`relative rounded-[4px] border border-[#E3E2DF] overflow-hidden shadow-xs ${
          preset.canvas.background.type === 'transparent' ? 'checkerboard-bg' : ''
        }`}
      >
        {preset.layers.map((layer) => {
          if (!layer.visible) return null;
          const leftPct = (layer.transform.x / preset.canvas.width) * 100;
          const topPct = (layer.transform.y / preset.canvas.height) * 100;
          const widthPct = (layer.transform.width / preset.canvas.width) * 100;
          const heightPct = (layer.transform.height / preset.canvas.height) * 100;
          const isText = layer.type === 'text';

          return (
            <div
              key={layer.id}
              style={{
                left: `${Math.max(0, leftPct)}%`,
                top: `${Math.max(0, topPct)}%`,
                width: `${Math.min(100, widthPct)}%`,
                height: `${Math.min(100, heightPct)}%`,
              }}
              className={`absolute border border-dashed rounded-[2px] flex items-center justify-center overflow-hidden ${
                isText
                  ? 'border-[#D97706]/60 bg-[#FFFBEB]/70 text-[#904D00]'
                  : 'border-[#2563EB]/50 bg-[#EFF6FF]/60 text-[#2563EB]'
              }`}
            >
              <span className="font-mono text-[8px] leading-none truncate px-0.5">
                {layer.name}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CompositionsHome: React.FC = () => {
  const savedPresets = usePresetStore((s) => s.savedPresets);
  const activePreset = usePresetStore((s) => s.preset);
  const applyPreset = usePresetStore((s) => s.applyPreset);
  const createBlankPreset = usePresetStore((s) => s.createBlankPreset);
  const duplicatePreset = usePresetStore((s) => s.duplicatePreset);
  const deletePreset = usePresetStore((s) => s.deletePreset);

  const homeView = useEditorStore((s) => s.homeView);
  const setHomeView = useEditorStore((s) => s.setHomeView);
  const setStudioMode = useEditorStore((s) => s.setStudioMode);
  const returnToStudio = useEditorStore((s) => s.returnToStudio);

  const reviewRows = useBatchStore((s) => s.reviewRows);
  const csvFilename = useBatchStore((s) => s.csvFilename);
  const dataset = useBatchStore((s) => s.dataset);
  const validateAndLoadCsvFile = useBatchStore(
    (s) => s.validateAndLoadCsvFile
  );
  const loadSampleCsv = useBatchStore((s) => s.loadSampleCsv);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [sortBy, setSortBy] = React.useState<'recent' | 'name'>('recent');

  // New Blank Composition form state
  const [compName, setCompName] = React.useState('Untitled Composition');
  const [ratioChoice, setRatioChoice] = React.useState<RatioChoice>('1:1');
  const [customW, setCustomW] = React.useState('1200');
  const [customH, setCustomH] = React.useState('1200');

  // CSV Import state
  const [csvImportStatus, setCsvImportStatus] = React.useState<
    'idle' | 'valid' | 'warning' | 'error'
  >('idle');
  const [csvImportMessage, setCsvImportMessage] = React.useState('');
  const [csvImportDetail, setCsvImportDetail] = React.useState('');
  const [isDragOver, setIsDragOver] = React.useState(false);
  const csvInputRef = React.useRef<HTMLInputElement>(null);

  const approvedCount = React.useMemo(
    () => reviewRows.filter((r) => r.status === 'approved').length,
    [reviewRows]
  );

  const filteredPresets = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = savedPresets.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q) ||
        (p.id === activePreset.id && csvFilename.toLowerCase().includes(q))
      );
    });
    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [savedPresets, searchQuery, sortBy, activePreset.id, csvFilename]);

  const handleOpenPreset = (
    presetId: string,
    targetMode: 'flow' | 'editor' | 'review'
  ) => {
    applyPreset(presetId);
    setStudioMode(targetMode);
  };

  const handleCreateComposition = () => {
    const dims =
      ratioChoice === 'custom'
        ? {
            w: parseInt(customW, 10) || 1080,
            h: parseInt(customH, 10) || 1080,
          }
        : RATIO_DIMS[ratioChoice];
    const hasCsv =
      csvImportStatus !== 'idle' &&
      csvImportStatus !== 'error' &&
      reviewRows.length > 0;
    const created = createBlankPreset(compName, dims.w, dims.h);
    if (hasCsv) {
      toast.success(
        `Created "${created.name}" (${dims.w}×${dims.h}) with ${reviewRows.length} CSV rows`
      );
      setStudioMode('flow');
    } else {
      toast.success(`Created blank "${created.name}" (${dims.w}×${dims.h})`);
      setStudioMode('editor');
    }
  };

  const evaluateCurrentCsvValidation = React.useCallback(() => {
    const state = useBatchStore.getState();
    const rows = state.reviewRows;
    const headers = state.dataset?.headers ?? [];
    const missingAssets = rows.reduce(
      (acc, r) => acc + r.validationWarnings.length,
      0
    );
    const errors = rows.reduce(
      (acc, r) => acc + r.validationErrors.length,
      0
    );

    if (rows.length === 0) {
      setCsvImportStatus('error');
      setCsvImportMessage(
        state.datasetError || 'Invalid CSV: no data rows found.'
      );
      setCsvImportDetail(
        'Export as UTF-8 comma-separated .csv with column headers in row 1.'
      );
      return;
    }

    if (state.datasetError || missingAssets > 0 || errors > 0) {
      setCsvImportStatus('warning');
      setCsvImportMessage(
        state.datasetError
          ? `${rows.length} rows parsed · ${state.datasetError}`
          : `${rows.length} rows parsed · ${missingAssets} missing asset warning(s)`
      );
      setCsvImportDetail(
        'Open in Composer Flow or map columns & upload missing files in Review → List & Slots.'
      );
      return;
    }

    setCsvImportStatus('valid');
    setCsvImportMessage(
      `${rows.length} rows parsed · ${headers.length} columns detected · 0 errors`
    );
    setCsvImportDetail('All image filenames and text fields validated.');
  }, []);

  const targetCsvPreset = React.useMemo(
    () =>
      activePreset.slots.length > 0
        ? activePreset
        : savedPresets.find((p) => p.slots.length > 0) ?? activePreset,
    [activePreset, savedPresets]
  );

  const handleCsvFile = async (file: File) => {
    await sharedAssetManager.loadManifest('/sample-pack/manifest.json').catch(() => {});
    const res = await validateAndLoadCsvFile(
      file,
      targetCsvPreset.slots,
      targetCsvPreset
    );
    if (!res.ok && res.rowCount === 0) {
      setCsvImportStatus('error');
      setCsvImportMessage(res.errors[0] ?? 'Invalid CSV file');
      setCsvImportDetail(
        'Export as UTF-8 comma-separated .csv with column headers in row 1.'
      );
      toast.error(res.errors[0] ?? 'CSV validation failed');
      return;
    }
    evaluateCurrentCsvValidation();
    toast.success(`Loaded ${file.name} (${res.rowCount} rows)`);
  };

  const handleLoadSample = async () => {
    await sharedAssetManager.loadManifest('/sample-pack/manifest.json').catch(() => {});
    await loadSampleCsv(targetCsvPreset.slots, targetCsvPreset);
    evaluateCurrentCsvValidation();
    toast.success('Loaded /sample-pack/inputs.csv');
  };

  const isNewView = homeView === 'new';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F5]">
      {/* Top Bar (48px) */}
      <header className="h-12 shrink-0 bg-white border-b border-[#E3E2DF] px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 z-30">
        <div className="flex items-center gap-2 justify-self-start">
          <button
            id="home-logo-link"
            type="button"
            onClick={() => setHomeView('compositions')}
            className="flex items-center gap-2 hover:opacity-80 transition-opacity"
          >
            <div className="w-6 h-6 rounded-[4px] bg-[#1C1917] text-white flex items-center justify-center">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="2" y="2" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
                <rect x="9" y="9" width="5" height="5" rx="1" stroke="currentColor" strokeWidth="1.5" />
                <path d="M7 4.5H11.5V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </div>
            <span className="text-[14px] font-semibold text-[#1B1C1A] tracking-tight">
              Onto
            </span>
          </button>
          <span className="w-px h-4 bg-[#E3E2DF] mx-1" aria-hidden="true" />
          <span id="home-breadcrumb" className="text-[12px] font-medium text-[#5E5F5C]">
            {isNewView ? 'Compositions / New Composition' : 'Compositions'}
          </span>
        </div>

        {/* Center Search */}
        <div
          id="home-search-wrap"
          className={`justify-self-center w-[320px] ${
            isNewView ? 'invisible' : ''
          }`}
        >
          <label className="flex items-center gap-2 h-7 px-2 rounded-[6px] bg-[#F5F4F0] border border-[#E3E2DF] focus-within:border-[#2563EB]">
            <Search className="w-3.5 h-3.5 text-[#5E5F5C] shrink-0" />
            <input
              id="home-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search compositions or CSVs..."
              className="w-full p-0 border-0 bg-transparent text-[12px] text-[#1B1C1A] placeholder:text-[#5E5F5C] focus:outline-none"
            />
          </label>
        </div>

        {/* Right: + New Composition / Open Last Session */}
        <div className="flex items-center gap-2 justify-self-end">
          {!isNewView ? (
            <button
              id="home-new-btn"
              type="button"
              onClick={() => setHomeView('new')}
              className="inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-[6px] bg-[#1C1917] text-white border border-[#1C1917] text-[12px] font-medium hover:bg-[#292524] transition-colors duration-150 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Composition</span>
            </button>
          ) : (
            <button
              id="home-last-session-btn"
              type="button"
              onClick={() => returnToStudio()}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] bg-[#F5F4F0] border border-[#E3E2DF] text-[12px] font-medium text-[#1B1C1A] hover:border-[#2563EB] transition-colors duration-150 whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5 text-[#5E5F5C]" />
              <span>Open Last Session</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 bg-[#F5F4F0] p-6 overflow-y-auto">
        {!isNewView ? (
          /* VIEW 1: YOUR COMPOSITIONS */
          <div className="max-w-[1040px] mx-auto flex flex-col gap-5">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h1 className="font-display text-[32px] leading-tight text-[#1B1C1A] tracking-tight font-normal">
                  Your compositions
                </h1>
                <p className="text-[12px] text-[#5E5F5C]">
                  Reopen a template, jump into batch review, or duplicate a layout for a new campaign.
                </p>
              </div>

              <label className="inline-flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-medium text-[#5E5F5C]">
                  Sort
                </span>
                <select
                  id="home-sort-select"
                  aria-label="Sort compositions"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'recent' | 'name')
                  }
                  className="h-7 pl-2 pr-6 rounded-[6px] bg-white border border-[#E3E2DF] text-[12px] font-medium text-[#1B1C1A] focus:outline-none focus:border-[#2563EB] cursor-pointer"
                >
                  <option value="recent">Last edited</option>
                  <option value="name">Name (A–Z)</option>
                </select>
              </label>
            </div>

            {filteredPresets.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-14 px-4 rounded-[8px] border border-dashed border-[#7E7570] bg-white text-center">
                <FolderOpen className="w-6 h-6 text-[#5E5F5C]" />
                <p className="text-[12px] text-[#5E5F5C]">
                  No compositions match your filter.
                </p>
              </div>
            ) : (
              <div
                id="home-grid"
                className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch"
              >
                {filteredPresets.map((preset) => {
                  const isCurrent = preset.id === activePreset.id;
                  const isBlank = preset.layers.length === 0;
                  return (
                    <article
                      key={preset.id}
                      data-comp-card={preset.id}
                      className="bg-white border border-[#E3E2DF] hover:border-[#2563EB] rounded-[8px] node-shadow p-3 flex flex-col gap-2.5 transition-colors duration-150"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] text-[#5E5F5C]">
                          {preset.canvas.width}×{preset.canvas.height}
                        </span>
                        {isBlank ? (
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[#EFEEEA] text-[#5E5F5C] border border-[#E3E2DF]">
                            Draft
                          </span>
                        ) : isCurrent && reviewRows.length > 0 ? (
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[#FFFBEB] text-[#904D00] border border-[#D97706]/30">
                            {approvedCount}/{reviewRows.length} Approved
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium px-1.5 py-0.5 rounded-[4px] bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0]">
                            Template
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleOpenPreset(
                            preset.id,
                            isBlank ? 'editor' : 'flow'
                          )
                        }
                        className="text-left w-full cursor-pointer"
                      >
                        <PresetMiniaturePreview preset={preset} />
                      </button>

                      <div className="flex flex-col gap-0.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenPreset(
                              preset.id,
                              isBlank ? 'editor' : 'flow'
                            )
                          }
                          className="text-left text-[13px] font-medium text-[#1B1C1A] hover:text-[#2563EB] truncate"
                        >
                          {preset.name}
                        </button>
                        <div className="flex items-center justify-between text-[#5E5F5C]">
                          <span className="font-mono text-[11px] truncate">
                            {isBlank
                              ? '0 layers · 0 slots'
                              : isCurrent && csvFilename
                              ? `${csvFilename} · ${reviewRows.length} rows`
                              : `${preset.layers.length} layers · ${preset.slots.length} slots`}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E3E2DF] mt-auto">
                        {isCurrent && !isBlank && reviewRows.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleOpenPreset(preset.id, 'review')}
                            className="inline-flex items-center gap-1 h-7 px-2 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] text-[11px] font-medium text-[#1B1C1A] hover:border-[#2563EB]"
                          >
                            <LayoutGrid className="w-3 h-3" />
                            <span>Review ({reviewRows.length})</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleOpenPreset(preset.id, 'editor')}
                            className="inline-flex items-center gap-1 h-7 px-2 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] text-[11px] font-medium text-[#1B1C1A] hover:border-[#2563EB]"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit Layout</span>
                          </button>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Duplicate ${preset.name}`}
                            title="Duplicate"
                            onClick={() => {
                              const cloned = duplicatePreset(preset.id);
                              if (cloned) {
                                toast.success(`Duplicated "${cloned.name}"`);
                              }
                            }}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-[4px] text-[#5E5F5C] hover:bg-[#EFEEEA] hover:text-[#1B1C1A]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${preset.name}`}
                            title="Delete"
                            disabled={savedPresets.length <= 1}
                            onClick={() => {
                              deletePreset(preset.id);
                              toast.success(`Deleted "${preset.name}"`);
                            }}
                            className="w-7 h-7 inline-flex items-center justify-center rounded-[4px] text-[#5E5F5C] hover:bg-[#BA1A1A]/10 hover:text-[#BA1A1A] disabled:opacity-30 disabled:pointer-events-none"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* VIEW 2: START A NEW COMPOSITION */
          <div className="max-w-[960px] mx-auto flex flex-col gap-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h1 className="font-display text-[36px] leading-tight text-[#1B1C1A] tracking-tight font-normal">
                  Start a new composition
                </h1>
                <p className="text-[12px] text-[#5E5F5C]">
                  Create a blank template from scratch, import a batch CSV to auto-wire slots, or start from a saved preset.
                </p>
              </div>
              <button
                id="back-to-compositions-btn"
                type="button"
                onClick={() => setHomeView('compositions')}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] bg-white border border-[#E3E2DF] text-[12px] font-medium text-[#1B1C1A] hover:border-[#2563EB] transition-colors duration-150 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#5E5F5C]" />
                <span>Your Compositions</span>
              </button>
            </div>

            {/* Unified New Composition Card */}
            <section className="bg-white border border-[#E3E2DF] rounded-[8px] node-shadow p-5 flex flex-col gap-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Left: Name & Canvas Dimensions */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Crop className="w-4 h-4 text-[#2563EB]" />
                      <h2 className="text-[14px] font-semibold text-[#1B1C1A]">
                        Canvas Setup
                      </h2>
                    </div>
                    <span className="font-mono text-[11px] text-[#5E5F5C]">
                      Empty layers
                    </span>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-[#5E5F5C]">
                      Name
                    </span>
                    <input
                      id="new-comp-name"
                      type="text"
                      value={compName}
                      onChange={(e) => setCompName(e.target.value)}
                      className="h-8 px-2.5 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] text-[12px] text-[#1B1C1A] focus:outline-none focus:border-[#2563EB]"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-medium text-[#5E5F5C]">
                      Canvas Dimensions
                    </span>
                    <div className="grid grid-cols-4 gap-2">
                      {(
                        [
                          { id: '1:1', label: '1:1', dims: '1080×1080' },
                          { id: '9:16', label: '9:16', dims: '1080×1920' },
                          { id: '16:9', label: '16:9', dims: '1600×900' },
                          { id: 'custom', label: 'Custom', dims: 'W × H' },
                        ] as const
                      ).map((opt) => {
                        const active = ratioChoice === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-ratio-opt={opt.id}
                            onClick={() => setRatioChoice(opt.id)}
                            className={`p-2 rounded-[6px] border flex flex-col items-center gap-0.5 transition-colors duration-150 ${
                              active
                                ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                                : 'border-[#E3E2DF] bg-[#F5F4F0] text-[#1B1C1A] hover:border-[#2563EB]'
                            }`}
                          >
                            <span className="font-mono text-[12px]">
                              {opt.label}
                            </span>
                            <span
                              className={`font-mono text-[10px] ${
                                active ? 'text-[#2563EB]' : 'text-[#5E5F5C]'
                              }`}
                            >
                              {opt.dims}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {ratioChoice === 'custom' && (
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex items-center h-8 px-2 gap-2 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF]">
                        <span className="font-mono text-[11px] text-[#7E7570]">
                          W
                        </span>
                        <input
                          id="custom-w"
                          type="number"
                          min={64}
                          max={4096}
                          value={customW}
                          onChange={(e) => setCustomW(e.target.value)}
                          className="w-full p-0 border-0 bg-transparent font-mono text-[12px] text-[#1B1C1A] text-right focus:outline-none"
                        />
                      </label>
                      <label className="flex items-center h-8 px-2 gap-2 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF]">
                        <span className="font-mono text-[11px] text-[#7E7570]">
                          H
                        </span>
                        <input
                          id="custom-h"
                          type="number"
                          min={64}
                          max={4096}
                          value={customH}
                          onChange={(e) => setCustomH(e.target.value)}
                          className="w-full p-0 border-0 bg-transparent font-mono text-[12px] text-[#1B1C1A] text-right focus:outline-none"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Right: Optional Batch CSV */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileUp className="w-4 h-4 text-[#2563EB]" />
                      <h2 className="text-[14px] font-semibold text-[#1B1C1A]">
                        Batch CSV <span className="text-[11px] font-normal text-[#5E5F5C]">(optional)</span>
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleLoadSample()}
                      className="font-mono text-[11px] text-[#2563EB] hover:underline"
                    >
                      Use sample inputs.csv
                    </button>
                  </div>

                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleCsvFile(f);
                      e.target.value = '';
                    }}
                  />

                  <button
                    id="entry-csv-dropzone"
                    type="button"
                    onClick={() => csvInputRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOver(true);
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) void handleCsvFile(f);
                    }}
                    className={`flex-1 min-h-[120px] rounded-[6px] border border-dashed p-4 flex flex-col items-center justify-center gap-1.5 text-center transition-colors duration-150 ${
                      isDragOver
                        ? 'border-[#2563EB] bg-[#EFF6FF]/60'
                        : 'border-[#7E7570] bg-[#F5F4F0] hover:border-[#2563EB]'
                    }`}
                  >
                    <Table2 className="w-6 h-6 text-[#2563EB]" />
                    <span className="text-[12px] font-medium text-[#1B1C1A]">
                      {csvImportStatus !== 'idle' && csvFilename
                        ? `${csvFilename} loaded (${reviewRows.length} rows)`
                        : 'Drop a .csv file or click to browse'}
                    </span>
                    <span className="text-[12px] text-[#5E5F5C]">
                      Columns automatically map to image &amp; text input nodes
                    </span>
                  </button>

                  {csvImportStatus !== 'idle' && dataset && dataset.headers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {dataset.headers.map((h) => {
                        const isImg =
                          h.toLowerCase().includes('backdrop') ||
                          h.toLowerCase().includes('product') ||
                          h.toLowerCase().includes('bg') ||
                          h.toLowerCase().includes('img') ||
                          h.toLowerCase().includes('shot');
                        return (
                          <span
                            key={h}
                            className={`font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] ${
                              isImg
                                ? 'bg-[#EFF6FF] text-[#2563EB]'
                                : 'bg-[#FFFBEB] text-[#904D00]'
                            }`}
                          >
                            {h}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {csvImportStatus !== 'idle' && (
                    <div
                      className={`flex flex-col gap-1 p-2.5 rounded-[6px] border ${
                        csvImportStatus === 'error'
                          ? 'bg-[#BA1A1A]/10 border-[#BA1A1A]/30 text-[#BA1A1A]'
                          : csvImportStatus === 'warning'
                          ? 'bg-[#FFFBEB] border-[#D97706]/40 text-[#904D00]'
                          : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        {csvImportStatus === 'error' ? (
                          <XCircle className="w-4 h-4 shrink-0" />
                        ) : csvImportStatus === 'warning' ? (
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        )}
                        <span className="text-[11px] font-medium">
                          {csvImportMessage}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug">{csvImportDetail}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Single Unified Primary CTA */}
              <div className="pt-3 border-t border-[#E3E2DF]">
                <button
                  id="create-blank-btn"
                  type="button"
                  disabled={csvImportStatus === 'error'}
                  onClick={handleCreateComposition}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-[6px] bg-[#1C1917] text-white text-[12px] font-medium hover:bg-[#292524] disabled:opacity-50 disabled:pointer-events-none transition-colors duration-150"
                >
                  <Plus className="w-4 h-4" />
                  <span>
                    {csvImportStatus !== 'idle' &&
                    csvImportStatus !== 'error' &&
                    reviewRows.length > 0
                      ? `Create & Open with ${reviewRows.length} CSV Rows`
                      : 'Create Blank Canvas'}
                  </span>
                </button>
              </div>
            </section>

            {/* Saved Layout Presets Section */}
            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-medium text-[#1B1C1A]">
                  Saved Layout Presets
                </h2>
                <span className="font-mono text-[11px] text-[#5E5F5C]">
                  {savedPresets.length} template
                  {savedPresets.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {savedPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      handleOpenPreset(
                        preset.id,
                        preset.layers.length === 0 ? 'editor' : 'flow'
                      )
                    }
                    className="text-left bg-white border border-[#E3E2DF] hover:border-[#2563EB] rounded-[8px] node-shadow p-3 flex flex-col gap-2 transition-colors duration-150 cursor-pointer"
                  >
                    <PresetMiniaturePreview preset={preset} />
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[12px] font-medium text-[#1B1C1A] truncate">
                        {preset.name}
                      </span>
                      <span className="font-mono text-[11px] text-[#5E5F5C] shrink-0">
                        {preset.canvas.width}×{preset.canvas.height}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
