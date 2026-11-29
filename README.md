# Onto Builder

A deterministic node-based composition workflow and batch layout studio built with React, TypeScript, Tailwind CSS, **shadcn/ui**, **React Flow (`@xyflow/react`)**, **XState v5**, **Zustand/Zundo**, and an HTML5 Canvas 2D (`srgb`) compositor.

## Key Capabilities

- **Node-Based Composer Flow**: Wire image and text input nodes into a Composer node and preview live rendered outputs with real-time row stepping.
- **Interactive Layout Editor**: Drag, resize, snap, reorder layers, and bind layers to logical template `slotId`s (`backdrop`, `product`, `title`, `tagline`) decoupled from specific input values.
- **Deterministic Canvas 2D Rendering**: Live preview, node thumbnails, single-file exports, and batch ZIP exports all run through the same `renderComposition()` pipeline (`srgb`, `1:1` integer pixel buffers, `FontFace.load()` verification, and `alpha > 8` content-box trimming).
- **Batch Output Review & Export**: Import CSV datasets or add rows manually, inspect per-row diagnostics (including text shrink-to-fit / truncation warnings), approve or reject outputs (`A` / `X` / Arrow keys), and export validated PNG/JPG/WebP files, ZIP bundles, and `export_report.csv` manifests with SHA-256 checksums.
- **Local Workspace Persistence**: Continuous debounced auto-save to IndexedDB (`onto-studio-db`) with `localStorage` fallback and uploaded image `Blob` retention.
- **Formal Specifications**: TLA+ specifications and TLC model-checking configurations under `formal/tla/` covering navigation, canvas interactions, layer/slot binding, persistence, and batch review/export.

## Running Locally

```bash
npm install
npm run dev
npm run build
npm run test:e2e
```

See [CONTRACTS.md](./CONTRACTS.md) for the technical architecture and invariants.
