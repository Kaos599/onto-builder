import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import {
  AnchorSchema,
  ImageLayerPropsSchema,
  type AnchorPoint,
  type ImageLayerProps,
  type LayerRecord,
  type RenderDiagnostic,
} from '../engine/schema';
import type { RenderContextData } from '../engine/renderer';
import type { LayerInspectorProps, LayerPlugin } from './registry';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';

function computeAnchorOffset(
  anchor: AnchorPoint,
  containerW: number,
  containerH: number,
  drawnW: number,
  drawnH: number
): { ox: number; oy: number } {
  const dx = containerW - drawnW;
  const dy = containerH - drawnH;

  let ox = dx / 2;
  if (anchor.endsWith('left')) ox = 0;
  else if (anchor.endsWith('right')) ox = dx;

  let oy = dy / 2;
  if (anchor.startsWith('top')) oy = 0;
  else if (anchor.startsWith('bottom')) oy = dy;

  return { ox, oy };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.roundRect(x, y, w, h, radius);
}

const ImageInspector: React.FC<LayerInspectorProps<ImageLayerProps>> = ({
  layer,
  onChange,
  onBeginTransaction,
  onCommitTransaction,
}) => {
  const parsed = ImageLayerPropsSchema.safeParse(layer.props);
  const props = parsed.success ? parsed.data : ImageLayerPropsSchema.parse({});

  return (
    <div className="p-4 flex flex-col gap-3.5">
      <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
        Image Fit &amp; Framing
      </h3>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-1.5">
          <Label className="text-[11px] text-[#5E5F5C]">Fit Mode</Label>
          <Select
            value={props.fit}
            onValueChange={(val: 'contain' | 'cover') =>
              onChange((prev) => ({
                ...prev,
                props: { ...props, fit: val },
              }))
            }
          >
            <SelectTrigger className="h-7 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="contain">Contain (No crop)</SelectItem>
              <SelectItem value="cover">Cover (Fill slot)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-[11px] text-[#5E5F5C]">Anchor</Label>
          <Select
            value={props.anchor}
            onValueChange={(val) =>
              onChange((prev) => ({
                ...prev,
                props: { ...props, anchor: AnchorSchema.parse(val) },
              }))
            }
          >
            <SelectTrigger className="h-7 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="center">Center</SelectItem>
              <SelectItem value="bottom-center">Bottom Center</SelectItem>
              <SelectItem value="top-center">Top Center</SelectItem>
              <SelectItem value="center-left">Center Left</SelectItem>
              <SelectItem value="center-right">Center Right</SelectItem>
              <SelectItem value="top-left">Top Left</SelectItem>
              <SelectItem value="top-right">Top Right</SelectItem>
              <SelectItem value="bottom-left">Bottom Left</SelectItem>
              <SelectItem value="bottom-right">Bottom Right</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center justify-between pt-1">
        <div className="flex flex-col">
          <Label htmlFor="trim-alpha" className="text-xs font-medium text-[#1B1C1A]">
            Trim transparent bounds
          </Label>
          <span className="text-[11px] text-[#5E5F5C]">
            Centers cutout subject, not empty margin
          </span>
        </div>
        <Switch
          id="trim-alpha"
          checked={props.trimTransparentBounds}
          onCheckedChange={(checked) =>
            onChange((prev) => ({
              ...prev,
              props: { ...props, trimTransparentBounds: checked },
            }))
          }
        />
      </div>

      <div className="flex flex-col gap-1.5 pt-1">
        <div className="flex items-center justify-between">
          <Label className="text-[11px] text-[#5E5F5C]">Corner Radius</Label>
          <span className="font-mono text-[11px] tabular-nums text-[#1B1C1A]">
            {Math.round(layer.borderRadius)}px
          </span>
        </div>
        <Slider
          aria-label="Corner Radius"
          value={[layer.borderRadius]}
          min={0}
          max={240}
          step={2}
          onPointerDown={onBeginTransaction}
          onValueChange={([v]) =>
            onChange((prev) => ({
              ...prev,
              borderRadius: v,
            }))
          }
          onValueCommit={onCommitTransaction}
        />
      </div>
    </div>
  );
};

export const imageLayerPlugin: LayerPlugin<ImageLayerProps> = {
  type: 'image',
  label: 'Image Layer',
  slotKind: 'image',
  icon: ImageIcon,
  schematicStyle: {
    borderClass: 'border-[#2563EB]/70',
    bgClass: 'bg-[#EFF6FF]/65',
    textClass: 'text-[#2563EB]',
  },
  propsSchema: ImageLayerPropsSchema,
  createDefaultLayer: (options) => ({
    id: options?.id ?? `layer_${crypto.randomUUID().slice(0, 8)}`,
    type: 'image',
    name: options?.name ?? 'Image Layer',
    slotId: options?.slotId,
    visible: true,
    locked: false,
    transform: { x: 220, y: 320, width: 640, height: 640 },
    opacity: 1,
    blendMode: 'source-over',
    borderRadius: 0,
    props: {
      fit: 'contain',
      anchor: 'center',
      trimTransparentBounds: true,
    },
  }),
  async render(
    ctx,
    layer: LayerRecord<ImageLayerProps>,
    contextData: RenderContextData
  ): Promise<RenderDiagnostic[]> {
    const diagnostics: RenderDiagnostic[] = [];
    const parsed = ImageLayerPropsSchema.safeParse(layer.props);
    if (!parsed.success) {
      diagnostics.push({
        level: 'warning',
        code: 'INVALID_LAYER_PROPS',
        layerId: layer.id,
        message: `Invalid image props on "${layer.name}"; using safe defaults.`,
      });
    }
    const props = parsed.success ? parsed.data : ImageLayerPropsSchema.parse({});

    if (!layer.slotId) {
      return diagnostics;
    }

    const input = contextData.resolvedInputs[layer.slotId];
    if (!input || input.kind !== 'image' || !input.assetKey) {
      return diagnostics;
    }

    const asset = contextData.decodedAssets.get(input.assetKey);
    if (!asset) {
      return diagnostics;
    }

    const src = props.trimTransparentBounds
      ? asset.contentBox
      : { sx: 0, sy: 0, sw: asset.width, sh: asset.height };

    if (src.sw <= 0 || src.sh <= 0) {
      return diagnostics;
    }

    const bx = Math.round(layer.transform.x);
    const by = Math.round(layer.transform.y);
    const bw = Math.max(1, Math.round(layer.transform.width));
    const bh = Math.max(1, Math.round(layer.transform.height));

    const scale =
      props.fit === 'cover'
        ? Math.max(bw / src.sw, bh / src.sh)
        : Math.min(bw / src.sw, bh / src.sh);

    const drawnW = src.sw * scale;
    const drawnH = src.sh * scale;
    const { ox, oy } = computeAnchorOffset(props.anchor, bw, bh, drawnW, drawnH);

    let dx = Math.round(bx + ox);
    let dy = Math.round(by + oy);
    let dw = Math.max(1, Math.round(drawnW));
    let dh = Math.max(1, Math.round(drawnH));

    // Contract: contain mode never spills outside container box due to integer rounding
    if (props.fit === 'contain') {
      dw = Math.min(bw, dw);
      dh = Math.min(bh, dh);
      dx = Math.max(bx, Math.min(bx + bw - dw, dx));
      dy = Math.max(by, Math.min(by + bh - dh, dy));
    }

    ctx.save();
    drawRoundedRectPath(ctx, bx, by, bw, bh, layer.borderRadius);
    ctx.clip();

    ctx.drawImage(
      asset.bitmap,
      src.sx,
      src.sy,
      src.sw,
      src.sh,
      dx,
      dy,
      dw,
      dh
    );
    ctx.restore();

    return diagnostics;
  },
  InspectorComponent: ImageInspector,
};
