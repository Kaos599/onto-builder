import { imageLayerPlugin } from './image-layer';
import { registerLayerPlugin } from './registry';
import { textLayerPlugin } from './text-layer';

let initialized = false;

export function registerBuiltInPlugins(): void {
  if (initialized) return;
  registerLayerPlugin(imageLayerPlugin);
  registerLayerPlugin(textLayerPlugin);
  initialized = true;
}

registerBuiltInPlugins();

export { getLayerPlugin, listLayerPlugins, registerLayerPlugin } from './registry';
export type { LayerInspectorProps, LayerPlugin } from './registry';
