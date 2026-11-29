import React from 'react';
import {
  BlendModeSchema,
  clampNumber,
  type BlendMode,
  type LayerTransform,
} from '@/engine/schema';
import { getLayerPlugin } from '@/plugins';
import {
  beginPresetTransaction,
  commitPresetTransaction,
  rollbackPresetTransaction,
  usePresetStore,
} from '@/store/preset-store';
import { useEditorStore } from '@/store/editor-store';
import { useBatchStore } from '@/store/batch-store';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: 'source-over', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'difference', label: 'Difference' },
];

interface DraftIntFieldProps {
  ariaLabel: string;
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
  className?: string;
}

const DraftIntField: React.FC<DraftIntFieldProps> = ({
  ariaLabel,
  value,
  min,
  max,
  onCommit,
  className,
}) => {
  const [draft, setDraft] = React.useState(String(Math.round(value)));

  React.useEffect(() => {
    setDraft(String(Math.round(value)));
  }, [value]);

  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() === '' || Number.isNaN(parsed)) {
      setDraft(String(Math.round(value)));
      return;
    }
    const clamped = Math.round(clampNumber(parsed, min, max));
    setDraft(String(clamped));
    if (clamped !== Math.round(value)) {
      onCommit(clamped);
    }
  };

  return (
    <input
      aria-label={ariaLabel}
      type="text"
      inputMode="numeric"
      value={draft}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        const parsed = Number(next);
        if (next.trim() !== '' && next !== '-' && !Number.isNaN(parsed)) {
          if (parsed >= min && parsed <= max) {
            onCommit(Math.round(parsed));
          }
        }
      }}
      onBlur={() => commit(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit(draft);
      }}
      className={
        className ??
        'w-full bg-transparent text-right font-mono text-xs tabular-nums focus:outline-none'
      }
    />
  );
};

export const InspectorPanel: React.FC = () => {
  const preset = usePresetStore((s) => s.preset);
  const updateLayer = usePresetStore((s) => s.updateLayer);
  const updateCanvas = usePresetStore((s) => s.updateCanvas);

  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const inspectorTab = useEditorStore((s) => s.inspectorTab);
  const setInspectorTab = useEditorStore((s) => s.setInspectorTab);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const toggleSnapEnabled = useEditorStore((s) => s.toggleSnapEnabled);

  const reviewRows = useBatchStore((s) => s.reviewRows);
  const selectedRowIndex = useBatchStore((s) => s.selectedRowIndex);
  const activeRow = reviewRows[selectedRowIndex];

  const selectedLayer = preset.layers.find((l) => l.id === selectedLayerId);
  const plugin = selectedLayer ? getLayerPlugin(selectedLayer.type) : undefined;
  const PluginInspector = plugin?.InspectorComponent;

  // Ensure any paused slider transaction always resumes cleanly on blur/unmount
  React.useEffect(() => {
    const safetyCommit = () => commitPresetTransaction();
    window.addEventListener('blur', safetyCommit);
    return () => {
      window.removeEventListener('blur', safetyCommit);
      commitPresetTransaction();
    };
  }, []);

  const updateTransformField = (key: keyof LayerTransform, nextVal: number) => {
    if (!selectedLayer) return;
    updateLayer(selectedLayer.id, (prev) => ({
      ...prev,
      transform: { ...prev.transform, [key]: nextVal },
    }));
  };

  const compatibleSlots = plugin?.slotKind
    ? preset.slots.filter((s) => s.kind === plugin.slotKind)
    : [];

  return (
    <aside className="w-[330px] shrink-0 bg-white border-l border-[#E3E2DF] flex flex-col">
      <Tabs
        value={inspectorTab}
        onValueChange={(v) =>
          setInspectorTab(v as 'properties' | 'canvas')
        }
        className="flex-1 flex flex-col min-h-0"
      >
        <div className="p-3 border-b border-[#E3E2DF]">
          <TabsList className="grid grid-cols-2 w-full h-8 bg-[#EFEEEA]">
            <TabsTrigger value="properties" className="text-xs">
              Properties
            </TabsTrigger>
            <TabsTrigger value="canvas" className="text-xs">
              Canvas
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="properties" className="flex-1 m-0 min-h-0">
          <ScrollArea className="h-full">
            {!selectedLayer || !plugin ? (
              <div className="p-6 text-center text-xs text-[#5E5F5C]">
                Select a layer in the sidebar or on the canvas to inspect its
                properties.
              </div>
            ) : (
              <div className="divide-y divide-[#E3E2DF] w-full min-w-0 overflow-hidden">
                {plugin.slotKind !== null && (
                  <div className="p-4 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
                          Connected Input
                        </h3>
                        <span className="font-mono text-[11px] px-1.5 py-0.5 rounded-[4px] bg-[#EFEEEA] text-[#1B1C1A]">
                          {selectedLayer.name}
                        </span>
                      </div>
                      {selectedLayer.slotId && (
                        <span
                          className={
                            plugin.slotKind === 'image'
                              ? 'w-2 h-2 rounded-full bg-[#2563EB]'
                              : 'w-2 h-2 rounded-full bg-[#D97706]'
                          }
                        />
                      )}
                    </div>
                    <Select
                      value={selectedLayer.slotId ?? '__static__'}
                      onValueChange={(val) =>
                        updateLayer(selectedLayer.id, (prev) => ({
                          ...prev,
                          slotId: val === '__static__' ? undefined : val,
                        }))
                      }
                    >
                      <SelectTrigger className="h-7 font-mono text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {compatibleSlots.map((slot) => (
                          <SelectItem
                            key={slot.id}
                            value={slot.id}
                            className="font-mono text-xs"
                          >
                            {slot.id}
                          </SelectItem>
                        ))}
                        <SelectItem value="__static__" className="text-xs">
                          none (static)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[4px] bg-[#F5F4F0] border border-[#E3E2DF] min-w-0">
                      <span className="font-mono text-[11px] text-[#5E5F5C] shrink-0">
                        Row {selectedRowIndex + 1}
                      </span>
                      <span
                        title={
                          selectedLayer.slotId
                            ? activeRow?.values[selectedLayer.slotId] || '—'
                            : 'Static layer'
                        }
                        className="text-[12px] text-[#1B1C1A] truncate min-w-0 flex-1 text-right"
                      >
                        {selectedLayer.slotId
                          ? activeRow?.values[selectedLayer.slotId] || '—'
                          : 'Static layer'}
                      </span>
                    </div>
                  </div>
                )}

                <div className="p-4 flex flex-col gap-2.5">
                  <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
                    Transform
                  </h3>
                  <div className="grid grid-cols-2 gap-2">
                    {(['x', 'y', 'width', 'height'] as const).map((field) => (
                      <label
                        key={field}
                        className="flex items-center h-7 px-2 gap-2 rounded-sm border border-input bg-white focus-within:ring-1 focus-within:ring-[#2563EB]"
                      >
                        <span className="font-mono text-[11px] text-[#7E7570] uppercase">
                          {field === 'width' ? 'W' : field === 'height' ? 'H' : field}
                        </span>
                        <DraftIntField
                          ariaLabel={`Transform ${field}`}
                          value={selectedLayer.transform[field]}
                          min={field === 'width' || field === 'height' ? 8 : -4096}
                          max={4096}
                          onCommit={(nextVal) => updateTransformField(field, nextVal)}
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {PluginInspector && (
                  <PluginInspector
                    layer={selectedLayer}
                    slots={preset.slots}
                    onChange={(updater) => updateLayer(selectedLayer.id, updater)}
                    onBeginTransaction={beginPresetTransaction}
                    onCommitTransaction={commitPresetTransaction}
                    onCancelTransaction={rollbackPresetTransaction}
                  />
                )}

                <div className="p-4 flex flex-col gap-3">
                  <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
                    Appearance
                  </h3>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <Label className="text-[11px] text-[#5E5F5C]">Opacity</Label>
                      <span className="font-mono text-[11px] tabular-nums text-[#1B1C1A]">
                        {Math.round(selectedLayer.opacity * 100)}%
                      </span>
                    </div>
                    <Slider
                      aria-label="Layer opacity"
                      value={[Math.round(selectedLayer.opacity * 100)]}
                      min={0}
                      max={100}
                      step={1}
                      onPointerDown={beginPresetTransaction}
                      onValueChange={([val]) =>
                        updateLayer(selectedLayer.id, (prev) => ({
                          ...prev,
                          opacity: val / 100,
                        }))
                      }
                      onValueCommit={commitPresetTransaction}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label className="text-[11px] text-[#5E5F5C]">Blend Mode</Label>
                    <Select
                      value={selectedLayer.blendMode}
                      onValueChange={(val) =>
                        updateLayer(selectedLayer.id, (prev) => ({
                          ...prev,
                          blendMode: BlendModeSchema.parse(val),
                        }))
                      }
                    >
                      <SelectTrigger aria-label="Blend Mode" className="h-7 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {BLEND_MODES.map((m) => (
                          <SelectItem key={m.value} value={m.value} className="text-xs">
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </ScrollArea>
        </TabsContent>

        <TabsContent value="canvas" className="flex-1 m-0 min-h-0">
          <ScrollArea className="h-full">
            <div className="p-4 flex flex-col gap-4 divide-y divide-[#E3E2DF]">
              <div className="flex flex-col gap-3">
                <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
                  Artboard Dimensions
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-[#5E5F5C]">Width (px)</Label>
                    <DraftIntField
                      ariaLabel="Canvas width"
                      value={preset.canvas.width}
                      min={64}
                      max={4096}
                      onCommit={(n) => updateCanvas({ width: n })}
                      className="h-7 px-2 rounded-sm border border-input bg-white font-mono text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <Label className="text-[11px] text-[#5E5F5C]">Height (px)</Label>
                    <DraftIntField
                      ariaLabel="Canvas height"
                      value={preset.canvas.height}
                      min={64}
                      max={4096}
                      onCommit={(n) => updateCanvas({ height: n })}
                      className="h-7 px-2 rounded-sm border border-input bg-white font-mono text-xs tabular-nums focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 flex flex-col gap-3">
                <h3 className="text-[11px] font-medium text-[#5E5F5C] uppercase tracking-wider">
                  Background &amp; Guides
                </h3>
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Transparent Background</Label>
                  <Switch
                    checked={preset.canvas.background.type === 'transparent'}
                    onCheckedChange={(checked) =>
                      updateCanvas({
                        background: checked
                          ? { type: 'transparent' }
                          : { type: 'solid', color: '#EAE2D6' },
                      })
                    }
                  />
                </div>
                {preset.canvas.background.type === 'solid' && (
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={preset.canvas.background.color}
                      onChange={(e) =>
                        updateCanvas({
                          background: { type: 'solid', color: e.target.value },
                        })
                      }
                      className="w-7 h-7 rounded-sm border border-input p-0 bg-transparent cursor-pointer"
                    />
                    <Input
                      value={preset.canvas.background.color}
                      onChange={(e) => {
                        if (e.target.value.trim()) {
                          updateCanvas({
                            background: { type: 'solid', color: e.target.value },
                          });
                        }
                      }}
                      className="h-7 font-mono text-xs"
                    />
                  </div>
                )}

                <div className="flex items-center justify-between pt-2">
                  <Label className="text-xs">Smart Center/Edge Snapping</Label>
                  <Switch checked={snapEnabled} onCheckedChange={toggleSnapEnabled} />
                </div>
              </div>
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </aside>
  );
};
