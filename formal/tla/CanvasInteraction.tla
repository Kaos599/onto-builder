-------------------------- MODULE CanvasInteraction --------------------------
(*
 * Formal TLA+ specification for src/machines/canvas-interaction.ts
 * Models the XState canvasInteractionMachine:
 *   - States: idle, pending, dragging (active + move), resizing (active + resize)
 *   - 3px drag threshold guard before transitioning pending -> dragging/resizing
 *   - CANCEL restores initialTransform
 *   - POINTER_UP commits activeTransform and returns to idle
 *)
EXTENDS Integers

CONSTANTS
    Layers,         \* Set of layer IDs
    Handles,        \* Set of resize handles (e.g. {"nw", "se"})
    Threshold,      \* 3 px threshold
    CoordBound      \* Bound for coordinates in model checking

VARIABLES
    state,              \* "idle" | "pending" | "dragging" | "resizing"
    layerId,            \* Layers \cup {"NONE"}
    handle,             \* Handles \cup {"NONE"}
    startX,             \* Int
    startY,             \* Int
    initialTransform,   \* Int (abstracted transform state)
    activeTransform,    \* Int
    committedTransform, \* Int (canvas layer transform)
    snapGuidesCount     \* Nat

vars == <<state, layerId, handle, startX, startY, initialTransform,
          activeTransform, committedTransform, snapGuidesCount>>

NONE == "NONE"
NULL_T == -1
Coords == 0..CoordBound
Transforms == 1..3

TypeOK ==
    /\ state \in {"idle", "pending", "dragging", "resizing"}
    /\ layerId \in Layers \cup {NONE}
    /\ handle \in Handles \cup {NONE}
    /\ startX \in Coords
    /\ startY \in Coords
    /\ initialTransform \in Transforms \cup {NULL_T}
    /\ activeTransform \in Transforms \cup {NULL_T}
    /\ committedTransform \in Transforms
    /\ snapGuidesCount \in 0..2

Init ==
    /\ state = "idle"
    /\ layerId = NONE
    /\ handle = NONE
    /\ startX = 0
    /\ startY = 0
    /\ initialTransform = NULL_T
    /\ activeTransform = NULL_T
    /\ committedTransform = 1
    /\ snapGuidesCount = 0

ExceededThreshold(cx, cy) ==
    LET dx == cx - startX
        dy == cy - startY
    IN (dx * dx + dy * dy) >= (Threshold * Threshold)

PointerDown(lid, m, h, cx, cy) ==
    /\ state = "idle"
    /\ (m = "move" => h = NONE)
    /\ (m = "resize" => h \in Handles)
    /\ state' = "pending"
    /\ layerId' = lid
    /\ handle' = h
    /\ startX' = cx
    /\ startY' = cy
    /\ initialTransform' = committedTransform
    /\ activeTransform' = committedTransform
    /\ snapGuidesCount' = 0
    /\ UNCHANGED committedTransform

PointerMoveBelowThreshold(cx, cy) ==
    /\ state = "pending"
    /\ ~ExceededThreshold(cx, cy)
    /\ UNCHANGED vars

PointerMoveExceeded(cx, cy, nextT, guides) ==
    /\ state = "pending"
    /\ ExceededThreshold(cx, cy)
    /\ state' = IF handle = NONE THEN "dragging" ELSE "resizing"
    /\ activeTransform' = nextT
    /\ snapGuidesCount' = guides
    /\ UNCHANGED <<layerId, handle, startX, startY, initialTransform, committedTransform>>

PointerMoveActive(nextT, guides) ==
    /\ state \in {"dragging", "resizing"}
    /\ activeTransform' = nextT
    /\ snapGuidesCount' = guides
    /\ UNCHANGED <<state, layerId, handle, startX, startY, initialTransform, committedTransform>>

PointerUp ==
    /\ state \in {"pending", "dragging", "resizing"}
    /\ state' = "idle"
    /\ committedTransform' = activeTransform
    /\ layerId' = NONE
    /\ handle' = NONE
    /\ initialTransform' = NULL_T
    /\ activeTransform' = NULL_T
    /\ snapGuidesCount' = 0
    /\ UNCHANGED <<startX, startY>>

Cancel ==
    /\ state \in {"pending", "dragging", "resizing"}
    /\ state' = "idle"
    /\ committedTransform' = initialTransform
    /\ layerId' = NONE
    /\ handle' = NONE
    /\ initialTransform' = NULL_T
    /\ activeTransform' = NULL_T
    /\ snapGuidesCount' = 0
    /\ UNCHANGED <<startX, startY>>

Next ==
    \/ \E lid \in Layers, m \in {"move", "resize"}, h \in Handles \cup {NONE},
          cx \in Coords, cy \in Coords :
        PointerDown(lid, m, h, cx, cy)
    \/ \E cx \in Coords, cy \in Coords :
        PointerMoveBelowThreshold(cx, cy)
    \/ \E cx \in Coords, cy \in Coords, nextT \in Transforms, g \in 0..2 :
        PointerMoveExceeded(cx, cy, nextT, g)
    \/ \E nextT \in Transforms, g \in 0..2 :
        PointerMoveActive(nextT, g)
    \/ PointerUp
    \/ Cancel

Spec == Init /\ [][Next]_vars /\ WF_vars(PointerUp \/ Cancel)

\* --- Safety Invariants ---

IdleClearsInteraction ==
    state = "idle" =>
        /\ layerId = NONE
        /\ handle = NONE
        /\ initialTransform = NULL_T
        /\ activeTransform = NULL_T
        /\ snapGuidesCount = 0

PendingPreservesInitial ==
    state = "pending" =>
        /\ activeTransform = initialTransform
        /\ snapGuidesCount = 0

ActiveHasContext ==
    state \in {"dragging", "resizing"} =>
        /\ layerId # NONE
        /\ initialTransform # NULL_T
        /\ activeTransform # NULL_T

ResizeHasHandle ==
    state = "resizing" => handle \in Handles

\* --- Temporal Properties ---

CancelRestoresInitial ==
    [][Cancel => committedTransform' = initialTransform]_vars

PointerUpReturnsToIdle ==
    [][PointerUp => state' = "idle"]_vars

=============================================================================
