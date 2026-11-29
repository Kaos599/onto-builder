import React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Maximize2 } from 'lucide-react';
import { usePresetStore } from '@/store/preset-store';
import { useEditorStore } from '@/store/editor-store';
import type { WorkflowNode } from '@/store/graph-store';

function formatRatio(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  return `${w / d}:${h / d}`;
}

export const OutputNode: React.FC<NodeProps<WorkflowNode>> = () => {
  const preset = usePresetStore((s) => s.preset);
  const previewUrl = useEditorStore((s) => s.outputPreviewDataUrl);
  const setStudioMode = useEditorStore((s) => s.setStudioMode);

  return (
    <div className="w-[264px] rounded-[8px] bg-white border border-[#E3E2DF] node-shadow relative">
      <Handle
        id="in"
        type="target"
        position={Position.Left}
        className="!w-3.5 !h-3.5 !bg-[#1C1917] !border-2 !border-white !ring-1 !ring-[#1C1917]"
      />

      <header className="flex items-center justify-between px-3 py-2 border-b border-[#E3E2DF] bg-[#F5F4F0] rounded-t-[8px]">
        <span className="text-[13px] font-medium text-[#1B1C1A]">Output</span>
        <button
          id="output-expand-btn"
          type="button"
          onClick={() => setStudioMode('review')}
          title="Open full batch review"
          className="nodrag inline-flex items-center gap-1 text-[11px] font-medium text-[#5E5F5C] hover:text-[#1B1C1A] transition-colors duration-150"
        >
          <span>Review All</span>
          <Maximize2 className="w-3 h-3" />
        </button>
      </header>

      <div className="p-3">
        <button
          id="output-preview-trigger"
          type="button"
          onClick={() => setStudioMode('review')}
          title="Click to open Batch Output Review"
          className="nodrag w-full aspect-square rounded-[4px] checkerboard-bg border border-[#E3E2DF] overflow-hidden flex items-center justify-center cursor-pointer hover:border-[#2563EB] transition-colors duration-150"
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Composed node output"
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="font-mono text-[11px] text-[#7E7570]">
              Rendering…
            </span>
          )}
        </button>
      </div>

      <footer className="flex items-center justify-between px-3 py-2 border-t border-[#E3E2DF] bg-[#F5F4F0] rounded-b-[8px]">
        <span className="font-mono text-[11px] text-[#5E5F5C]">
          PNG · {formatRatio(preset.canvas.width, preset.canvas.height)}
        </span>
        <span className="font-mono text-[11px] text-[#5E5F5C] tabular-nums">
          {preset.canvas.width}×{preset.canvas.height}
        </span>
      </footer>
    </div>
  );
};
