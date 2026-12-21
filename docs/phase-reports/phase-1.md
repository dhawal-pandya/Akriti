# Phase 1 report — Core posing engine

```text
PHASE: 1 — Core posing engine
STATUS: COMPLETE
```

## Implemented

- **Joint frames** (ADR 0005): every joint rotates about the figure's rest-pose
  axes carried by its parent; stored values are anatomical and side-symmetric
  with per-joint labels, limits, signs, Euler order and display order.
- **Rig identification & hierarchy mapping** extended: bone→joint reverse
  lookup, parent rest rotations in figure space.
- **Joint selection:** tap/click on the skinned mesh (skin-weight picking,
  correct for posed limbs) and a grouped joint list; selected-joint marker; tap
  empty space or Esc to deselect.
- **Direct manipulation:** rotation gizmo (TransformControls on a proxy) with
  Joint/World axes; larger handles on touch screens.
- **Inspector manipulation:** per-axis slider + numeric field + ±1° steps,
  anatomical labels, limit-aware ranges; **Reset joint**, **Reset limb**;
  anatomical limits toggle (re-clamps when re-enabled).
- Gizmo and inspector share one code path (`poseActions`).
- **Whole-body positioning:** separate figure transform (move / rotate gizmo +
  sliders + reset), never mixed with joint rotations.
- **Camera presets:** Front, Back, Left, Right, Top, Bottom, Front-left,
  Front-right, Default; smooth 280 ms transitions; views follow the figure's
  position and facing; residual orbit momentum is drained before transitions.
- **Camera / Edit mode** separation with explicit touch rules (Edit: one finger
  never moves the camera; two fingers zoom + rotate).
- Mobile: inspector sheet sits below the viewport (figure stays visible);
  selection controls pinned while the list scrolls.

## Tests

- `npm run typecheck`: clean.
- `npm test`: **94 / 94** (11 files), incl. anatomical behaviour on both real rigs.
- `npm run test:e2e`: **25 passed, 11 skipped by design** (device-specific
  specs), desktop Chrome + Pixel 7 emulation under `/akriti/`; camera specs
  repeated 12× without failure.

## Happy path

Select a shoulder (click on the mesh) → rotate the arm (gizmo, then sliders) →
bend the elbow → bend the torso → view from Left: the pose is unchanged.
Verified automatically (e2e) and visually (desktop + mobile screenshots).

## Win condition

| Criterion | Result |
|---|---|
| Joint changes visibly deform the figure | **PASS**: canvas changes; anatomy tests on real rigs |
| Gizmos and inspector controls update the same state | **PASS**: shared `poseActions`; e2e uses both on one joint |
| Switching camera perspectives does not alter the pose | **PASS**: unit + e2e across all 8 views |
| Resetting a joint works | **PASS**: reset joint and reset limb (unit + e2e) |
| No major rig deformation errors in tested poses | **PASS** (visual review of shoulder, elbow, spine, hip, knee poses on both models; no candy-wrapping or detachment observed) |
| Touch interaction works on mobile | **PASS** on Pixel 7 emulation (tap select, mode-gated drags, pinch, sliders); physical device still untested |

## Known limitations

- Fingers and toes are rigged and have frames but are not selectable yet (Phase 4).
- Euler representation can flip near ±90° on a joint's middle axis while
  dragging the gizmo (same pose, slider values jump).
- No undo/redo yet (Phase 2); gizmo drags will need grouping into one history step.
- No "focus selected joint" camera action and no orthographic camera yet
  (orthographic is Phase 6).
- On mobile the figure appears smaller once the inspector opens (viewport
  shrinks; framing is not recomputed automatically, Reset camera re-frames).
- Joint limits are artistic approximations.
- Not yet tested on physical phones, Safari or Firefox.

## Architectural decisions

- ADR 0005 — Joint frames (supersedes ADR 0002's bone-local semantics).
- All joint edits go through `features/posing/poseActions.ts`.
- Gizmos manipulate proxies; the store remains the source of truth.

## Files / modules

New: `engine/rigging/jointFrames.ts`, `engine/picking/jointPicking.ts`,
`engine/camera/views.ts`, `engine/scene/Manipulators.tsx`, `engine/scene/TestHooks.tsx`,
`features/posing/poseActions.ts`, `types/figure.ts`, `components/controls/*`,
`components/panels/{InspectorPanel,JointInspector,FigureInspector,JointList,RigInfo}.tsx`,
`components/layout/{ModeSwitch,ViewsMenu}.tsx`, `e2e/phase1.spec.ts`, `src/test/glbSkeleton.ts`.
Changed: `rigBinding.ts`, `FigureModel.tsx`, `CameraRig.tsx`, `Viewport.tsx`, stores, App.
Removed: Phase 0 rig-test pose and `RigInspectorPanel`.

## Next phase

Phase 2 — Pose library & project persistence: pose schema (Zod, versioned),
presets by category, undo/redo, reset/mirror pose, IndexedDB projects with
autosave, JSON import/export.

## Resume instructions

`npm install && npx playwright install chromium`, then
`npm run typecheck && npm test && npm run test:e2e`. Read ADR 0005 before
touching pose data.
