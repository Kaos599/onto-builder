------------------------ MODULE PersistenceAutoSave -------------------------
(*
 * Formal TLA+ specification for src/store/persistence.ts
 * Models IndexedDB workspace hydration, debounced auto-save, flush on unload,
 * sample fallback ordering, and stale-overwrite prevention:
 *   - Hydration must complete before sample fallback can load
 *   - Store mutations schedule/reset a debounced auto-save timer
 *   - beforeunload flushes current snapshot synchronously
 *   - Async save completion never overwrites a newer savedVersion
 *)
EXTENDS Naturals

CONSTANTS MaxVersion

VARIABLES
    hydrated,               \* BOOLEAN: hydrateWorkspace has completed
    sampleFallbackLoaded,   \* BOOLEAN: sample-pack fallback loaded when DB empty
    liveVersion,            \* Nat: monotonic version of in-memory workspace state
    dirty,                  \* BOOLEAN: live state differs from persisted DB state
    timerPending,           \* BOOLEAN: 250ms debounce timer is armed
    savedVersion,           \* Nat: version persisted in IndexedDB (0 = empty)
    savingInFlight,         \* BOOLEAN: async persistWorkspaceNow is in flight
    inFlightVersion         \* Nat: version captured by in-flight persistWorkspaceNow

vars == <<hydrated, sampleFallbackLoaded, liveVersion, dirty, timerPending,
          savedVersion, savingInFlight, inFlightVersion>>

TypeOK ==
    /\ hydrated \in BOOLEAN
    /\ sampleFallbackLoaded \in BOOLEAN
    /\ liveVersion \in 0..MaxVersion
    /\ dirty \in BOOLEAN
    /\ timerPending \in BOOLEAN
    /\ savedVersion \in 0..MaxVersion
    /\ savingInFlight \in BOOLEAN
    /\ inFlightVersion \in 0..MaxVersion

Init ==
    /\ hydrated = FALSE
    /\ sampleFallbackLoaded = FALSE
    /\ liveVersion = 0
    /\ dirty = FALSE
    /\ timerPending = FALSE
    /\ savedVersion \in {0, 1}   \* DB may initially be empty (0) or have prior snapshot (1)
    /\ savingInFlight = FALSE
    /\ inFlightVersion = 0

\* hydrateWorkspace: restores saved snapshot if present, otherwise marks hydrated for fallback
HydrateFromDB ==
    /\ ~hydrated
    /\ hydrated' = TRUE
    /\ IF savedVersion > 0
       THEN liveVersion' = savedVersion
       ELSE UNCHANGED liveVersion
    /\ UNCHANGED <<sampleFallbackLoaded, dirty, timerPending, savedVersion,
                   savingInFlight, inFlightVersion>>

\* Sample fallback only loads after hydration sees an empty DB
LoadSampleFallback ==
    /\ hydrated
    /\ savedVersion = 0
    /\ ~sampleFallbackLoaded
    /\ liveVersion < MaxVersion
    /\ sampleFallbackLoaded' = TRUE
    /\ liveVersion' = liveVersion + 1
    /\ dirty' = TRUE
    /\ timerPending' = TRUE
    /\ UNCHANGED <<hydrated, savedVersion, savingInFlight, inFlightVersion>>

\* Any store mutation (preset/graph/batch/editor) after hydration
MutateWorkspace ==
    /\ hydrated
    /\ liveVersion < MaxVersion
    /\ liveVersion' = liveVersion + 1
    /\ dirty' = TRUE
    /\ timerPending' = TRUE
    /\ UNCHANGED <<hydrated, sampleFallbackLoaded, savedVersion,
                   savingInFlight, inFlightVersion>>

\* Debounce timer fires: snapshots liveVersion and begins async IndexedDB write
DebounceTimerFire ==
    /\ timerPending
    /\ ~savingInFlight
    /\ timerPending' = FALSE
    /\ savingInFlight' = TRUE
    /\ inFlightVersion' = liveVersion
    /\ UNCHANGED <<hydrated, sampleFallbackLoaded, liveVersion, dirty, savedVersion>>

\* Async IndexedDB write completes; guards against stale overwrite if a newer version was already flushed
CompleteAsyncSave ==
    /\ savingInFlight
    /\ savingInFlight' = FALSE
    /\ IF inFlightVersion >= savedVersion
       THEN /\ savedVersion' = inFlightVersion
            /\ dirty' = (liveVersion # inFlightVersion)
       ELSE /\ UNCHANGED <<savedVersion, dirty>>
    /\ inFlightVersion' = 0
    /\ UNCHANGED <<hydrated, sampleFallbackLoaded, liveVersion, timerPending>>

\* beforeunload handler flushes latest liveVersion immediately
FlushOnUnload ==
    /\ hydrated
    /\ dirty
    /\ timerPending' = FALSE
    /\ IF liveVersion >= savedVersion
       THEN /\ savedVersion' = liveVersion
            /\ dirty' = FALSE
       ELSE UNCHANGED <<savedVersion, dirty>>
    /\ UNCHANGED <<hydrated, sampleFallbackLoaded, liveVersion,
                   savingInFlight, inFlightVersion>>

Done ==
    /\ hydrated
    /\ ~dirty
    /\ ~savingInFlight
    /\ liveVersion = MaxVersion
    /\ UNCHANGED vars

Next ==
    \/ HydrateFromDB
    \/ LoadSampleFallback
    \/ MutateWorkspace
    \/ DebounceTimerFire
    \/ CompleteAsyncSave
    \/ FlushOnUnload
    \/ Done

Spec == Init /\ [][Next]_vars /\ WF_vars(DebounceTimerFire \/ CompleteAsyncSave)

\* --- Safety Invariants ---

HydrationBeforeSampleFallback ==
    sampleFallbackLoaded => hydrated

NoStaleOverwrite ==
    hydrated => savedVersion <= liveVersion

CleanImpliesSynced ==
    (hydrated /\ ~dirty) => savedVersion = liveVersion

InFlightBoundedByLive ==
    savingInFlight => inFlightVersion <= liveVersion

\* --- Temporal Properties ---

SavedVersionMonotonic ==
    [][savedVersion' >= savedVersion]_vars

EventuallyPersisted ==
    (hydrated /\ dirty) ~> (~dirty)

=============================================================================
