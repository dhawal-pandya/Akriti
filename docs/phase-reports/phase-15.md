PHASE: 15 (Roadmap 2) — Sets: the sky, the ground and the painted backdrop
STATUS: PARTIAL, built and waiting for your look (the gate). On the `gallery`
branch. All eleven tasks are built; the phase stays open until you approve
the gate, *the field before Lanka*.

THE GATE (your decision):
- The plan asked for one set, shown to you before the rest: ground, sky and
  three painted panels behind a real scene. If painted panels don't read as
  "a painting come to life", the near hills get modelled in 3D instead, and
  you choose.
- Renders, behind *Rama and Ravana* (grid off):
  - afternoon, dusk, morning and night:
    /private/tmp/claude-501/s/294777824933/scratchpad/p15/gate-sheet.jpg
  - a sunset behind Lanka, and the afternoon again after the last changes:
    /private/tmp/claude-501/s/294777824933/scratchpad/p15/sheet3.jpg
  - the same set drawn in the gallery's 3D view:
    /private/tmp/claude-501/s/294777824933/scratchpad/p15/gallery-set.png
- In the studio: Library → Scene → **Set** → *The field before Lanka*.

IMPLEMENTED:
- **The set as data** (task 1): `scene.set` in the project file holds the set,
  its seed, hour, sun direction, ground, haze and detail. No set means the
  studio's grey, the default. It is saved, undone and redone, exported and
  imported. Files from before open in the studio; a broken set is refused.
- **The sky by the hour** (task 3): dawn, morning, noon, afternoon, dusk and
  night.
  - One table (`data/sets/hours.ts`) drives both the sky and the light, so the
    sun's disc stands where the key light comes from. At night the key light
    is the moon.
  - The sky has painted clouds lit from the sun's side, stars, rays fanning
    from a low sun, and the colour of dust when a battle hangs in the air.
- **The ground** (task 4): level at the floor's height round the figures, so
  every pose and foot stands as before, then rolling away beyond.
  - Six grounds painted on the graphics card: earth and stone (with cracks),
    trampled earth (scuffs, footprints), grass (blades), sand and shore
    (ripples).
  - The sun's shadows fall on it.
- **The painted backdrop** (task 5): curved panels standing round the scene,
  painted in code on canvases.
  - Hills and mountains are shaded as relief: rock towards the crest, green
    growth below, lit from the sun's side, brushed along the contours.
  - Tree lines are built from leaf clumps. A city is built from walls,
    bastions, a gate tower, mansions, domes and towers.
  - Farther panels are paler. Panels standing towards the sun are seen from
    their shaded side, the more so the lower the sun.
  - Changing the hour or the haze doesn't repaint; only the seed and the sun's
    side do.
- **The air** (task 6): haze with distance (a slider), dust at the backdrop's
  foot, smoke over Lanka, rays at a low sun. The sky's foot, the fog and the
  far panels share one colour, so they meet without a seam.
- **Scatter** (task 7): stones, tufts of grass and spent arrows (some stuck in
  the ground, some lying on it).
  - One draw for each kind.
  - The same for the same seed.
  - Kept clear of where the figures stand.
- **Library → Scene → Set** (task 8): Studio or a set; then the hour, where
  the sun (or moon) stands, the ground, the haze, *Full* or *Light*, and
  *Vary*.
  - While a set is on, the Scene tab's lighting, background and floor say so
    and stand aside.
  - Phones and *Light drawing* always draw it light: the sky, the ground and
    the two farthest panels, with nothing scattered.
- **Exports and the gallery** (task 9):
  - A PNG shows the set; a transparent PNG leaves it out (shadows stay if
    asked for).
  - The 3D model has a *Set* group: the ground with its colours, the panels as
    picture cut-outs, stones, grass and arrows. It adds 3.4 MB behind *Rama
    and Ravana* (34.1 MB without it).
  - A published piece keeps its set in `view.json`. The gallery draws it live
    from that data, as the studio does, and the publish script leaves it out
    of `piece.glb`, so a set adds nothing to a piece's download.
- **The first set,** *the field before Lanka*, after Valmiki: Lanka on the
  lofty summit of Trikuta, ringed with ramparts of gold, its gates and
  mansions like white clouds (Sundara Kanda 2–3). The vanaras storm it with
  trees and rocks (Yuddha Kanda 42). See the new board,
  [lanka-field.md](../references/lanka-field.md).

TESTS:
- `engine/sets/sets.test.ts`, 29 cases:
  - the set saved, reloaded, undone and redone; old files open in the studio;
    broken sets refused;
  - seeded noise repeats and has no seam round a ring;
  - the stage is level and the relief stays within bounds; the ground faces up
    and reaches past the backdrop;
  - panel layout and canvas limits; each panel stands on the ground under it;
  - Trikuta's three peaks, with the middle one highest and its summit level;
  - the light set's panels, and the haze ordering;
  - the key light at the sun, and brightness by hour;
  - the scatter repeats, keeps clear of figures and rests on the ground;
  - the Set actions and their undo;
  - the model's *Set* group, and the set kept out of the figures and out of a
    hidden model;
  - the dusty horizon; figure spots (riders left out).
- `e2e/phase15.spec.ts`: the Set tab in the browser.
  - The field is chosen and drawn (its sky, ground, three panels and arrows).
  - Its hour and ground are changed, it is varied, and two undos work.
  - The Scene tab's note shows.
  - *Light* keeps two panels and no scatter.
  - Back to the studio, nothing of the set is left.
- Whole suite: 95 files, 1325 unit tests passed, 34 skipped. Browser subset (phases 0, 1, 6, 7, 13.9,
  14, 15 and the review): 34 passed, 6 skipped.

SPEED (task 10), on this laptop's graphics card, behind *Rama and Ravana*:
- A frame costs 0.4 ms more with the full set (11 more draws), 0.3 ms with
  the light set. The target was under 2 ms.
- Switching the set on takes about half a second. A new seed takes about
  0.2 s; a new hour about 0.25 s, with no repainting.
- Not yet measured on a real phone.

HAPPY PATH:
- Open *Rama and Ravana* (Library → Scene → Presets).
- Library → Scene → Set → *The field before Lanka*. The plain, Trikuta and
  Lanka appear behind the figures, lit by the afternoon sun.
- Choose *Dusk* and turn *Sun from* to 170°: the sun sets behind Lanka.
- *Vary* for new stones and ridges; undo.
- Export a PNG. Export it again transparent: the figures alone.
- Export the 3D model: the *Set* group is in it.

WIN CONDITION:
- PENDING your look at the gate. Everything else passes.

KNOWN LIMITATIONS:
- Only one set so far. The forests, the shore and the courts come with 15.5
  and 15.7.
- Seen from high above, the panels show as what they are, painted flats: a
  painting works from eye height.
- The painted outlines are hard-edged (an edge that is soft left the picture
  see-through there), though the texture's resolution keeps them smooth at a
  normal distance.
- The sky, haze and dust aren't in the 3D model: they are shaders a model
  can't carry.
- *Rama and Ravana* in the gallery stays on its grey background. Giving it
  the set is your call (see NEXT PHASE).
- A pebble can still sit under a foot; arrows and grass keep clear.

ARCHITECTURAL DECISIONS:
- A set is scene data with a seed, never a shipped image. Everything is
  drawn in code, the same on every load.
- The set lives in the figure store beside the wind, so the history and the
  project file carry it with no new plumbing.
- The studio floor stays under a set, invisible, to take taps (measure,
  deselect) and a transparent picture's shadows. Nothing in the set can be
  picked.
- The gallery draws a piece's set from its data rather than baking it into
  the model. This differs from the plan's "baked" wording: it gives the same
  look, with the sky and haze the model couldn't carry, and no download.

FILES / MODULES CHANGED:
- New:
  - `types/set.ts`;
  - `data/sets/` (sets, hours, grounds);
  - `engine/sets/` (noise, ground, sky, panels, scatter, air, SetScene,
    setExport, tests);
  - `features/sets/setActions.ts`;
  - `components/panels/SetPanel.tsx`;
  - `e2e/phase15.spec.ts`;
  - `docs/references/lanka-field.md`.
- Changed:
  - `persistence/schemas.ts`, `store/figureStore.ts`, `store/historyStore.ts`,
    `store/workspaceStore.ts`, `features/projects/projectDocument.ts`;
  - `engine/scene/Viewport.tsx`, `engine/scene/CameraRig.tsx`,
    `engine/scene/TestHooks.tsx`, `engine/rendering/capture.ts`;
  - `export/modelExport.ts`, `components/panels/SceneTab.tsx`,
    `components/layout/WorkspaceViewport.tsx`;
  - `gallery/PieceViewer.tsx`, `data/gallery/pieces.ts`,
    `scripts/publish-gallery.mjs`.

NEXT PHASE:
- 15.3, the vanaras' weapons and the battlefield's props: stones, boulders,
  uprooted trees, a mountain peak, new holds, the field after a battle, the
  *śataghnī*. It doesn't depend on the gate's outcome, so it goes ahead while
  you look.

RESUME INSTRUCTIONS:
- `git checkout gallery`, then `npx vite --port 5173`, then open
  `/Akriti/?scene=deity.rama-ravana` and Library → Scene → Set.
- Tests:
  - `npx vitest run src/engine/sets`;
  - `npx playwright test e2e/phase15.spec.ts --project=desktop`.
