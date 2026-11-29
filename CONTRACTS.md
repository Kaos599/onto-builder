# Onto Composer Node — Design-by-Contract Sheet

This document specifies the formal invariants, preconditions, postconditions, and failure contracts enforced across the Composer workflow node, deterministic Canvas 2D renderer, XState v5 state machines, and batch CSV pipeline.

---

## Contract 1: `PresetDoc` Schema & Slot Decoupling (`src/engine/schema.ts`)

- **Preconditions**:
  - `schemaVersion === 1`
  - `canvas.width`, `canvas.height` are finite integers in `[64, 4096]`
  - `slots[]` have unique `id`s; `layers[]` have unique `id`s
- **Postconditions**:
  - Every `layer.slotId` (if present) resolves to a declared `SlotDefinition` of matching kind (`image` ↔ `image`, `text` ↔ `text`), and `layer.props` satisfies the registered `LayerPlugin.propsSchema`.
  - Zero React Flow node IDs (`in-*`, `composer-main`) and zero concrete input values (filenames or user copy) appear inside `PresetDoc`.
- **Failure Contract**:
  - `parsePreset(raw)` returns `{ ok: false, errors: string[] }` without mutating active editor or store state.

---

## Contract 2: Deterministic Renderer & `Preview == Export` (`src/engine/renderer.ts`, `src/engine/assets.ts`, `src/engine/fonts.ts`)

- **Preconditions**:
  - Target canvas backing buffer is locked to `preset.canvas.width × preset.canvas.height` (1:1 logical pixels; `window.devicePixelRatio` is **never** applied).
  - Context is initialized with `{ colorSpace: 'srgb', alpha: true, willReadFrequently: true }`.
  - All images are loaded via CORS-safe `fetch -> Blob -> createImageBitmap(..., { imageOrientation: 'from-image', premultiplyAlpha: 'default', colorSpaceConversion: 'default' })`; tainted `<img>` elements are banned.
  - All referenced fonts pass through `FontRegistry.ensureLoaded(family, weight, layerId, sampleText)` with explicit weight resolution and `unicode-range` sample loading (`Hg` + text + `…`).
- **Postconditions**:
  - Repeated invocations of `renderComposition()` with identical `PresetDoc` + `ResolvedInputs` in the same browser engine yield identical `SHA-256(getImageData(0, 0, w, h).data)`.
  - Exporting via `canvasToPngBlob()` and re-decoding the resulting PNG via `createImageBitmap` yields an identical RGBA `SHA-256` to the live preview `<canvas>`.
  - Any layer with `opacity < 1`, `blendMode !== 'source-over'`, or `shadow` renders atomically into an isolated software scratch canvas before compositing once onto the main back buffer.
  - `targetCanvas` is only mutated once all async asset/font operations complete without abort.
- **Failure Contract**:
  - Missing inputs (including empty required image cells), missing/unregistered fonts, or failed asset loads emit structured `RenderDiagnostic` objects (`MISSING_INPUT`, `FONT_FALLBACK`, `ASSET_LOAD_FAILED`) rather than failing silently or crashing `toBlob()`.

---

## Contract 3: Non-Fitting Inputs (`src/plugins/image-layer.tsx`, `src/engine/text-layout.ts`)

- **Image Fit Contract**:
  - `fit: 'contain'` scales the image's alpha-trimmed `contentBox` (`alpha > 8` when `trimTransparentBounds === true`) or full image proportionally inside `layer.transform`, anchored by 9-point `anchor`, snapped and clamped to integer pixels inside `[bx, bx + bw] × [by, by + bh]`. Zero product pixel cropping or distortion.
  - `fit: 'cover'` scales proportionally to fill `layer.transform`, aligned by `anchor`, clipped strictly to `layer.transform` while keeping source rects inside `[0, 0, imgW, imgH]`.
- **Text 3-Stage Solver Contract**:
  1. Word-wrap using `Intl.Segmenter` (`granularity: 'word'`) with grapheme-level hard-break fallback for unbreakable tokens (even when preceded by other words on the line; `boxWidth` clamped `>= 16`).
  2. When `overflow === 'shrink-to-fit'` and wrapped height or single-line width exceeds container bounds, binary-search `fontSize ∈ [minFontSize, layer.props.fontSize]`.
  3. When wrapped height or line width still exceeds bounds (or `overflow === 'wrap-clamp'`), clamp lines to fit and binary-search trailing `…` truncation on overflowing lines, emitting `TEXT_SHRUNK` / `TEXT_CLAMPED` diagnostics.

---

## Contract 4: Formal State Machine & Store Guarantees (`src/machines/*.ts`, `src/store/*.ts`)

- **`renderPipelineMachine`**: Supersedes stale async renders via monotonic `epoch` guards (`isCurrentEpoch`), guaranteeing stale bitmap/font completions never overwrite newer preview telemetry.
- **`canvasInteractionMachine`**: Enforces 3px drag threshold before calling `beginPresetTransaction()` synchronously, commits 1 atomic undo entry on `POINTER_UP`, and rolls back `beforeSnapshot` with 0 undo entries on `Escape`, `blur`, or `pointercancel`.
- **`batchRunnerMachine` + `useBatchStore` + `executeBatchRun`**: Allocates **2** reusable software canvases (`mainCanvas` + `scratchCanvas`) for the entire batch, caches decoded bitmaps in a batch-scoped registry, isolates row failures per `BatchRowResult`, deduplicates ZIP filenames case-insensitively, preserves batch state across Inspector tab switches, and guarantees `bitmap.close()` for **100%** of decoded bitmaps in a `finally` block on completion, error, or cancellation.
- **`useGraphStore`**: Enforces `source.kind === targetSlot.kind` on `isValidConnection`, allows at most 1 incoming edge per target slot handle, protects `Composer` and `Output` nodes from accidental deletion, reconciles orphaned edges when switching presets, and triggers `useUpdateNodeInternals()` whenever `preset.slots` changes.
