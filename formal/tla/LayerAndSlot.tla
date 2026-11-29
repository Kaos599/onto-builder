---------------------------- MODULE LayerAndSlot ------------------------------
(*
 * Formal TLA+ specification for src/store/preset-store.ts
 * Models preset slots, layers, and zundo temporal transactions:
 *   - Slot uniqueness
 *   - Layer -> slotId type compatibility (image/text)
 *   - Visibility, lock, and index-preserving reorder invariants
 *   - Undo/redo and atomic beginPresetTransaction / commitPresetTransaction / rollbackPresetTransaction
 *)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
    SlotIds,        \* e.g. {"s1", "s2"}
    MaxLayers,      \* Bound on number of layers, e.g. 3
    MaxHistory      \* Bound on undo/redo stack depth, e.g. 3

VARIABLES
    slots,          \* Set of [id: SlotIds, kind: {"image", "text"}]
    layers,         \* Seq of [id: Nat, type: {"image", "text"}, slotId: SlotIds \cup {"NONE"}, visible: BOOLEAN, locked: BOOLEAN]
    nextLayerId,    \* Nat: monotonic ID generator for layers
    undoStack,      \* Seq of [slots: ..., layers: ...]
    redoStack,      \* Seq of [slots: ..., layers: ...]
    inTransaction,  \* BOOLEAN
    txBefore        \* [slots: ..., layers: ...] \cup {"NONE"}

vars == <<slots, layers, nextLayerId, undoStack, redoStack, inTransaction, txBefore>>

NONE == "NONE"
Kinds == {"image", "text"}

LayerSet(L) == {L[i] : i \in 1..Len(L)}
LayerIds(L) == {L[i].id : i \in 1..Len(L)}

SlotIdsIn(S) == {s.id : s \in S}

ValidPresetState(S, L) ==
    /\ \A s1, s2 \in S : s1.id = s2.id => s1 = s2
    /\ \A i, j \in 1..Len(L) : L[i].id = L[j].id => i = j
    /\ \A i \in 1..Len(L) :
        L[i].slotId # NONE =>
            \E s \in S : s.id = L[i].slotId /\ s.kind = L[i].type

TypeOK ==
    /\ ValidPresetState(slots, layers)
    /\ nextLayerId \in Nat
    /\ inTransaction \in BOOLEAN
    /\ Len(undoStack) <= MaxHistory
    /\ Len(redoStack) <= MaxHistory

Init ==
    /\ slots = {[id |-> CHOOSE s \in SlotIds : TRUE, kind |-> "image"]}
    /\ layers = <<>>
    /\ nextLayerId = 1
    /\ undoStack = <<>>
    /\ redoStack = <<>>
    /\ inTransaction = FALSE
    /\ txBefore = NONE

CurrentSnapshot == [slots |-> slots, layers |-> layers]

PushUndoIfNotInTx(prevSnap) ==
    IF inTransaction
    THEN UNCHANGED <<undoStack, redoStack>>
    ELSE /\ undoStack' = IF Len(undoStack) < MaxHistory
                         THEN Append(undoStack, prevSnap)
                         ELSE Append(Tail(undoStack), prevSnap)
         /\ redoStack' = <<>>

AddSlot(sid, kind) ==
    /\ sid \in SlotIds
    /\ kind \in Kinds
    /\ sid \notin SlotIdsIn(slots)
    /\ LET prev == CurrentSnapshot
       IN /\ slots' = slots \cup {[id |-> sid, kind |-> kind]}
          /\ PushUndoIfNotInTx(prev)
          /\ UNCHANGED <<layers, nextLayerId, inTransaction, txBefore>>

AddLayer(ltype, sid) ==
    /\ Len(layers) < MaxLayers
    /\ ltype \in Kinds
    /\ \/ sid = NONE
       \/ \E s \in slots : s.id = sid /\ s.kind = ltype
    /\ LET prev == CurrentSnapshot
           newL == [id |-> nextLayerId, type |-> ltype, slotId |-> sid, visible |-> TRUE, locked |-> FALSE]
       IN /\ layers' = Append(layers, newL)
          /\ nextLayerId' = nextLayerId + 1
          /\ PushUndoIfNotInTx(prev)
          /\ UNCHANGED <<slots, inTransaction, txBefore>>

ToggleVisibility(idx) ==
    /\ idx \in 1..Len(layers)
    /\ LET prev == CurrentSnapshot
       IN /\ layers' = [layers EXCEPT ![idx].visible = ~layers[idx].visible]
          /\ PushUndoIfNotInTx(prev)
          /\ UNCHANGED <<slots, nextLayerId, inTransaction, txBefore>>

ToggleLock(idx) ==
    /\ idx \in 1..Len(layers)
    /\ LET prev == CurrentSnapshot
       IN /\ layers' = [layers EXCEPT ![idx].locked = ~layers[idx].locked]
          /\ PushUndoIfNotInTx(prev)
          /\ UNCHANGED <<slots, nextLayerId, inTransaction, txBefore>>

\* Reorder layer from fromIdx to toIdx, preserving exact set of layers
ReorderLayer(fromIdx, toIdx) ==
    /\ fromIdx \in 1..Len(layers)
    /\ toIdx \in 1..Len(layers)
    /\ fromIdx # toIdx
    /\ LET prev == CurrentSnapshot
           moved == layers[fromIdx]
           without == SubSeq(layers, 1, fromIdx - 1) \o SubSeq(layers, fromIdx + 1, Len(layers))
           rebuilt == SubSeq(without, 1, toIdx - 1) \o <<moved>> \o SubSeq(without, toIdx, Len(without))
       IN /\ layers' = rebuilt
          /\ PushUndoIfNotInTx(prev)
          /\ UNCHANGED <<slots, nextLayerId, inTransaction, txBefore>>

DeleteLayer(idx) ==
    /\ idx \in 1..Len(layers)
    /\ LET prev == CurrentSnapshot
       IN /\ layers' = SubSeq(layers, 1, idx - 1) \o SubSeq(layers, idx + 1, Len(layers))
          /\ PushUndoIfNotInTx(prev)
          /\ UNCHANGED <<slots, nextLayerId, inTransaction, txBefore>>

BeginTransaction ==
    /\ ~inTransaction
    /\ inTransaction' = TRUE
    /\ txBefore' = CurrentSnapshot
    /\ UNCHANGED <<slots, layers, nextLayerId, undoStack, redoStack>>

CommitTransaction ==
    /\ inTransaction
    /\ inTransaction' = FALSE
    /\ txBefore' = NONE
    /\ IF CurrentSnapshot # txBefore
       THEN /\ undoStack' = IF Len(undoStack) < MaxHistory
                            THEN Append(undoStack, txBefore)
                            ELSE Append(Tail(undoStack), txBefore)
            /\ redoStack' = <<>>
       ELSE UNCHANGED <<undoStack, redoStack>>
    /\ UNCHANGED <<slots, layers, nextLayerId>>

RollbackTransaction ==
    /\ inTransaction
    /\ inTransaction' = FALSE
    /\ slots' = txBefore.slots
    /\ layers' = txBefore.layers
    /\ txBefore' = NONE
    /\ UNCHANGED <<nextLayerId, undoStack, redoStack>>

Undo ==
    /\ ~inTransaction
    /\ Len(undoStack) > 0
    /\ LET target == undoStack[Len(undoStack)]
           prev   == CurrentSnapshot
       IN /\ slots' = target.slots
          /\ layers' = target.layers
          /\ undoStack' = SubSeq(undoStack, 1, Len(undoStack) - 1)
          /\ redoStack' = IF Len(redoStack) < MaxHistory
                          THEN Append(redoStack, prev)
                          ELSE Append(Tail(redoStack), prev)
          /\ UNCHANGED <<nextLayerId, inTransaction, txBefore>>

Redo ==
    /\ ~inTransaction
    /\ Len(redoStack) > 0
    /\ LET target == redoStack[Len(redoStack)]
           prev   == CurrentSnapshot
       IN /\ slots' = target.slots
          /\ layers' = target.layers
          /\ redoStack' = SubSeq(redoStack, 1, Len(redoStack) - 1)
          /\ undoStack' = IF Len(undoStack) < MaxHistory
                          THEN Append(undoStack, prev)
                          ELSE Append(Tail(undoStack), prev)
          /\ UNCHANGED <<nextLayerId, inTransaction, txBefore>>

Next ==
    \/ \E sid \in SlotIds, k \in Kinds : AddSlot(sid, k)
    \/ \E k \in Kinds, sid \in SlotIds \cup {NONE} : AddLayer(k, sid)
    \/ \E i \in 1..Len(layers) : ToggleVisibility(i)
    \/ \E i \in 1..Len(layers) : ToggleLock(i)
    \/ \E i, j \in 1..Len(layers) : ReorderLayer(i, j)
    \/ \E i \in 1..Len(layers) : DeleteLayer(i)
    \/ BeginTransaction
    \/ CommitTransaction
    \/ RollbackTransaction
    \/ Undo
    \/ Redo

Spec == Init /\ [][Next]_vars

\* --- Safety Invariants ---

SlotUniqueness ==
    \A s1, s2 \in slots : s1.id = s2.id => s1 = s2

LayerIdUniqueness ==
    \A i, j \in 1..Len(layers) : layers[i].id = layers[j].id => i = j

LayerSlotTypeCompatibility ==
    \A i \in 1..Len(layers) :
        layers[i].slotId # NONE =>
            \E s \in slots : s.id = layers[i].slotId /\ s.kind = layers[i].type

TransactionAtomicity ==
    inTransaction => ("slots" \in DOMAIN txBefore /\ ValidPresetState(txBefore.slots, txBefore.layers))

HistoryEntriesValid ==
    /\ \A i \in 1..Len(undoStack) : ValidPresetState(undoStack[i].slots, undoStack[i].layers)
    /\ \A i \in 1..Len(redoStack) : ValidPresetState(redoStack[i].slots, redoStack[i].layers)

\* --- Temporal Properties ---

ReorderPreservesLayerSet ==
    [][(\E i, j \in 1..Len(layers) : ReorderLayer(i, j)) =>
        (LayerIds(layers') = LayerIds(layers) /\ Len(layers') = Len(layers))]_vars

NoUndoGrowthDuringTransaction ==
    [][inTransaction => (Len(undoStack') = Len(undoStack) \/ CommitTransaction)]_vars

StateConstraint == nextLayerId <= 3

=============================================================================
