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
| 5.3 | Body types & adaptive poses | ⏸ next | — | — |
| 5.5 | Body sculpting (sections & builds) | ⏸ | — | — |
| 5.8 | Hair studio | ⏸ | — | — |
| 6 | Advanced figure & scene composition | ⏸ | — | — |
| 6.5 | Action poses & starter scenes | ⏸ | — | — |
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

## Roadmap extension (planned 2026-12-22)

Four phases were added after Phase 5 at the user's request: 5.3, 5.5, 5.8 and 6.5.
Body types move forward from Phase 6 into 5.3.

**Why this order:**

- **5.3 first.** Every new body today means solving every pose, mudra and item
  for it again. The 27 presets carry 49 hand-solved values for the feminine
  body, and grips, hand points, skull, hair and garland fits are each solved
  per body. Phase 5.3 makes poses adapt to the body they are on, and turns the
  rest into a single command. Without that, more bodies (5.3), continuous
  sculpting (5.5) and figures touching each other (6.5) are all impractical.
- **5.5 builds on 5.3.** Sculpting changes proportions continuously, so
  contacts must be re-solved at runtime (from 5.3). Garlands and grips must
  be re-fitted in the browser; this phase moves that fitting into the app.
- **5.8 reuses the in-browser fitting** from 5.5: hair re-drapes on the
  posed, sculpted body.
- **6.5 needs several figures (6),** weapons (5), wind-blown hair (5.8) and
  the contact solver (5.3).

Each phase still ends with tests, a manual happy path, a report, a commit
and a live deploy.

---

## Phase 5.3 — Body types & adaptive poses ⏸ next

**Goal:** more kinds of people, with several builds for both men and women,
without solving every pose, mudra and item by hand for each new body.

**Happy path:**

1. Pick "Regular feminine" and apply Namaste, Tree and Running. The palms
   meet, the sole stays on the thigh and the feet stay on the floor.
2. Switch to "Superhero masculine". All three are still correct.
3. Add a trishul. It sits in the fist.

| Task | Status |
|------|--------|
| **Decide where the bodies come from (ADR):** see Body sources below. | ⏸ |
| Body picker grouped by figure (masculine, feminine) and build, with a thumbnail for each | ⏸ |
| Skin tone choice (clay and textured) | ⏸ |
| **Contact-aware poses:** presets and mudras declare their contacts as data. Examples: palms together, sole on the inner thigh, foot flat on the floor, knee on the floor, hand on the knee, thumb tip to index tip. | ⏸ |
| **Runtime contact solver:** after a preset or mudra is applied, it adjusts a few named joints until the contacts hold on the current body. It works on the real skinned mesh in the browser and is deterministic. The project stores the solved angles, so it reopens identically. | ⏸ |
| Hand-solved per-body values replaced by declared contacts wherever the solver reproduces them; the rest kept as data | ⏸ |
| **Body onboarding:** one command generates all per-body data: ground height, grip shape and hand points, skull fit, hair falls, garland fits | ⏸ |
| Every preset, mudra and item rendered on every new body (`audit:presets`, `audit:items`), reviewed and fixed. Contact tests run for every body. | ⏸ |
| Neutral (androgynous) figure: investigate (none of the candidate packs has one) and document the options | ⏸ |
| Tests + phase report + commit | ⏸ |

**Body sources:**

- **Option A (recommended):** the Quaternius Universal Base Characters
  *Source* tier. It costs $19.99, is still CC0, and uses the same rig and
  mesh style as our current bodies. It adds Regular and Teen proportions,
  masculine and feminine, for 6 bodies in all.
- **Option B:** MakeHuman exports (CC0 output). They use a different rig and
  mesh, so a new rig mapping, finger setup and more pipeline work.
- **Option C (free):** builds made with the sculpting tools of 5.5 on the two
  current bodies.

**Win condition:**

- At least two builds per gender are selectable: six with option A, or
  builds from 5.5 with option C.
- Every preset's and mudra's contacts hold on every body, under automated
  tests.
- Items, hair and garlands fit every body.
- Existing projects open unchanged.

**Risks:**

- Teen and Regular hands differ, so grips must be re-solved. The onboarding
  command solves them automatically.
- A pose solved for one body must not drift when reopened. Projects keep
  storing joint angles, never only a preset name.

---

## Phase 5.5 — Body sculpting (sections & builds) ⏸

**Goal:** change body sections: a bigger head, bigger fists, longer arms,
more muscle, a heavier build. The rig must keep working and items must
still fit.

**Happy path:**

1. Raise Muscle, Head size and Hand size.
2. Apply Namaste. The palms still meet.
3. The crown and hair still sit on the head, the trishul still sits in the
   bigger fist, and the garland drapes over the bigger chest.
4. Save and reload. The body is the same.

| Task | Status |
|------|--------|
| **Size and length sliders:** head size, neck length, shoulder width, chest, waist, hip width, arm length, hand (fist) size, leg length, foot size, overall height | ⏸ |
| **Mass sliders:** muscle (arms, chest and back, legs), body weight, belly | ⏸ |
| **Method (ADR), keeping the rig intact as the spec requires:** sizes scale a bone and everything below it uniformly (head, hands, feet), so joint angles stay valid. Lengths move a joint along its parent bone. Mass uses morph targets built from the mesh's own skin weights (region masks, offsets along the normal), run on the GPU. | ⏸ |
| **Build presets per body:** Lean, Average, Athletic, Muscular, Heavy, Elder (proportions plus posture). Editable after applying. | ⏸ |
| Left and right symmetric | ⏸ |
| Extra arms take the figure's arm sculpt; each arm keeps its own length and scale | ⏸ |
| **In-browser fitting (Web Worker):** garlands re-drape and grips re-solve when the body changes. Items on the head follow head size by themselves. | ⏸ |
| Contacts re-solved (5.3) after a sculpt change, as one undo step | ⏸ |
| **Project format v4:** `figure.body` = body model + sculpt values, with migration from v3 | ⏸ |
| Slider limits that keep the mesh clean (no inverted or torn skin), tested on the mesh at both ends of every slider | ⏸ |
| Pose-only files stay portable: they carry no sculpt, and contacts are re-solved on import | ⏸ |
| Tests + phase report + commit | ⏸ |

**Win condition:**

- Every slider visibly changes the body.
- Sculpting never changes joint angles, and sculpt and pose undo separately.
- Preset contacts hold at the extremes of every slider.
- Items, hair and garlands stay out of the skin at those extremes.
- v4 files round-trip, and v3 files open unchanged.

---

## Phase 5.8 — Hair studio ⏸

**Goal:** hair that looks like hair from every angle and falls with the pose.

**"Dynamic" hair, three parts, all feasible in the browser:**

1. **Strand rendering.** Thousands of thin strands grow from a few dozen
   guide strands. Their highlight slides along the hair as the camera turns,
   so the hair reads differently from every view, which a solid shell cannot.
2. **Pose-aware drape.** The hair settles under real gravity each time the
   pose changes. Bend forward and it falls forward; leap and it lifts. The
   drape is computed once per pose in a background worker, then the hair
   holds still. It is deterministic and saved with the project.
3. **Wind (static).** A direction and strength blow the hair into a moment,
   for action scenes or Nataraja's flying locks.

**Not planned:** hair that keeps moving, or sways while the camera orbits.
Orbiting does not move the figure, and continuous physics is a spec
non-goal (§18). It can be revisited later.

**Happy path:**

1. Choose long open hair and bend the figure forward. The hair falls past
   the face.
2. Add wind from the left. The hair streams right.
3. Change length and curl, and put a crown on. The hair sits under it.
4. Orbit the camera. The highlights move and the hair looks full from
   every side.
5. Save and reload. The hair is identical.

| Task | Status |
|------|--------|
| Guide-strand hair model: each style is guide strands rooted on the skull fit plus parameters, all stored as data | ⏸ |
| **Strand renderer:** interpolated strands as instanced ribbons with anisotropic shading. Quality levels set the strand count by device, and the current solid hair is the fallback. | ⏸ |
| **Pose-aware drape in a Web Worker:** world-space gravity, collision with the posed and sculpted body (head, neck, shoulders, chest, back, arms). Coarse while a joint is dragged, full on release. | ⏸ |
| Controls: length, volume, curl and wave, parting, colour, flyaways, tie point | ⏸ |
| Wind: direction and strength (static) | ⏸ |
| **Styles:** short, long open, curly, ponytail, single or double braid, bun, jata (matted, coiled topknot), flowing locks (Nataraja-style), wild loose hair (Kali-style), hair under a crown | ⏸ |
| Hair works with crowns and bands, sculpted heads and every body | ⏸ |
| Saved with the project (style, parameters, wind) and reproducible; older projects map to the nearest new style | ⏸ |
| Visual audit: every style on every body, in standing, bending, lying and leaping poses | ⏸ |
| Tests + phase report + commit | ⏸ |

**Win condition:**

- In standing, bending, lying and leaping poses, no strand enters the body
  and loose hair hangs with gravity in world space (automated tests).
- Orbiting stays smooth (≥ 30 fps) on a mid-range phone at default quality.
- The same project always produces the same hair.

---

## Phase 6 — Advanced figure & scene composition ⏸

**Happy path:** create a composition containing three figures, pose them independently, arrange them in the scene and view the result from several perspectives.

| Task | Status |
|------|--------|
| Body type and sculpt chosen per figure (bodies from 5.3, sculpting from 5.5) | ⏸ |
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
| Performance measured with three full figures (sculpt, strand hair, items) on a mid-range phone; this decides whether 6.5 may raise the figure limit | ⏸ |
| Tests + phase report + commit | ⏸ |

**Win condition:** up to three figures coexist; each keeps independent pose data; whole-figure transforms do not corrupt joint transforms; scene state persists; performance acceptable on supported mobile hardware.

---

## Phase 6.5 — Action poses & starter scenes ⏸

**Goal:** ready-made multi-figure scenes to start a project from: fights with
weapons, leaping attacks, and iconographic groups. Every part stays editable.

**Happy path:**

1. New project → **Start from a scene** → "Duel: leaping strike". One figure
   is in mid-air with a raised sword; the other blocks with a shield.
2. Change one figure's body, swap the sword for a gada and move the
   defender. The block still meets the blade.
3. Save as your own project. The template is unchanged.

| Task | Status |
|------|--------|
| **Action pose library**, for every body: leaping overhead strike, mid-air kick, sword guard, overhead swing, spear or trishul thrust, bow draw (arrow nocked, string at the cheek), shield block, mace swing, two-handed ready stance, dodge, recoil or falling back, kneeling archer, fallen | ⏸ |
| Airborne poses: the figure leaves the floor at a stored height | ⏸ |
| Poses declare the items they hold and how (one hand, two hands) | ⏸ |
| **Contacts between figures:** blade on shield, a hand gripping an arm, a foot on a fallen figure. Solved with the 5.3 solver across figures and verified by tests. | ⏸ |
| **Starter scenes,** bundled as project data: sword duel, leaping attack, archer and spearman, three-way battle, one against two, victory over a fallen foe. Plus deity scenes inspired by documented iconography (e.g. Durga and Mahishasura, Nataraja with attendants), labelled "inspired by" and with sources. | ⏸ |
| "Start from a scene" gallery with thumbnails, on desktop and mobile. It opens an editable copy and never changes the template. | ⏸ |
| Scenes adapt when a figure's body or sculpt changes (contacts re-solved) | ⏸ |
| Every scene rendered from several views, reviewed and fixed | ⏸ |
| Tests + phase report + commit | ⏸ |

**Win condition:**

- Every scene opens on desktop and mobile.
- Contacts hold within tolerance, including after body swaps.
- Editing a scene never changes its template.
- Scenes survive save, reload and export.
- Phones stay usable with a full scene.

**Open question:** how many figures. The spec allows up to three per
composition. Larger battles need a higher limit, decided from the Phase 6
performance measurements.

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
