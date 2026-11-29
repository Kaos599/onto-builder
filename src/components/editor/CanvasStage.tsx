import React from 'react';
import { useMachine } from '@xstate/react';
import { AlertTriangle } from 'lucide-react';
import { sharedAssetManager } from '@/engine/assets';
import { sharedFontRegistry } from '@/engine/fonts';
import { renderComposition } from '@/engine/renderer';
import type { LayerTransform, TextLayerProps } from '@/engine/schema';
import { TextLayerPropsSchema } from '@/engine/schema';
import { renderPipelineMachine } from '@/machines/render-pipeline';
import {
  canvasInteractionMachine,
  type ResizeHandle,
  type SnapGuide,
} from '@/machines/canvas-interaction';
import {
  beginPresetTransaction,
  commitPresetTransaction,
  rollbackPresetTransaction,
  usePresetStore,
} from '@/store/preset-store';
import { resolveGraphInputs, useGraphStore } from '@/store/graph-store';
import { useEditorStore } from '@/store/editor-store';
import { useBatchStore } from '@/store/batch-store';

interface CanvasStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}

const HANDLES: { id: ResizeHandle; cx: number; cy: number; cursor: string }[] = [
  { id: 'nw', cx: 0, cy: 0, cursor: 'nwse-resize' },
  { id: 'n', cx: 0.5, cy: 0, cursor: 'ns-resize' },
  { id: 'ne', cx: 1, cy: 0, cursor: 'nesw-resize' },
  { id: 'e', cx: 1, cy: 0.5, cursor: 'ew-resize' },
  { id: 'se', cx: 1, cy: 1, cursor: 'nwse-resize' },
  { id: 's', cx: 0.5, cy: 1, cursor: 'ns-resize' },
  { id: 'sw', cx: 0, cy: 1, cursor: 'nesw-resize' },
  { id: 'w', cx: 0, cy: 0.5, cursor: 'ew-resize' },
];

interface LiveDragSession {
  layerId: string;
  mode: 'move' | 'resize';
  handle: ResizeHandle | null;
  startClientX: number;
  startClientY: number;
  initialTransform: LayerTransform;
  active: boolean;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({ canvasRef }) => {
  const preset = usePresetStore((s) => s.preset);
  const updateLayerTransform = usePresetStore((s) => s.updateLayerTransform);
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);

  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const setSelectedLayerId = useEditorStore((s) => s.setSelectedLayerId);
  const zoomMode = useEditorStore((s) => s.zoomMode);
  const showTransparencyGrid = useEditorStore((s) => s.showTransparencyGrid);
  const toggleTransparencyGrid = useEditorStore((s) => s.toggleTransparencyGrid);
  const snapEnabled = useEditorStore((s) => s.snapEnabled);
  const lastSha256 = useEditorStore((s) => s.lastSha256);
  const setRenderTelemetry = useEditorStore((s) => s.setRenderTelemetry);

  const [renderState, sendRender] = useMachine(renderPipelineMachine);
  const [interactionState, sendInteraction] = useMachine(canvasInteractionMachine);

  const stageContainerRef = React.useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = React.useState({ w: 620, h: 520 });
  const epochRef = React.useRef(0);
  const scratchRef = React.useRef<HTMLCanvasElement | null>(null);
  const dragSessionRef = React.useRef<LiveDragSession | null>(null);

  const resolvedInputs = React.useMemo(
    () => resolveGraphInputs(preset.slots, nodes, edges),
    [preset.slots, nodes, edges]
  );

  React.useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        setContainerSize({ w: rect.width, h: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Deterministic Render Pipeline Execution governed by renderPipelineMachine
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = new AbortController();
    const epoch = ++epochRef.current;
    sendRender({ type: 'TRIGGER_RENDER', epoch });

    if (!scratchRef.current) {
      scratchRef.current = document.createElement('canvas');
    }

    renderComposition(
      canvas,
      preset,
      resolvedInputs,
      sharedAssetManager,
      sharedFontRegistry,
      { signal: controller.signal, scratchCanvas: scratchRef.current }
    )
      .then((res) => {
        if (controller.signal.aborted) return;
        const previewDataUrl = canvas.toDataURL('image/png');
        sendRender({
          type: 'RENDER_SUCCEEDED',
          epoch,
          sha256: res.sha256,
          durationMs: res.durationMs,
          diagnostics: res.diagnostics,
        });
        setRenderTelemetry({
          sha256: res.sha256,
          durationMs: res.durationMs,
          diagnostics: res.diagnostics,
          previewDataUrl,
        });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        sendRender({
          type: 'RENDER_FAILED',
          epoch,
          errorMessage: err instanceof Error ? err.message : String(err),
        });
      });

    return () => controller.abort();
  }, [canvasRef, preset, resolvedInputs, sendRender, setRenderTelemetry]);

  const fitScale = React.useMemo(() => {
    const padW = Math.max(200, containerSize.w - 72);
    const padH = Math.max(200, containerSize.h - 92);
    return Math.min(
      1,
      padW / preset.canvas.width,
      padH / preset.canvas.height
    );
  }, [containerSize, preset.canvas.height, preset.canvas.width]);

  const displayScale = zoomMode === '100' ? 1 : fitScale;
  const displayWidth = Math.round(preset.canvas.width * displayScale);
  const displayHeight = Math.round(preset.canvas.height * displayScale);

  const displayScaleRef = React.useRef(displayScale);
  displayScaleRef.current = displayScale;
  const canvasSizeRef = React.useRef({
    w: preset.canvas.width,
    h: preset.canvas.height,
  });
  canvasSizeRef.current = { w: preset.canvas.width, h: preset.canvas.height };
  const snapEnabledRef = React.useRef(snapEnabled);
  snapEnabledRef.current = snapEnabled;

  // Single stable window-listener subscription (zero 60Hz attach/detach thrashing)
  React.useEffect(() => {
    const computeSnappedMove = (
      initial: LayerTransform,
      dxCanvas: number,
      dyCanvas: number
    ): { next: LayerTransform; guides: SnapGuide[] } => {
      const { w: canvasW, h: canvasH } = canvasSizeRef.current;
      let x = Math.round(initial.x + dxCanvas);
      let y = Math.round(initial.y + dyCanvas);
      const guides: SnapGuide[] = [];

      if (snapEnabledRef.current) {
        const threshold = 10;
        const canvasCx = canvasW / 2;
        const canvasCy = canvasH / 2;
        const layerCx = x + initial.width / 2;
        const layerCy = y + initial.height / 2;

        if (Math.abs(layerCx - canvasCx) <= threshold) {
          x = Math.round(canvasCx - initial.width / 2);
          guides.push({ orientation: 'vertical', position: canvasCx });
        } else if (Math.abs(x) <= threshold) {
          x = 0;
          guides.push({ orientation: 'vertical', position: 0 });
        } else if (Math.abs(x + initial.width - canvasW) <= threshold) {
          x = Math.round(canvasW - initial.width);
          guides.push({ orientation: 'vertical', position: canvasW });
        }

        if (Math.abs(layerCy - canvasCy) <= threshold) {
          y = Math.round(canvasCy - initial.height / 2);
          guides.push({ orientation: 'horizontal', position: canvasCy });
        } else if (Math.abs(y) <= threshold) {
          y = 0;
          guides.push({ orientation: 'horizontal', position: 0 });
        } else if (Math.abs(y + initial.height - canvasH) <= threshold) {
          y = Math.round(canvasH - initial.height);
          guides.push({ orientation: 'horizontal', position: canvasH });
        }
      }

      return { next: { ...initial, x, y }, guides };
    };

    const computeResize = (
      initial: LayerTransform,
      handle: ResizeHandle,
      dxCanvas: number,
      dyCanvas: number,
      keepAspect: boolean
    ): LayerTransform => {
      let { x, y, width, height } = initial;
      const minSize = 24;

      if (handle.includes('e')) {
        width = Math.max(minSize, initial.width + dxCanvas);
      }
      if (handle.includes('s')) {
        height = Math.max(minSize, initial.height + dyCanvas);
      }
      if (handle.includes('w')) {
        const nextW = Math.max(minSize, initial.width - dxCanvas);
        x = initial.x + (initial.width - nextW);
        width = nextW;
      }
      if (handle.includes('n')) {
        const nextH = Math.max(minSize, initial.height - dyCanvas);
        y = initial.y + (initial.height - nextH);
        height = nextH;
      }

      if (keepAspect && initial.height > 0) {
        const aspect = initial.width / initial.height;
        if (handle === 'n' || handle === 's') {
          width = height * aspect;
        } else {
          height = width / aspect;
        }
      }

      return {
        x: Math.round(x),
        y: Math.round(y),
        width: Math.max(minSize, Math.round(width)),
        height: Math.max(minSize, Math.round(height)),
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session) return;

      const dist = Math.hypot(
        e.clientX - session.startClientX,
        e.clientY - session.startClientY
      );
      if (!session.active && dist < 3) {
        return;
      }

      // Pause Zundo synchronously BEFORE the first transform mutation crosses threshold
      if (!session.active) {
        beginPresetTransaction();
        session.active = true;
      }

      const scale = displayScaleRef.current || 1;
      const dxCanvas = (e.clientX - session.startClientX) / scale;
      const dyCanvas = (e.clientY - session.startClientY) / scale;

      let nextTransform: LayerTransform;
      let snapGuides: SnapGuide[] = [];

      if (session.mode === 'move') {
        const snapped = computeSnappedMove(
          session.initialTransform,
          dxCanvas,
          dyCanvas
        );
        nextTransform = snapped.next;
        snapGuides = snapped.guides;
      } else {
        nextTransform = computeResize(
          session.initialTransform,
          session.handle ?? 'se',
          dxCanvas,
          dyCanvas,
          e.shiftKey
        );
      }

      sendInteraction({
        type: 'POINTER_MOVE',
        clientX: e.clientX,
        clientY: e.clientY,
        nextTransform,
        snapGuides,
      });

      updateLayerTransform(session.layerId, nextTransform);
    };

    const finishDrag = () => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;
      if (session.active) {
        commitPresetTransaction();
      }
      sendInteraction({ type: 'POINTER_UP' });
    };

    const cancelDrag = () => {
      const session = dragSessionRef.current;
      if (!session) return;
      dragSessionRef.current = null;
      if (session.active) {
        rollbackPresetTransaction();
      }
      sendInteraction({ type: 'CANCEL' });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragSessionRef.current) {
        e.preventDefault();
        cancelDrag();
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', cancelDrag);
    window.addEventListener('blur', cancelDrag);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', cancelDrag);
      window.removeEventListener('blur', cancelDrag);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sendInteraction, updateLayerTransform]);

  const startDragSession = (
    layerId: string,
    mode: 'move' | 'resize',
    handle: ResizeHandle | null,
    clientX: number,
    clientY: number,
    initialTransform: LayerTransform
  ) => {
    dragSessionRef.current = {
      layerId,
      mode,
      handle,
      startClientX: clientX,
      startClientY: clientY,
      initialTransform: { ...initialTransform },
      active: false,
    };
    sendInteraction({
      type: 'POINTER_DOWN',
      layerId,
      mode,
      handle,
      clientX,
      clientY,
      initialTransform,
    });
  };

  const selectedLayer = preset.layers.find((l) => l.id === selectedLayerId);
  const warnings = renderState.context.diagnostics;

  const [editingLayerId, setEditingLayerId] = React.useState<string | null>(null);
  const [editingText, setEditingText] = React.useState('');
  const inlineTextareaRef = React.useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    if (editingLayerId && inlineTextareaRef.current) {
      inlineTextareaRef.current.focus();
      inlineTextareaRef.current.select();
    }
  }, [editingLayerId]);

  // Exit inline editing if layer is deleted or preset changes
  React.useEffect(() => {
    if (editingLayerId && !preset.layers.some((l) => l.id === editingLayerId)) {
      setEditingLayerId(null);
    }
  }, [editingLayerId, preset.layers]);

  const applyInlineTextEdit = React.useCallback(
    (layerId: string, nextVal: string) => {
      const layer = preset.layers.find((l) => l.id === layerId);
      if (!layer || layer.type !== 'text') return;

      if (layer.slotId) {
        const connectedEdge = edges.find(
          (e) => e.targetHandle === `slot:${layer.slotId}`
        );
        const targetNode =
          (connectedEdge && nodes.find((n) => n.id === connectedEdge.source)) ||
          nodes.find((n) => n.id === `in-${layer.slotId}`);
        if (targetNode && targetNode.type === 'textInput') {
          useGraphStore
            .getState()
            .updateInputNodeData(targetNode.id, { value: nextVal });
        }
        useBatchStore.getState().syncFromGraphInput(layer.slotId, nextVal, preset);
      } else {
        const parsed = TextLayerPropsSchema.safeParse(layer.props);
        const baseProps: TextLayerProps = parsed.success
          ? parsed.data
          : TextLayerPropsSchema.parse({});
        usePresetStore.getState().updateLayer(layer.id, (prev) => ({
          ...prev,
          props: { ...baseProps, staticText: nextVal },
        }));
      }
    },
    [preset, nodes, edges]
  );

  const editingLayer = editingLayerId
    ? preset.layers.find((l) => l.id === editingLayerId && l.type === 'text')
    : undefined;
  const editingProps = editingLayer
    ? (() => {
        const parsed = TextLayerPropsSchema.safeParse(editingLayer.props);
        return parsed.success ? parsed.data : TextLayerPropsSchema.parse({});
      })()
    : null;

  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const ratioDiv = gcd(preset.canvas.width, preset.canvas.height);

  return (
    <section
      ref={stageContainerRef}
      aria-label="Composition Stage"
      className="flex-1 bg-[#F5F4F0] relative flex flex-col items-center justify-center p-6 overflow-auto"
    >
      <div
        style={{ width: displayWidth, height: displayHeight }}
        className={`relative shrink-0 canvas-shadow overflow-hidden ${
          showTransparencyGrid || preset.canvas.background.type === 'transparent'
            ? 'checkerboard-bg'
            : 'bg-white'
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="composer-preview-canvas"
          data-sha256={lastSha256 ?? ''}
          style={{ width: displayWidth, height: displayHeight }}
          className="block"
        />

        <svg
          viewBox={`0 0 ${preset.canvas.width} ${preset.canvas.height}`}
          className="absolute inset-0 w-full h-full select-none"
          onDoubleClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const cx = ((e.clientX - rect.left) / rect.width) * preset.canvas.width;
            const cy = ((e.clientY - rect.top) / rect.height) * preset.canvas.height;

            const hit = [...preset.layers]
              .reverse()
              .find(
                (l) =>
                  l.visible &&
                  !l.locked &&
                  l.type === 'text' &&
                  cx >= l.transform.x &&
                  cx <= l.transform.x + l.transform.width &&
                  cy >= l.transform.y &&
                  cy <= l.transform.y + l.transform.height
              );

            if (!hit) return;
            e.stopPropagation();
            setSelectedLayerId(hit.id);

            let initialValue = '';
            if (hit.slotId) {
              const resolved = resolveGraphInputs(preset.slots, nodes, edges);
              const entry = resolved[hit.slotId];
              initialValue = entry?.kind === 'text' ? entry.value : '';
            } else {
              const parsed = TextLayerPropsSchema.safeParse(hit.props);
              initialValue = parsed.success ? parsed.data.staticText : '';
            }

            setEditingText(initialValue);
            setEditingLayerId(hit.id);
          }}
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const cx = ((e.clientX - rect.left) / rect.width) * preset.canvas.width;
            const cy = ((e.clientY - rect.top) / rect.height) * preset.canvas.height;

            const hit = [...preset.layers]
              .reverse()
              .find(
                (l) =>
                  l.visible &&
                  !l.locked &&
                  cx >= l.transform.x &&
                  cx <= l.transform.x + l.transform.width &&
                  cy >= l.transform.y &&
                  cy <= l.transform.y + l.transform.height
              );

            if (!hit) {
              setSelectedLayerId(null);
              return;
            }
            setSelectedLayerId(hit.id);
            startDragSession(
              hit.id,
              'move',
              null,
              e.clientX,
              e.clientY,
              hit.transform
            );
          }}
        >
          {interactionState.context.snapGuides.map((g, i) =>
            g.orientation === 'vertical' ? (
              <line
                key={`v-${i}`}
                x1={g.position}
                y1={0}
                x2={g.position}
                y2={preset.canvas.height}
                stroke="#EC4899"
                strokeWidth={Math.max(1, 1.5 / displayScale)}
                strokeDasharray={`${6 / displayScale} ${4 / displayScale}`}
              />
            ) : (
              <line
                key={`h-${i}`}
                x1={0}
                y1={g.position}
                x2={preset.canvas.width}
                y2={g.position}
                stroke="#EC4899"
                strokeWidth={Math.max(1, 1.5 / displayScale)}
                strokeDasharray={`${6 / displayScale} ${4 / displayScale}`}
              />
            )
          )}

          {selectedLayer && selectedLayer.visible && (
            <g>
              <rect
                x={selectedLayer.transform.x}
                y={selectedLayer.transform.y}
                width={selectedLayer.transform.width}
                height={selectedLayer.transform.height}
                fill="transparent"
                stroke="#2563EB"
                strokeWidth={Math.max(1, 1.5 / displayScale)}
                className={selectedLayer.locked ? 'cursor-not-allowed' : 'cursor-move'}
              />

              {!selectedLayer.locked &&
                HANDLES.map((h) => {
                  const hx =
                    selectedLayer.transform.x + selectedLayer.transform.width * h.cx;
                  const hy =
                    selectedLayer.transform.y + selectedLayer.transform.height * h.cy;
                  const size = 9 / displayScale;

                  return (
                    <rect
                      key={h.id}
                      data-testid={`resize-handle-${h.id}`}
                      x={hx - size / 2}
                      y={hy - size / 2}
                      width={size}
                      height={size}
                      fill="#FFFFFF"
                      stroke="#2563EB"
                      strokeWidth={Math.max(1, 1.5 / displayScale)}
                      style={{ cursor: h.cursor }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        startDragSession(
                          selectedLayer.id,
                          'resize',
                          h.id,
                          e.clientX,
                          e.clientY,
                          selectedLayer.transform
                        );
                      }}
                    />
                  );
                })}
            </g>
          )}
        </svg>

        {editingLayer && editingProps && (
          <textarea
            ref={inlineTextareaRef}
            aria-label={`Edit ${editingLayer.name} text`}
            value={editingText}
            onChange={(e) => {
              const val = e.target.value;
              setEditingText(val);
              applyInlineTextEdit(editingLayer.id, val);
            }}
            onBlur={() => setEditingLayerId(null)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
                e.preventDefault();
                setEditingLayerId(null);
              }
            }}
            style={{
              left: editingLayer.transform.x * displayScale,
              top: editingLayer.transform.y * displayScale,
              width: editingLayer.transform.width * displayScale,
              height: editingLayer.transform.height * displayScale,
              fontFamily: editingProps.fontFamily,
              fontSize: Math.max(11, editingProps.fontSize * displayScale),
              fontWeight: editingProps.fontWeight,
              lineHeight: editingProps.lineHeight,
              letterSpacing: `${editingProps.letterSpacing * displayScale}px`,
              textAlign: editingProps.align,
              color: editingProps.color,
            }}
            className="absolute z-20 resize-none bg-white/90 border-2 border-[#2563EB] rounded-[2px] px-1 py-0.5 outline-none overflow-hidden"
          />
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <div className="inline-flex items-center gap-2.5 h-8 px-3 rounded-full bg-white border border-[#E3E2DF] studio-shadow">
          <span className="font-mono text-[11px] text-[#1B1C1A] tabular-nums">
            {preset.canvas.width} × {preset.canvas.height} ·{' '}
            {preset.canvas.width / ratioDiv}:{preset.canvas.height / ratioDiv}
          </span>
          <span className="w-px h-3.5 bg-[#E3E2DF]" />
          <button
            type="button"
            aria-pressed={showTransparencyGrid}
            onClick={toggleTransparencyGrid}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5E5F5C] hover:text-[#1B1C1A]"
          >
            <span className="w-3.5 h-3.5 rounded-[3px] checkerboard-bg border border-[#E3E2DF] inline-block" />
            Transparency
          </button>
        </div>

        {warnings.length > 0 && (
          <div
            data-testid="render-diagnostics-pill"
            title={warnings.map((w) => w.message).join('\n')}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[#904D00] text-[11px]"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{warnings[0].message}</span>
            {warnings.length > 1 && (
              <span className="font-mono text-[10px]">+{warnings.length - 1}</span>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
