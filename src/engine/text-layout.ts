import type { RenderDiagnostic, TextLayerProps } from './schema';

export interface SolvedTextLayout {
  lines: string[];
  fontSize: number;
  lineBoxHeight: number;
  ascent: number;
  descent: number;
  diagnostics: RenderDiagnostic[];
}

const wordSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('en', { granularity: 'word' })
    : null;

const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;

function splitGraphemes(text: string): string[] {
  if (!graphemeSegmenter) return Array.from(text);
  return Array.from(graphemeSegmenter.segment(text), (s) => s.segment);
}

function splitWordSegments(paragraph: string): string[] {
  if (!wordSegmenter) {
    return paragraph.split(/(\s+)/).filter(Boolean);
  }
  return Array.from(wordSegmenter.segment(paragraph), (s) => s.segment);
}

export function applyCanvasFont(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  fontWeight: number,
  fontSize: number,
  fontFamily: string,
  letterSpacing: number
) {
  ctx.font = `${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
  if ('letterSpacing' in (ctx as object)) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacing}px`;
  }
}

export function measureLineWidth(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  line: string,
  letterSpacing: number
): number {
  if (!line) return 0;
  const hasNativeLetterSpacing = 'letterSpacing' in (ctx as object);
  const graphemes = splitGraphemes(line);
  if (graphemes.length === 0) return 0;

  if (hasNativeLetterSpacing) {
    // Single-grapheme lines have zero inter-glyph spacing; avoid trailing negative-spacing artifacts
    if (graphemes.length === 1 && letterSpacing !== 0) {
      const prev = (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing;
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = '0px';
      const w = ctx.measureText(line).width;
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = prev;
      return Math.max(0, w);
    }
    const raw = ctx.measureText(line).width;
    // Chromium appends 1x letterSpacing after the final glyph
    return Math.max(0, raw - letterSpacing);
  }

  let total = 0;
  for (let i = 0; i < graphemes.length; i++) {
    total += ctx.measureText(graphemes[i]).width;
    if (i < graphemes.length - 1) total += letterSpacing;
  }
  return Math.max(0, total);
}

export function wrapTextToLines(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number
): string[] {
  if (maxWidth <= 4 || !text) {
    return text ? [text] : [];
  }

  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      lines.push('');
      continue;
    }

    const segments = splitWordSegments(para);
    let currentLine = '';

    for (const seg of segments) {
      const isWhitespace = /^\s+$/.test(seg);
      if (isWhitespace && currentLine === '') {
        continue;
      }

      const candidate = currentLine + seg;
      if (measureLineWidth(ctx, candidate.trimEnd(), letterSpacing) <= maxWidth) {
        currentLine = candidate;
        continue;
      }

      if (currentLine !== '') {
        lines.push(currentLine.trimEnd());
        currentLine = '';
        if (isWhitespace) continue;
        if (measureLineWidth(ctx, seg.trimEnd(), letterSpacing) <= maxWidth) {
          currentLine = seg;
          continue;
        }
      }

      // Single unbreakable word wider than box: break deterministically by grapheme
      let chunk = '';
      for (const g of splitGraphemes(seg)) {
        if (
          chunk !== '' &&
          measureLineWidth(ctx, chunk + g, letterSpacing) > maxWidth
        ) {
          lines.push(chunk);
          chunk = g;
        } else {
          chunk += g;
        }
      }
      currentLine = chunk;
    }

    lines.push(currentLine.trimEnd());
  }

  return lines;
}

function truncateLineWithEllipsis(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  line: string,
  maxWidth: number,
  letterSpacing: number
): string {
  const glyphs = splitGraphemes(line.trimEnd());
  if (glyphs.length === 0) return '…';

  let lo = 0;
  let hi = glyphs.length;
  let best = '…';

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = `${glyphs.slice(0, mid).join('').trimEnd()}…`;
    if (measureLineWidth(ctx, candidate, letterSpacing) <= maxWidth) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }

  return best;
}

function getLineMetrics(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  fontSize: number,
  lineHeightMultiplier: number
) {
  const sample = ctx.measureText('Hg');
  const ascent =
    sample.fontBoundingBoxAscent && sample.fontBoundingBoxAscent > 0
      ? sample.fontBoundingBoxAscent
      : fontSize * 0.8;
  const descent =
    sample.fontBoundingBoxDescent && sample.fontBoundingBoxDescent > 0
      ? sample.fontBoundingBoxDescent
      : fontSize * 0.2;
  const lineBoxHeight = fontSize * lineHeightMultiplier;
  return { ascent, descent, lineBoxHeight };
}

export function solveTextLayout(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  text: string,
  boxWidth: number,
  boxHeight: number,
  props: TextLayerProps,
  resolvedFamily: string,
  resolvedWeight: number,
  layerId?: string
): SolvedTextLayout {
  const diagnostics: RenderDiagnostic[] = [];
  const safeWidth = Math.max(16, boxWidth);
  const safeHeight = Math.max(16, boxHeight);

  const measureAtSize = (size: number) => {
    applyCanvasFont(ctx, resolvedWeight, size, resolvedFamily, props.letterSpacing);
    const lines = wrapTextToLines(ctx, text, safeWidth, props.letterSpacing);
    const { ascent, descent, lineBoxHeight } = getLineMetrics(
      ctx,
      size,
      props.lineHeight
    );
    const totalHeight = lines.length * lineBoxHeight;
    return { lines, ascent, descent, lineBoxHeight, totalHeight };
  };

  let activeSize = props.fontSize;
  let measured = measureAtSize(activeSize);

  const hasWideSingleLine = measured.lines.some(
    (l) => measureLineWidth(ctx, l, props.letterSpacing) > safeWidth + 0.5
  );

  // Stage 2: binary-search shrink-to-fit when text overflows box height, maxLines, or horizontal width
  if (
    props.overflow === 'shrink-to-fit' &&
    (measured.totalHeight > safeHeight + 1e-6 ||
      hasWideSingleLine ||
      (props.maxLines !== undefined && measured.lines.length > props.maxLines))
  ) {
    const minSize = Math.min(props.minFontSize, props.fontSize);
    let lo = minSize;
    let hi = props.fontSize;
    let bestSize = minSize;

    while (hi - lo > 0.5) {
      const mid = (lo + hi) / 2;
      const attempt = measureAtSize(mid);
      const fitsHeight = attempt.totalHeight <= safeHeight + 1e-6;
      const fitsLines =
        props.maxLines === undefined || attempt.lines.length <= props.maxLines;
      const fitsWidth = attempt.lines.every(
        (l) => measureLineWidth(ctx, l, props.letterSpacing) <= safeWidth + 0.5
      );
      if (fitsHeight && fitsLines && fitsWidth) {
        bestSize = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    const candidateSize = Math.round(bestSize * 10) / 10;
    if (candidateSize < props.fontSize) {
      activeSize = candidateSize;
      measured = measureAtSize(activeSize);
      diagnostics.push({
        level: 'warning',
        code: 'TEXT_SHRUNK',
        layerId,
        message: `Text shrunk from ${props.fontSize}px to ${activeSize}px to fit container.`,
      });
    }
  }

  // Stage 3: deterministic clamp + ellipsis if text still exceeds boxHeight / maxLines / safeWidth
  const maxLinesFromHeight = Math.max(
    1,
    Math.floor((safeHeight + 1e-6) / Math.max(1, measured.lineBoxHeight))
  );
  const clampMaxLines =
    props.maxLines !== undefined
      ? Math.min(props.maxLines, maxLinesFromHeight)
      : maxLinesFromHeight;

  let finalLines = [...measured.lines];
  let clamped = false;

  if (finalLines.length > clampMaxLines) {
    finalLines = finalLines.slice(0, clampMaxLines);
    if (props.overflow !== 'clip') {
      const lastIdx = finalLines.length - 1;
      finalLines[lastIdx] = truncateLineWithEllipsis(
        ctx,
        finalLines[lastIdx],
        safeWidth,
        props.letterSpacing
      );
    }
    clamped = true;
  }

  if (props.overflow !== 'clip') {
    for (let i = 0; i < finalLines.length; i++) {
      if (measureLineWidth(ctx, finalLines[i], props.letterSpacing) > safeWidth + 0.5) {
        finalLines[i] = truncateLineWithEllipsis(
          ctx,
          finalLines[i],
          safeWidth,
          props.letterSpacing
        );
        clamped = true;
      }
    }
  }

  if (clamped) {
    diagnostics.push({
      level: 'warning',
      code: 'TEXT_CLAMPED',
      layerId,
      message:
        props.overflow === 'clip'
          ? `Text clipped at ${clampMaxLines} line(s).`
          : `Text truncated with ellipsis at ${clampMaxLines} line(s).`,
    });
  }

  return {
    lines: finalLines,
    fontSize: activeSize,
    lineBoxHeight: measured.lineBoxHeight,
    ascent: measured.ascent,
    descent: measured.descent,
    diagnostics,
  };
}

export function drawSolvedText(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  solved: SolvedTextLayout,
  x: number,
  y: number,
  width: number,
  height: number,
  align: 'left' | 'center' | 'right',
  color: string,
  letterSpacing: number,
  borderRadius = 0
) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  const rw = Math.round(width);
  const rh = Math.round(height);
  const radius = Math.min(borderRadius, rw / 2, rh / 2);

  ctx.save();
  ctx.beginPath();
  if (radius > 0) {
    ctx.roundRect(rx, ry, rw, rh, radius);
  } else {
    ctx.rect(rx, ry, rw, rh);
  }
  ctx.clip();

  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const glyphHeight = solved.ascent + solved.descent;
  const leadingOffset = (solved.lineBoxHeight - glyphHeight) / 2;
  const hasNativeLetterSpacing = 'letterSpacing' in (ctx as object);

  for (let i = 0; i < solved.lines.length; i++) {
    const line = solved.lines[i];
    if (!line) continue;

    const lineW = measureLineWidth(ctx, line, letterSpacing);
    let drawX = x;
    if (align === 'center') {
      drawX = x + (width - lineW) / 2;
    } else if (align === 'right') {
      drawX = x + width - lineW;
    }

    const baselineY = y + i * solved.lineBoxHeight + leadingOffset + solved.ascent;

    if (hasNativeLetterSpacing || letterSpacing === 0) {
      ctx.fillText(line, drawX, baselineY);
    } else {
      let cursor = drawX;
      for (const g of splitGraphemes(line)) {
        ctx.fillText(g, cursor, baselineY);
        cursor += ctx.measureText(g).width + letterSpacing;
      }
    }
  }

  ctx.restore();
}
