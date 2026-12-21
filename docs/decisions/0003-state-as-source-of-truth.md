# ADR 0003 — Application state is the source of truth; the scene is a projection

- **Status:** Accepted (Phase 0)
- **Date:** 2026-12-21

## Decision

- Composition state lives in **Zustand stores** as plain, serialisable data
  (`figureStore`: body model ID + pose; `workspaceStore`: view preferences and
  settled camera state).
- React Three Fiber components **read** the stores and project them onto
  Three.js objects (`FigureModel` applies the pose to the bound skeleton in a
  layout effect). They never write pose data back.
- The renderer only reports *facts about loading* (`reportModelReady`,
  `reportModelError`) and the *settled camera* (debounced after motion stops).
- Three.js objects are never stored in Zustand and never serialised.

## Consequences

- Save/load, undo/redo (Phase 2) and import/export operate on store data only.
- Domain logic (rig binding, pose application, framing) is tested without WebGL.
- `frameloop="demand"`: frames render only when state or the camera changes —
  important for mobile battery life. Anything that mutates the scene must call
  `invalidate()`.
