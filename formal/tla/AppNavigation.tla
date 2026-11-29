--------------------------- MODULE AppNavigation ----------------------------
(*
 * Formal TLA+ specification for src/store/editor-store.ts
 * Models studio navigation modes and lastWorkspaceMode preservation:
 *   - studioMode: "home" | "flow" | "editor" | "review"
 *   - homeView: "compositions" | "new"
 *   - lastWorkspaceMode: "flow" | "editor"
 *   - returnToStudio restores lastWorkspaceMode when returning from "review" or "home"
 *)

VARIABLES
    studioMode,         \* "home" | "flow" | "editor" | "review"
    homeView,           \* "compositions" | "new"
    lastWorkspaceMode   \* "flow" | "editor"

vars == <<studioMode, homeView, lastWorkspaceMode>>

StudioModes == {"home", "flow", "editor", "review"}
WorkspaceModes == {"flow", "editor"}
HomeViews == {"compositions", "new"}

TypeOK ==
    /\ studioMode \in StudioModes
    /\ homeView \in HomeViews
    /\ lastWorkspaceMode \in WorkspaceModes

Init ==
    /\ studioMode \in StudioModes
    /\ homeView \in HomeViews
    /\ lastWorkspaceMode = IF studioMode = "editor" THEN "editor" ELSE "flow"

SetStudioMode(m) ==
    /\ m \in StudioModes
    /\ studioMode' = m
    /\ lastWorkspaceMode' = IF m \in WorkspaceModes THEN m ELSE lastWorkspaceMode
    /\ UNCHANGED homeView

SetHomeView(v) ==
    /\ v \in HomeViews
    /\ homeView' = v
    /\ UNCHANGED <<studioMode, lastWorkspaceMode>>

ReturnToStudio ==
    /\ studioMode' = lastWorkspaceMode
    /\ UNCHANGED <<homeView, lastWorkspaceMode>>

Next ==
    \/ \E m \in StudioModes : SetStudioMode(m)
    \/ \E v \in HomeViews : SetHomeView(v)
    \/ ReturnToStudio

Spec == Init /\ [][Next]_vars

\* --- Safety Invariants ---

LastWorkspaceModeAlwaysValid ==
    lastWorkspaceMode \in WorkspaceModes

ActiveWorkspaceSynced ==
    studioMode \in WorkspaceModes => lastWorkspaceMode = studioMode

\* --- Temporal Properties ---

ReturnFromReviewRestoresWorkspace ==
    [][(studioMode = "review" /\ ReturnToStudio) =>
        (studioMode' = lastWorkspaceMode /\ studioMode' \in WorkspaceModes)]_vars

=============================================================================
