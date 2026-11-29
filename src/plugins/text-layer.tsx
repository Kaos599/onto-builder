import React from 'react';
import { AlignCenter, AlignLeft, AlignRight, Type, Upload } from 'lucide-react';
import {
  clampNumber,
  TextLayerPropsSchema,
  type LayerRecord,
  type RenderDiagnostic,
  type TextLayerProps,
} from '../engine/schema';
import type { RenderContextData } from '../engine/renderer';
import type { LayerInspectorProps, LayerPlugin } from './registry';
import { sharedFontRegistry } from '../engine/fonts';
import { drawSolvedText, solveTextLayout } from '../engine/text-layout';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Slider } from '@/components/ui/slider';
import { toast } from 'sonner';

function isValidCssColor(val: string): boolean {
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    return CSS.supports('color', trimmed);
  }
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed);
}

interface DraftNumberInputProps {
  id: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onCommit: (next: number) => void;
}

const DraftNumberInput: React.FC<DraftNumberInputProps> = ({
  id,
  value,
  min,
  max,
  step = 1,
  disabled,
  onCommit,
}) => {
  const [draft, setDraft] = React.useState(String(value));

  React.useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitValue = (raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() === '' || Number.isNaN(parsed)) {
      setDraft(String(value));
      return;
    }
    const clamped = clampNumber(parsed, min, max);
    setDraft(String(clamped));
    if (clamped !== value) {
      onCommit(clamped);
    }
  };

  return (
    <Input
      id={id}
      type="text"
      inputMode="decimal"
      disabled={disabled}
      value={draft}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        const parsed = Number(next);
        if (next.trim() !== '' && next !== '-' && !Number.isNaN(parsed)) {
          if (parsed >= min && parsed <= max) {
            onCommit(parsed);
          }
        }
      }}
      onBlur={() => commitValue(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commitValue(draft);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          const next = clampNumber(Number((value + step).toFixed(2)), min, max);
          onCommit(next);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          const next = clampNumber(Number((value - step).toFixed(2)), min, max);
          onCommit(next);
        }
      }}
      className="h-7 font-mono text-xs tabular-nums"
    />
  );
};

const TextInspector: React.FC<LayerInspectorProps<TextLayerProps>> = ({
  layer,
  onChange,
  onBeginTransaction,
  onCommitTransaction,
}) => {
  const parsed = TextLayerPropsSchema.safeParse(layer.props);
  const props = parsed.success ? parsed.data : TextLayerPropsSchema.parse({});
  const availableFonts = sharedFontRegistry.getAvailableFonts();
  const activeFont = availableFonts.find((f) => f.family === props.fontFamily);
  const weightChoices = activeFont?.weights ?? [400, 500, 600, 700];
  const fontUploadRef = React.useRef<HTMLInputElement>(null);

  const [colorDraft, setColorDraft] = React.useState(props.color);
  React.useEffect(() => {
    setColorDraft(props.color);
  }, [props.color]);

  const handleFontUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const baseName = file.name.replace(/\.(ttf|otf|woff2?)$/i, '').replace(/[-_]+/g, ' ');
    try {
      const registered = await sharedFontRegistry.registerFontFile(baseName, 400, file);
      onChange((prev) => ({
        ...prev,
        props: {
          ...props,
          fontFamily: registered.family,
          fontWeight: registered.weight,
        },
      }));
      toast.success(`Loaded font "${registered.family}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load font');
    }
    e.target.value = '';
  };

  return (
    <div className="divide-y divide-border">
      {!layer.slotId && (
        <div className="p-4 flex flex-col gap-1.5">
          <Label htmlFor="static-text-copy" className="text-[11px] text-[#5E5F5C]">
            Static Text Copy (unbound layer)
          </Label>
          <Input
            id="static-text-copy"
            value={props.staticText}
            placeholder={layer.name}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                props: { ...props, staticText: e.target.value },
              }))
            }
            className="h-7 text-xs"
          />
        </div>
      )}

      <div className="p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
            Typography
          </h3>
          <input
            ref={fontUploadRef}
            type="file"
            accept=".ttf,.otf,.woff,.woff2"
            className="hidden"
            onChange={handleFontUpload}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px] text-[#5E5F5C]"
            onClick={() => fontUploadRef.current?.click()}
          >
            <Upload className="w-3 h-3 mr-1" />
            Upload Font
          </Button>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-[11px] text-[#5E5F5C]">Font Family</Label>
          <Select
            value={props.fontFamily}
            onValueChange={(val) => {
              const resolved = sharedFontRegistry.resolveClosestWeight(val, props.fontWeight);
              onChange((prev) => ({
                ...prev,
                props: {
                  ...props,
                  fontFamily: val,
                  fontWeight: resolved.weight,
                },
              }));
            }}
          >
            <SelectTrigger aria-label="Font Family" className="h-7 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {availableFonts.map((font) => (
                <SelectItem key={font.family} value={font.family}>
                  {font.family}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="text-size" className="text-[11px] text-[#5E5F5C]">
              Size (px)
            </Label>
            <DraftNumberInput
              id="text-size"
              value={props.fontSize}
              min={6}
              max={400}
              step={2}
              onCommit={(n) =>
                onChange((prev) => ({
                  ...prev,
                  props: { ...props, fontSize: n },
                }))
              }
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-[11px] text-[#5E5F5C]">Weight</Label>
            <Select
              value={String(props.fontWeight)}
              onValueChange={(val) =>
                onChange((prev) => ({
                  ...prev,
                  props: { ...props, fontWeight: Number(val) },
                }))
              }
            >
              <SelectTrigger className="h-7 font-mono text-xs tabular-nums">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {weightChoices.map((w) => (
                  <SelectItem key={w} value={String(w)}>
                    {w}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="text-color" className="text-[11px] text-[#5E5F5C]">
              Color
            </Label>
            <div className="flex items-center gap-1.5 h-7 px-2 rounded-sm border border-input bg-background">
              <input
                aria-label="Text color picker"
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(props.color) ? props.color : '#231F20'}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    props: { ...props, color: e.target.value },
                  }))
                }
                className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer shrink-0"
              />
              <Input
                id="text-color"
                value={colorDraft}
                onChange={(e) => {
                  const next = e.target.value;
                  setColorDraft(next);
                  if (isValidCssColor(next)) {
                    onChange((prev) => ({
                      ...prev,
                      props: { ...props, color: next.trim() },
                    }));
                  }
                }}
                onBlur={() => {
                  if (!isValidCssColor(colorDraft)) {
                    setColorDraft(props.color);
                  }
                }}
                className="h-5 border-0 p-0 shadow-none font-mono text-xs focus-visible:ring-0"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-[11px] text-[#5E5F5C]">Alignment</Label>
            <ToggleGroup
              type="single"
              value={props.align}
              onValueChange={(val: 'left' | 'center' | 'right') => {
                if (val) {
                  onChange((prev) => ({
                    ...prev,
                    props: { ...props, align: val },
                  }));
                }
              }}
              className="grid grid-cols-3 h-7 p-0.5 bg-muted rounded-sm border border-border w-full"
            >
              <ToggleGroupItem value="left" aria-label="Align Left" className="h-full px-0">
                <AlignLeft className="w-3.5 h-3.5" />
              </ToggleGroupItem>
              <ToggleGroupItem value="center" aria-label="Align Center" className="h-full px-0">
                <AlignCenter className="w-3.5 h-3.5" />
              </ToggleGroupItem>
              <ToggleGroupItem value="right" aria-label="Align Right" className="h-full px-0">
                <AlignRight className="w-3.5 h-3.5" />
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="text-lh" className="text-[11px] text-[#5E5F5C]">
              Line Height
            </Label>
            <DraftNumberInput
              id="text-lh"
              value={props.lineHeight}
              min={0.6}
              max={3.5}
              step={0.05}
              onCommit={(n) =>
                onChange((prev) => ({
                  ...prev,
                  props: { ...props, lineHeight: n },
                }))
              }
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="text-ls" className="text-[11px] text-[#5E5F5C]">
              Letter Spacing (px)
            </Label>
            <DraftNumberInput
              id="text-ls"
              value={props.letterSpacing}
              min={-10}
              max={40}
              step={0.5}
              onCommit={(n) =>
                onChange((prev) => ({
                  ...prev,
                  props: { ...props, letterSpacing: n },
                }))
              }
            />
          </div>
        </div>
      </div>

      <div className="p-4 flex flex-col gap-3">
        <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
          Fit / Overflow Policy
        </h3>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1.5">
            <Label className="text-[11px] text-[#5E5F5C]">Policy</Label>
            <Select
              value={props.overflow}
              onValueChange={(val: 'shrink-to-fit' | 'wrap-clamp' | 'clip') =>
                onChange((prev) => ({
                  ...prev,
                  props: { ...props, overflow: val },
                }))
              }
            >
              <SelectTrigger className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="shrink-to-fit">Shrink to fit</SelectItem>
                <SelectItem value="wrap-clamp">Wrap &amp; ellipsis</SelectItem>
                <SelectItem value="clip">Hard clip</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="min-font-size" className="text-[11px] text-[#5E5F5C]">
              Min Size (px)
            </Label>
            <DraftNumberInput
              id="min-font-size"
              value={props.minFontSize}
              min={6}
              max={200}
              step={2}
              disabled={props.overflow !== 'shrink-to-fit'}
              onCommit={(n) =>
                onChange((prev) => ({
                  ...prev,
                  props: { ...props, minFontSize: n },
                }))
              }
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5 pt-1">
          <div className="flex items-center justify-between">
            <Label className="text-[11px] text-[#5E5F5C]">Clip Radius</Label>
            <span className="font-mono text-[11px] tabular-nums text-[#1B1C1A]">
              {Math.round(layer.borderRadius)}px
            </span>
          </div>
          <Slider
            aria-label="Text Clip Radius"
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
    </div>
  );
};

export const textLayerPlugin: LayerPlugin<TextLayerProps> = {
  type: 'text',
  label: 'Text Layer',
  slotKind: 'text',
  icon: Type,
  schematicStyle: {
    borderClass: 'border-[#D97706]',
    bgClass: 'bg-[#FFFBEB]/85',
    textClass: 'text-[#904D00]',
  },
  propsSchema: TextLayerPropsSchema,
  createDefaultLayer: (options) => ({
    id: options?.id ?? `layer_${crypto.randomUUID().slice(0, 8)}`,
    type: 'text',
    name: options?.name ?? 'Text Layer',
    slotId: options?.slotId,
    visible: true,
    locked: false,
    transform: { x: 100, y: 90, width: 880, height: 140 },
    opacity: 1,
    blendMode: 'source-over',
    borderRadius: 0,
    props: {
      fontFamily: 'Instrument Serif',
      fontSize: 84,
      fontWeight: 400,
      color: '#231F20',
      align: 'center',
      lineHeight: 1.05,
      letterSpacing: -1,
      overflow: 'shrink-to-fit',
      minFontSize: 24,
      staticText: '',
    },
  }),
  async render(
    ctx,
    layer: LayerRecord<TextLayerProps>,
    contextData: RenderContextData
  ): Promise<RenderDiagnostic[]> {
    const diagnostics: RenderDiagnostic[] = [];
    const parsed = TextLayerPropsSchema.safeParse(layer.props);
    if (!parsed.success) {
      diagnostics.push({
        level: 'warning',
        code: 'INVALID_LAYER_PROPS',
        layerId: layer.id,
        message: `Invalid text props on "${layer.name}"; using safe defaults.`,
      });
    }
    const props = parsed.success ? parsed.data : TextLayerPropsSchema.parse({});

    const input = layer.slotId ? contextData.resolvedInputs[layer.slotId] : undefined;
    const textValue =
      input && input.kind === 'text'
        ? input.value
        : layer.slotId
        ? ''
        : props.staticText || layer.name;

    const fontRes = await contextData.fontRegistry.ensureLoaded(
      props.fontFamily,
      props.fontWeight,
      layer.id,
      textValue
    );

    if (contextData.signal?.aborted) {
      throw new DOMException('Render aborted', 'AbortError');
    }

    if (!textValue) {
      return [...diagnostics, ...fontRes.diagnostics];
    }

    const solved = solveTextLayout(
      ctx,
      textValue,
      layer.transform.width,
      layer.transform.height,
      props,
      fontRes.family,
      fontRes.weight,
      layer.id
    );

    drawSolvedText(
      ctx,
      solved,
      layer.transform.x,
      layer.transform.y,
      layer.transform.width,
      layer.transform.height,
      props.align,
      props.color,
      props.letterSpacing,
      layer.borderRadius
    );

    return [...diagnostics, ...fontRes.diagnostics, ...solved.diagnostics];
  },
  InspectorComponent: TextInspector,
};
