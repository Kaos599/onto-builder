import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Layers,
  Lock,
  LockOpen,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { usePresetStore } from '@/store/preset-store';
import { useEditorStore } from '@/store/editor-store';
import { getLayerPlugin, listLayerPlugins } from '@/plugins';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';

export const LayerSidebar: React.FC = () => {
  const preset = usePresetStore((s) => s.preset);
  const addLayer = usePresetStore((s) => s.addLayer);
  const addSlot = usePresetStore((s) => s.addSlot);
  const updateLayer = usePresetStore((s) => s.updateLayer);
  const moveLayerDirection = usePresetStore((s) => s.moveLayerDirection);
  const deleteLayer = usePresetStore((s) => s.deleteLayer);

  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const setSelectedLayerId = useEditorStore((s) => s.setSelectedLayerId);

  const [slotDialogOpen, setSlotDialogOpen] = React.useState(false);
  const [slotLabel, setSlotLabel] = React.useState('');
  const [slotKind, setSlotKind] = React.useState<'image' | 'text'>('text');

  const displayLayers = [...preset.layers].reverse();
  const plugins = listLayerPlugins();

  const handleAddLayer = (type: string) => {
    const plugin = plugins.find((p) => p.type === type);
    const matchingSlot = plugin?.slotKind
      ? preset.slots.find((s) => s.kind === plugin.slotKind)
      : undefined;
    const created = addLayer(type, matchingSlot?.id);
    setSelectedLayerId(created.id);
    toast.success(`Added ${created.name}`);
  };

  const handleCreateSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = slotLabel.trim();
    if (!cleanLabel) return;
    const id = cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!id) return;
    addSlot({ id, label: cleanLabel, kind: slotKind, required: false });
    toast.success(`Added ${slotKind.toUpperCase()} port "${id}" to Composer`);
    setSlotLabel('');
    setSlotDialogOpen(false);
  };

  return (
    <aside className="w-[260px] shrink-0 bg-white border-r border-[#E3E2DF] flex flex-col">
      <div className="px-4 py-3 border-b border-[#E3E2DF] flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-[#1B1C1A]">Layers</h2>

        <div className="flex items-center gap-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs">
                <Plus className="w-3.5 h-3.5 mr-1 text-[#5E5F5C]" />
                Layer
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {plugins.map((plugin) => {
                const Icon = plugin.icon;
                return (
                  <DropdownMenuItem
                    key={plugin.type}
                    onClick={() => handleAddLayer(plugin.type)}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 mr-2 ${plugin.schematicStyle.textClass}`}
                    />
                    {plugin.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>

          <Dialog open={slotDialogOpen} onOpenChange={setSlotDialogOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs">
                <Plus className="w-3.5 h-3.5 mr-1 text-[#5E5F5C]" />
                Slot
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[360px]">
              <form onSubmit={handleCreateSlot}>
                <DialogHeader>
                  <DialogTitle>Add Composer Input Port</DialogTitle>
                </DialogHeader>
                <div className="py-4 flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="new-slot-label" className="text-xs">
                      Slot Name
                    </Label>
                    <Input
                      id="new-slot-label"
                      value={slotLabel}
                      onChange={(e) => setSlotLabel(e.target.value)}
                      placeholder="e.g. badge_text or seal_logo"
                      autoFocus
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs">Port Type</Label>
                    <Select
                      value={slotKind}
                      onValueChange={(v: 'image' | 'text') => setSlotKind(v)}
                    >
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="text">Text (Amber Port)</SelectItem>
                        <SelectItem value="image">Image (Blue Port)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSlotDialogOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit">Add Port</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <ul
          className="p-2 flex flex-col gap-1"
          role="listbox"
          aria-label="Composition layers"
        >
          {displayLayers.map((layer, displayIdx) => {
            const isSelected = selectedLayerId === layer.id;
            const slot = preset.slots.find((s) => s.id === layer.slotId);
            const plugin = getLayerPlugin(layer.type);
            const Icon = plugin?.icon ?? Layers;
            const isTop = displayIdx === 0;
            const isBottom = displayIdx === displayLayers.length - 1;

            return (
              <li
                key={layer.id}
                role="option"
                tabIndex={0}
                aria-selected={isSelected}
                onClick={() => setSelectedLayerId(layer.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedLayerId(layer.id);
                  }
                }}
                className={
                  isSelected
                    ? 'group flex items-center justify-between px-2 py-1.5 rounded-sm bg-[#EFF6FF] border border-[#2563EB]/30 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]'
                    : 'group flex items-center justify-between px-2 py-1.5 rounded-sm border border-transparent hover:bg-[#F5F4F0] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]'
                }
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Icon className="w-3.5 h-3.5 text-[#5E5F5C] shrink-0" />
                  <span className="text-[12px] font-medium text-[#1B1C1A] truncate">
                    {layer.name}
                  </span>
                  {slot && (
                    <span
                      title={`Bound to ${slot.kind} slot "${slot.id}"`}
                      className={
                        slot.kind === 'image'
                          ? 'w-2 h-2 rounded-full bg-[#2563EB] shrink-0'
                          : 'w-2 h-2 rounded-full bg-[#D97706] shrink-0'
                      }
                    />
                  )}
                </div>

                <div
                  className="flex items-center gap-0.5 text-[#5E5F5C]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-label={`Move ${layer.name} forward`}
                    title="Move forward"
                    disabled={isTop}
                    onClick={() => moveLayerDirection(layer.id, 'up')}
                    className="p-0.5 rounded-[3px] hover:bg-[#E3E2DF] disabled:opacity-25 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  >
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${layer.name} backward`}
                    title="Move backward"
                    disabled={isBottom}
                    onClick={() => moveLayerDirection(layer.id, 'down')}
                    className="p-0.5 rounded-[3px] hover:bg-[#E3E2DF] disabled:opacity-25 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  >
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Toggle ${layer.name} visibility`}
                    onClick={() =>
                      updateLayer(layer.id, (prev) => ({
                        ...prev,
                        visible: !prev.visible,
                      }))
                    }
                    className="p-0.5 rounded-[3px] hover:bg-[#E3E2DF]"
                  >
                    {layer.visible ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-[#BA1A1A]" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Toggle ${layer.name} lock`}
                    onClick={() =>
                      updateLayer(layer.id, (prev) => ({
                        ...prev,
                        locked: !prev.locked,
                      }))
                    }
                    className="p-0.5 rounded-[3px] hover:bg-[#E3E2DF]"
                  >
                    {layer.locked ? (
                      <Lock className="w-3.5 h-3.5 text-[#D97706]" />
                    ) : (
                      <LockOpen className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${layer.name}`}
                    onClick={() => {
                      deleteLayer(layer.id);
                      if (selectedLayerId === layer.id) {
                        setSelectedLayerId(null);
                      }
                    }}
                    className="p-0.5 rounded-[3px] hover:bg-[#FEE2E2] hover:text-[#BA1A1A] opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </ScrollArea>

      <div className="px-4 py-2.5 border-t border-[#E3E2DF] bg-[#FAF9F5] text-[11px] text-[#5E5F5C] flex items-center justify-between">
        <span>{preset.layers.length} layers</span>
        <span className="font-mono">{preset.slots.length} ports</span>
      </div>
    </aside>
  );
};
