import { z } from 'zod';

export interface ContentBox {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface DecodedAsset {
  key: string;
  bitmap: ImageBitmap;
  width: number;
  height: number;
  contentBox: ContentBox;
}

export interface RegisteredAssetSource {
  key: string;
  label: string;
  kind: 'url' | 'file';
  url?: string;
  file?: File;
}

export const SAMPLE_IMAGE_CATALOG: RegisteredAssetSource[] = [];

const ManifestEntrySchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  kind: z.literal('url'),
  url: z.string().min(1),
});

const ManifestSchema = z.array(ManifestEntrySchema);

let alphaScratchCanvas: HTMLCanvasElement | null = null;

function computeAlphaContentBox(bitmap: ImageBitmap): ContentBox {
  const w = bitmap.width;
  const h = bitmap.height;
  if (w === 0 || h === 0) {
    return { sx: 0, sy: 0, sw: w, sh: h };
  }

  if (!alphaScratchCanvas && typeof document !== 'undefined') {
    alphaScratchCanvas = document.createElement('canvas');
  }
  const canvas = alphaScratchCanvas ?? new OffscreenCanvas(w, h);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;

  if (!ctx) {
    return { sx: 0, sy: 0, sw: w, sh: h };
  }

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    const rowOffset = y * w * 4;
    for (let x = 0; x < w; x++) {
      const alpha = data[rowOffset + x * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { sx: 0, sy: 0, sw: w, sh: h };
  }

  return {
    sx: minX,
    sy: minY,
    sw: maxX - minX + 1,
    sh: maxY - minY + 1,
  };
}

function normalizeName(input: string): string {
  const trimmed = input.trim().replace(/\\/g, '/');
  const parts = trimmed.split('/');
  return (parts[parts.length - 1] || trimmed).toLowerCase();
}

const MAX_PERSISTENT_CACHE_ENTRIES = 48;

export class AssetManager {
  private registry = new Map<string, RegisteredAssetSource>();
  private basenameIndex = new Map<string, string>(); // normalized basename -> full key
  private persistentCache = new Map<string, DecodedAsset>();
  private previewUrls = new Map<string, string>();

  private manifestLoaded = false;

  constructor() {
    for (const item of SAMPLE_IMAGE_CATALOG) {
      const norm = item.key.toLowerCase();
      this.registry.set(norm, item);
      this.basenameIndex.set(normalizeName(item.key), norm);
    }
  }

  async loadManifest(manifestUrl = '/sample-pack/manifest.json'): Promise<void> {
    if (this.manifestLoaded) return;
    const resp = await fetch(manifestUrl);
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status} loading ${manifestUrl}`);
    }
    const raw: unknown = await resp.json();
    const parsed = ManifestSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(
        `Invalid asset manifest: ${parsed.error.issues[0]?.message ?? 'schema error'}`
      );
    }
    for (const item of parsed.data) {
      const norm = item.key.toLowerCase();
      if (!this.registry.has(norm)) {
        this.registry.set(norm, item);
        this.basenameIndex.set(normalizeName(item.key), norm);
      }
    }
    this.manifestLoaded = true;
  }

  listRegistered(): RegisteredAssetSource[] {
    return Array.from(this.registry.values());
  }

  registerFile(file: File, customKey?: string): string {
    const relPath =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
    const key = (customKey ?? (relPath || file.name)).trim();
    const norm = key.toLowerCase();

    const prevUrl = this.previewUrls.get(norm);
    if (prevUrl) {
      URL.revokeObjectURL(prevUrl);
      this.previewUrls.delete(norm);
    }
    // Remove stale cache entry without closing immediately so in-flight draws do not throw InvalidStateError
    this.persistentCache.delete(norm);

    this.registry.set(norm, {
      key,
      label: file.name,
      kind: 'file',
      file,
    });
    this.basenameIndex.set(normalizeName(file.name), norm);
    return key;
  }

  registerFiles(files: FileList | File[]): string[] {
    const keys: string[] = [];
    for (const f of Array.from(files)) {
      keys.push(this.registerFile(f));
    }
    return keys;
  }

  getThumbnailUrl(assetKey: string): string | null {
    const resolved = this.resolveSource(assetKey);
    if (!resolved) return null;
    if (resolved.kind === 'url' && resolved.url) {
      return resolved.url;
    }
    const norm = resolved.key.toLowerCase();
    const cached = this.previewUrls.get(norm);
    if (cached) return cached;
    if (resolved.file) {
      const url = URL.createObjectURL(resolved.file);
      this.previewUrls.set(norm, url);
      return url;
    }
    return null;
  }

  disposePreviewUrls(): void {
    for (const url of this.previewUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.previewUrls.clear();
  }

  resolveSource(rawKey: string): RegisteredAssetSource | null {
    if (!rawKey) return null;
    const norm = rawKey.trim().replace(/\\/g, '/').toLowerCase();
    const direct = this.registry.get(norm);
    if (direct) return direct;

    const baseKey = this.basenameIndex.get(normalizeName(rawKey));
    if (baseKey) {
      const hit = this.registry.get(baseKey);
      if (hit) return hit;
    }

    if (
      rawKey.startsWith('http://') ||
      rawKey.startsWith('https://') ||
      rawKey.startsWith('/')
    ) {
      return { key: rawKey, label: normalizeName(rawKey), kind: 'url', url: rawKey };
    }
    return null;
  }

  private async decodeFromSource(
    source: RegisteredAssetSource,
    signal?: AbortSignal
  ): Promise<DecodedAsset> {
    let blob: Blob;
    if (source.kind === 'file' && source.file) {
      blob = source.file;
    } else if (source.url) {
      const response = await fetch(source.url, { mode: 'cors', signal });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} loading asset "${source.key}"`);
      }
      const contentType = response.headers.get('content-type') || '';
      if (contentType && !contentType.startsWith('image/')) {
        throw new Error(
          `Asset "${source.key}" returned "${contentType}" instead of an image.`
        );
      }
      blob = await response.blob();
    } else {
      throw new Error(`Asset "${source.key}" has no readable source`);
    }

    const bitmap = await createImageBitmap(blob, {
      imageOrientation: 'from-image',
      premultiplyAlpha: 'default',
      colorSpaceConversion: 'default',
    });

    const contentBox = computeAlphaContentBox(bitmap);
    return {
      key: source.key,
      bitmap,
      width: bitmap.width,
      height: bitmap.height,
      contentBox,
    };
  }

  async getOrDecode(assetKey: string, signal?: AbortSignal): Promise<DecodedAsset> {
    const source = this.resolveSource(assetKey);
    if (!source) {
      throw new Error(`Asset "${assetKey}" not found in asset registry.`);
    }
    const cacheKey = source.key.toLowerCase();
    const cached = this.persistentCache.get(cacheKey);
    if (cached) {
      // Refresh LRU position
      this.persistentCache.delete(cacheKey);
      this.persistentCache.set(cacheKey, cached);
      return cached;
    }

    const decoded = await this.decodeFromSource(source, signal);
    this.persistentCache.set(cacheKey, decoded);
    if (this.persistentCache.size > MAX_PERSISTENT_CACHE_ENTRIES) {
      const oldestKey = this.persistentCache.keys().next().value;
      if (oldestKey) {
        this.persistentCache.delete(oldestKey);
      }
    }
    return decoded;
  }

  createBatchScope(): {
    getOrDecode: (assetKey: string, signal?: AbortSignal) => Promise<DecodedAsset>;
    dispose: () => void;
  } {
    const scoped = new Map<string, DecodedAsset>();
    return {
      getOrDecode: async (assetKey: string, signal?: AbortSignal) => {
        const source = this.resolveSource(assetKey);
        if (!source) {
          throw new Error(`Asset "${assetKey}" not found in asset registry.`);
        }
        const cacheKey = source.key.toLowerCase();
        const hit = scoped.get(cacheKey);
        if (hit) return hit;
        const decoded = await this.decodeFromSource(source, signal);
        scoped.set(cacheKey, decoded);
        return decoded;
      },
      dispose: () => {
        for (const asset of scoped.values()) {
          asset.bitmap.close();
        }
        scoped.clear();
      },
    };
  }
}

export const sharedAssetManager = new AssetManager();
