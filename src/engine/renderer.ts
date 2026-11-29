import type { AssetManager, DecodedAsset } from './assets';
import type { FontRegistry } from './fonts';
import type {
  LayerRecord,
  PresetDoc,
  RenderDiagnostic,
  ResolvedInputs,
} from './schema';
import { getLayerPlugin } from '../plugins/registry';

export interface RenderContextData {
  preset: PresetDoc;
  resolvedInputs: ResolvedInputs;
  decodedAssets: Map<string, DecodedAsset>;
  fontRegistry: FontRegistry;
  signal?: AbortSignal;
}

export interface RenderResult {
  sha256: string;
  diagnostics: RenderDiagnostic[];
  durationMs: number;
}

export async function sha256Hex(data: Uint8ClampedArray): Promise<string> {
  const copy = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function canvasToPngBlob(
  canvas: HTMLCanvasElement | OffscreenCanvas
): Promise<Blob> {
  if ('convertToBlob' in canvas) {
    return canvas.convertToBlob({ type: 'image/png' });
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('canvas.toBlob returned null'));
        return;
      }
      resolve(blob);
    }, 'image/png');
  });
}

function createSoftwareCanvas(
  width: number,
  height: number
): HTMLCanvasElement | OffscreenCanvas {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }
  return new OffscreenCanvas(width, height);
}

function checkAborted(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw new DOMException('Render aborted', 'AbortError');
  }
}

export async function renderComposition(
  targetCanvas: HTMLCanvasElement | OffscreenCanvas,
  preset: PresetDoc,
  resolvedInputs: ResolvedInputs,
  assetResolver: Pick<AssetManager, 'getOrDecode'>,
  fontRegistry: FontRegistry,
  options?: {
    signal?: AbortSignal;
    scratchCanvas?: HTMLCanvasElement | OffscreenCanvas;
  }
): Promise<RenderResult> {
  const start = performance.now();
  const { width, height, background } = preset.canvas;
  const signal = options?.signal;
  checkAborted(signal);

  const diagnostics: RenderDiagnostic[] = [];
  const decodedAssets = new Map<string, DecodedAsset>();
  const slotMap = new Map(preset.slots.map((s) => [s.id, s]));

  // Stage 1 (Async): Decode all image assets before mutating targetCanvas
  const visibleLayers = preset.layers.filter((l) => l.visible);
  for (const layer of visibleLayers) {
    checkAborted(signal);
    if (!layer.slotId) continue;

    const slot = slotMap.get(layer.slotId);
    const input = resolvedInputs[layer.slotId];
    if (!input) {
      diagnostics.push({
        level: slot?.required ? 'error' : 'warning',
        code: 'MISSING_INPUT',
        layerId: layer.id,
        slotId: layer.slotId,
        message: `Slot "${layer.slotId}" for layer "${layer.name}" has no connected input.`,
      });
      continue;
    }

    if (input.kind === 'image') {
      if (!input.assetKey) {
        diagnostics.push({
          level: slot?.required ? 'error' : 'warning',
          code: 'MISSING_INPUT',
          layerId: layer.id,
          slotId: layer.slotId,
          message: `Image slot "${layer.slotId}" for layer "${layer.name}" is empty.`,
        });
        continue;
      }

      if (!decodedAssets.has(input.assetKey)) {
        try {
          const decoded = await assetResolver.getOrDecode(input.assetKey, signal);
          checkAborted(signal);
          decodedAssets.set(input.assetKey, decoded);
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
          diagnostics.push({
            level: 'error',
            code: 'ASSET_LOAD_FAILED',
            layerId: layer.id,
            slotId: layer.slotId,
            message: err instanceof Error ? err.message : String(err),
          });
        }
      }
    }
  }

  checkAborted(signal);

  // Stage 2 (Offscreen Atomic Buffer): Render into an isolated back buffer so aborted runs never tear targetCanvas
  const renderBuffer = createSoftwareCanvas(width, height);
  const rctx = renderBuffer.getContext('2d', {
    colorSpace: 'srgb',
    alpha: true,
    willReadFrequently: true,
  }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

  if (!rctx) {
    throw new Error('Could not initialize sRGB 2D canvas context');
  }

  rctx.setTransform(1, 0, 0, 1, 0, 0);
  rctx.clearRect(0, 0, width, height);
  rctx.imageSmoothingEnabled = true;
  rctx.imageSmoothingQuality = 'high';

  if (background.type === 'solid') {
    rctx.fillStyle = background.color;
    rctx.fillRect(0, 0, width, height);
  }

  let scratch = options?.scratchCanvas;

  for (const layer of visibleLayers) {
    checkAborted(signal);

    const plugin = getLayerPlugin(layer.type);
    if (!plugin) {
      diagnostics.push({
        level: 'warning',
        code: 'UNKNOWN_LAYER_TYPE',
        layerId: layer.id,
        message: `No LayerPlugin registered for type "${layer.type}".`,
      });
      continue;
    }

    const needsAtomicBuffer =
      layer.opacity < 1 || layer.blendMode !== 'source-over' || Boolean(layer.shadow);

    const contextData: RenderContextData = {
      preset,
      resolvedInputs,
      decodedAssets,
      fontRegistry,
      signal,
    };

    if (needsAtomicBuffer) {
      if (!scratch) {
        scratch = createSoftwareCanvas(width, height);
      }
      if (scratch.width !== width) scratch.width = width;
      if (scratch.height !== height) scratch.height = height;

      const sctx = scratch.getContext('2d', {
        colorSpace: 'srgb',
        alpha: true,
        willReadFrequently: true,
      }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

      if (!sctx) {
        throw new Error('Could not initialize scratch 2D canvas context');
      }

      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, width, height);
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';

      const layerDiags = await plugin.render(sctx, layer as LayerRecord, contextData);
      checkAborted(signal);
      diagnostics.push(...layerDiags);

      rctx.save();
      rctx.globalAlpha = layer.opacity;
      rctx.globalCompositeOperation = layer.blendMode;
      if (layer.shadow) {
        rctx.shadowOffsetX = layer.shadow.offsetX;
        rctx.shadowOffsetY = layer.shadow.offsetY;
        rctx.shadowBlur = layer.shadow.blur;
        rctx.shadowColor = layer.shadow.color;
      }
      rctx.drawImage(scratch as CanvasImageSource, 0, 0);
      rctx.restore();
    } else {
      const layerDiags = await plugin.render(rctx, layer as LayerRecord, contextData);
      checkAborted(signal);
      diagnostics.push(...layerDiags);
    }
  }

  checkAborted(signal);

  // Stage 3: Commit completed frame atomically to targetCanvas (1:1 target pixels, zero DPR scaling)
  if (targetCanvas.width !== width) targetCanvas.width = width;
  if (targetCanvas.height !== height) targetCanvas.height = height;

  const tctx = targetCanvas.getContext('2d', {
    colorSpace: 'srgb',
    alpha: true,
    willReadFrequently: true,
  }) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

  if (!tctx) {
    throw new Error('Could not initialize target sRGB 2D canvas context');
  }

  tctx.setTransform(1, 0, 0, 1, 0, 0);
  tctx.clearRect(0, 0, width, height);
  tctx.drawImage(renderBuffer as CanvasImageSource, 0, 0);

  const imageData = tctx.getImageData(0, 0, width, height);
  const sha256 = await sha256Hex(imageData.data);
  const durationMs = Math.round(performance.now() - start);

  return {
    sha256,
    diagnostics,
    durationMs,
  };
}
