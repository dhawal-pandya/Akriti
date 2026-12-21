# Phase 3.5 report — Preset accuracy pass

```text
PHASE: 3.5 — Preset accuracy pass (every preset × both bodies)
STATUS: COMPLETE

IMPLEMENTED:
- Per-body preset values: `PosePreset.bodies` overrides, merged by
  `presetPoseData(preset, bodyModelId)`; the Poses tab applies the values for
  the current body. Per-body fallback hips heights.
- Pose lab (src/test/rigLab.ts): real skeleton + skinned mesh in Node with
  skin measurements (palm, soles, knees, skin distance, lowest point). All 27
  presets were re-authored from written descriptions by solving targets on
  each body (contacts, limb directions, flat feet), then reviewed from front,
  side, ¾ and both hand close-ups on both bodies.
- Notable fixes: running (forward lean, knee drive, toe-off, 90° elbows,
  sagittal arm swing); tree (straight arms, palms joined overhead, sole on the
  inner thigh); prayer (palms flat together on both bodies); easy seat (sits on
  the floor, shins crossed); sitting / kneeling / lunge / crouch contacts;
  walking arm swing; contrapposto; warrior II back foot; aramandi heels
  together; tribhanga crossed legs and flute arms; horse-stance chamber;
  punch to the centreline with a straight wrist.
- Hand shapes: fist thumb wraps across the fingers; relaxed and flat thumbs
  rest along the index finger.
- Joint limits: shoulder swing back to −90°, hip external rotation to 60°
  (ADR 0005 amendment).
- Audit tooling: `npm run audit:presets` (renders + metrics); e2e hook
  `lookAtJoint` for close-ups.

TESTS:
- poses.contacts.test.ts (both bodies): fallback hips, prayer, tree, flat
  feet, knees on floor, seated, hands on thighs/knees/hips, running.
- poses.test.ts: schema + limits on every body's merged values; overrides.
- e2e phase3-5.spec.ts: per-body prayer values; hands meet on both bodies.
- Vitest all green; Playwright 38 passed, 24 skipped (device-specific).

HAPPY PATH:
- Each preset applied on Masculine and Feminine and viewed from five angles:
  PASS (audit sheets reviewed).

WIN CONDITION:
- PASS

KNOWN LIMITATIONS:
- Switching body does not re-apply the last preset; re-apply it to get the
  new body's values.
- Easy seat: knees sit fairly high (stiff-hipped seat) within the hip limits.
- Crouch and a few deep poses show minor skinning creases at elbows/knees
  (a property of the source meshes).
- Traditional forms remain approximations (labelled in the UI).

ARCHITECTURAL DECISIONS:
- Presets stay plain data; per-body values are data, not code.
- ADR 0005 amended for the two widened limits.

FILES / MODULES CHANGED:
- src/data/presets/poses.ts, poses.test.ts, poses.contacts.test.ts
- src/components/panels/PoseLibraryPanel.tsx
- src/engine/rigging/jointFrames.ts, src/engine/scene/TestHooks.tsx
- src/test/rigLab.ts, scripts/audit-presets.mjs, e2e/*
- docs: PHASES, DATA_MODEL, TESTING, ADR 0005, this report

NEXT PHASE:
- Phase 4 — Hands, fingers & mudras.

RESUME INSTRUCTIONS:
- npm install; npm test; npx playwright test; start Phase 4 from docs/PHASES.md.
```
