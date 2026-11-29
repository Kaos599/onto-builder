import { create } from 'zustand';
import type { RenderDiagnostic } from '../engine/schema';
import type { SnapGuide } from '../machines/canvas-interaction';

export type StudioMode = 'home' | 'flow' | 'editor' | 'review';
export type HomeView = 'compositions' | 'new';

function getInitialStudioMode(): StudioMode {
  if (typeof window === 'undefined') return 'home';
  const mode = new URLSearchParams(window.location.search).get('mode');
  if (mode === 'home' || mode === 'editor' || mode === 'review' || mode === 'flow') {
    return mode;
  }
  return 'home';
}

function getInitialHomeView(): HomeView {
  if (typeof window === 'undefined') return 'compositions';
  return new URLSearchParams(window.location.search).get('view') === 'new'
    ? 'new'
    : 'compositions';
}

export interface EditorUIState {
  studioMode: StudioMode;
  homeView: HomeView;
  lastWorkspaceMode: 'flow' | 'editor';
  selectedLayerId: string | null;
  zoomMode: 'fit' | '100';
  showTransparencyGrid: boolean;
  snapEnabled: boolean;
  graphCollapsed: boolean;
  inspectorTab: 'properties' | 'canvas';
  snapGuides: SnapGuide[];
  lastSha256: string | null;
  lastDurationMs: number;
  lastDiagnostics: RenderDiagnostic[];
  outputPreviewDataUrl: string | null;
  isAutoSaving: boolean;

  setStudioMode: (mode: StudioMode) => void;
  setHomeView: (view: HomeView) => void;
  returnToStudio: () => void;
  setIsAutoSaving: (saving: boolean) => void;
  setSelectedLayerId: (id: string | null) => void;
  setZoomMode: (mode: 'fit' | '100') => void;
  toggleTransparencyGrid: () => void;
  toggleSnapEnabled: () => void;
  toggleGraphCollapsed: () => void;
  setInspectorTab: (tab: 'properties' | 'canvas') => void;
  setSnapGuides: (guides: SnapGuide[]) => void;
  setRenderTelemetry: (payload: {
    sha256: string;
    durationMs: number;
    diagnostics: RenderDiagnostic[];
    previewDataUrl?: string;
  }) => void;
}

export const useEditorStore = create<EditorUIState>((set, get) => ({
  studioMode: getInitialStudioMode(),
  homeView: getInitialHomeView(),
  lastWorkspaceMode:
    getInitialStudioMode() === 'editor' ? 'editor' : 'flow',
  selectedLayerId: 'layer-title',
  zoomMode: 'fit',
  showTransparencyGrid: false,
  snapEnabled: true,
  graphCollapsed: false,
  inspectorTab: 'properties',
  snapGuides: [],
  lastSha256: null,
  lastDurationMs: 0,
  lastDiagnostics: [],
  outputPreviewDataUrl: null,
  isAutoSaving: false,

  setStudioMode: (mode) =>
    set((s) => ({
      studioMode: mode,
      lastWorkspaceMode:
        mode === 'flow' || mode === 'editor' ? mode : s.lastWorkspaceMode,
    })),
  setHomeView: (view) => set({ homeView: view }),
  returnToStudio: () =>
    set({ studioMode: get().lastWorkspaceMode }),
  setIsAutoSaving: (saving) => set({ isAutoSaving: saving }),
  setSelectedLayerId: (id) => set({ selectedLayerId: id }),
  setZoomMode: (mode) => set({ zoomMode: mode }),
  toggleTransparencyGrid: () =>
    set((s) => ({ showTransparencyGrid: !s.showTransparencyGrid })),
  toggleSnapEnabled: () => set((s) => ({ snapEnabled: !s.snapEnabled })),
  toggleGraphCollapsed: () =>
    set((s) => ({ graphCollapsed: !s.graphCollapsed })),
  setInspectorTab: (tab) => set({ inspectorTab: tab }),
  setSnapGuides: (guides) => set({ snapGuides: guides }),
  setRenderTelemetry: (payload) =>
    set({
      lastSha256: payload.sha256,
      lastDurationMs: payload.durationMs,
      lastDiagnostics: payload.diagnostics,
      outputPreviewDataUrl: payload.previewDataUrl ?? null,
    }),
}));
