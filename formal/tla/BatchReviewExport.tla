-------------------------- MODULE BatchReviewExport ---------------------------
(*
 * Formal TLA+ specification for src/store/batch-store.ts
 * Models the batch review lifecycle and export safety:
 *   - Row review statuses: "pending" | "approved" | "rejected"
 *   - toggleRowDecision with filter-aware cyclic auto-advance
 *   - addEmptyRow / deleteRow selectedRowIndex bounds
 *   - replaceCsvDataset resetting all row decisions to "pending"
 *   - ExportSafety: export requires approvedCount > 0 and produces a valid manifest
 *)
EXTENDS Naturals, Sequences

CONSTANTS MaxRows

VARIABLES
    rows,                   \* Seq of [id: Nat, status: {"pending", "approved", "rejected"}]
    selectedIndex,          \* Nat: 0 when Len(rows) = 0, else 1..Len(rows)
    reviewFilter,           \* "all" | "pending" | "approved" | "rejected"
    nextRowId,              \* Nat
    exportedCount,          \* Nat: count of last export (0 = not exported)
    exportManifestValid     \* BOOLEAN

vars == <<rows, selectedIndex, reviewFilter, nextRowId, exportedCount, exportManifestValid>>

Statuses == {"pending", "approved", "rejected"}
Filters == {"all", "pending", "approved", "rejected"}

ApprovedCount ==
    LET Recur[i \in 0..Len(rows)] ==
        IF i = 0 THEN 0
        ELSE Recur[i - 1] + (IF rows[i].status = "approved" THEN 1 ELSE 0)
    IN Recur[Len(rows)]

TypeOK ==
    /\ \A i \in 1..Len(rows) :
        /\ rows[i].id \in Nat
        /\ rows[i].status \in Statuses
    /\ Len(rows) <= MaxRows
    /\ selectedIndex \in 0..MaxRows
    /\ reviewFilter \in Filters
    /\ nextRowId \in Nat
    /\ exportedCount \in 0..MaxRows
    /\ exportManifestValid \in BOOLEAN

Init ==
    /\ rows = <<>>
    /\ selectedIndex = 0
    /\ reviewFilter = "all"
    /\ nextRowId = 1
    /\ exportedCount = 0
    /\ exportManifestValid = FALSE

\* Cyclic search for next row matching reviewFilter, matching toggleRowDecision in batch-store.ts
NextMatchingIndex(updated, idx, filt) ==
    IF filt = "all" \/ updated[idx].status = filt
    THEN idx
    ELSE LET n == Len(updated)
             offsets == {off \in 1..n :
                            LET cand == ((idx - 1 + off) % n) + 1
                            IN updated[cand].status = filt}
         IN IF offsets = {}
            THEN idx
            ELSE LET minOff == CHOOSE o \in offsets : \A o2 \in offsets : o <= o2
                 IN ((idx - 1 + minOff) % n) + 1

ToggleRowDecision(idx, decision) ==
    /\ idx \in 1..Len(rows)
    /\ decision \in {"approved", "rejected"}
    /\ LET curStatus == rows[idx].status
           nextStatus == IF curStatus = decision THEN "pending" ELSE decision
           updated == [rows EXCEPT ![idx].status = nextStatus]
       IN /\ rows' = updated
          /\ selectedIndex' = NextMatchingIndex(updated, idx, reviewFilter)
          /\ UNCHANGED <<reviewFilter, nextRowId, exportedCount, exportManifestValid>>

SetReviewFilter(f) ==
    /\ f \in Filters
    /\ reviewFilter' = f
    /\ UNCHANGED <<rows, selectedIndex, nextRowId, exportedCount, exportManifestValid>>

AddEmptyRow ==
    /\ Len(rows) < MaxRows
    /\ LET newRow == [id |-> nextRowId, status |-> "pending"]
           nextRows == Append(rows, newRow)
       IN /\ rows' = nextRows
          /\ selectedIndex' = Len(nextRows)
          /\ nextRowId' = nextRowId + 1
          /\ UNCHANGED <<reviewFilter, exportedCount, exportManifestValid>>

DeleteRow(idx) ==
    /\ idx \in 1..Len(rows)
    /\ LET nextRows == SubSeq(rows, 1, idx - 1) \o SubSeq(rows, idx + 1, Len(rows))
           nextIdx == IF Len(nextRows) = 0 THEN 0
                      ELSE IF selectedIndex > Len(nextRows) THEN Len(nextRows)
                      ELSE selectedIndex
       IN /\ rows' = nextRows
          /\ selectedIndex' = nextIdx
          /\ UNCHANGED <<reviewFilter, nextRowId, exportedCount, exportManifestValid>>

ReplaceCsvDataset(n) ==
    /\ n \in 1..MaxRows
    /\ rows' = [i \in 1..n |-> [id |-> nextRowId + i - 1, status |-> "pending"]]
    /\ selectedIndex' = IF selectedIndex >= 1 /\ selectedIndex <= n THEN selectedIndex ELSE 1
    /\ nextRowId' = nextRowId + n
    /\ exportedCount' = 0
    /\ exportManifestValid' = FALSE
    /\ UNCHANGED reviewFilter

ExportApprovedRows ==
    /\ ApprovedCount > 0
    /\ exportedCount' = ApprovedCount
    /\ exportManifestValid' = TRUE
    /\ UNCHANGED <<rows, selectedIndex, reviewFilter, nextRowId>>

Next ==
    \/ \E idx \in 1..Len(rows), d \in {"approved", "rejected"} : ToggleRowDecision(idx, d)
    \/ \E f \in Filters : SetReviewFilter(f)
    \/ AddEmptyRow
    \/ \E idx \in 1..Len(rows) : DeleteRow(idx)
    \/ \E n \in 1..MaxRows : ReplaceCsvDataset(n)
    \/ ExportApprovedRows

Spec == Init /\ [][Next]_vars

\* --- Safety Invariants ---

SelectedIndexBounds ==
    /\ (Len(rows) = 0 => selectedIndex = 0)
    /\ (Len(rows) > 0 => selectedIndex \in 1..Len(rows))

ExportSafety ==
    exportedCount > 0 => exportManifestValid

\* --- Temporal Properties ---

CsvReplaceResetsAllPending ==
    [][(\E n \in 1..MaxRows : ReplaceCsvDataset(n)) =>
        (\A i \in 1..Len(rows') : rows'[i].status = "pending")]_vars

ExportRequiresApproved ==
    [][ExportApprovedRows => ApprovedCount > 0]_vars

StateConstraint == nextRowId <= 4

=============================================================================
