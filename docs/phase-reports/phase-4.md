# Phase 4 report — Hands, fingers & mudras

```text
PHASE: 4 — Hands, fingers & mudras
STATUS: COMPLETE

IMPLEMENTED:
- Hand editor in the joint inspector, shown when a wrist or finger joint
  is selected, on the natural hands and on every extra arm:
  - Mudras & shapes: 7 mudras plus 4 basic shapes, an info card with
    sources, and "Also place the arm".
  - Fingers: a Wrist button, per-joint buttons (1 = base, 3 = tip) that
    select the joint for sliders and gizmo, a curl % per finger and thumb,
    and a spread control.
  - Copy, reset & save: copy the hand to any other hand (with or without
    the wrist), reset fingers or the whole hand, and "My hands"
    (save / apply / delete / export / import).
- Finger joints have readable names, e.g. "Right ring finger (tip joint)".
  The finger side-axis is labelled "Towards thumb / little finger".
- Mudra data (src/data/mudras/mudras.ts):
  - Abhaya, Varada, Anjali, Chin, Jnana, Dhyana, Vitarka.
  - Each has a Sanskrit name, a description, how it differs from similar
    gestures, the customary hand, and sources.
  - The Chin/Jnana palm-direction disagreement is stated, not settled.
  - Shapes and placements were solved per body on the real meshes (pose lab)
    and reviewed in renders from front, side and close-up.
- Shared side-less hand shapes (src/data/presets/handShapes.ts), used by
  presets, mudras and the editor.
- handActions.ts: applyMudra, applyHandShape, copyHand, resetHand,
  setFingerCurl / fingerCurl, setFingerSpread. Each is one store update and
  one undo step, with limits respected.
- Persistence: IndexedDB version 2 adds a `hands` store; `akriti.hands`
  file format with Zod validation (ADR 0009).
- Also fixed:
  - the crescent moon is now a true tapering crescent, horns up, on the
    figure's left with the horns tilted outward (the user's choice);
  - every item row in "On this figure" has a remove button.

TESTS:
- Vitest: 22 files, 230 tests pass (new: mudras.contacts.test.ts, 25
  checks on real meshes; handActions.test.ts, 19 tests).
- Playwright: all specs pass. phase4.spec.ts has 3 desktop tests and 1
  touch test, stable over 3 repeats.
- Typecheck and production build OK.

HAPPY PATH:
- Select Right arm → Wrist, then tap Abhaya: the arm rises, palm out,
  fingers up.
- Curl the little finger; select ring joint 3 and set it.
- Copy the hand to the Left hand.
- Autosave, refresh: both hands are identical to before. (Automated in
  e2e/phase4.spec.ts.)

WIN CONDITION: PASS
- Individual finger joints are controllable: per-joint sliders and gizmo,
  plus per-finger curl.
- Mudras produce reproducible hand configurations: data-driven and
  verified on both meshes.
- Mudras apply to different hands: left, right, extra arms; two-handed
  mudras set both hands.
- Mudra configurations survive save/load: they are pose data (e2e
  reload test).
- Users can save their own hand configurations: "My hands" in IndexedDB,
  exportable.

KNOWN LIMITATIONS:
- Finger joints are chosen in the hand editor; they are not tap-pickable on
  the mesh (too small for touch).
- Projects store rotations, not the mudra's name.
- The arm placements for Chin, Jnana and Dhyana assume a cross-legged seat.
- Dhyana's thumbs-touching variant (Buddhist) is not built in.
- The starter library has 7 mudras; dance hastas (e.g. pataka, tripataka)
  are future work.
- Switching body does not re-apply a mudra; apply it again to get the
  values for the new body.

ARCHITECTURAL DECISIONS:
- ADR 0009: side-less hand shapes; mudras as data with optional arm
  placement and per-body overrides; applying writes plain pose data;
  "My hands" in IndexedDB v2 and an `akriti.hands` file.

FILES / MODULES CHANGED:
- src/data/mudras/ (new): mudras.ts, mudras.contacts.test.ts
- src/data/presets/handShapes.ts (shared shapes), poses.ts (uses them)
- src/features/posing/handActions.ts (+test); src/features/mudras/handLibrary.ts
- src/persistence/database.ts (v2), handSchemas.ts,
  repositories/handRepository.ts
- src/components/panels/HandEditor.tsx (new), JointInspector.tsx,
  ItemsTab.tsx
- src/engine/rigging/canonicalRig.ts (finger labels), jointFrames.ts
  (axis label)
- src/engine/attachments/proceduralAssets.ts (crescent)
- e2e/phase4.spec.ts; docs (PHASES, DATA_MODEL, TESTING, ADR 0009, this
  report)

NEXT PHASE:
- Phase 5: accessory and object studio. More weapons and props, malas,
  detach into the scene, a resize handle on the figure, a visual audit of
  every item on both bodies.

RESUME INSTRUCTIONS:
- npm install
- npm test
- npm run test:e2e
- Read docs/PHASES.md, then start Phase 5's task list.
```
