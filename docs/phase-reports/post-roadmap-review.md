PHASE: Roadmap 1 — post-roadmap review (the first-time user's friction)
STATUS: COMPLETE, approved 28 Dec 2026. All 16 improvements built and tested,
28 Dec 2026. On the `gallery` branch.

IMPLEMENTED (by the walkthrough's numbers):
- **#1 Phone: the figure above an open sheet.** A framed view nobody has
  moved is framed again for the space left above the Library or Inspector,
  so the whole figure fits, about 1.5× bigger than before. A view the user
  has moved or zoomed keeps its scale and is cropped round its centre.
  Above an open sheet the bottom bar drops its words, to stay low.
- **#2 Taps just beside a thin part pick it.** A tap that misses the body
  picks the joint whose bone runs nearest it on screen: within a fingertip
  (24 px) on a touch screen, 12 px with a mouse. The upper arm counts as the
  shoulder, as a tap on its skin would. Extra arms and heads count too.
  Further away, a tap still deselects.
- **#3 A relaxed start.** New projects and added figures stand in *Relaxed
  standing*, not the T-pose; Reset pose still gives the rest pose. The
  first-run hint has **Start from a scene**.
- **#4 Framing what is drawn.** Reset view, the view buttons and scenes
  without their own camera fit the posed bodies, what they hold and
  free-standing items, kept clear of the bottom buttons. Raised swords, a
  trishul held high and a child on the shoulders are no longer cut off.
- **#5 The bottom bar is labelled:** Library, Reset view (with a framing
  icon, not the curved arrow that looked like Undo), Views.
- **#6 "Saves automatically on this device"** instead of "Not saved yet"
  (on a phone, "Auto-saves").
- **#7 Undo in the scene notice,** for 8 s, shown only while the scene is
  still the last change. It also gives an untitled project its name back.
- **#8 Add a scene's figures to the ones here.** Scene → Presets → *Replace
  the figures / Add beside them*. Added, they stand to the right with their
  poses, items, contacts and free-standing items; the lighting and floor
  stay; one undo step, with Undo in the notice. Laptops only (a phone edits
  one figure).
- **#9 The Inspector floats on wide screens** (1280 px and up), so the
  figure no longer jumps when Edit mode opens it.
- **#10 One search across the library:** the magnifier in its header.
  Poses, hand gestures, items, hair and faces, characters and scenes, by
  name, Sanskrit name or description, accents ignored. A result does what
  it does in its own tab (a gesture goes on the selected hand, else the
  right; a held item into a free hand). Esc brings the tabs back.
- **#11 Two-handed weapons in contacts.** When a contact moves an arm whose
  item the other hand also grips, that hand grips it again: where it was,
  or slid a little along the shaft if the arm can't reach there now.
- **#12 Keyboard shortcuts on a laptop:** E Edit, C Camera, F focus, Delete
  removes the selected item, Esc clears, Ctrl Z / Ctrl Shift Z / Ctrl Y /
  Ctrl S, and ? lists them (Settings → View). Never while typing.
- **#13 Light drawing for older phones** (Settings → View, saved on the
  device): one pixel per screen pixel, no shadows, no reflections on items,
  the least hair and fur.
- **#14 Rigged GLB export** (Settings → Export → *Rigged*): each figure with
  its skeleton, posed as shown, to pose again in Blender. The body, fitted
  cloth and extra arms and heads bend with the bones. Items, hair and
  hanging cloth hang from the nearest bone, named after their item.
- **#15 Extra arms and heads in the overlap test.** Durga's eight arms and
  Ravana's eighteen arms and nine heads: no overlap.
- **#16 Five figures on a laptop** (adding by hand; it was three), and two
  five-figure scenes: **The melee** and **One against four**. Still a full
  frame rate with five figures on screen.

TESTS:
- Unit: 85 files, 1,198 passed (33 skipped, as before). New:
  `src/app/Review.test.tsx`, `engine/picking/nearPick.test.ts`,
  `features/library/librarySearch.test.ts`,
  `engine/posing/figureLinks.test.ts`, the rigged export in
  `export/modelExport.test.ts`, five figures in `composition.test.ts`, and
  extra limbs in the scene overlap test (details in
  [TESTING.md](../TESTING.md)).
- Browser: new `e2e/review.spec.ts` (taps by mouse and by touch, adding a
  scene, the search, Light drawing, five figures) and the rigged GLB in
  `e2e/phase7.spec.ts`. Tests that assumed the T-pose start now begin from
  rest or compare with the relaxed pose; camera checks read a settled
  camera. Full runs: see the PHASES status line.

HAPPY PATH:
- Open the app: the figure stands relaxed, the bar says what each button
  does, the status says it saves automatically.
- Open the Library on a phone: the figure stays whole above the sheet.
  Search "abhaya" and tap it: the right hand blesses.
- Scene → Presets → *Add beside them* → *An embrace*: two more figures join
  on the right; Undo in the notice takes them away.
- Tap just beside a thin arm: it is picked.
- Settings → Export → *Rigged* → Save 3D model: a `-rigged.glb` that opens
  in Blender with each figure's skeleton.

WIN CONDITION: PASS (each of the 16 is built and tested).

KNOWN LIMITATIONS:
- Rigged GLB: items, hair, hanging cloth and fur follow the bone they hang
  from, as they are now. They do not bend or drape anew when re-posed in
  Blender, and fitted cloth loses the give where the body pressed on it.
  The model files (posed or rigged) are uncompressed: *Rama and Ravana* is
  about 50 MB.
- Taps just beside a part help most when the figure is small on screen;
  with the figure close, the skin itself is the easier target.
- Light drawing is a choice, not automatic: the app does not yet measure the
  phone and switch it on.
- No preset scene yet has a two-handed weapon in a contact; the re-grip
  serves the user's own contacts.

ARCHITECTURAL DECISIONS:
- Framing fits the box of what is drawn, sampled from posed vertices, in
  place of standing heights. Untouched framed views are framed again before
  paint when the viewport changes size.
- Contacts re-grip the second hand inside `solveLink`, so the app and the
  scene tests solve alike.
- The rigged export mirrors each figure's bone tree and rebuilds the skinned
  meshes on it (morphs baked, unused vertices dropped), rather than cloning
  the live scene.
- Details are in [ARCHITECTURE.md](../ARCHITECTURE.md), *Post-roadmap review*.

FILES / MODULES CHANGED:
- New: `app/shortcuts.ts`, `components/common/useMediaQuery.ts`,
  `components/panels/LibrarySearch.tsx`, `data/presets/startingPose.ts`,
  `engine/picking/nearPick.ts`, `features/library/librarySearch.ts` and
  `libraryActions.ts`.
- Changed: `engine/camera/framing.ts`, `engine/scene/CameraRig.tsx`,
  `Viewport.tsx`, `FigureModel.tsx`, `figureRuntime.ts`, `figureParts.ts`,
  `TestHooks.tsx`, `engine/posing/figureLinks.ts`, `export/modelExport.ts`,
  `features/projects/projectService.ts`, `features/export/*`,
  `store/compositionStore.ts`, `projectStore.ts`, `workspaceStore.ts`,
  `data/scenes/sceneTemplates.ts`, and the layout and panel components
  named above.
- Docs: PHASES, PHASES2, ARCHITECTURE, MOBILE_UX, TESTING, DATA_MODEL.

NEXT PHASE:
- Roadmap 2, Phase 14: the vahanas (horse, lion, bull, elephant), once you
  approve this review.

RESUME INSTRUCTIONS:
- `git checkout gallery`, `npm install`, `npx vite --port 5173`.
- `npx vitest run`, then `npx playwright test`.
- Start Phase 14 from [PHASES2.md](../PHASES2.md).
