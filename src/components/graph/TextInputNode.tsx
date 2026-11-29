import React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  useGraphStore,
  type TextInputNodeData,
  type WorkflowNode,
} from '@/store/graph-store';
import { useBatchStore } from '@/store/batch-store';
import { usePresetStore } from '@/store/preset-store';
import { Input } from '@/components/ui/input';

export const TextInputNode: React.FC<NodeProps<WorkflowNode>> = ({
  id,
  data,
}) => {
  const txtData = data as TextInputNodeData;
  const updateInputNodeData = useGraphStore((s) => s.updateInputNodeData);
  const syncFromGraphInput = useBatchStore((s) => s.syncFromGraphInput);
  const preset = usePresetStore((s) => s.preset);

  const slotId =
    id === 'in-title'
      ? 'title'
      : id === 'in-tagline'
      ? 'tagline'
      : txtData.label.toLowerCase();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    updateInputNodeData(id, { value: val });
    syncFromGraphInput(slotId, val, preset);
  };

  return (
    <div className="w-[248px] rounded-[8px] bg-white border border-[#E3E2DF] node-shadow px-3 py-2 flex flex-col gap-1.5 relative">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[12px] font-medium text-[#1B1C1A] truncate">
          {txtData.label}
        </span>
        <span className="w-2 h-2 rounded-full bg-[#D97706] shrink-0" aria-hidden="true" />
      </div>

      <Input
        aria-label={`${txtData.label} text input`}
        value={txtData.value}
        onChange={handleChange}
        className="nodrag h-7 px-2 text-[12px] bg-[#F5F4F0] border-[#E3E2DF] focus-visible:ring-[#D97706]"
      />

      <Handle
        id="out"
        type="source"
        position={Position.Right}
        className="!w-3.5 !h-3.5 !bg-[#D97706] !border-2 !border-white !ring-1 !ring-[#D97706]"
      />
    </div>
  );
};
