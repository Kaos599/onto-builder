--------------------------- MODULE ComposerGraph ----------------------------
(*
 * Formal TLA+ specification for src/store/graph-store.ts
 * Models the React Flow node/edge composer graph:
 *   - Typed image and text input ports
 *   - isValidConnection enforcing image->image and text->text slot matching (and composer->output)
 *   - Single-source per target port replacement (connectWithSlotRules)
 *   - Core node protection (composer-main, output-main cannot be removed)
 *   - Live input sync (applySlotValues) & slot reconciliation (reconcileEdgesWithSlots)
 *)
EXTENDS FiniteSets, Naturals

CONSTANTS
    ImageSlots,     \* Set of image slot IDs, e.g. {"backdrop", "product"}
    TextSlots,      \* Set of text slot IDs, e.g. {"title", "tagline"}
    InputNodeIds,   \* Pool of possible dynamic input node IDs
    Values          \* Abstract set of values/assetKeys

VARIABLES
    nodes,          \* Function: subset of AllNodeIds -> [kind: {"image","text","composer","output"}, val: Values]
    edges,          \* Set of [source: AllNodeIds, target: AllNodeIds, targetHandle: Handles]
    activeSlots     \* SUBSET (ImageSlots \cup TextSlots)

vars == <<nodes, edges, activeSlots>>

COMPOSER_ID == "composer-main"
OUTPUT_ID == "output-main"
AllSlots == ImageSlots \cup TextSlots
AllNodeIds == InputNodeIds \cup {COMPOSER_ID, OUTPUT_ID}
Handles == AllSlots \cup {"in"}

SlotKind(s) == IF s \in ImageSlots THEN "image" ELSE "text"

TypeOK ==
    /\ activeSlots \subseteq AllSlots
    /\ DOMAIN nodes \subseteq AllNodeIds
    /\ \A n \in DOMAIN nodes :
        /\ nodes[n].kind \in {"image", "text", "composer", "output"}
        /\ nodes[n].val \in Values
    /\ \A e \in edges :
        /\ e.source \in DOMAIN nodes
        /\ e.target \in DOMAIN nodes
        /\ e.targetHandle \in Handles

Init ==
    /\ activeSlots = AllSlots
    /\ nodes = [n \in {COMPOSER_ID, OUTPUT_ID} |->
                    [kind |-> IF n = COMPOSER_ID THEN "composer" ELSE "output",
                     val  |-> CHOOSE v \in Values : TRUE]]
    /\ edges = {[source |-> COMPOSER_ID, target |-> OUTPUT_ID, targetHandle |-> "in"]}

IsValidConnection(src, tgt, handle) ==
    /\ src \in DOMAIN nodes
    /\ tgt \in DOMAIN nodes
    /\ src # tgt
    /\ \/ /\ nodes[src].kind = "composer"
          /\ nodes[tgt].kind = "output"
          /\ handle = "in"
       \/ /\ nodes[src].kind \in {"image", "text"}
          /\ nodes[tgt].kind = "composer"
          /\ handle \in activeSlots
          /\ SlotKind(handle) = nodes[src].kind

ConnectWithSlotRules(src, tgt, handle) ==
    /\ IsValidConnection(src, tgt, handle)
    /\ LET filtered == {e \in edges : ~(e.target = tgt /\ e.targetHandle = handle)}
           newEdge  == [source |-> src, target |-> tgt, targetHandle |-> handle]
       IN edges' = filtered \cup {newEdge}
    /\ UNCHANGED <<nodes, activeSlots>>

AddInputNode(nid, kind, val) ==
    /\ nid \in InputNodeIds
    /\ nid \notin DOMAIN nodes
    /\ kind \in {"image", "text"}
    /\ nodes' = [n \in (DOMAIN nodes \cup {nid}) |->
                 IF n = nid THEN [kind |-> kind, val |-> val] ELSE nodes[n]]
    /\ UNCHANGED <<edges, activeSlots>>

RemoveInputNode(nid) ==
    /\ nid \in DOMAIN nodes
    /\ nid \notin {COMPOSER_ID, OUTPUT_ID}
    /\ nodes' = [n \in (DOMAIN nodes \ {nid}) |-> nodes[n]]
    /\ edges' = {e \in edges : e.source # nid /\ e.target # nid}
    /\ UNCHANGED activeSlots

\* Live input sync: updates source node connected to slot s
ApplySlotValue(s, val) ==
    /\ s \in activeSlots
    /\ \E e \in edges :
        /\ e.target = COMPOSER_ID
        /\ e.targetHandle = s
        /\ e.source \in DOMAIN nodes
        /\ nodes' = [nodes EXCEPT ![e.source].val = val]
    /\ UNCHANGED <<edges, activeSlots>>

\* Reconcile edges when activeSlots changes
ReconcileSlots(newSlots) ==
    /\ newSlots \subseteq AllSlots
    /\ activeSlots' = newSlots
    /\ edges' = {e \in edges :
                    IF e.target # COMPOSER_ID THEN TRUE
                    ELSE /\ e.targetHandle \in newSlots
                         /\ e.source \in DOMAIN nodes
                         /\ nodes[e.source].kind = SlotKind(e.targetHandle)}
    /\ UNCHANGED nodes

Next ==
    \/ \E src \in DOMAIN nodes, tgt \in DOMAIN nodes, h \in Handles :
        ConnectWithSlotRules(src, tgt, h)
    \/ \E nid \in InputNodeIds, k \in {"image", "text"}, v \in Values :
        AddInputNode(nid, k, v)
    \/ \E nid \in DOMAIN nodes :
        RemoveInputNode(nid)
    \/ \E s \in activeSlots, v \in Values :
        ApplySlotValue(s, v)
    \/ \E ns \in SUBSET AllSlots :
        ReconcileSlots(ns)

Spec == Init /\ [][Next]_vars

\* --- Safety Invariants ---

CoreNodesProtected ==
    /\ COMPOSER_ID \in DOMAIN nodes
    /\ OUTPUT_ID \in DOMAIN nodes
    /\ nodes[COMPOSER_ID].kind = "composer"
    /\ nodes[OUTPUT_ID].kind = "output"

PortTypeCompatibility ==
    \A e \in edges :
        e.target = COMPOSER_ID =>
            /\ e.targetHandle \in activeSlots
            /\ nodes[e.source].kind = SlotKind(e.targetHandle)

SingleSourcePerTargetPort ==
    \A e1, e2 \in edges :
        (e1.target = e2.target /\ e1.targetHandle = e2.targetHandle) => e1 = e2

NoSelfLoops ==
    \A e \in edges : e.source # e.target

=============================================================================
