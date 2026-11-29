import { assign, setup } from 'xstate';
import type { LayerTransform } from '../engine/schema';

export type ResizeHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w';

export interface SnapGuide {
  orientation: 'vertical' | 'horizontal';
  position: number; // canvas px
}

export interface CanvasInteractionContext {
  layerId: string | null;
  mode: 'move' | 'resize';
  handle: ResizeHandle | null;
  startClientX: number;
  startClientY: number;
  initialTransform: LayerTransform | null;
  activeTransform: LayerTransform | null;
  snapGuides: SnapGuide[];
}

export type CanvasInteractionEvent =
  | {
      type: 'POINTER_DOWN';
      layerId: string;
      mode: 'move' | 'resize';
      handle: ResizeHandle | null;
      clientX: number;
      clientY: number;
      initialTransform: LayerTransform;
    }
  | {
      type: 'POINTER_MOVE';
      clientX: number;
      clientY: number;
      nextTransform: LayerTransform;
      snapGuides: SnapGuide[];
    }
  | { type: 'POINTER_UP' }
  | { type: 'CANCEL' };

const DRAG_THRESHOLD_PX = 3;

export const canvasInteractionMachine = setup({
  types: {
    context: {} as CanvasInteractionContext,
    events: {} as CanvasInteractionEvent,
  },
  guards: {
    exceededThreshold: ({ context, event }) => {
      if (event.type !== 'POINTER_MOVE') return false;
      const dx = event.clientX - context.startClientX;
      const dy = event.clientY - context.startClientY;
      return Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX;
    },
  },
}).createMachine({
  id: 'canvasInteraction',
  initial: 'idle',
  context: {
    layerId: null,
    mode: 'move',
    handle: null,
    startClientX: 0,
    startClientY: 0,
    initialTransform: null,
    activeTransform: null,
    snapGuides: [],
  },
  states: {
    idle: {
      on: {
        POINTER_DOWN: {
          target: 'pending',
          actions: assign({
            layerId: ({ event }) => event.layerId,
            mode: ({ event }) => event.mode,
            handle: ({ event }) => event.handle,
            startClientX: ({ event }) => event.clientX,
            startClientY: ({ event }) => event.clientY,
            initialTransform: ({ event }) => ({ ...event.initialTransform }),
            activeTransform: ({ event }) => ({ ...event.initialTransform }),
            snapGuides: [],
          }),
        },
      },
    },
    pending: {
      on: {
        POINTER_MOVE: {
          guard: 'exceededThreshold',
          target: 'active',
          actions: assign({
            activeTransform: ({ event }) => event.nextTransform,
            snapGuides: ({ event }) => event.snapGuides,
          }),
        },
        POINTER_UP: {
          target: 'idle',
          actions: assign({
            layerId: null,
            handle: null,
            initialTransform: null,
            activeTransform: null,
            snapGuides: [],
          }),
        },
        CANCEL: {
          target: 'idle',
          actions: assign({
            layerId: null,
            handle: null,
            initialTransform: null,
            activeTransform: null,
            snapGuides: [],
          }),
        },
      },
    },
    active: {
      on: {
        POINTER_MOVE: {
          actions: assign({
            activeTransform: ({ event }) => event.nextTransform,
            snapGuides: ({ event }) => event.snapGuides,
          }),
        },
        POINTER_UP: {
          target: 'idle',
          actions: assign({
            layerId: null,
            handle: null,
            initialTransform: null,
            activeTransform: null,
            snapGuides: [],
          }),
        },
        CANCEL: {
          target: 'idle',
          actions: assign({
            layerId: null,
            handle: null,
            initialTransform: null,
            activeTransform: null,
            snapGuides: [],
          }),
        },
      },
    },
  },
});
