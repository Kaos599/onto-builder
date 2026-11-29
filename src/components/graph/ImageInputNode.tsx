import React from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Upload } from 'lucide-react';
import { toast } from 'sonner';
import { sharedAssetManager } from '@/engine/assets';
import { ImageFileMetaSchema } from '@/engine/validation';
import {
  useGraphStore,
  type ImageInputNodeData,
  type WorkflowNode,
} from '@/store/graph-store';
import { useBatchStore } from '@/store/batch-store';
import { usePresetStore } from '@/store/preset-store';
import { saveUploadedAssetBlob } from '@/store/persistence';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';

export const ImageInputNode: React.FC<NodeProps<WorkflowNode>> = ({
  id,
  data,
}) => {
  const imgData = data as ImageInputNodeData;
  const updateInputNodeData = useGraphStore((s) => s.updateInputNodeData);
  const syncFromGraphInput = useBatchStore((s) => s.syncFromGraphInput);
  const preset = usePresetStore((s) => s.preset);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const [catalogVersion, setCatalogVersion] = React.useState(0);

  const registered = React.useMemo(
    () => sharedAssetManager.listRegistered(),
    [catalogVersion, imgData.assetKey]
  );
  const thumbUrl = sharedAssetManager.getThumbnailUrl(imgData.assetKey);

  const slotId =
    id === 'in-backdrop'
      ? 'backdrop'
      : id === 'in-product'
      ? 'product'
      : imgData.label.toLowerCase();

  const handleAssetChange = (key: string) => {
    updateInputNodeData(id, { assetKey: key });
    syncFromGraphInput(slotId, key, preset);
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = ImageFileMetaSchema.safeParse({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!check.success) {
      toast.error(check.error.issues[0]?.message ?? 'Invalid image file');
      e.target.value = '';
      return;
    }
    const key = sharedAssetManager.registerFile(file);
    void saveUploadedAssetBlob(key, file);
    setCatalogVersion((v) => v + 1);
    handleAssetChange(key);
    e.target.value = '';
  };

  const isProduct = slotId === 'product';

  return (
    <div className="w-[248px] rounded-[8px] bg-white border border-[#E3E2DF] node-shadow overflow-visible relative">
      <div className="px-3 py-1.5 border-b border-[#E3E2DF] flex items-center justify-between">
        <span className="text-[12px] font-medium text-[#1B1C1A] truncate">
          {imgData.label}
        </span>
        <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" aria-hidden="true" />
      </div>

      <div className="p-2 flex flex-col gap-2">
        <div
          className={`h-24 w-full rounded-[4px] overflow-hidden border border-[#E3E2DF] flex items-center justify-center ${
            isProduct ? 'checkerboard-bg' : 'bg-[#F5F4F0]'
          }`}
        >
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={imgData.label}
              className={
                isProduct
                  ? 'h-20 w-20 object-contain'
                  : 'w-full h-full object-cover'
              }
            />
          ) : (
            <span className="font-mono text-[10px] text-[#7E7570]">—</span>
          )}
        </div>

        <div className="flex items-center gap-1 nodrag min-w-0">
          <Select value={imgData.assetKey} onValueChange={handleAssetChange}>
            <SelectTrigger
              title={imgData.assetKey}
              className="h-6 w-full min-w-0 flex-1 px-2 text-[11px] font-mono bg-[#F5F4F0] border-[#E3E2DF]"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-w-[320px]">
              {registered.map((item) => (
                <SelectItem
                  key={item.key}
                  value={item.key}
                  title={item.key}
                  className="text-xs font-mono"
                >
                  <span className="block truncate max-w-[270px]">{item.key}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleUpload}
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            title="Upload custom image"
            aria-label={`Upload image for ${imgData.label}`}
            className="h-6 w-6 shrink-0"
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="w-3 h-3 text-[#5E5F5C]" />
          </Button>
        </div>
      </div>

      <Handle
        id="out"
        type="source"
        position={Position.Right}
        className="!w-3.5 !h-3.5 !bg-[#2563EB] !border-2 !border-white !ring-1 !ring-[#2563EB]"
      />
    </div>
  );
};
