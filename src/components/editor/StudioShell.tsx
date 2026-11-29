import React from 'react';
import { toast } from 'sonner';
import { canvasToPngBlob, renderComposition } from '@/engine/renderer';
import { sharedAssetManager } from '@/engine/assets';
import { sharedFontRegistry } from '@/engine/fonts';
import {
  validateAndTriggerDownload,
  validateRenderOutput,
} from '@/engine/validation';
import { usePresetStore } from '@/store/preset-store';
import { resolveGraphInputs, useGraphStore } from '@/store/graph-store';
import { useEditorStore } from '@/store/editor-store';
import { useBatchStore } from '@/store/batch-store';
import { hydrateWorkspace, startAutoSave } from '@/store/persistence';
import { WorkflowCanvas } from '@/components/graph/WorkflowCanvas';
import { BatchOutputReview } from '@/components/batch/BatchOutputReview';
import { CompositionsHome } from '@/components/home/CompositionsHome';
import { TopBar } from './TopBar';
import { LayerSidebar } from './LayerSidebar';
import { CanvasStage } from './CanvasStage';
import { InspectorPanel } from './InspectorPanel';

export const StudioShell: React.FC = () => {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const flowRenderCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const flowScratchCanvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const flowEpochRef = React.useRef(0);

  const preset = usePresetStore((s) => s.preset);
  const nodes = useGraphStore((s) => s.nodes);
  const edges = useGraphStore((s) => s.edges);
  const studioMode = useEditorStore((s) => s.studioMode);
  const setRenderTelemetry = useEditorStore((s) => s.setRenderTelemetry);

  // Hydrate persisted workspace (IndexedDB) & start continuous auto-save
  React.useEffect(() => {
    let stopAutoSave: (() => void) | null = null;
    let cancelled = false;

    void hydrateWorkspace().then(async (hasRestoredBatch) => {
      if (cancelled) return;
      const currentPreset = usePresetStore.getState().preset;
      const { reviewRows, loadSampleCsv, renderAllReviewRows } =
        useBatchStore.getState();

      if (!hasRestoredBatch && reviewRows.length === 0) {
        await loadSampleCsv(currentPreset.slots, currentPreset);
      } else if (reviewRows.some((r) => !r.previewDataUrl)) {
        void renderAllReviewRows(currentPreset);
      }

      if (!cancelled) {
        stopAutoSave = startAutoSave((saving) => {
          useEditorStore.getState().setIsAutoSaving(saving);
        });
      }
    });

    return () => {
      cancelled = true;
      stopAutoSave?.();
    };
  }, []);

  // Keep OutputNode live preview updated while in Composer Flow mode
  React.useEffect(() => {
    if (studioMode !== 'flow') return;
    if (!flowRenderCanvasRef.current) {
      flowRenderCanvasRef.current = document.createElement('canvas');
    }
    if (!flowScratchCanvasRef.current) {
      flowScratchCanvasRef.current = document.createElement('canvas');
    }

    const controller = new AbortController();
    const epoch = ++flowEpochRef.current;
    const resolvedInputs = resolveGraphInputs(preset.slots, nodes, edges);

    renderComposition(
      flowRenderCanvasRef.current,
      preset,
      resolvedInputs,
      sharedAssetManager,
      sharedFontRegistry,
      {
        signal: controller.signal,
        scratchCanvas: flowScratchCanvasRef.current,
      }
    )
      .then((result) => {
        if (controller.signal.aborted || epoch !== flowEpochRef.current) return;
        const previewDataUrl = flowRenderCanvasRef.current?.toDataURL('image/png');
        setRenderTelemetry({
          sha256: result.sha256,
          durationMs: result.durationMs,
          diagnostics: result.diagnostics,
          previewDataUrl,
        });
      })
      .catch(() => {
        // Ignore aborted renders
      });

    return () => controller.abort();
  }, [studioMode, preset, nodes, edges, setRenderTelemetry]);

  // Global keyboard shortcuts for Undo/Redo
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          usePresetStore.temporal.getState().redo();
        } else {
          usePresetStore.temporal.getState().undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        usePresetStore.temporal.getState().redo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleExportPng = async () => {
    try {
      const exportCanvas = document.createElement('canvas');
      const resolvedInputs = resolveGraphInputs(preset.slots, nodes, edges);
      const result = await renderComposition(
        exportCanvas,
        preset,
        resolvedInputs,
        sharedAssetManager,
        sharedFontRegistry
      );

      const renderCheck = validateRenderOutput({
        sha256: result.sha256,
        durationMs: result.durationMs,
        preset,
        diagnostics: result.diagnostics,
      });
      if (!renderCheck.ok) {
        toast.error(`Output validation failed: ${renderCheck.error}`);
        return;
      }

      const blob = await canvasToPngBlob(exportCanvas);
      const dl = validateAndTriggerDownload(
        blob,
        `${preset.id}-${preset.canvas.width}x${preset.canvas.height}.png`,
        'image/png'
      );
      if (!dl.ok) {
        toast.error(`Download validation failed: ${dl.error}`);
        return;
      }
      const errors = result.diagnostics.filter((d) => d.level === 'error');
      if (errors.length > 0) {
        toast.warning(`Exported PNG with warning: ${errors[0].message}`);
      } else {
        toast.success(
          `Exported PNG (${preset.canvas.width}×${preset.canvas.height}) · SHA ${result.sha256.slice(0, 8)}`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    }
  };

  if (studioMode === 'home') {
    return <CompositionsHome />;
  }

  if (studioMode === 'review') {
    return <BatchOutputReview />;
  }

  return (
    <div className="h-screen flex flex-col bg-[#FAF9F5] overflow-hidden">
      <TopBar onExportPng={handleExportPng} />

      <div className="flex-1 min-h-0 flex flex-col">
        {studioMode === 'flow' ? (
          <div id="mode-flow" className="flex-1 min-h-0">
            <WorkflowCanvas />
          </div>
        ) : (
          <div id="layout-editor-section" className="flex-1 min-h-0 flex">
            <LayerSidebar />
            <CanvasStage canvasRef={canvasRef} />
            <InspectorPanel />
          </div>
        )}
      </div>
    </div>
  );
};
