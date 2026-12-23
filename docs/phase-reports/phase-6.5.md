# Phase 6.5 report — Action poses & starter scenes

```text
PHASE: 6.5 — Action poses & starter scenes
STATUS: COMPLETE

IMPLEMENTED:
- Action, Together and Iconography poses written as targets and solved on
  both bodies' real meshes (actionPoses.ts → actionPoses.data.ts). Targets
  cover the wrist position, the elbow direction, which way the weapon or
  palm faces, a second hand on a two-handed weapon, and anchors inside the
  figure (the arrow's nock at the cheek):
  - Action (17): sword guard, bow draw, leaping strike, flying kick,
    overhead swing, mace swing, thrust, shield block, two-handed ready,
    dodge, recoil, kneeling archer, fallen, leaping blow, high shield,
    victory, pierce;
  - Together (14): blessing, kneeling and bowing with folded hands, pranam,
    embrace, feeding a sweet, arm round a shoulder or waist, leading and
    following by the hand, back to back, carrying a child on the shoulders
    and riding on them;
  - Iconography: Nataraja-inspired dance, Durga slaying, Mahisha fighting
    back, and Apasmara (prone), each with its source;
  - leaps are stored at their airborne height, and hair and malas float
    upward while in the air;
  - poses declare the items they hold, put into empty hands when applied.
- The pose solver keeps arms out of the body (a collision-capsule penalty),
  and a new test checks every pose preset on both bodies for limbs inside
  the body. The archer's drawing hand now sits beside the cheek, not in the
  neck.
- New in-house weapons and items: talwar, katar, staff, drawn bow with
  nocked arrow, laddu, agni (flame on the palm), prabha (ring of fire).
  Every striking weapon has a shared `strike` point.
- Contacts between figures (`scene.links`, ADR 0015):
  - a palm, sole or held item's point reaches the skin, a palm or an item of
    another figure; only the reaching limb moves;
  - solved on the real meshes; every figure registers a probe, so contacts
    work between figures that are not being edited;
  - the keeper re-makes a contact that no longer holds after a body or shape
    change, a figure moved, a held item swapped, or a project opened.
    Posing by hand never fights a contact;
  - the Scene tab lists contacts: Touching or how far apart, Re-make,
    Remove.
- 22 starter scenes as templates (`data/scenes/sceneTemplates.ts`), built
  into a fresh project with new ids each time; the template never changes.
  All use studio lighting.
  - One figure: swordsman, archer, leaping strike, trishul, mace,
    Nataraja-inspired dance with prabha, damaru and agni.
  - Action: sword duel, leaping duel, archer and spearman, three-way fight,
    one against two, victory over a fallen foe.
  - Together: ashirwad (the receiver bows standing with folded hands),
    pranam, embrace, led by the hand, feeding a sweet, friends side by side,
    back to back, and a child on a parent's shoulders (child proportions:
    a bigger head on a smaller body).
  - Iconography: Durga and Mahishasura, Nataraja with Shivakami and a
    devotee. Both are labelled "inspired by" and name their sources.
- Nataraja and Durga compared with real bronzes and reworked:
  - Nataraja (Met 1987.80.1): both knees deeply bent; the raised leg swung
    across with its foot hanging in front of the standing leg; the back
    arms bent at the elbow, holding the damaru and the flame on an
    upturned palm; abhaya, and the gaja hand drooping toward the raised
    foot; the ring of fire close behind;
  - Durga (Met 1986.498, 38418): each of the eight arms solved on its own
    toward its own point, spread high, level and low and alternately
    forward and back, so no two weapons cross. The chakra spins on a
    raised index finger. She springs at Mahishasura, who wears buffalo
    horns and fights back, and her trishul strikes his chest.
  - Extra arms in scenes hang unturned behind the shoulder (`BEHIND`), so
    each is solved with the base-arm solver. Solved arms take an optional
    wrist-flex target. Items can be held on a raised index finger (hold
    `point`).
- More hairstyles: crew cut, side part, swept back, tousled, shoulder
  length, top knot, shikha and dreads. The jata has more, finer dreads.
  The flowing locks were removed. Short styles hug the scalp, and every
  style has a solid fallback. Body → Hair groups the styles (Short / Long
  and loose / Tied and braided / Traditional) and has a None button.
- Library → Scene has two sub-tabs:
  - New scene: Blank scene, the figure outline, contacts, look and guides;
  - Presets: the gallery with thumbnails, grouped One figure / Action /
    Together / Iconography. A phone lists one-figure scenes.
  Settings → Project → "Start from a scene…" opens Presets. `?scene=<id>`
  links open a scene once.
- Hand picker: choosing a held item asks which hand. The selected arm's hand
  is suggested first, else the first free hand. The new item replaces what
  that hand held and re-shapes the hand, as one undo step.
- Fixes:
  - an `asHistoryStep` is now always one undo step. Removing a figure when
    the next one had a body shape used to split into two steps;
  - the contacts list re-measures when a figure finishes loading;
  - Nataraja's raised thigh now respects the joint limit.

TESTS:
- Unit (Vitest): 559 pass, 1 skipped (see TESTING.md, Phase 6.5). New or changed:
  - actionPoses.generate.test.ts: every spec on both bodies (wrist, angle,
    elbow, anchors, grips, ground contacts, airborne height, no arm in the
    body);
  - poses.collision.test.ts: every pose preset on both bodies;
  - sceneTemplates.test.ts: valid documents, fresh ids, template unchanged,
    items present, phone list, and every scene's contacts solved on the
    real meshes (all within 15 mm; most 0–1 mm);
  - links.test.ts: saved and read back, missing figures rejected, removed
    with a figure and restored on undo, Remove as one undo step;
  - itemStudio.test.ts: holdInHand replaces, re-shapes, and undoes in one
    step;
  - poses.contacts.test.ts: the fallback hips allow for airborne poses.
- End-to-end (Playwright, desktop and phone): 76 pass (58 skipped: tests for the other layout).
  - New phase65.spec.ts:
    - a duel from Presets: the contact holds, is re-made after a heavier
      body and a gada swap, survives a reload, and the template is
      unchanged;
    - `?scene=` links, contact removal and undo, sources;
    - the hand picker;
    - Settings → Start from a scene;
    - phone: one-figure presets, and the sheet steps aside.
  - Older specs: addAsset uses the picker's suggested hand.
- Every scene rendered from several views and reviewed; thumbnails with
  `npm run thumbs:scenes`.

HAPPY PATH (desktop):
- Library → Scene → Presets → Leaping duel. The attacker is in the air with
  hair lifting, and the blade meets the shield.
- Body → Type → Heavy for the attacker: the contact is re-made.
- Items → Gada → Right hand: it replaces the sword and lands on the shield.
- Reload: everything is back. Opening the preset again gives the sword.

WIN CONDITION: PASS
- Every scene opens on desktop, and every single-figure starter on a phone.
- Contacts hold within tolerance, including after body type changes.
- Editing never changes a template.
- Scenes survive save, reload and export (project JSON includes links).

KNOWN LIMITATIONS:
- Collision between two figures is not checked: placements are tuned so
  figures do not overlap, but moving one into another is allowed.
- Contacts are kept after deliberate changes, not continuously; posing by
  hand can pull one apart until Re-make.
- The child is an adult mesh with child proportions; faces are adult.
- A few contacts sit up to 15 mm from the surface (friends, hug), within
  tolerance.
- Iconographic scenes are approximations for reference, not canonical.
- No real phone was measured.

ARCHITECTURAL DECISIONS:
- ADR 0015: contacts as data, solved on the real meshes and kept by a
  keeper; templates name presets, items and body types instead of storing
  finished projects.
- Pose specs are targets, solved offline by a test and stored as data, so
  the app ships plain angles.

FILES / MODULES CHANGED:
- New:
  - types/link.ts;
  - engine/posing/figureLinks.ts;
  - engine/scene/figureProbes.ts;
  - features/scenes/ (linkActions, sceneDocument, tests);
  - data/scenes/sceneTemplates.ts;
  - data/presets/actionPoses.ts, actionPoses.data.ts and their tests;
  - test/poseAuthoring.ts;
  - components/panels/ScenePresets.tsx;
  - scripts/render-scene-thumbs.mjs;
  - public/thumbs/scenes/;
  - e2e/phase65.spec.ts;
  - ADR 0015.
- Changed:
  - stores: compositionStore, historyStore, workspaceStore;
  - features: projectService, projectDocument, compositionActions,
    attachmentActions, poseActions, contactActions;
  - persistence/schemas.ts (links);
  - data: catalogue, weaponBuilders, assetKit, poses;
  - engine/scene/FigureModel.tsx (airborne drape);
  - panels: SceneTab, ItemsTab; dialogs: SettingsDialog, ProjectSection;
  - main.tsx;
  - docs: PHASES, ARCHITECTURE, DATA_MODEL, TESTING, MOBILE_UX.

NEXT PHASE:
- Phase 7: export and finishing (PNG, transparent PNG, GLB, import
  validation, export settings, polish).

RESUME INSTRUCTIONS:
- npm install; npm run dev; npx vitest run; npx playwright test.
- Read docs/PHASES.md (Phase 7 table).
```
