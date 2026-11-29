import { assign, setup } from 'xstate';
import type { RenderDiagnostic } from '../engine/schema';

export interface RenderPipelineContext {
  activeEpoch: number;
  sha256: string | null;
  durationMs: number;
  diagnostics: RenderDiagnostic[];
  errorMessage: string | null;
}

export type RenderPipelineEvent =
  | { type: 'TRIGGER_RENDER'; epoch: number }
  | {
      type: 'RENDER_SUCCEEDED';
      epoch: number;
      sha256: string;
      durationMs: number;
      diagnostics: RenderDiagnostic[];
    }
  | { type: 'RENDER_FAILED'; epoch: number; errorMessage: string };

export const renderPipelineMachine = setup({
  types: {
    context: {} as RenderPipelineContext,
    events: {} as RenderPipelineEvent,
  },
  guards: {
    isCurrentEpoch: ({ context, event }) => {
      if ('epoch' in event) {
        return event.epoch === context.activeEpoch;
      }
      return false;
    },
  },
}).createMachine({
  id: 'renderPipeline',
  initial: 'idle',
  context: {
    activeEpoch: 0,
    sha256: null,
    durationMs: 0,
    diagnostics: [],
    errorMessage: null,
  },
  states: {
    idle: {
      on: {
        TRIGGER_RENDER: {
          target: 'rendering',
          actions: assign({
            activeEpoch: ({ event }) => event.epoch,
            errorMessage: null,
          }),
        },
      },
    },
    rendering: {
      on: {
        TRIGGER_RENDER: {
          target: 'rendering',
          actions: assign({
            activeEpoch: ({ event }) => event.epoch,
            errorMessage: null,
          }),
        },
        RENDER_SUCCEEDED: {
          guard: 'isCurrentEpoch',
          target: 'ready',
          actions: assign({
            sha256: ({ event }) => event.sha256,
            durationMs: ({ event }) => event.durationMs,
            diagnostics: ({ event }) => event.diagnostics,
            errorMessage: null,
          }),
        },
        RENDER_FAILED: {
          guard: 'isCurrentEpoch',
          target: 'error',
          actions: assign({
            errorMessage: ({ event }) => event.errorMessage,
          }),
        },
      },
    },
    ready: {
      on: {
        TRIGGER_RENDER: {
          target: 'rendering',
          actions: assign({
            activeEpoch: ({ event }) => event.epoch,
            errorMessage: null,
          }),
        },
      },
    },
    error: {
      on: {
        TRIGGER_RENDER: {
          target: 'rendering',
          actions: assign({
            activeEpoch: ({ event }) => event.epoch,
            errorMessage: null,
          }),
        },
      },
    },
  },
});
