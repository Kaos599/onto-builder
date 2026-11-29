import React from 'react';
import {
  Handle,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
} from '@xyflow/react';
import { ArrowRight, Workflow } from 'lucide-react';
import { usePresetStore } from '@/store/preset-store';
import { useEditorStore } from '@/store/editor-store';
import type { WorkflowNode } from '@/store/graph-store';
import { getLayerPlugin } from '@/plugins';

export const ComposerNode: React.FC<NodeProps<WorkflowNode>> = ({ id }) => {
  const preset = usePresetStore((s) => s.preset);
  const setSelectedLayerId = useEditorStore((s) => s.setSelectedLayerId);
  const setStudioMode = useEditorStore((s) => s.setStudioMode);
  const updateNodeInternals = useUpdateNodeInternals();

  const slotKey = preset.slots.map((s) => `${s.id}:${s.kind}`).join('|');
  React.useEffect(() => {
    updateNodeInternals(id);
  }, [id, slotKey, updateNodeInternals]);

  const openLayoutEditor = () => {
    if (preset.layers.length > 0) {
      const titleLayer = preset.layers.find((l) => l.slotId === 'title');
      setSelectedLayerId(
        titleLayer?.id ?? preset.layers[preset.layers.length - 1].id
      );
    }
    setStudioMode('editor');
  };

  const ratio = preset.canvas.width / preset.canvas.height;
  const schematicW = ratio >= 1 ? 156 : Math.max(82, Math.round(156 * ratio));
  const schematicH = ratio >= 1 ? Math.max(82, Math.round(156 / ratio)) : 156;

  return (
    <div className="w-[316px] rounded-[8px] bg-white border border-[#E3E2DF] node-shadow relative">
      <header className="flex items-center justify-between px-3 py-2 border-b border-[#E3E2DF] bg-[#F5F4F0] rounded-t-[8px]">
        <div className="flex items-center gap-1.5">
          <Workflow className="w-3.5 h-3.5 text-[#1B1C1A]" />
          <span className="text-[13px] font-medium text-[#1B1C1A]">
            Composer
          </span>
        </div>
        <span className="font-mono text-[11px] text-[#5E5F5C] tabular-nums">
          {preset.canvas.width}×{preset.canvas.height}
        </span>
      </header>

      <div className="p-4 flex items-center gap-3 relative">
        <div className="flex flex-col justify-center gap-4 py-1">
          {preset.slots.map((slot) => {
            const isImage = slot.kind === 'image';
            return (
              <div key={slot.id} className="relative flex items-center h-4">
                <Handle
                  id={`slot:${slot.id}`}
                  type="target"
                  position={Position.Left}
                  className={
                    isImage
                      ? '!-left-[22px] !w-3.5 !h-3.5 !bg-[#2563EB] !border-2 !border-white !ring-1 !ring-[#2563EB]'
                      : '!-left-[22px] !w-3.5 !h-3.5 !bg-[#D97706] !border-2 !border-white !ring-1 !ring-[#D97706]'
                  }
                />
                <span className="font-mono text-[11px] text-[#5E5F5C] pl-1">
                  {slot.id}
                </span>
              </div>
            );
          })}
        </div>

        <div className="flex-1 flex justify-end">
          <div
            style={{ width: schematicW, height: schematicH }}
            className="rounded-[4px] border border-dashed border-[#7E7570] bg-[#FAF9F5] relative overflow-hidden"
          >
            {preset.layers.map((layer) => {
              if (!layer.visible) return null;
              const leftPct = (layer.transform.x / preset.canvas.width) * 100;
              const topPct = (layer.transform.y / preset.canvas.height) * 100;
              const widthPct = (layer.transform.width / preset.canvas.width) * 100;
              const heightPct =
                (layer.transform.height / preset.canvas.height) * 100;
              const plugin = getLayerPlugin(layer.type);
              const style = plugin?.schematicStyle ?? {
                borderClass: 'border-[#7E7570]',
                bgClass: 'bg-[#F5F4F0]/80',
                textClass: 'text-[#5E5F5C]',
              };

              return (
                <button
                  key={layer.id}
                  type="button"
                  onClick={() => {
                    setSelectedLayerId(layer.id);
                    setStudioMode('editor');
                  }}
                  title={`${layer.name} (${layer.type})`}
                  style={{
                    left: `${Math.max(0, leftPct)}%`,
                    top: `${Math.max(0, topPct)}%`,
                    width: `${Math.min(100, widthPct)}%`,
                    height: `${Math.min(100, heightPct)}%`,
                  }}
                  className={`nodrag absolute border border-dashed rounded-[2px] flex items-center justify-center text-[9px] font-mono leading-none overflow-hidden transition-colors hover:ring-1 hover:ring-[#2563EB] ${style.borderClass} ${style.bgClass} ${style.textClass}`}
                >
                  <span className="truncate px-0.5">{layer.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Handle
          id="out"
          type="source"
          position={Position.Right}
          className="!w-3.5 !h-3.5 !bg-[#1C1917] !border-2 !border-white !ring-1 !ring-[#1C1917]"
        />
      </div>

      <footer className="flex items-center justify-between px-3 py-2 border-t border-[#E3E2DF] bg-[#F5F4F0] rounded-b-[8px]">
        <span className="text-[11px] font-medium text-[#5E5F5C]">
          {preset.name}
        </span>
        <button
          id="composer-edit-btn"
          type="button"
          onClick={openLayoutEditor}
          className="nodrag inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-[4px] bg-white border border-[#E3E2DF] text-[#1B1C1A] hover:border-[#2563EB] transition-colors duration-150"
        >
          <span>Edit Layout</span>
          <ArrowRight className="w-3 h-3" />
        </button>
      </footer>
    </div>
  );
};
