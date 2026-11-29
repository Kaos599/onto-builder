--------------------------- MODULE RenderPipeline ---------------------------
(*
 * Formal TLA+ specification for src/machines/render-pipeline.ts
 * Models the XState renderPipelineMachine:
 *   - States: idle, rendering, ready, error
 *   - Monotonic render epoch counter
 *   - isCurrentEpoch guard preventing stale async renders from overwriting newer state
 *)
EXTENDS Naturals

CONSTANTS MaxEpoch

VARIABLES
    state,              \* "idle" | "rendering" | "ready" | "error"
    activeEpoch,        \* Nat: monotonically increasing epoch of latest triggered render
    inFlightEpochs,     \* SUBSET Nat: async render jobs currently in flight
    sha256,             \* Nat \cup {0}: 0 represents null, >0 represents a valid hash
    errorMessage,       \* 0 represents null, 1 represents an error message
    lastRenderedEpoch   \* Nat: ghost variable tracking epoch of last accepted result

vars == <<state, activeEpoch, inFlightEpochs, sha256, errorMessage, lastRenderedEpoch>>

NULL == 0

TypeOK ==
    /\ state \in {"idle", "rendering", "ready", "error"}
    /\ activeEpoch \in Nat
    /\ inFlightEpochs \subseteq Nat
    /\ sha256 \in Nat
    /\ errorMessage \in {0, 1}
    /\ lastRenderedEpoch \in Nat

Init ==
    /\ state = "idle"
    /\ activeEpoch = 0
    /\ inFlightEpochs = {}
    /\ sha256 = NULL
    /\ errorMessage = NULL
    /\ lastRenderedEpoch = 0

isCurrentEpoch(e) == e = activeEpoch

(*
 * TRIGGER_RENDER: valid from any state (idle, rendering, ready, error).
 * Increments activeEpoch monotonically, clears errorMessage, and spawns an async render job.
 *)
TriggerRender ==
    /\ activeEpoch < MaxEpoch
    /\ LET nextEpoch == activeEpoch + 1
       IN /\ state' = "rendering"
          /\ activeEpoch' = nextEpoch
          /\ errorMessage' = NULL
          /\ inFlightEpochs' = inFlightEpochs \cup {nextEpoch}
          /\ UNCHANGED <<sha256, lastRenderedEpoch>>

(*
 * RENDER_SUCCEEDED: only accepted in "rendering" when isCurrentEpoch(e) holds.
 *)
RenderSucceeded(e) ==
    /\ state = "rendering"
    /\ e \in inFlightEpochs
    /\ isCurrentEpoch(e)
    /\ state' = "ready"
    /\ sha256' = e
    /\ errorMessage' = NULL
    /\ lastRenderedEpoch' = e
    /\ inFlightEpochs' = inFlightEpochs \ {e}
    /\ UNCHANGED <<activeEpoch>>

(*
 * RENDER_FAILED: only accepted in "rendering" when isCurrentEpoch(e) holds.
 *)
RenderFailed(e) ==
    /\ state = "rendering"
    /\ e \in inFlightEpochs
    /\ isCurrentEpoch(e)
    /\ state' = "error"
    /\ errorMessage' = 1
    /\ lastRenderedEpoch' = e
    /\ inFlightEpochs' = inFlightEpochs \ {e}
    /\ UNCHANGED <<activeEpoch, sha256>>

(*
 * Stale async render completion (either success or failure) for e # activeEpoch.
 * Guarded out by isCurrentEpoch: dropped without altering state, sha256, or errorMessage.
 *)
StaleRenderDropped(e) ==
    /\ e \in inFlightEpochs
    /\ ~isCurrentEpoch(e)
    /\ inFlightEpochs' = inFlightEpochs \ {e}
    /\ UNCHANGED <<state, activeEpoch, sha256, errorMessage, lastRenderedEpoch>>

Done ==
    /\ activeEpoch = MaxEpoch
    /\ inFlightEpochs = {}
    /\ UNCHANGED vars

Next ==
    \/ TriggerRender
    \/ \E e \in inFlightEpochs :
        \/ RenderSucceeded(e)
        \/ RenderFailed(e)
        \/ StaleRenderDropped(e)
    \/ Done

Spec == Init /\ [][Next]_vars /\ WF_vars(Next)

\* --- Safety Invariants ---

StaleRenderNeverOverwrites ==
    state \in {"ready", "error"} => lastRenderedEpoch = activeEpoch

ReadyHasValidOutput ==
    state = "ready" => (sha256 > 0 /\ errorMessage = NULL)

ErrorHasMessage ==
    state = "error" => errorMessage # NULL

InFlightBoundedByActive ==
    \A e \in inFlightEpochs : e <= activeEpoch

\* --- Temporal Properties ---

EpochMonotonic == [][activeEpoch' >= activeEpoch]_vars

=============================================================================
