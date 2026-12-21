# Akriti — Phase Roadmap & Status

At-a-glance status of the implementation phases defined in `Claude.md` §14.
Update this file at the end of every phase. Detailed per-phase reports live in
[`docs/phase-reports/`](phase-reports/).

**Legend:** ✅ complete · 🟡 in progress · ⏸ not started · ⛔ blocked

| # | Phase | Status | Win condition | Report |
|---|-------|--------|---------------|--------|
| 0 | Foundation & technical validation | ✅ complete | PASS — live at [dhawal-pandya.github.io/Akriti](https://dhawal-pandya.github.io/Akriti/) | [phase-0](phase-reports/phase-0.md) |
| 1 | Core posing engine | ✅ complete | PASS — live | [phase-1](phase-reports/phase-1.md) |
| 2 | Pose library & project persistence | ✅ complete | PASS — live | [phase-2](phase-reports/phase-2.md) |
| 3 | Modular deity figure system (multi-arm, hair, crowns) | ✅ complete | PASS — live | [phase-3](phase-reports/phase-3.md) |
| 3.5 | Preset accuracy pass (every preset × both bodies) | ✅ complete | PASS — live | [phase-3.5](phase-reports/phase-3.5.md) |
| 4 | Hands, fingers & mudras | ✅ complete | PASS — live | [phase-4](phase-reports/phase-4.md) |
| 5 | Accessory & object studio | ✅ complete | PASS — live | [phase-5](phase-reports/phase-5.md) |
| 6 | Advanced figure & scene composition | ⏸ | — | — |
| 7 | Export & finishing | ⏸ | — | — |

---

## Phase 0 — Foundation & technical validation ✅

**Happy path:** open the app → see a human model in a 3D viewport → rotate the camera.

| Task | Status |
|------|--------|
| React + Vite + TypeScript scaffold | ✅ |
| Tailwind CSS v4 with light/dark theme tokens | ✅ |
| Three.js + React Three Fiber + Drei viewport | ✅ |
| Zustand stores (figure, workspace) — state is source of truth | ✅ |
| Base human model research & selection (Quaternius UBC, CC0) | ✅ |
| Asset pipeline script (glTF → optimised GLB, WebP textures) | ✅ |
| Canonical rig + UE-mannequin bone mapping | ✅ |
| Skeleton exposed, inspected (rig inspector) & controlled programmatically (rig test pose) | ✅ |
| Orbit / pan / zoom camera (mouse + touch), aspect-aware framing, reset | ✅ |
| WebGL-unavailable fallback, context-loss and model-load error handling | ✅ |
| Vitest + React Testing Library unit tests | ✅ |
| Playwright e2e (desktop + mobile, under `/akriti/` subpath) | ✅ |
| Subpath-ready build (`BASE_PATH`) | ✅ |
| GitHub Pages workflow → `gh-pages` branch (build files only, single orphan commit) | ✅ live, verified in a real browser |
| Docs: PRODUCT, ARCHITECTURE, DATA_MODEL, ASSET_PIPELINE, MOBILE_UX, TESTING, DEPLOYMENT, ADRs | ✅ |
| Phase report + Git commit | ✅ |

**Live:** https://dhawal-pandya.github.io/Akriti/ (deploys on every push to `main`).

**Open items carried forward:** test on a physical phone and in Safari/Firefox;
anatomical joint frames (Phase 1); hair assets (Phase 3/5).

---

## Phase 1 — Core posing engine ✅

**Happy path:** select a shoulder, rotate the arm, adjust an elbow, change the torso posture, inspect from another angle.

| Task | Status |
|------|--------|
| Joint frames: anatomical axes + limits per canonical joint (relaxable) | ✅ |
| Joint selection (tap/click on figure + joint list) | ✅ |
| Rotation gizmo (direct manipulation) | ✅ |
| Inspector sliders (X/Y/Z), same pose state as gizmo | ✅ |
| Reset joint | ✅ |
| Whole-body position / rotation | ✅ |
| Camera view presets (front/back/left/right/top/bottom/¾, free) | ✅ |
| Camera / Edit mode switch (touch-safe) | ✅ |
| Tests + phase report + commit | ✅ |

**Open items:** fingers selectable (Phase 4); gimbal flip on gizmo near ±90°; focus-selected camera action; physical-device testing.

---

## Phase 2 — Pose library & project persistence ✅

**Happy path:** load a standing preset, modify the arm, save the project, refresh, reopen and recover the exact pose.

| Task | Status |
|------|--------|
| Versioned pose & project schema (Zod) | ✅ |
| Pose presets by category (Basic, Everyday, Athletic, Yoga, Dance, Martial arts) | ✅ |
| Apply preset (editable afterwards) | ✅ |
| Undo / redo | ✅ |
| Reset pose, mirror pose | ✅ |
| IndexedDB projects: named, list, rename, duplicate, delete, autosave, recovery | ✅ |
| JSON import / export (project + pose-only) with validation | ✅ |
| Tests + phase report + commit | ✅ |

**Also delivered:** hips offset in pose data (kneel, sit, crouch), grounded presets and "Drop to floor", copy limb to the other side.
**Open items:** multi-tab editing of the same project is last-write-wins; finger poses in presets are rough until Phase 4.

---

## Phase 3 — Modular deity figure system ✅

**Happy path:** start with one human figure, add four additional arms, arrange them around the torso, give them independent poses, and attach different objects.

| Task | Status |
|------|--------|
| Modular limb architecture: `LimbInstance` data, stable ids, `{jointId, limbId?}` joint references (ADR 0004) | ✅ |
| Additional arm attachments: arm cut from the body mesh, cloned skeleton per arm, socket under a torso bone, shoulder cap | ✅ |
| Configurable arm count: add pair / left / right, one-tap 2·4·6·8 fan, remove one or all, runtime cap 16 | ✅ |
| Shoulder attachment transforms: torso joint, offset, mount angle, length (side-symmetric) | ✅ |
| Independent additional-arm rigging and posing (gizmo, sliders, joint list, tap on figure) | ✅ |
| Arm visibility (hidden arms are not pickable) | ✅ |
| Additional-hand attachment: full hand on every extra arm; held objects close the hand | ✅ |
| Modular hairstyles: short, long, jata | ✅ |
| Headwear and crowns: mukut, headband, crescent moon | ✅ |
| Initial accessory attachment system: attach / move / rotate / resize / hide / duplicate / delete / re-attach (ADR 0008) | ✅ |
| Starter held objects: trishul, damaru, lotus, chakra, kapala | ✅ |
| Project format v2 + v1→v2 upgrade; reference validation; pose files carry extra-arm poses | ✅ |
| Undo/redo, autosave, whole-figure mirror cover arms and items | ✅ |
| Library tabs Poses / Arms / Items; arm-mount and item inspectors; mobile flow | ✅ |
| Tests (real-rig unit, domain, e2e happy path desktop + mobile) + phase report + commit | ✅ |

**Open items:** faint seam / rounded cap at the shoulder join; extra arms ignored by "Drop to floor"; finger UI (Phase 4); draping garlands and richer props (Phase 5).

---

## Phase 3.5 — Preset accuracy pass ✅

**Why:** many presets looked slightly wrong (running not athletic, tree arms
in a ballet pose, namaste palms apart on the feminine body). Every preset is
now authored to a written description and **solved on each body's real mesh**
(contacts measured on the skin), then checked visually from five views.

**Happy path:** apply each of the 27 presets on the masculine and the feminine
body, view it from front, side and ¾ plus hand close-ups: it looks right, and
contacts happen (palms touch, feet flat, knees on the floor, legs cross).

| Task | Status |
|------|--------|
| Audit tooling: `npm run audit:presets` renders every preset × both bodies × front / side / ¾ / both hands, plus measurements | ✅ |
| Pose lab (`src/test/rigLab.ts`): real skeleton + skinned mesh in Node — palm surface/normal, sole heights, knee height, skin distance | ✅ |
| Per-body preset values: `bodies` overrides merged by `presetPoseData()`; applied with the current body | ✅ |
| Namaste / prayer: palms flat together at the sternum on both bodies | ✅ |
| Basic: T, A, neutral (arms hang, palms to thighs), relaxed (real contrapposto) | ✅ |
| Everyday: walking (sagittal arm swing, heel strike / toe-off), sitting (hands on thighs), crouching (forearms on knees), kneeling (knees + feet tops on floor), kneel on one knee (forearm across knee), bending (hip hinge) | ✅ |
| Athletic: running (lean, knee drive, toe-off, 90° elbows), star jump, squat (thighs parallel, heels down, arms level), lunge (hands on hips, back knee low), side stretch | ✅ |
| Yoga: tree (palms joined overhead, sole on inner thigh), warrior II (back foot flat, turned in), easy seat (sitting on the floor, shins crossed), prayer | ✅ |
| Dance: aramandi (heels together), chowk, tribhanga (legs crossed, three bends, flute arms), contemporary reach | ✅ |
| Martial: horse stance (fists chambered palms up), guard, front kick, straight punch (centreline, straight wrist) | ✅ |
| Hand shapes: fist thumb wraps the fingers; relaxed and flat thumbs lie by the index | ✅ |
| Automated contact tests on both bodies (`poses.contacts.test.ts`) + per-body fallback hips | ✅ |
| Re-render all sheets, commit and push | ✅ |

**Win condition:** PASS — all 27 presets reviewed on both bodies; required
contacts verified by tests on both bodies; per-body values stored as data.

---

## Phase 4 — Hands, fingers & mudras ✅

**Happy path:** select a hand, apply Abhaya Mudra, adjust individual fingers, mirror the gesture to another hand and save the composition.

| Task | Status |
|------|--------|
| Finger-level rigging exposed for every hand (natural and extra arms): hand editor appears when a wrist or finger joint is selected | ✅ |
| Individual finger controls: per-joint curl / towards thumb–little finger / twist sliders and gizmo; per-finger curl %; spread | ✅ |
| Thumb articulation (3 joints; curl, across palm, twist) | ✅ |
| Wrist controls in the hand editor (wrist sliders + "Wrist" joint button) | ✅ |
| Mudra data schema: name, Sanskrit, description, how it differs, hand shape, arm/wrist placement, intended hand, one/both hands, per-body overrides, sources (ADR 0009) | ✅ |
| Starter mudra library: Abhaya, Varada, Anjali, Chin, Jnana, Dhyana, Vitarka (sourced; Chin/Jnana naming disagreement stated) + basic shapes Relaxed, Flat, Fist, Grip | ✅ |
| Apply a mudra to any hand (optionally with its customary arm placement), then edit it | ✅ |
| Mirror / copy a hand to any other hand (with or without the wrist) | ✅ |
| Hand pose reset (fingers only, or fingers + wrist) | ✅ |
| Save custom hand configurations ("My hands", IndexedDB v2) + export / import as a file | ✅ |
| Mudras solved and verified on both bodies' real meshes (`mudras.contacts.test.ts`) | ✅ |
| Tests + phase report + commit | ✅ |

**Also delivered:** readable finger joint names ("Right ring finger (tip joint)"); remove button on every item row; crescent moon rebuilt as a true tapering crescent, horns up, on the figure's left.
**Win condition:** PASS — see [phase-4 report](phase-reports/phase-4.md).
**Open items:** fingers are picked from the hand editor, not by tapping the mesh (too small to hit reliably); Dhyana's thumbs-touching (Buddhist) variant not built in; mudra library is a starter set.

---

## Phase 5 — Accessory & object studio ✅

**Happy path:** create a multi-armed figure, add a crown, hairstyle, garland, skull bowl and trident, assign objects to hands and adjust their placements.

| Task | Status |
|------|--------|
| Asset catalogue UI: searchable (names, Sanskrit names, deities), categorised; on desktop and in the mobile drawer | ✅ |
| Crowns and hair variants: + karanda mukuta, peacock feather, bun, braid. All hair and headwear fitted to each body's measured skull (natural hairline; long hair draped over the back) | ✅ |
| Necklace, rudraksha mala, flower garland, mund mala, serpent: chest mount, draped on each body's mesh (never cutting the skin) | ✅ |
| Trishul, damaru, bow, arrow, sword, lotus, kapala, chakra + gada, shankha, parashu, vajra, ankusha, pasha, shield, spear, pustaka, kalasha (33 items) | ✅ |
| Resize handle on the figure (Move / Rotate / Resize gizmo), Size slider first | ✅ |
| Visual audit of every item on both bodies (`npm run audit:items`): grips solved per body so shafts sit in the fist; bow string faces the archer; shield faces out; chakra stands on the fingertip; open-hand items on a cupped palm | ✅ |
| Attach / detach (into the scene) / move / rotate / scale / duplicate / delete / visibility | ✅ |
| Independent scene placement of objects (project v3 `scene.objects`, undoable, saved, exported) | ✅ |
| Lazy loading of file-based assets | n/a: every item is procedural and built on first use; no file-based items yet |
| Tests + phase report + commit | ✅ |

**Also delivered:**
- **Mudras library tab:** apply any mudra or basic shape to any hand.
- **New basic shapes with arm placements:** Grip (shaft upright) and Cupped (palm up).
- **Body switch refits held items** and grips still at their defaults.
- **Eyebrows** near-black in both material modes.

**Win condition:** PASS. See the [phase-5 report](phase-reports/phase-5.md).

**Open items:**
- Hair and garlands are fitted in the rest pose. They follow their joint rigidly, so a strongly bent head or torso can make long hair or a long garland cut into the body.
- Items on a resized extra arm keep their real size, but their offset is not scaled.

---

## Phase 6 — Advanced figure & scene composition ⏸

**Happy path:** create a composition containing three figures, pose them independently, arrange them in the scene and view the result from several perspectives.

| Task | Status |
|------|--------|
| Multiple body types (male, female, neutral; heights, proportions, builds) | ⏸ (masculine + feminine bodies exist since Phase 0) |
| Figure duplication | ⏸ |
| Up to three figures per composition | ⏸ |
| Whole-figure transforms per figure | ⏸ (single figure done in Phase 1) |
| Multi-figure selection | ⏸ |
| Scene object hierarchy (outline) | ⏸ |
| More lighting presets | ⏸ |
| Background controls | ⏸ |
| Grid and floor controls | ⏸ (grid toggle exists) |
| Orthographic and perspective views | ⏸ |
| Measurement and angle guides | ⏸ |
| Tests + phase report + commit | ⏸ |

**Win condition:** up to three figures coexist; each keeps independent pose data; whole-figure transforms do not corrupt joint transforms; scene state persists; performance acceptable on supported mobile hardware.

---

## Phase 7 — Export & finishing ⏸

**Happy path:** build a deity composition, save it, export a PNG, export a GLB, open the exported project in a fresh browser session and reproduce the original scene.

| Task | Status |
|------|--------|
| High-quality PNG export | ⏸ |
| Transparent-background export | ⏸ |
| GLB / glTF export (figure, arms, accessories, transforms) | ⏸ |
| Complete project export | ⏸ (JSON export since Phase 2) |
| Pose-only export | ⏸ (since Phase 2; extra-arm poses since Phase 3) |
| Import validation improvements | ⏸ |
| Asset portability improvements (user-imported assets) | ⏸ |
| Export settings | ⏸ |
| Polish: mobile usability, loading states, error handling, empty states, accessibility, performance, visual consistency | ⏸ |
| Tests + phase report + commit | ⏸ |

**Win condition:** exports are valid; imported projects reproduce the original composition; no required backend; all core workflows work on desktop and mobile; GitHub Pages deployment succeeds.
