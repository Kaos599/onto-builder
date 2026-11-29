import type React from 'react';
import type { z } from 'zod';
import type {
  LayerRecord,
  RenderDiagnostic,
  SlotDefinition,
} from '../engine/schema';
import type { RenderContextData } from '../engine/renderer';

export interface LayerInspectorProps<TProps = Record<string, unknown>> {
  layer: LayerRecord<TProps>;
  slots: SlotDefinition[];
  onChange: (updater: (prev: LayerRecord<TProps>) => LayerRecord<TProps>) => void;
  onBeginTransaction: () => void;
  onCommitTransaction: () => void;
  onCancelTransaction: () => void;
}

export interface LayerPlugin<TProps = Record<string, unknown>> {
  type: string;
  label: string;
  slotKind: 'image' | 'text' | null;
  icon: React.ComponentType<{ className?: string }>;
  schematicStyle: {
    borderClass: string;
    bgClass: string;
    textClass: string;
  };
  propsSchema: z.ZodType<TProps, z.ZodTypeDef, unknown>;
  createDefaultLayer: (options?: {
    id?: string;
    name?: string;
    slotId?: string;
  }) => LayerRecord<TProps>;
  render: (
    ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    layer: LayerRecord<TProps>,
    contextData: RenderContextData
  ) => Promise<RenderDiagnostic[]> | RenderDiagnostic[];
  InspectorComponent: React.FC<LayerInspectorProps<TProps>>;
}

const registry = new Map<string, LayerPlugin<any>>();

export function registerLayerPlugin<TProps>(plugin: LayerPlugin<TProps>): void {
  registry.set(plugin.type, plugin);
}

export function getLayerPlugin(type: string): LayerPlugin<any> | undefined {
  return registry.get(type);
}

export function listLayerPlugins(): LayerPlugin<any>[] {
  return Array.from(registry.values());
}
