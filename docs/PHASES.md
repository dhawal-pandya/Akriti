# Akriti — Phase Roadmap & Status

At-a-glance status of the implementation phases defined in `Claude.md` §14.
Update this file at the end of every phase. Detailed per-phase reports live in
[`docs/phase-reports/`](phase-reports/).

**Legend:** ✅ complete · 🟡 in progress · ⏸ not started · ⛔ blocked

**Roadmap 2** (the Gallery, clothing and creatures; on the `gallery` branch) is in [`PHASES2.md`](PHASES2.md).

| # | Phase | Status | Win condition | Report |
|---|-------|--------|---------------|--------|
| 0 | Foundation & technical validation | ✅ complete | PASS — live at [dhawal-pandya.github.io/Akriti](https://dhawal-pandya.github.io/Akriti/) | [phase-0](phase-reports/phase-0.md) |
| 1 | Core posing engine | ✅ complete | PASS — live | [phase-1](phase-reports/phase-1.md) |
| 2 | Pose library & project persistence | ✅ complete | PASS — live | [phase-2](phase-reports/phase-2.md) |
| 3 | Modular deity figure system (multi-arm, hair, crowns) | ✅ complete | PASS — live | [phase-3](phase-reports/phase-3.md) |
| 3.5 | Preset accuracy pass (every preset × both bodies) | ✅ complete | PASS — live | [phase-3.5](phase-reports/phase-3.5.md) |
| 4 | Hands, fingers & mudras | ✅ complete | PASS — live | [phase-4](phase-reports/phase-4.md) |
| 5 | Accessory & object studio | ✅ complete | PASS — live | [phase-5](phase-reports/phase-5.md) |
| 5.3 | Adaptive poses, body collision & in-browser fitting | ✅ complete | PASS — live | [phase-5.3](phase-reports/phase-5.3.md) |
| 5.5 | Body types & sculpting | ✅ complete | PASS — live | [phase-5.5](phase-reports/phase-5.5.md) |
| 5.8 | Hair & flowing items | ✅ complete | PASS — live | [phase-5.8](phase-reports/phase-5.8.md) |
| 6 | Advanced figure & scene composition | ✅ complete | PASS — live | [phase-6](phase-reports/phase-6.md) |
| 6.2 | Simpler workspace & hand gestures | ✅ complete | PASS — live | [phase-6.2](phase-reports/phase-6.2.md) |
| 6.5 | Action poses & starter scenes | ✅ complete | PASS — live | [phase-6.5](phase-reports/phase-6.5.md) |
| 7 | Export & finishing | ✅ complete | PASS — live | [phase-7](phase-reports/phase-7.md) |
| — | Post-roadmap review: scenes, first-time use, polish | 🟡 for your approval: all 16 improvements built and tested on the `gallery` branch (28 Dec) | PASS — 1,198 unit tests, 135 browser tests (laptop and phone) | [post-roadmap-review](phase-reports/post-roadmap-review.md) |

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

## Roadmap extension (planned 2026-12-22)

After Phase 5, four phases were added at the user's request: 5.3, 5.5, 5.8
and 6.5. Body types moved from Phase 6 into 5.5.

**Decisions (user, 2026-12-22):**

- **Bodies are built in-house.** No new third-party meshes: no paid packs, no
  MakeHuman. Every body type is our own code and data on top of the two CC0
  bodies we already ship. The public repository then carries nothing with
  distribution terms. When a shape needs something the bodies lack, we build
  it.
- **Fluid items too.** The pose-aware drape planned for hair also covers
  malas, garlands, ropes, and anything else that can hang or flow.
- **Figure limits.**
  - **Desktop and laptop:** 3 figures. Raising it to 5 later needs poses
    designed for five figures to test with.
  - **Mobile:** 1 figure. Raise it later only if measurements allow.

**Why this order:**

- **5.3 first.** Every pose, mudra and item is solved for each body by hand
  today. The 27 presets alone carry 49 hand-solved values for the feminine
  body. Grips, hand points, and the skull, hair and garland fits are also
  per body. Phase 5.3 makes them adapt to the body they are on, so the body
  types and sculpting of 5.5 need no hand-tuning.
- **5.5** adds the bodies themselves, built on 5.3's adaptive poses and
  fitting.
- **5.8** reuses the in-browser drape from 5.3 for hair and fluid items, on
  the posed, sculpted body.
- **6.5** needs several figures (6), weapons (5), wind (5.8) and contact
  solving (5.3).

Each phase still ends with:

- tests;
- a manual happy path;
- a report;
- a commit;
- a live deploy.

---

## Phase 5.3 — Adaptive poses, body collision & in-browser fitting ✅

**Goal:** every pose, mudra and item adapts to the body it is on. New body
shapes then cost no hand-tuning.

**Happy path:**

1. On the masculine body, apply Namaste and nudge an elbow.
2. Apply Chin mudra to the left hand.
3. Switch to the feminine body. The palms still meet, thumb and index still
   touch, the trishul is still in the fist, and the garland re-drapes.
4. Undo returns to the masculine body in one step.

| Task | Status |
|------|--------|
| **Contacts as data:** presets and mudras declare what must touch (palms together, sole on the inner thigh, foot flat on the floor, knee on the floor, hand on the knee, thumb tip to index tip) and which joints may move to achieve it | ✅ |
| **Runtime contact solver:** on the real skinned mesh, in the browser. It is deterministic, and projects store the solved angles so they reopen identically. | ✅ |
| **Body parts stay out of the body** (user request, 2026-12-22). Joint limits stop impossible angles; this stops a limb passing into the body. Each body part is approximated by capsules fitted to the real mesh when the body loads (torso, head, upper arm, forearm, hand, thigh, shin, foot), so checks take well under a millisecond. When a gizmo drag, slider or solver would push one part into another beyond a small tolerance, the joint stops at the surface. **Touching is allowed:** hand on chest, palms together, sole on thigh. Covers extra arms, except where an arm joins the torso. On by default, and turned off by the same switch as the joint limits for artistic poses. Every preset and mudra is checked free of penetration. **Built:** tapered capsules fitted when the body loads; sliders, gizmos and extra arms stop at the surface; moving out of an overlap is always allowed; every preset is checked on both bodies (no part through another). | ✅ |
| **Camera stays outside the body** (user request, 2026-12-22). Tapping a body part centres the view on it, and tapping the background deselects and re-centres on the figure. Zoom goes towards the cursor, and the camera stops 15 cm outside the body's collision capsules. | ✅ |
| **Corner joint handle** (user request, 2026-12-22). In Edit mode the selected joint's rotation rings are drawn in a panel in the viewport's lower-right corner, which turns with the camera and shows a needle along the bone. The body shows only the yellow marker, so the handle is never hidden by the figure or too small to grab. The inspector's "Joint handle" setting (Corner / On body) brings back the on-body rings. Items and the whole figure keep their on-body move handles. | ✅ |
| Switching body re-solves contacts (fixes the Phase 4 limitation "switching body does not re-apply a mudra"), in one undo step | ✅ |
| Hand-solved per-body values kept as starting points; the solver checks their contacts and re-solves only what does not hold (on a switched or re-proportioned body) | ✅ |
| **In-browser fitting** in a Web Worker: garland drape, grip and hand points, skull fit, measured on the live mesh. The stored fit files become a cache for the stock bodies. | ✅ |
| Test bodies in the pose lab (arms longer, head bigger, hands bigger, legs shorter) to prove the solver and the fitting before 5.5 exposes sliders | ✅ |
| **Skin colour,** two modes per figure. **Natural:** a slider from deep ebony to pale, through named stops, blended in a perceptual colour space so every point in between looks like real skin. **Custom:** any RGB value, from a colour picker or typed hex/RGB, for deity colours such as Krishna's or Vishnu's blue, or Kali's black. It works in clay and textured modes (in textured mode the skin texture is neutralised and tinted, keeping its detail). Extra arms match the body, and the brows and eyes keep their own colours. Undoable and saved with the figure; older projects open with today's tone. | ✅ |
| No regressions: every preset, mudra and item re-rendered on both bodies (`audit:presets`, `audit:items`) and reviewed | ✅ |
| Tests + phase report + commit | ✅ |

**Win condition:**

- Contacts hold on both bodies and on the lab test bodies (automated).
- With the switch on, no gizmo drag, slider or preset can push a body part
  into the body; with it off, posing is unrestricted (automated).
- Switching body keeps contacts and items.
- In-browser fits match the stored fits within 1 mm (skull) and 3 mm
  (drapes).
- Solving and fitting never block the UI. A solve takes < 100 ms and a
  drape < 300 ms on a mid-range phone.

---

## Phase 5.5 — Body types & sculpting ✅

**Goal:** many kinds of people, built in-house on our two CC0 bodies. That
means body types for men and women, and free sculpting of each section: a
bigger head, bigger fists, longer arms, more muscle, a heavier build.

**Happy path:**

1. Pick "Heavy" (masculine), then "Elder" (feminine).
2. Raise Muscle, Head size and Hand size.
3. Apply Namaste. The palms still meet, the crown and hair sit on the head,
   the trishul sits in the bigger fist, and the garland drapes over the
   bigger chest.
4. Save this shape to "My bodies".
5. Reload. Everything is the same.

| Task | Status |
|------|--------|
| **Shape engine** ([ADR 0012](decisions/0012-body-shape-engine.md)). It keeps the rig intact, as the spec requires. **Sizes** scale a bone uniformly. **Lengths** move a joint along its parent bone. **Mass** uses morph targets generated in code from the skin weights (smoothed, faded round the crotch), on the GPU. **Stretch** morphs keep a lengthened or shortened limb's skin even. No authored shape data was needed (see limitations: aged posture). | ✅ |
| **Size and length sliders:** height, head size, neck length, shoulder width, chest, waist, hip width, arm length, hand (fist) size, leg length, foot size | ✅ |
| **Mass sliders:** muscle (arms, chest and back, legs), body weight, belly | ✅ |
| **Body types** for each base body: Superhero (stock), Lean, Average, Athletic, Muscular, Heavy, Elder, Youthful. Per-gender values where builds differ. Thumbnail picker in the new **Body** library tab. | ✅ |
| **Iconographic proportions** with sources: *daśatāla* (Tālamāna canon, Gopinatha Rao), *ājānubāhu* (Rāmāyaṇa 1.1.11, calibrated so the fingertips reach the kneecaps), broad chest and lion waist (Rāmāyaṇa 1.1.10–11). Offered as starting points, not as canon. | ✅ |
| "My bodies": save, apply, delete, export and import shapes (`akriti.bodies`, IndexedDB v3) | ✅ |
| Left and right symmetric. Extra arms follow the arm length, hand size and mass. Each arm keeps its own mount scale. | ✅ |
| Every change re-solves contacts and re-fits items, garlands and hair, in one undo step. Sculpt undo is separate from pose undo. | ✅ |
| **Project format v5:** `figure.shape` (slider values), with migration from v4 | ✅ |
| Slider limits that keep the mesh clean, tested at both ends of every slider on both bodies. Hip width narrowed to 0.92 and arm length extended to 1.35 as a result. | ✅ |
| Pose-only files stay portable: they carry no shape. Since v3 they carry the contacts they made, re-made on import on any body. | ✅ |
| Visual audit: every body type × every preset × both bodies, with crown, jata, mala and trishul (`npm run audit:bodies`) | ✅ |
| Tests + phase report + commit | ✅ |

**Win condition:**

- At least 6 body types per gender, and every slider visibly changes the
  body.
- Sculpting never changes joint angles.
- Contacts hold at the extremes of every slider.
- Items, hair and garlands stay out of the skin at those extremes.
- v5 files round-trip, and v4 files open unchanged.

**Result:** all PASS. 8 body types per base body, and every slider changes
the body (automated, both ends). Joint orientations are unchanged on every
body type. Contacts hold on sculpted bodies at slider extremes and on every
type. Garlands and hair stay clear of the reshaped skin. v5 round-trips and
v4 migrates (automated).

---

## Phase 5.8 — Hair & flowing items ✅

**Goal:** hair, and everything that can hang or flow, falls with the pose and
looks alive from every angle.

**"Dynamic", in three parts, all feasible in the browser:**

1. **Strand rendering.** Thousands of thin strands grow from a few dozen
   guide strands. Their highlight slides along the hair as the camera turns.
2. **Pose-aware drape.** Hair, malas and ropes settle under real gravity each
   time the pose changes. Bend forward and they swing away from the body;
   leap and they lift. Each drape is computed once per pose in a background
   worker; then everything holds still. It is deterministic and saved with
   the project.
3. **Wind (static).** A direction and strength freeze a moment, for action
   scenes or Nataraja's flying locks.

**Not planned:** anything that keeps moving or sways while the camera orbits.
Orbiting does not move the figure, and continuous physics is a spec non-goal
(§18).

**Happy path:**

1. Long open hair and a rudraksha mala; bend the figure forward. The hair
   falls past the face and the mala hangs away from the chest.
2. Add wind from the left. Hair and mala stream right.
3. Put a japa mala in a hand. It hangs from the fingers.
4. Orbit. The hair looks full from every side.
5. Save and reload. Everything is identical.

| Task | Status |
|------|--------|
| **One soft-item engine.** Strands, chains and ropes are defined as data in the catalogue: pin points, length, stiffness, bead size. A new item with a soft definition drapes with no engine change. | ✅ `engine/drape/softParts.ts`: one table, one solver |
| **Strand hair:** guide strands rooted on the skull fit, interpolated strands drawn as instanced ribbons with anisotropic shading. Quality levels set the strand count by device, and the current solid hair is the fallback. | ✅ Kajiya–Kay ribbons; Solid / Low / Medium / High (Low on touch screens) |
| **Pose-aware drape in a Web Worker:** world-space gravity and collision with the posed, sculpted body. Coarse while a joint is dragged, full on release. | ✅ collides with the skinned body itself; hair frames the face instead of falling over it |
| **Hair controls:** length, volume, curl and wave, parting, colour, flyaways, tie point | ✅ length 20–250 % |
| **Hair styles:** short, long open, curly, ponytail, single or double braid, bun, jata (matted, coiled topknot), flowing locks (Nataraja-style), wild loose hair (Kali-style), hair under a crown | ✅ (bun stays solid) |
| **Flowing items:** rudraksha mala, necklace, flower garland and mund mala (swing, hang, lift with the pose); pasha (noose rope); the damaru's cord and bead; the serpent's body (rests on the shoulders, head held up) | ✅ |
| New items: japa mala held in the hand; flower garland held between two hands | ✅ |
| Wind: direction and strength (static), for hair and flowing items | ✅ in the hair panel; undoable |
| Works with crowns and bands, every body type and sculpt | ✅ |
| Saved with the project and reproducible; older projects map to the nearest new style | ✅ project v6 (hair settings, wind); old hair ids keep working |
| New figures start with hair (short on the masculine body, long on the feminine) | ✅ |
| Visual audit: every style and flowing item on several body types, in standing, bending, lying and leaping poses | ✅ |
| Tests + phase report + commit | ✅ |

**Win condition:**

- In standing, bending, lying and leaping poses, no strand or bead enters
  the body, and loose parts hang with gravity in world space (automated).
- Orbiting stays smooth (≥ 30 fps) on a mid-range phone at default quality.
- The same project always produces the same drape.

**Result:** all PASS. Hair and flowing items drape on the posed, sculpted
body in a Web Worker. They collide with the skinned body itself, hair frames
the face, and wind and world gravity act as set. Tested in 5 poses on both
bodies, plus end-to-end. Hair settings and wind are saved (project v6), and
new figures start with hair. Not measured on a real phone; phones default to
Low detail. Limitations are in the
[phase report](phase-reports/phase-5.8.md).

---

## Phase 6 — Advanced figure & scene composition ✅

**Happy path:** create a composition containing three figures, pose them independently, arrange them in the scene and view the result from several perspectives.

| Task | Status |
|------|--------|
| Body type and sculpt chosen per figure (from 5.5) | ✅ |
| Figure duplication | ✅ fresh ids; held items follow the copy's arms |
| **Figure limits:** up to 3 figures on desktop and laptop, 1 on mobile (user decision 2026-12-22) | ✅ |
| A multi-figure project opened on a phone keeps every figure (work is never dropped). It renders at reduced quality, and adding figures is disabled. | ✅ |
| Whole-figure transforms per figure (move, turn, size) | ✅ size 0.25–4× |
| Multi-figure selection | ✅ Select all, With, Shift-click; moves as one |
| Scene object hierarchy (outline) | ✅ Library → Scene |
| More lighting presets | ✅ 7 presets + strength |
| Background controls | ✅ |
| Grid and floor controls | ✅ |
| Orthographic and perspective views | ✅ |
| Measurement and angle guides | ✅ heights, joint angles, tape |
| Performance measured with full figures (sculpt, strand hair, flowing items) on a laptop and a mid-range phone. This tells us when to raise the limits (5 on desktop, more than 1 on mobile). | ✅ laptop measured; phone emulated (see notes) |
| Tests + phase report + commit | ✅ |

**Win condition:**

- Up to three figures coexist on desktop; mobile creates one, and opens
  multi-figure projects without losing a figure.
- Each figure keeps independent pose data.
- Whole-figure transforms do not corrupt joint transforms.
- Scene state persists.
- Performance is acceptable on supported mobile hardware.

**Result:** all PASS. Up to three figures on a laptop (one on a phone), each
posed on its own and switched by a tap. They can be moved, turned and sized
alone or together. The composition has an outline, seven lighting presets,
background and floor controls, orthographic views, and height, angle and
distance guides. Everything is saved (project v7), and undo covers every
figure.

Performance:
- **Laptop (Apple M2):** three full figures orbit at 59 fps.
- **Phone:** not measured on a real device. Emulation (Pixel 7 layout, CPU
  slowed 4×) holds 59 fps. Phones still create one figure, and raising that
  limit needs a real-phone check.

Limitations are in the [phase report](phase-reports/phase-6.md).

---

## Phase 6.2 — Simpler workspace & hand gestures ✅

**Goal:** every option stays, but the workspace is as simple as possible,
especially on a phone. Hands get the classical hastas and direct finger
controls. (User request, 2026-12-22.)

**Happy path:** on a phone, toggle to Edit and pose an arm; open Body → Hair
and change the hairstyle; open Hands → Hastas and apply Mayura (peacock),
then bend one finger in Hands → Fingers; apply Dhyana on a seated figure;
open Settings to export the project and set the default lighting.

| Task | Status |
|------|--------|
| Camera / Edit is one emoji toggle (📷 / ✋, like the theme button) | ✅ |
| The inspector never opens in Camera mode; adding an item or figure keeps the mode (the library stays open), choosing one to adjust switches to Edit | ✅ |
| Top bar: inspector button, project name menu and body picker removed (project in Settings, body in Body) | ✅ |
| Body section with sub-tabs: Type (masculine / feminine, types, proportions), Shape, Hair, Arms, Skin (material + skin colour) | ✅ |
| Items with sub-tabs (on the figure, headwear, ornaments, weapons, held); search spans all; hair lives in Body and is not listed under Items | ✅ |
| Hands with sub-tabs: Mudras, Hastas, Shapes, Fingers, My hands | ✅ |
| Library button in the bottom toolbar; library order Body, Poses, Items, Scene; Hands is a Body sub-tab; one sheet height for every tab; swipe through sub-tabs, then tabs, on touch | ✅ |
| Per-finger controls for any hand, without selecting a wrist first (curl, each joint, sideways lean, spread) | ✅ |
| The 28 single-hand hastas of the Abhinaya Darpana (Pataka … Mayura, Suchi, Hamsasya, Alapadma, Mukula, Trishula), with uses and sources; a Pointing shape | ✅ |
| Dhyana mudra rests palm up without entering the body or the other hand (solved per body, seated and standing) | ✅ |
| Bottom bar: grid, material and skeleton buttons removed (moved to Settings and Body) | ✅ |
| Settings overlay: project (rename, export, import, pose files, projects), view options used rarely (skeleton, grid, joint limits, handle options, hair detail, rig info), and defaults (lighting, floor, start mode) | ✅ |
| New figures start with Sand skin | ✅ |
| More body sliders: muscle by area (shoulders, upper arms, forearms, thighs, calves, neck), bust and glutes | ✅ |
| No Save now button: projects autosave (Ctrl/⌘ S still saves at once) | ✅ |
| Extra arms: the shoulder cap no longer shows texture stripes or a ball at the back | ✅ |
| Tests + phase report + commit | ✅ |

---

## Phase 6.5 — Action poses & starter scenes ✅

**Goal:** ready-made scenes to start a project from: fights with weapons,
leaping attacks, iconographic groups. Every part stays editable.

**Happy path:**

1. On a laptop: New project → **Start from a scene** → "Duel: leaping
   strike". One figure is in mid-air with a raised sword, its hair and mala
   lifting; the other blocks with a shield.
2. Change one figure's body type, swap the sword for a gada and move the
   defender. The block still meets the weapon.
3. Save as your own project. The template is unchanged.

| Task | Status |
|------|--------|
| **Action pose library,** working on every body type: leaping overhead strike, mid-air kick, sword guard, overhead swing, spear or trishul thrust, bow draw (arrow nocked, string at the cheek), shield block, mace swing, two-handed ready stance, dodge, recoil or falling back, kneeling archer, fallen | ✅ 17 action poses, plus 11 for scenes (Together: blessing, kneeling with folded hands, pranam, embrace, feeding, arm round a shoulder or waist, leading by the hand, back to back; Iconography: Nataraja-inspired). All are written as targets (wrist, elbow, weapon direction, two-handed grips, anchors such as the arrow's nock at the cheek) and solved on both bodies' real meshes. The solver keeps arms out of the body. 58 checks pass and every pose was reviewed in renders. |
| Airborne poses: the figure leaves the floor at a stored height, with hair and flowing items lifting (5.8) | ✅ stored height (leaping strike, leaping blow, flying kick); hair and malas float upward in the air |
| Poses declare the items they hold and how (one hand, two hands) | ✅ added to empty hands when a pose is applied |
| **Self-collision check for every pose preset** (no limb inside the body, on both bodies); the archer's drawing hand now sits beside the cheek, not in the neck | ✅ |
| **Hand picker for held items:** choosing a held item asks which hand; it replaces what that hand held and re-shapes the hand, as one undo step | ✅ |
| **New weapons and items** for the scenes: talwar (curved sabre), katar (push dagger), staff (danda / lathi), drawn bow with nocked arrow, laddu, agni (flame on the palm), prabha (ring of fire). Every striking weapon has a shared `strike` point, so a contact survives swapping one weapon for another. | ✅ |
| **Contacts between figures:** blade on shield, a hand gripping an arm, a foot on a fallen figure. Solved with the 5.3 solver and verified by tests. | ✅ engine, project data, undo and keeper (re-made when a body, placement or held item changes, and when a project opens); every scene's contacts solved and checked on the real meshes in tests (all within 15 mm); contacts list in the Scene tab (state, Re-make, Remove) |
| **Starter scenes (2–3 figures),** bundled as project data: sword duel, leaping attack, archer and spearman, three-way battle, one against two, victory over a fallen foe. Plus deity scenes inspired by documented iconography (e.g. Durga and Mahishasura, Nataraja with attendants), labelled "inspired by" and with sources. | ✅ sword duel, leaping duel, archer and spearman, three-way fight, one against two, victory over a fallen foe, Durga and Mahishasura, Nataraja with Shivakami and a devotee (later moved to the gallery, then taken down in Roadmap 2 Phase 12). All scenes use studio lighting. |
| **Gentle and affectionate scenes (2 figures):** Ashirwad: a blessing hand on the head of someone bowing or kneeling; an embrace or hug; a playful couple (teasing, leaning back to back, one lifting or spinning the other, a swing); touching feet (pranam); feeding a sweet; a parent carrying a child; friends with arms on each other's shoulders. The touches (a hand on the head, arms around the back) are contacts between figures. | ✅ ashirwad (the receiver bows standing, hands folded), pranam, embrace, led by the hand, feeding a sweet, friends side by side, back to back, and a child on a parent's shoulders (child proportions: a bigger head on a smaller body). |
| **Single-figure starters:** action poses with weapons, hair and wind, for mobile and as quick starts on desktop | ✅ swordsman, archer, leaping strike, trishul, mace, Nataraja-inspired dance |
| "Start from a scene" gallery with thumbnails. It opens an editable copy and never changes the template. On mobile it lists single-figure starters first. Multi-figure scenes open as described in Phase 6. | ✅ Library → Scene → Presets, beside the New scene sub-tab (also "Start from a scene…" in Settings → Project), with thumbnails (`npm run thumbs:scenes`); a phone lists single-figure scenes; `?scene=<id>` links |
| **Scenes moved into the library:** Scene tab has two sub-tabs, *New scene* (Blank scene, figures, contacts, look, guides) and *Presets* (the gallery). Settings no longer has a Scenes tab; Settings → Project → *Start from a scene…* opens Presets | ✅ |
| Scenes adapt when a figure's body type or sculpt changes (contacts re-solved) | ✅ also on opening a project and on swapping a held weapon (tested end to end) |
| Every scene rendered from several views, reviewed and fixed | ✅ |
| **Nataraja and Durga checked against real bronzes** (Met 1987.80.1 Nataraja; Met 1986.498 and 38418 Durga Mahishasuramardini) | ✅ Nataraja: both knees deeply bent, the raised leg swung across with the foot hanging before the standing leg, back arms bent at the elbow holding the damaru and the flame on an upturned palm, abhaya and a drooping gaja hand; the ring of fire close behind. Durga: each of her eight arms solved on its own, spread high, level and low and alternately forward and back so no weapons cross; the chakra spins on a raised index finger; she springs at Mahishasura with the trishul in his chest. New: buffalo horns headwear, a "point" hold for items that sit on the fingertip, a wrist-flex target for solved arms. |
| **More hairstyles, especially short men's styles:** crew cut, side part, swept back, tousled, shoulder length, top knot, shikha, dreads; jata with more, finer dreads; the flowing locks removed. Hair grouped (Short / Long and loose / Tied and braided / Traditional) with a None button | ✅ |
| Tests + phase report + commit | ✅ 559 unit tests and 76 e2e tests pass (desktop and phone); report in phase-reports/phase-6.5.md |

Completed 2026-12-23.

**Win condition:**

- Every scene opens on desktop, and every single-figure starter on mobile.
- Contacts hold within tolerance, including after body type changes.
- Editing never changes a template.
- Scenes survive save, reload and export.

**Later (after 7, not scheduled):** five-figure battles on desktop once Phase
6 measurements allow, with scenes designed for five figures to test them.

---

## Phase 7 — Export & finishing ✅

**Happy path:** build a deity composition, save it, export a PNG, export a GLB, open the exported project in a fresh browser session and reproduce the original scene.

| Task | Status |
|------|--------|
| High-quality PNG export: rendered again at the chosen size (×1, ×2, ×4 of the screen, or 1080p / 4K), as on screen or square / portrait / landscape, without grid, guides, gizmos or selection marks | ✅ Settings → Export. The live renderer draws one more frame at the export size, with the screen's lights and tone mapping. A different shape widens the view so nothing on screen is cut. Capped at what the device's GPU can draw. |
| Transparent-background export (floor shadows optional) | ✅ checked in the browser: clear corners, solid figure |
| GLB / glTF export (figure, arms, accessories, transforms): posed static meshes by default, or rigged with the skeleton | ✅ posed static meshes. Every visible mesh is baked in world space: skinning, body-shape morphs, extra arms, hair ribbons, items; grouped per figure, and checked against three.js's skinning on both bodies. Reloaded in a plain glTF viewer, it shows the same composition. Rigged export (with the skeleton) is not done: see Known limitations in the report. |
| Complete project export | ✅ (since Phase 2): now proven for a two-figure scene with eight arms, items and a contact. Exported, imported in a fresh browser and exported again, the files are identical. |
| Pose-only export | ✅ (since Phase 2; extra-arm poses since Phase 3; contacts since 5.5) |
| Import validation improvements | ✅ an imported file is repaired, not refused, for broken references: unknown joints, items on missing arms, repeated ids, contacts to missing figures, unknown bodies. The notice lists every repair. Damaged files are still refused with a message. |
| Asset portability improvements (user-imported assets) | ✅ every asset is bundled and built in-house, so a project file is complete. An unknown asset is kept and shown as a placeholder. Akriti does not import user meshes, so nothing needs packaging (ADR 0006, updated). |
| Export settings (Settings → Export, remembered between visits) | ✅ size, shape, background, floor shadows (`akriti.export`) |
| Polish: mobile usability, loading states, error handling, empty states, accessibility, performance, visual consistency | ✅ a first-run hint (once, beside the mode switch: how to pose, where the library is); "Screen" size in real drawing pixels on phones; every button has an accessible name (tested); export errors and unavailable 3D shown as notices. Further ideas are in the improvement list. |
| Tests + phase report + commit | ✅ 572 unit tests and 88 e2e tests pass (desktop and phone); report in phase-reports/phase-7.md |

**Win condition:** exports are valid; imported projects reproduce the original composition; no required backend; all core workflows work on desktop and mobile; GitHub Pages deployment succeeds.

---

## Post-roadmap review 🟡

Started 2026-12-23, after Phase 7. Every scene is worked through again, and the
app is used as a first-time user would, to list and fix friction.

| Task | Status |
|------|--------|
| **Scene presets load into the open project** instead of starting a new one. One Undo brings back what was there; an untitled project takes the scene's name. Blank scene or New project first, for a separate project. (`?scene=` links still open a new project.) | ✅ tested on laptop and phone |
| Autosave fix: a camera move during a new project's first save was left "unsaved" until the next edit; it is now written | ✅ unit test |
| Scene-by-scene pass (every scene from several views) | ✅ **One against two:** the hero now turns to block the raised mace with her trishul held level overhead in both hands (new *Trident block* pose, solved on both bodies), the spear at her back; a three-quarter view. **Victory:** the victor stands clear of the fallen man's raised knee and the whole raised trishul is in view. **Leaping strike, swordsman, shoulder ride:** cameras that keep the raised sword, the blade and the child in frame (checked on laptop and phone). A scene without its own view is framed afresh when it loads. New test: no figure in any scene passes through another (contacts only touch). Thumbnails re-rendered. |
| First-time-user walkthrough on laptop and phone, and the list of improvements | ✅ list below |
| README brought up to date (all phases, features, live link) | ✅ |

### Improvements (from the walkthrough)

Ordered by how much they would help a first-time user. **All 16 built and
tested on 28 Dec** (your call: finish every earlier phase before Phase 14 of
Roadmap 2), for your approval. Report:
[post-roadmap-review](phase-reports/post-roadmap-review.md). Full browser
run on laptop and phone: 135 passed, none failed; unit tests 1,198 passed.

| # | Improvement | Why | Status |
|---|-------------|-----|--------|
| 1 | **Phone: frame the figure in the space above an open sheet.** | With the Inspector or Library open, the sheet covers the lower half and the figure shrinks to about a fifth of the screen. | ✅ built and tested: a framed view nobody has moved is framed again for the space above the sheet (the whole figure fits, about 1.5× bigger than before); a view you have moved or zoomed keeps its scale and is cropped round its centre instead of shrinking |
| 2 | **Phone: easier taps on thin parts.** Pick the nearest joint within a finger's width, or show joint dots in Edit mode. | In a T-pose an arm is only a few pixels thick on a phone; taps that just miss select nothing. | ✅ built and tested: a tap that misses the body picks the joint whose bone runs nearest, within a fingertip (24 px) on a touch screen or 12 px with a mouse (the upper arm: the shoulder, as a tap on its skin would); further away it still deselects; extra arms and heads included; unit and browser tests (laptop and phone) |
| 3 | **Start in a relaxed standing pose, not a T-pose,** and offer "Start from a scene" in the first-run hint. | A T-posed mannequin is the first thing a new user sees. | ✅ built and tested: new projects and added figures stand in *Relaxed standing* (Reset pose still gives the T-pose); the first-run hint has **Start from a scene**, opening Library → Scene → presets; unit and browser tests; browser suite running |
| 4 | **Frame what is actually on screen.** "Focus figure", the view buttons and scenes without a camera frame by standing height. | Raised swords, a trishul held high and a child on the shoulders are cut off. | ✅ built and tested: framing (Reset view, the view buttons, scenes without a camera) fits the box of what is drawn: the posed bodies, what they hold, free-standing items; the width across the view, not a T-pose guess; fitted above the floating buttons. A view framed before the body was drawn is framed again once it is |
| 5 | **Label the bottom bar** (Library, Reset view, Views), or show a label on long-press. | The icons have no text, and Reset view (⟲) looks like Undo. | ✅ built and tested: a word under each icon (Library, Reset view, Views; icons only above an open phone sheet, to keep the bar low), and Reset view has a framing icon instead of the curved arrow; unit test; browser tests running |
| 6 | **Say "Saves automatically on this device"** instead of "Not saved yet" before the first change. | "Not saved yet" reads like a warning. | ✅ built and tested: "Saves automatically on this device" (on a phone "Auto-saves", the full words on hover); unit test; browser tests running |
| 7 | **An Undo button in the "scene loaded" notice.** | Loading a scene replaces the figures; the way back is only described, not offered. | ✅ built and tested: the notice stays 8 s with an **Undo** button, shown only while the scene is still the last change; Undo also gives the project its old name back; unit test; browser tests running |
| 8 | **Add a scene's figures to the current ones** (when there is room), besides replacing them. | Lets a user build a composition from two starters. | ✅ built and tested: Scene → Presets has **Replace the figures / Add beside them**; added, a scene's figures stand to the right of the ones here with their poses, items and contacts (remapped to them), its free-standing items too; the project's lighting and floor stay; one undo step, with Undo in the notice; up to 24 figures; not on a phone (one figure); unit and browser tests |
| 9 | **Laptop: keep the figure centred when the Inspector opens.** | Entering Edit mode opens the Inspector and the figure jumps sideways. | ✅ built and tested: on wide screens (1280 px and up) the Inspector floats over the viewport, so the canvas keeps its size and the figure stays still; the viewport's buttons move clear of it. Below 1280 px it still narrows the view (no room to float) |
| 10 | **One search across the library** (poses, mudras and hastas, items, scenes). | 62 poses, 41 hand gestures, 55 items and 22 scenes sit under four tabs and their sub-tabs. | ✅ built and tested: a search button in the library's header; one field finds poses, hand gestures, items, hair and faces, characters and scenes (names, Sanskrit names, descriptions; accents ignored), in groups; a result does what it does in its own tab (a gesture on the selected hand, else the right; a held item in a free hand); Esc closes it; unit and browser tests |
| 11 | **Two-handed weapons in contacts:** the second hand grips again after a contact is solved. | Today a contact moves one arm, so a mace swung in both hands can't be brought down onto a block. | ✅ built and tested: when a contact moves an arm whose item the other hand also grips (its palm on the shaft, holding nothing of its own), that hand grips it again, facing as it did: where it was, or slid a little along the shaft if the arm can't reach there now; a hand that wasn't on the item stays put; in the app and in the scene tests alike; unit tests on the real body. No preset scene changes (none has a two-handed hold in a contact) |
| 12 | **Keyboard shortcuts on laptop** (E / C for Edit / Camera, Ctrl+Z / Ctrl+Shift+Z, F to focus, Delete). | Faster editing; better accessibility. | ✅ built and tested: **E** Edit, **C** Camera, **F** focus (the selected joint or item, else the figures), **Delete** removes the selected item, **Esc** clears, **Ctrl Z / Ctrl Shift Z / Ctrl Y / Ctrl S**, **?** lists them (Settings → View); never while typing; key hints in the tooltips; unit test |
| 13 | **A low-quality setting for older phones** (hair and drape updated less often, smaller shadows). | Hair simulation and shadows are the heaviest parts. | ✅ built and tested: Settings → View → **Light drawing**, saved on the device: one pixel per screen pixel, no shadows, no reflections on items, the least hair and fur on every figure; unit and browser tests |
| 14 | **Rigged GLB export** (with the skeleton), as an option beside the posed export. | So the figure can be re-posed in Blender. | ✅ built and tested: Settings → Export → 3D model → **As posed / Rigged** (remembered on the device). Rigged, each figure keeps a copy of its skeleton, posed as shown: the body, fitted cloth, extra arms and heads stay skinned to it (shape, face and the cloth's give baked in, no morph targets, each extra arm only its own vertices); items, hair, hanging cloth and fur are baked as shown and hang from the nearest bone, named after their item (trishul, trishul:shaft); free-standing items as before. Loaded back with three's own glTF loader, *Rama and Ravana* (60 skinned parts, Ravana's 18 arms and 9 heads) looks as in the app; 9% bigger than the posed file. Unit test on the real body (re-skinned from the copied bones, every vertex within 0.1 mm), browser test of the file |
| 15 | **Include extra arms in the overlap test.** | The test that no figure passes through another checks base bodies only. | ✅ built and tested: the test mounts every visible extra arm and head on its figure as the app does, with the arm's or head's own capsules (sized with the limb), and checks that each is included; every scene passes (Durga's eight arms, Ravana's eighteen arms and nine heads: no overlap) |
| 16 | **Five-figure battles on desktop**, with scenes designed for them. | Planned in 6.5 as "later". | ✅ built and tested: a laptop now adds up to **five** figures by hand (a phone still one); two five-figure scenes in Scene → Presets → Action: **The melee** (a sword against a shield in front, a flying kick behind, a kneeling archer) and **One against four** (the trishul bearer blocking the mace, with a spear at her back, a swordsman closing in and an archer behind); contacts made, no figure through another; thumbnails; still a full frame rate with five figures (33 ms per two frames, as with two); unit and browser tests |

