import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  LayoutGrid,
  Redo2,
  Undo2,
  Workflow,
} from 'lucide-react';
import { useStore } from 'zustand';
import { usePresetStore } from '@/store/preset-store';
import { useEditorStore } from '@/store/editor-store';
import { useBatchStore } from '@/store/batch-store';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TopBarProps {
  onExportPng: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onExportPng }) => {
  const preset = usePresetStore((s) => s.preset);
  const savedPresets = usePresetStore((s) => s.savedPresets);
  const applyPreset = usePresetStore((s) => s.applyPreset);

  const pastLen = useStore(usePresetStore.temporal, (s) => s.pastStates.length);
  const futureLen = useStore(usePresetStore.temporal, (s) => s.futureStates.length);

  const studioMode = useEditorStore((s) => s.studioMode);
  const setStudioMode = useEditorStore((s) => s.setStudioMode);
  const setHomeView = useEditorStore((s) => s.setHomeView);
  const isAutoSaving = useEditorStore((s) => s.isAutoSaving);

  const reviewRows = useBatchStore((s) => s.reviewRows);
  const selectedRowIndex = useBatchStore((s) => s.selectedRowIndex);
  const stepRow = useBatchStore((s) => s.stepRow);

  const totalRows = reviewRows.length;
  const currentRowNum = totalRows > 0 ? selectedRowIndex + 1 : 0;

  return (
    <header className="h-12 shrink-0 bg-white border-b border-[#E3E2DF] px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3 z-30">
      {/* Left Group: Logo (Home) + Preset Selector + Undo/Redo */}
      <div className="flex items-center gap-3 justify-self-start min-w-0">
        <button
          id="studio-home-btn"
          type="button"
          title="Back to Compositions Home"
          onClick={() => {
            setHomeView('compositions');
            setStudioMode('home');
          }}
          className="flex items-center gap-2 pr-3 border-r border-[#E3E2DF] shrink-0 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <div className="w-6 h-6 rounded-[4px] bg-[#1C1917] text-white flex items-center justify-center shrink-0">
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

        <Select value={preset.id} onValueChange={applyPreset}>
          <SelectTrigger
            aria-label="Composition preset"
            className="h-7 w-[196px] text-[12px] font-medium bg-[#F5F4F0] border-[#E3E2DF] shrink-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {savedPresets.map((p) => (
              <SelectItem key={p.id} value={p.id} className="text-xs">
                {p.name} {p.canvas.width}×{p.canvas.height}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-1 pl-1 border-l border-[#E3E2DF] shrink-0">
          <button
            type="button"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={pastLen === 0}
            onClick={() => usePresetStore.temporal.getState().undo()}
            className="inline-flex items-center justify-center w-7 h-7 rounded-[6px] text-[#5E5F5C] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={futureLen === 0}
            onClick={() => usePresetStore.temporal.getState().redo()}
            className="inline-flex items-center justify-center w-7 h-7 rounded-[6px] text-[#5E5F5C] hover:bg-[#EFEEEA] hover:text-[#1B1C1A] disabled:opacity-40 disabled:pointer-events-none transition-colors duration-150"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <span
          id="autosave-status"
          className="font-mono text-[11px] text-[#5E5F5C] whitespace-nowrap"
        >
          {isAutoSaving ? 'Saving…' : 'Saved'}
        </span>
      </div>

      {/* Center: Figma-Style Mode Switch (Composer Flow <-> Layout Editor) */}
      <div className="justify-self-center">
        <div
          role="tablist"
          aria-label="Studio Mode"
          className="inline-flex items-center p-0.5 rounded-[8px] bg-[#EFEEEA] border border-[#E3E2DF]"
        >
          <button
            role="tab"
            id="mode-tab-flow"
            type="button"
            aria-selected={studioMode === 'flow'}
            onClick={() => setStudioMode('flow')}
            className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-[6px] text-[12px] font-medium transition-colors duration-150 whitespace-nowrap ${
              studioMode === 'flow'
                ? 'bg-white text-[#1B1C1A] studio-shadow'
                : 'text-[#5E5F5C] hover:text-[#1B1C1A]'
            }`}
          >
            <Workflow
              className={`w-3.5 h-3.5 ${
                studioMode === 'flow' ? 'text-[#2563EB]' : ''
              }`}
            />
            <span>Composer Flow</span>
          </button>
          <button
            role="tab"
            id="mode-tab-editor"
            type="button"
            aria-selected={studioMode === 'editor'}
            onClick={() => setStudioMode('editor')}
            className={`inline-flex items-center gap-1.5 h-7 px-3 rounded-[6px] text-[12px] font-medium transition-colors duration-150 whitespace-nowrap ${
              studioMode === 'editor'
                ? 'bg-white text-[#1B1C1A] studio-shadow'
                : 'text-[#5E5F5C] hover:text-[#1B1C1A]'
            }`}
          >
            <Layers
              className={`w-3.5 h-3.5 ${
                studioMode === 'editor' ? 'text-[#2563EB]' : ''
              }`}
            />
            <span>Layout Editor</span>
          </button>
        </div>
      </div>

      {/* Right Group: Global Batch Row Stepper + Review (N) + Export PNG */}
      <div className="flex items-center gap-2 justify-self-end shrink-0">
        <div
          className="inline-flex items-center gap-1.5 h-7 pl-2 pr-0.5 rounded-[6px] bg-[#F5F4F0] border border-[#E3E2DF]"
          role="group"
          aria-label="Global batch row shifter"
        >
          <span className="text-[11px] font-medium text-[#5E5F5C] whitespace-nowrap">
            Row
          </span>
          <button
            id="batch-prev-btn"
            type="button"
            aria-label="Previous batch row"
            onClick={() => stepRow(-1, preset.slots)}
            disabled={totalRows === 0}
            className="w-6 h-6 inline-flex items-center justify-center rounded-[4px] hover:bg-white text-[#5E5F5C] hover:text-[#1B1C1A] disabled:opacity-40 transition-colors duration-150"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <span
            id="batch-row-counter"
            className="font-mono text-[11px] font-medium text-[#1B1C1A] px-0.5 tabular-nums whitespace-nowrap"
          >
            {currentRowNum} / {totalRows}
          </span>
          <button
            id="batch-next-btn"
            type="button"
            aria-label="Next batch row"
            onClick={() => stepRow(1, preset.slots)}
            disabled={totalRows === 0}
            className="w-6 h-6 inline-flex items-center justify-center rounded-[4px] hover:bg-white text-[#5E5F5C] hover:text-[#1B1C1A] disabled:opacity-40 transition-colors duration-150"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          id="header-batch-btn"
          type="button"
          onClick={() => setStudioMode('review')}
          className="inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[6px] bg-white text-[#1B1C1A] border border-[#E3E2DF] text-[12px] font-medium hover:bg-[#F5F4F0] transition-colors duration-150 whitespace-nowrap"
        >
          <LayoutGrid className="w-3.5 h-3.5 text-[#5E5F5C]" />
          <span>Review ({totalRows})</span>
        </button>

        <button
          type="button"
          onClick={onExportPng}
          className="inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-[6px] bg-[#1C1917] text-white border border-[#1C1917] text-[12px] font-medium hover:bg-[#292524] transition-colors duration-150 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export PNG</span>
        </button>
      </div>
    </header>
  );
};
