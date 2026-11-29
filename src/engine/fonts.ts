import type { RenderDiagnostic } from './schema';

export interface FontOption {
  family: string;
  weights: number[];
  category: 'serif' | 'sans' | 'mono';
}

export const BUNDLED_FONTS: FontOption[] = [
  { family: 'Instrument Serif', weights: [400], category: 'serif' },
  { family: 'Instrument Sans', weights: [400, 500, 600], category: 'sans' },
  { family: 'Playfair Display', weights: [400, 600], category: 'serif' },
  { family: 'Plus Jakarta Sans', weights: [400, 500, 600, 700], category: 'sans' },
  { family: 'DM Sans', weights: [400, 500, 700], category: 'sans' },
  { family: 'Syne', weights: [600, 700], category: 'sans' },
  { family: 'JetBrains Mono', weights: [400, 500], category: 'mono' },
];

export class FontRegistry {
  private customFaces = new Map<string, FontFace>();
  private availableFamilies = new Map<string, Set<number>>();

  constructor() {
    for (const font of BUNDLED_FONTS) {
      this.availableFamilies.set(font.family, new Set(font.weights));
    }
  }

  getAvailableFonts(): FontOption[] {
    const custom: FontOption[] = [];
    for (const [family, weights] of this.availableFamilies.entries()) {
      if (!BUNDLED_FONTS.some((f) => f.family === family)) {
        custom.push({
          family,
          weights: Array.from(weights).sort((a, b) => a - b),
          category: 'sans',
        });
      }
    }
    return [...BUNDLED_FONTS, ...custom];
  }

  async registerFontFile(
    family: string,
    weight: number,
    file: File
  ): Promise<{ family: string; weight: number }> {
    const buffer = await file.arrayBuffer();
    const face = new FontFace(family, buffer, {
      weight: String(weight),
      style: 'normal',
    });
    const loaded = await face.load();
    if (loaded.status !== 'loaded') {
      throw new Error(`FontFace "${family}" (${weight}) failed to load.`);
    }
    document.fonts.add(loaded);
    this.customFaces.set(`${family}::${weight}`, loaded);
    const set = this.availableFamilies.get(family) ?? new Set<number>();
    set.add(weight);
    this.availableFamilies.set(family, set);
    return { family, weight };
  }

  resolveClosestWeight(family: string, requestedWeight: number): {
    weight: number;
    wasClamped: boolean;
  } {
    const weights = this.availableFamilies.get(family);
    if (!weights || weights.size === 0) {
      return { weight: requestedWeight, wasClamped: false };
    }
    if (weights.has(requestedWeight)) {
      return { weight: requestedWeight, wasClamped: false };
    }
    let best = Array.from(weights)[0];
    let bestDiff = Math.abs(best - requestedWeight);
    for (const w of weights) {
      const diff = Math.abs(w - requestedWeight);
      if (diff < bestDiff) {
        best = w;
        bestDiff = diff;
      }
    }
    return { weight: best, wasClamped: true };
  }

  async ensureLoaded(
    family: string,
    requestedWeight: number,
    layerId?: string,
    sampleText = ''
  ): Promise<{
    family: string;
    weight: number;
    diagnostics: RenderDiagnostic[];
  }> {
    const diagnostics: RenderDiagnostic[] = [];
    await document.fonts.ready;

    const isKnown = this.availableFamilies.has(family);
    const { weight, wasClamped } = this.resolveClosestWeight(family, requestedWeight);

    if (!isKnown) {
      diagnostics.push({
        level: 'warning',
        code: 'FONT_FALLBACK',
        layerId,
        message: `Font "${family}" is not registered in FontRegistry; rendering may vary across machines.`,
      });
      return { family, weight: requestedWeight, diagnostics };
    }

    if (wasClamped) {
      diagnostics.push({
        level: 'warning',
        code: 'FONT_FALLBACK',
        layerId,
        message: `Weight ${requestedWeight} unavailable for "${family}"; clamped deterministically to ${weight}.`,
      });
    }

    const spec = `${weight} 24px "${family}"`;
    // Always include ASCII + actual text + ellipsis so unicode-range subsets (e.g. latin-ext / ellipsis) load before Canvas measurement
    const loadSample = `Hg${sampleText}…`;
    if (!document.fonts.check(spec, loadSample)) {
      try {
        await document.fonts.load(spec, loadSample);
      } catch {
        diagnostics.push({
          level: 'warning',
          code: 'FONT_FALLBACK',
          layerId,
          message: `Failed to load font face ${spec}.`,
        });
      }
    }

    return { family, weight, diagnostics };
  }
}

export const sharedFontRegistry = new FontRegistry();
