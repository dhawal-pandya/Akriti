# Akriti — Architecture

## Stack (as installed)

| Layer | Choice | Version |
|---|---|---|
| UI framework | React | 19.3 |
| Build | Vite (Rolldown) | 8.4 |
| Language | TypeScript (native compiler) | 7.1 |
| 3D | three.js | 0.188 |
| React ↔ 3D | @react-three/fiber | 9.8 |
| 3D helpers | @react-three/drei | 10.7 |
| Styling | Tailwind CSS | 4.3 |
| State | Zustand | 5.1 |
| Validation | Zod | 4.6 |
| Unit / component tests | Vitest + React Testing Library | 5.1 / 16.3 |
| E2E | Playwright | 1.66 |
| Asset pipeline (dev only) | glTF-Transform + sharp | 4.5 / 0.35 |

shadcn/ui is deferred until there are enough form controls to justify it
(Phase 1 inspector); Phase 0 uses a handful of hand-written components and an
inline SVG icon set to avoid dependencies.

## Principle: state → projection

```
 ┌───────────── UI (React DOM) ─────────────┐
 │ TopBar · ViewportControls · RigInspector │──writes──┐
 └──────────────────────────────────────────┘          ▼
                                            ┌─────────────────────┐
                                            │  Zustand stores      │  plain, serialisable data
                                            │  figureStore         │  (bodyModelId, pose, …)
                                            │  workspaceStore      │  (theme, camera, toggles)
                                            └─────────┬───────────┘
                                                      │ reads
 ┌──────────── Engine (R3F / three.js) ─────────────┐ ▼
 │ Viewport → FigureModel → bindRig/applyPose       │
 │          → CameraRig (OrbitControls)              │── reports load result, settled camera
 └───────────────────────────────────────────────────┘
```

The scene never owns composition state (ADR 0003).

## Posing pipeline (Phase 1)

```
 slider / number field ─┐
 gizmo (proxy object) ──┼─► poseActions.setJoint(id, rotation)
 reset joint / limb ────┘        │  clamp to jointFrames limits (if enabled)
                                 ▼
                     figureStore.pose (anatomical degrees)
                                 │
                FigureModel ─► applyPose: local = P⁻¹ · q(anatomical→figure axes) · P · rest
```

- **Selection:** tapping the figure raycasts the skinned mesh (three skins
  vertices during the raycast; cached bounds are cleared after each pose
  change and recomputed only on tap). The hit triangle's skin weights choose
  the joint; finger/toe hits resolve to the nearest selectable ancestor.
- **Gizmo:** drei `TransformControls` drives an invisible proxy at the joint;
  its world rotation is `parentWorld · P⁻¹ · q`. The proxy is re-synced from
  the store every frame, so limits are visible while dragging.
- **Modes:** Camera / Edit (see MOBILE_UX.md). The gizmo and the inspector
  show only in Edit. `workspaceStore.select()` is for panels: it switches to
  Edit and opens the inspector. `pick()` is for viewport taps and for adding
  items and figures: it never changes the mode, and in Camera mode it only
  marks the part.
- **Settings** (Phase 6.2): `components/dialogs/SettingsDialog.tsx`, with tabs
  for the project (`ProjectSection`), view options and defaults.
  `store/preferences.ts` holds the defaults (LocalStorage `akriti.defaults`);
  `blankProject()` reads them.

## History, persistence and files (Phase 2)

```
figureStore ──subscribe──► historyStore (undo/redo snapshots, grouped)      ADR 0007
     │   └────subscribe──► projectService autosave ─► projectRepository ─► IndexedDB
workspaceStore (camera, grid, material) ──┘                                  ADR 0006
files ─► parseJsonText ─► migrations (format → version → Zod → assets) ─► loadIntoStores
```

- `features/projects/projectDocument.ts` converts between stores and documents.
- `features/projects/projectService.ts` handles boot and recovery, autosave,
  new/open/rename/duplicate/delete, and import/export.
- Grounded presets and "Drop to floor" query the mounted figure through
  `engine/scene/figureRuntime.ts`. This is a read-only measurement of skinned
  vertices; the result is written to state like any other edit.

## Modular figure: extra arms and attachments (Phase 3)

```
figureStore.limbs / .attachments (plain data)
        │
FigureModel ─► FigureParts (engine/scene/figureParts.ts)
                 ├─ arm templates (L, R) cut from the body mesh      limbRig.ts · ADR 0004
                 ├─ LimbRig per arm: socket under a torso bone → cloned bone chain → SkinnedMesh + shoulder cap
                 ├─ attachment anchors under bones (base or extra-arm) → procedural asset instance   ADR 0008
                 └─ resolve({jointId, limbId?}) → { bone, P, anchor }  — one handle type for gizmo, picking, tests
```

- `syncLimbs` and `syncAttachments` reconcile the scene with the store after
  every change: create, update and dispose. Arm geometry is shared per side.
- The gizmo (`JointManipulator`) works on any joint handle. A separate
  `AttachmentManipulator` moves or rotates items in their joint's frame.
- `store/selectionGuard.ts` clears a selection whose arm or item disappeared
  (undo, load, removal).
- Domain operations: `features/figures/limbActions.ts` for arms (add, pair,
  fan arrangements, cap, mirror, copy the natural arm's pose) and
  `features/accessories/attachmentActions.ts` for items (target choice,
  retarget, duplicate, grip). Each is one undo step.

## Adaptive poses, collision and fitting (Phase 5.3)

- **Body probe** (`engine/rigging/bodyProbe.ts`): measurements on the real
  skinned mesh (joint positions, palm, fingertips, soles, skin near a joint).
  Shared by the pose lab (Node) and the app, so a check written once runs in
  both. The runtime lends the displayed skeleton through `withProbe` and
  restores the stored pose afterwards.
- **Contacts** (`engine/posing/contacts.ts`): presets and mudras declare what
  must touch; a deterministic Nelder–Mead solve moves only the listed joints
  (±25°, within limits) until each contact holds. Applying a preset, applying
  a mudra and switching body solve them; a body switch solves after the new
  body loads and amends the same undo step.
- **Collision** (`engine/posing/bodyCollision.ts`): tapered capsules fitted to
  the mesh when the body loads. `setJoint` asks the runtime for the furthest
  the joint may turn without pushing any pair deeper than before (or than a
  3 cm tolerance for resting contact), by bisection. Moving out is always
  allowed. The joint-limits switch turns it off. The camera is kept 15 cm
  outside the capsules.
- **Fitting** (`engine/fitting/`): garland, hair, skull and hand-point fitters
  on plain arrays. `fitInWorker` runs them in a Web Worker; results go to
  `data/assets/measuredFits.ts`, and the figure rebuilds its items.
- **Corner joint handle** (`engine/scene/CornerGizmo.tsx`): a second small
  canvas whose camera copies the main camera's orientation (shared through
  `liveView.ts`, redrawn after each main frame). Its rotate gizmo writes
  through `setJoint`, like the sliders.

## Body shape (Phase 5.5)

[ADR 0012](decisions/0012-body-shape-engine.md). `figure.shape` (slider
values) is projected onto the loaded skeleton and mesh by
`engine/rigging/bodyShape.ts`. It never changes the rig or a joint angle.

- **Sizes** scale a bone uniformly (pelvis for height, head, hands, feet), so
  everything below it grows with it.
- **Lengths** move a joint along its parent bone (neck, collarbones, upper
  arm, forearm, thigh, shin). Hip width moves the hip joints sideways in
  figure space.
- **Morphs** are generated once per mesh, when the body loads, from the skin
  weights:
  - mass (muscle overall and by area, weight, belly, chest, waist, hips) along
    smoothed normals, faded round the crotch; bust and glutes round apexes
    measured on the mesh (the front-most chest and back-most seat skin per side);
  - stretch: as a length slider moves a segment's end joint, the segment's
    skin follows in proportion to how far along it lies;
  - soft (Roadmap 2, Phase 13.7): the sculpt's relief smoothed away over the
    torso, arms and legs. It uses Taubin smoothing, which keeps the volume,
    projected on the normals so the skin's texture does not slide. It is
    masked off the face, hands and feet by the skin weights, and the mask is
    kept on the mesh as `akritiDefine`.
  They are relative morph targets on the GPU.
- **Muscle definition** drives the soft morph from each body's own softness
  (`BASE_SOFTNESS`: the feminine body starts three-quarters soft, the
  masculine as sculpted) towards fully soft (−1) or the stock sculpt (+1).
  Most of the sculpt's muscle is drawn in the skin's normal map, so the
  figure's skin materials also fade the map's detail over the `akritiDefine`
  region (`withBodyDetail`). A soft figure always has skin materials of its
  own.
- **Grounding:** after a change the rest pose is re-grounded by moving the
  hips' rest height.

`FigureModel` applies the shape during render (before the pose effect), then:

- extra arms take the arm length, hand size and mass morphs
  (`LimbRig.setShape`);
- held items divide their scale by the hand's cumulative size, so they keep
  their real size;
- the figure's **body key** (`<body>~<shape>`) changes. Fits for an unseen
  key are measured in the Web Worker (debounced 400 ms) and the items rebuild.

`shapeActions.ts` carries the pose's contacts to the new body key before each
change. They are re-solved when the reshaped body is live, in the same undo
step. Sculpting is its own undo step: the history store puts a boundary
between shape and non-shape changes.

## Hair and flowing items (Phase 5.8)

[ADR 0013](decisions/0013-hair-and-flowing-items.md). Everything that hangs
or flows is a **soft item**: its catalogue builder has an entry in
`engine/drape/softParts.ts`. The entry gives the chains to settle (rest
shape in the item's frame, pins, stiffness, clearance) and how to redraw the
item from settled chains.

- `FigureParts` builds soft items per instance (`plan` + `render`); other
  items are cloned from the asset cache. Changing hair settings, the detail
  setting, or putting a crown on the head builds the item again.
- `FigureModel` owns a `DrapeScheduler`. Every change of pose, shape, items,
  wind, detail or figure placement asks for a drape. A coarse one runs at
  most every 100 ms, one in flight; a full one runs 250 ms after the last
  change. A snapshot reads, in figure space:
  - every skeleton bone's matrix;
  - the posed collision capsules (extra arms included);
  - the hands' anchor frames, for pins in the other hand;
  - world gravity and wind;
  - each soft item's frame.
- `drape.worker.ts` keeps each body key's skin subsample (sent once,
  extracted at rest through the probe) and runs `solveDrape`:
  1. skin the subsample;
  2. settle each chain (`solveChain`);
  3. grow hair strands between the settled guides (`growStrands`);
  4. send everything back in each item's frame (transferable buffers).
  Stale results are dropped. A result for an item that has since been
  rebuilt is ignored.
- Hair strands render as camera-facing ribbons with a Kajiya–Kay shader
  (`engine/attachments/strandHair.ts`), lit from the studio's key and fill
  directions: one draw call per head.
- Without Web Workers, or at Solid detail, soft items draw their static
  shapes.

## Multi-figure composition (Phase 6)

See [ADR 0014](decisions/0014-multi-figure-composition.md).

- **One active figure.** The figure being edited lives in `figureStore`, as
  before. The others are plain `FigureData` records parked in
  `compositionStore` (figure list, active id, parked records). Switching
  (`features/figures/compositionActions.ts`) swaps data in one batch. It is
  not an undo step and does not trigger a save.
- **Rendering.** `Viewport` draws one `FigureModel` per figure, keyed by its
  id. Each reads live data (active) or its parked record, and owns its model
  clone, parts, fits, colliders and drape scheduler. Gizmos, the angle guide,
  the geometry runtime and the e2e hooks belong to the active figure only.
  Tapping another figure switches to it; Shift-click adds it to the selection.
- **Undo** snapshots the whole composition. The figure and composition
  stores both feed one recorder, which compares against the last recorded
  snapshot.
- **Arrangement.** `setFigureTransform` applies the active figure's change of
  placement to the figures selected with it. Size is a uniform `scale` on the
  figure's group, above the rig.
- **Scene look** (`workspaceStore`, saved with the project): seven lighting
  presets as data (`data/defaults/lighting.ts`; ambient, key and optional
  fill and rim, centred on the composition, with the shadow frustum fitted to
  it), a strength multiplier, background colour, floor style (shadow catcher,
  solid or none) and grid.
- **Camera.** Named views and the default view frame all figures
  (`compositionBounds`). The orthographic projection swaps in a drei
  `OrthographicCamera` whose zoom shows what the perspective camera showed
  at the orbit target (`orthoZoomFor`). The orbit target is carried across the
  swap.
- **Guides** (`engine/scene/Guides.tsx`), view aids only:
  - **heights:** a ruler beside each figure, from the deformed skin's bounds;
  - **joint angles:** the angle at the selected joint between the bone in and
    the bone out (`guideMath.jointAngleDeg`);
  - **measure:** two tapped points on a body or the floor, and the distance
    between them. Measuring taps never select.

## Action poses, contacts between figures and starter scenes (Phase 6.5)

See [ADR 0015](decisions/0015-figure-links-and-starter-scenes.md).

- **Poses from targets.** Action, Together and Iconography presets are
  written as targets (`data/presets/actionPoses.ts`), not angles. A
  node-only solver (`test/poseAuthoring.ts`) solves them on each bundled
  body's real mesh: wrist position, elbow direction, weapon or palm
  direction, second hands on two-handed weapons, anchors such as a nock at
  the cheek. It never lets an arm sink into the body (a penalty from the
  collision capsules). Ground contacts are solved next, then the figure is
  grounded or lifted. The result is stored per body in
  `actionPoses.data.ts`, and the same test file checks it every run.
- **Contacts between figures** (`types/link.ts`, `engine/posing/figureLinks.ts`):
  - A goal is measured on the reached figure in world space.
  - The reaching limb of the other figure is solved until it touches the
    goal (Nelder–Mead over the arm or leg, turning a palm onto a surface).
  - Every figure registers a probe (`engine/scene/figureProbes.ts`), so
    contacts work between parked figures too.
- **The keeper** (`features/scenes/linkActions.ts`) re-makes a contact only
  when it no longer holds, and only after a deliberate change: a body or
  shape, a figure moved, an item taken or swapped in a linked hand, or a
  project opened. Posing by hand never fights a contact. Re-solves after an
  edit amend that edit's undo step; on opening they stay out of the history.
- **Starter scenes:**
  - `data/scenes/sceneTemplates.ts` holds the templates.
  - `features/scenes/sceneDocument.ts` builds a fresh project document from a
    template.
  - `loadScene` loads it into the open project as one undo step (figures,
    contacts, scene look, camera; an untitled project takes the scene's
    name). `newProjectFromScene` opens it as a new project, for `?scene=<id>`
    links.
  - The gallery is Library → Scene → Presets (beside New scene); a phone lists one-figure scenes
    only.
- **Hand picker.** Adding a held item asks which hand. `holdInHand` puts down
  what that hand held and shapes it for the new item, as one undo step.
- **Airborne drape.** A figure whose lowest point is above the floor gets an
  upward pull in its drape request, up to 60% of gravity at 30 cm, so hair
  and malas float in a leap.

## Export and finishing (Phase 7)

See [ADR 0016](decisions/0016-image-and-model-export.md).

- **Image** (`engine/rendering/capture.ts`, `features/export/`):
  - the live renderer draws one more frame at the export size and shape,
    with the screen's lights and tone mapping, then is restored;
  - a different shape widens the camera to keep everything that is on
    screen;
  - transparent captures clear the background and keep shadows or not;
  - `ExportBridge` (inside the Canvas) hands the renderer, scene and camera
    to the export actions;
  - a `capturing` flag hides the grid, guides, gizmos, skeleton and
    selection marks.
- **3D model** (`export/modelExport.ts`):
  - every visible mesh is baked to static world-space geometry (CPU
    skinning, morphs, extra arms, instanced meshes, hair ribbons facing the
    camera);
  - shades painted into vertex colours (a bush's leaves, a mask's fur
    strokes, the ape head's creases) are carried over where the material
    shows them. Before Phase 13.7's follow-up they were dropped, and the
    bushes in *Rama shoots Vali* came out grey in 3D;
  - grouped per figure and written as GLB by `GLTFExporter`, loaded on
    demand.
- **Settings → Export** holds size, shape, background and floor shadows,
  remembered on the device (`akriti.export`).
- **Import repairs** (`persistence/migrations/repair.ts`). A project file is
  upgraded, then repaired, then validated:
  - unknown joints are dropped;
  - items on missing arms or joints are dropped;
  - repeated ids are renumbered;
  - contacts naming missing figures are dropped;
  - unknown bodies get the default body.
  The notice lists each repair. Stored projects still use the strict
  parser.
- **First-run hint** (`components/layout/FirstRunHint.tsx`): once per device,
  beside the mode switch.

## Gallery (Roadmap 2, Phase 8)

See [ADR 0017](decisions/0017-gallery-published-pieces.md) and
[PHASES2.md](PHASES2.md).

- **Pieces** (`data/gallery/pieces.ts`): id (its address), the scene
  template it is staged from, title, tradition, summary, story, note and
  sources. Plain data with no imports. The templates take their
  `inspiredBy` from it, and are marked `gallery`, which keeps them out of
  the presets (`PRESET_SCENES`).
- **Publishing** (`scripts/publish-gallery.mjs`, against the dev server):
  stages each piece in the studio, exports the image and the model with the
  Phase 7 export, compresses the model (meshopt) and writes
  `public/gallery/<id>/` (`piece.glb`, `cover.webp`, `card.webp`,
  `share.jpg`, `view.json`). A crowded piece (Phase 15.9) carries a `lod`
  for lighter publishing: its hair, fur and leaves keep every n-th **whole**
  strand, tuft or leaf (found as connected runs of triangles, so none is
  cut short), more of them left out of a very dense mesh and of figures far
  from the piece's camera (measured from the middle of their bounds, as
  figures are baked where they stand); its solid meshes and its crowd's
  light copies are simplified a little further. Pieces without one publish
  as before.
- **Gallery page** (`gallery/index.html`, `src/gallery/`): a second entry.
  `route.ts` reads the address (index, a piece, a missing piece, or not
  found). `GalleryApp.tsx` shows the cards and piece pages: image, story,
  note, sources, *View in 3D*, *Open in studio* (`?scene=`), *Share* (share
  sheet, else copy). `PieceViewer.tsx` is loaded on demand: the baked GLB
  through drei's `useGLTF`, the studio's light presets, orbit within limits.
  The orbit stops at the horizon, or as low as the piece's own camera if it
  looks up at its subject (`lowestPolar`), kept above the ground however
  far it is zoomed out.
  The model is let go (disposed, its cache cleared) only once it is really
  gone. In development, StrictMode's unmount-and-mount had cleared the cache,
  so the piece loaded again and Suspense left it hidden; the 3D view drew
  nothing on the dev server, though the built site was right.
- **Pages per piece** (`vite/galleryPages.ts`): at build, a copy of the
  gallery page per piece with its own title and preview tags, and the site's
  `404.html`. In development, piece addresses are rewritten to the gallery
  page.
- **The studio's door**: a *Gallery* link in the top bar; Library → Scene →
  Presets points there too.

## Look (Roadmap 2, Phase 9)

- **Reflections** (`engine/rendering/reflections.ts`, `scene/Reflections.tsx`):
  each light preset's surroundings (its sky and ground, a softbox per light,
  strips overhead) are built in code and turned into an environment map
  (`PMREMGenerator.fromScene`, 128 px) given only to metals and polished
  stones (metalness ≥ 0.5 or clear coat ≥ 0.5). Skin, hair and cloth keep the
  lights they had. The gallery viewer gives the same map to the loaded
  piece's metals.
- **Skin** (`materials/figureMaterials.ts`, `withSkinShading`): the standard
  lighting chunk with one change: the direct diffuse light wraps past the
  shadow's edge per channel (red furthest), a stand-in for subsurface
  scattering. Applied to every skin material (clay, tinted, textured), once.
- **Finishes** (`materials/finishes.ts`, `FinishPass` in `Viewport.tsx`):
  each frame before drawing, every mesh under a figure or the scene's items
  shows the finish's shared material (per side), its own kept in `userData`;
  strand hair keeps its shader and takes the finish's colour. Extra arms are
  given the body's own material (`naturalMaterial`), so a finish never
  sticks to them. Exports render and bake what is shown.
- **Clay detail** (`clayFor`): clay skin keeps the body's normal map and the
  eyes keep their painted irises, so clay shows the same creases and gaze as
  textured.
- **Faces** (`engine/rigging/faceExpressions.ts`): at load the face is
  measured at rest (eyeballs, brow ends, the profile down the middle for the
  nose tip and the line between the lips, the mouth's corners). Each
  expression is a set of smooth pushes at those landmarks plus eyelids
  turned over the eyeball (never into it), weighted by the head's skin
  weights, and stored as relative morph targets on the body and on the brow
  mesh (which holds the lashes), like the shape morphs. Each expression is
  stored in four steps (exact at 25/50/75/100%) that fill in turn, because
  the lids turn and a single straight blend would cut through the eyeball
  halfway; a final guard keeps any point near an eye outside it.
  `FigureModel` sets the steps for the strength `figure.face` asks for.
  Extra arms do not copy these morphs.
- **Face and body colours** (Phase 9.5; `engine/rigging/bodyRegions.ts`,
  `materials/bodyColourShading.ts`): a weight per vertex for the lips,
  eyelids, palms and fingertips, and soles, worked out at load from the
  face's landmarks and the hand and foot bones (palms by the side the thumb
  is on) and stored as a vertex attribute (`akritiRegion`; extra arms copy
  it). The figure's own skin materials (`SkinMaterials`) mix towards each
  part's colour by that weight, keeping the shading detail; the colours are
  uniforms shared by the figure's skin materials. Irises are recoloured on a
  per-figure eye material, inside the iris disc of the bodies' eye texture.
  The model export writes the parts into vertex colours on plain-colour
  (clay) skin.

## Clothing (Roadmap 2, Phase 10)

The decision is in [ADR 0018](decisions/0018-garments-fitted-and-hanging.md).

- **Data** (`data/garments/garments.ts`): a garment is a fitted part (where
  it is cut, how loose it is, its folds, rolls and gathers), hanging parts
  (a pleat fan, ends and loops) and a look (base colour, gold border, inner
  line, silk, buti). Its `layer` says what it is worn over. A figure lists
  what it wears in `figure.garments`, with optional colours per garment.
- **Fitted part** (`engine/garments/fitted.ts`, `garmentSurface.ts`): cut
  from the body's own mesh at rest. There are three kinds of cut, combined
  as a garment needs:
  - between a top and a bottom level (a waistline dipping at the front, a
    hem rising at the outer leg), measured from the skeleton's rest joints;
  - a band between two places (an uttariya from one shoulder to the other
    hip);
  - a region: only the skin the named joints mostly carry.

  Points within 4 mm of a cut are moved onto it, so the cut leaves no sliver
  triangles. Only the shape morphs that move the skin within 2 cm of the cut
  are kept. The cut is then shaped into cloth:
  1. pushed off the skin and smoothed (Taubin) into an envelope that bridges
     over muscle, kept clear of the skin (and of the layers beneath) after
     each round;
  2. subdivided with the skin, then smoothed again, lightly;
  3. eased out towards the hem, with folds round each leg and the kaccha's
     gathered folds up the back;
  4. pushed clear of the skin in the creases (crotch, groin), using the
     drape's own skin search;
  5. its edges turned into rolls: a waistband with its border on top, and
     hems.

  A **wrapped** garment (a breast band, a blouse, a pallu) goes round the
  body as a length of cloth does. It is pushed outwards from the spine, not
  along the skin's normals, which would push it sideways into the cleavage
  and down under the bust. After each round of smoothing, every height is
  pulled out to its outline seen from above (a convex hull, along lines out
  from the spine: a hull's own middle lies just behind a cloth that covers
  only the front), then each sector round the body to its profile seen from
  the side, so the cloth spans the cleavage and the crease under the bust.
  The moves are smoothed over the mesh and made in the bind pose. The wrap
  fades out above the armpits, and the arms (a blouse's sleeves) take no
  part in it.

  A blouse is cut below a **neckline** (its depth at the front and back
  middles, its width at the shoulders, its shape) and down the upper arms to
  its **sleeves'** length; the neckline is its top edge, the sleeves' ends
  hems. A saree's **pallu** is a band that covers the front and stops just
  behind the left shoulder, where its fall hangs as a **pleat fan** pinned to
  the garment's nearest point to a place, carried by the chest. The saree's
  **pleats** fan out towards the hem: each column turns round the body by
  the hem, the panel's spreading and the plain cloth either side making
  room, less and less round to the back.

  A band can **narrow** from one end to the other and carry **knife pleats
  along its length**: the pallu is pleated from the waist and gathered in to
  the shoulder pin. The pleats are laid on where the cloth lies (not where
  the skin under it is, which a wrap carries up onto the cloth bridging from
  the breast), pressed shallower where the band narrows, and the borders
  narrow with it: distances across a gathered band are measured in the
  cloth's full width. A band's ends have no border or roll, since its cloth
  goes on there (into the pallu's fall, into the tuck at the waist).

  The borders are measured on the finished cloth. The result is a
  `SkinnedMesh` on the body's skeleton, with the skin weights of the skin it
  grew from, so it follows every pose, body type and sculpt like the skin.
- **Built in the background** (`garmentBuild.ts`, `garment.worker.ts`):
  - A figure's garments are built in layer order in a worker, which keeps
    each body it is sent. Without workers they are built inline.
  - Each layer is built over the ones beneath. The height of the cloth
    beneath is widened and softened first, so an upper layer bridges the
    creases of a lower one instead of following them.
  - Builds are cached by body, garments and layer. A build takes about 0.3 s
    a garment.
  - `FigureGarments` (`figureGarments.ts`) shows results as they arrive and
    drops stale ones. A colour change recolours in place.
- **Hanging parts** (`clothSolve.ts`, run in the drape worker): a grid of
  points solved with position-based dynamics (stretch, shear and bend
  constraints, the body as colliders, a floor with friction). There are
  four kinds:
  - pleats: an accordion with depth, uneven and offset;
  - ends: a strip hanging from a place on the garment;
  - loops: a strip pinned at both ends, sagging by its extra length;
  - skirts (Phase 13): a cloth hung all round the bottom edge of a short
    fitted yoke at the hips. A tube welded at its seam (the lehenga, the
    saree with its panel of pressed pleats); a wrap whose outer layer is
    kept over its inner one (the veshti); or worn kaccha, its hem's front
    and back middles joined under the crotch so each half goes round a leg
    (the draped dhoti). Cloth grips the skin (friction), and cloth drawn
    taut over a knee is lifted clear between its points too.

  Skirts are solved first. Every other hanging part (a pleat fan, a
  cloth's end, the pallu) is then kept outside them, along the skirt's
  outward normal: the skirt is recorded at each stage of its settle, and
  the part meets it as it lay at the same stage, so it is never left behind
  it.

  Pinned points ride the fitted garment (`pinsNow`: CPU-skinned garment
  vertices plus an offset, at least 5 mm out from the cloth). A full solve
  walks the bones from rest to the pose in 10 stages (4 for a coarse one)
  before settling, so a thigh rising into a seated pose lifts the cloth
  instead of passing through it. Opened with `?publish` (the gallery's
  publish script), each full solve is fine: 24 stages, about five times the
  work. Hanging cloth is drawn with two faces 2.5 mm apart, joined round the
  edge.
- **The give** (`clothYield.ts`, in the drape worker with each drape): a
  fitted garment follows its own skin, so another part of the body can come
  through it (a hand resting on the hip, calves folded against the thighs).
  - Each vertex is posed as the GPU poses it. Where it is inside the bare
    body, it is moved towards its own skin point to the first place 1 mm
    clear of the part pressing on it, never closer than 2 mm to the skin.
  - The result is an offset per vertex in bind space. The shader adds it
    before skinning; the model export bakes it.
  - Where the body touches itself (thighs together), there is no clear
    place, and the cloth stays under the part touching it, as cloth does.
- **Colliders over cloth**: the body's colliders carry a clearance per point
  (`cover`: how far the fitted garments stand off the skin there, rolled
  edges included). Hair, malas and hanging cloth are kept that much further
  out, so they lie on the garment, not on the skin under it. The give
  measures from the bare skin instead. The colliders' key includes the
  garments, so they are rebuilt when the garments change.
- **Material** (`textiles.ts`): a `MeshPhysicalMaterial` with sheen (silk
  shines, cotton stays matte).
  - The gold border, the inner line and the fine weave are drawn in the
    shader from a per-vertex distance to the hem and to the top edge.
  - The buti (small five-petalled flowers) are drawn from where each point is
    on the cloth at rest, so they stay put as the cloth moves.
  - **Weaves** (Phase 13.8, `data/garments/weaves.ts`) are data laid over a
    garment's own look: a weave sets the ground, the body's figure (flowers,
    mangoes, dots, checks, stripes, a *jaal* net, ikat), the border's figure
    (gold zari, a temple border, stripes) and the woven end, and scales the
    garment's own border widths. A wearer's colours go over the weave's
    (`wovenLook`). The woven end is drawn only on hanging cloth marked as the
    cloth's end (the pallu's fall), in a material of its own. A changed
    weave or colour restyles the materials in place (`restyle`), without a
    rebuild.
  - Hides and bark (Phase 13): a tiger's stripes, a deer's spots, a
    blackbuck's patches or bark's fibres, from value noise on the rest
    position (read round the body and up it), in the shader and again in
    TypeScript (`hideAt`).
  - The model export bakes the border into textures, read by the same two
    distances. A hide's marks go into the vertices' colours (over a white
    texture). The buti are not exported.
  - Finishes (bronze, stone) replace the material like any other part of the
    figure.
- **Stress bench** (`scripts/garment-bench.mjs`): every clothing study, on
  its own body and a heavy one, in hard poses. Each garment is scored by how
  much of it lies inside the posed skin, as drawn (the `garmentClipping`
  test hook). Front and side views go into a contact sheet.

## Character kit (Roadmap 2, Phase 11)

The decisions are in [ADR 0019](decisions/0019-extra-heads-fits-and-facial-hair.md).

- **Extra heads** (`engine/rigging/limbRig.ts`): the `head` template is the
  body's head and neck, cut with the eyes and brows and the face morphs, on a
  neck grown from the cut. It is mounted like an arm. `headLayout`
  (`features/figures/limbActions.ts`) places heads in a row, in tiers or
  around. `dressEveryHead` (`features/accessories/attachmentActions.ts`)
  copies the base head's and neck's items to each.
- **Fits** (`engine/fitting/`): `fitBody` measures every fit from one probe
  of the body at rest. That covers the skull, garlands, rings and ear lobes
  (`ringMeasure`), the face (`faceMeasure`: profile landmarks and a nearest-hit
  grid) and the torso (`torsoMeasure`: a cylinder of radii). Stored fits for
  the stock bodies are in `data/assets/*Fits.data.ts`; a sculpted body is
  measured in the fitting worker (`MeasuredFits`).
- **Jewellery** (`engine/attachments/jewelleryBuilders.ts`): built over the
  rings and ear fits; items are merged into one mesh per material
  (`assetKit.mergeByMaterial`), and silver is a per-instance material.
- **Facial hair** (`engine/attachments/facialHair.ts`, styles in
  `data/assets/facialHair.ts`): roots spread over regions of the face fit,
  strands grown in a shell over the skin; the long beard hangs on guide
  chains in the drape worker (`FACIAL_HAIR_SOFT` in `engine/drape/softParts.ts`),
  and in solid mode every style keeps its rest shape.
- **Marks** (`engine/attachments/markingBuilders.ts`): ribbons, spots and
  seams lying on the skull, face and torso fits; one per `slot` per head.
- **Builds and lying poses:** the Dwarf body type; action specs may be solved
  on a body type (`type`); the `forearm-down` contact
  (`engine/posing/contacts.ts`) keeps a forearm on the floor on any body.

## Character classes (Roadmap 2, Phase 13.5)

The decisions are in [ADR 0021](decisions/0021-ape-head-and-characters.md).

- **The ape's head** is a worn item (`vanara-head`, slot `head-form`). Its
  parts:
  - `apeHead.ts` sculpts it as a distance field on the body's skull, face
    and neck fits;
  - `geometry/sdfMesh.ts` meshes it by surface nets;
  - `apeHeadSkin.ts` skins it to the neck and head bones (`skinHeadForm`)
    and gives each figure its own fur that follows the skin (`furOnSkin`).
  The body's head is hidden by `addHideWeights` (`rigging/bodyRegions.ts`)
  and a discard in the skin shader (`materials/bodyColourShading.ts`).
  `FigureModel` runs the skinning when the item arrives.
- **The neck fit** (`fitting/skullMeasure.ts`, `measureNeck`): the neck's
  triangles are sliced into level rings (radius per 10° from front to back,
  every centimetre), and the hide line is where the head bone's weight
  crosses one half. It is stored with the skull fit, and measured in the
  worker for sculpted bodies.
- **Fur** (`growFur`): about 12,000 strands rooted by area over the furred
  skin, combed along a flow field. They are drawn as one strand mesh per
  figure. Since Phase 13.7:
  - the fur stands up off the crown and thins out down the collar
    (`furCover`), so the collar crosses into the body's neck gradually;
  - the head form carries a furred-skin weight per vertex
    (`FUR_SKIN_ATTRIBUTE`). `withFurSkin` (`materials/bodyColourShading.ts`)
    tints the skin there to the fur's colour, keeping its shading, and lifts
    it a little, as the strands are lifted. So the gaps between strands read
    as more fur, not as skin, even under dark fur on pale skin.
    `SkinMaterials.setHeadFur` takes the head item's hair colour;
  - strands may set their root shade (`strandMesh`'s `root`, the shader's
    `uRoot`). Hair keeps dark roots (0.45); fur over skin of its own colour
    uses 0.75 (`FUR_ROOT`);
  - the muzzle is softer (the nose pad and the lower lip blended in more
    smoothly), with a crease below each cheekbone (`cheekCrease`).
- **Built off the main thread** (Phase 13.7; `attachments/itemBuild.ts`,
  `item.worker.ts`). The ape head (about 1.7 s a body) and the monkey mask
  (about 0.9 s) are computed in a worker:
  - the builders are split into a data step (`apeHeadData`, `maskData`:
    plain arrays) and a quick assembly step (`apeHeadFromData`,
    `maskFromData`);
  - each request carries the body's measured fits, as the worker has none
    of its own; the arrays are transferred back, not copied;
  - `assetReady` (`proceduralAssets.ts`) starts a build on the first ask and
    answers false until it arrives. `onAssetBuilt` then makes the figure
    sync again, and the item is made from the cache;
  - meanwhile `FigureParts` keeps what the item replaces. A first build
    draws nothing, and the body keeps its own head (and brows) until the ape
    head arrives. When new fits arrive for the same body
    (`rebuildItems(true)`), the old head stays until its new build is ready,
    so it never flashes away;
  - without workers, or if the worker fails, the item is built on the main
    thread as before.
  The longest main-thread stall while a vanara loads fell from 931 ms to
  about 200 ms.
- **Body fur** (Phase 13.7, follow-up; `attachments/bodyFur.ts`). A worn
  item of its own (`vanara-fur`, *Body fur*, its colour in the item's
  settings) carries the ape head's collar on, over the shoulders, down the
  back to the waist and down the arms to the wrists. The chest, the belly,
  the arms' inner side and the hands stay bare. Hanuman, Vali, Sugriva and
  the vanara army wear it:
  - where it grows is a field over the body's skin (`furCoverage`), worked
    out in the bind pose from the skin weights (which part of the body a
    vertex belongs to) and the way the skin faces. It fades in above the
    waist, off the inner arm and before the wrist;
  - **the shading trick**: the same field marks the body's skin furred
    (`FUR_SKIN_ATTRIBUTE`), and `withFurSkin` tints it to the fur's colour as
    on the ape head. `SkinMaterials.setBodyFur` gives the figure its own skin
    material while it is set. The skin then reads as fur between the
    strands, so 18,000 short strands look dense. When the body is furred the
    ape head's collar is fur-coloured skin right to its edge (the `-collar`
    variant, from the neck share), so there is no bare lip where the two meet;
  - the strands (`bodyFurStrands`) are rooted by area times coverage on the
    body as it is shaped (its morphs). They lie along a flow: down the back
    with no parting at the spine, out over the shoulders, along the arms
    towards the hands. They are longest over the shoulders and shortest on
    the forearms (7,000 at Low, 18,000 at Medium, 28,000 at High, none Solid,
    where the skin's colour alone carries it);
  - each strand takes the skin weights where it is rooted. They are drawn as
    one `SkinnedMesh` bound to the body's own skeleton, and the strand
    shader skins (`strandHair.ts`, under `USE_SKINNING`, the tangent too).
    So the graphics card carries the fur with the skin through every pose,
    and nothing is grown again when a joint moves. `growBodyFur` grows it
    again only for a new body or detail level; a new colour only changes
    the material;
  - it cannot be picked (`raycast` is empty), and `skinOf` (`followSkin.ts`)
    never takes it for the body's skin. That mistake once cost 1.3 s a load;
  - GLB export bakes it as other strands are baked, each vertex carried by
    its skin matrix (`bakeStrands`, `modelExport.ts`). The tint of the skin
    under it is a shader effect and is not baked, so in a GLB the strands
    lie over the skin's own colour.
  Growing it takes 36–50 ms. In the Vali scene the two furred brothers add
  216,000 triangles and 2 draw calls to 1.29 M triangles, with no change to
  a pose drag on a laptop's graphics card (two frames, 33 ms).
- **Tails** are soft items (`drape/softParts.ts`, `tail`): a chain from the
  base of the spine, pinned at its root. The tube's profile ends in a
  teardrop tuft; the jewelled tail adds gold bands, a cap and a ruby.
  Since Phase 13.9 a tail can be caught mid-lash (`tailRest`, the item's
  `swing` and `wave`): bent joint by joint, so it never stretches, a wave
  runs down it from side to side and up and down, its bends growing and
  tightening towards the tip, as a whip's; swung, the whole arc is tipped
  over to a side about the line back from its root. Since Phase 13.7 the
  plain tail is **furred** (`drape/tailFur.ts`): 1,400 short strands
  (`tailFurLayout`, half at Low detail, none drawn Solid), rooted on the
  tube and lying towards the tip; over the tuft they are longer and stand
  out, so the tail ends in a brush. `growTailFur` grows them again each
  time the tail's chain moves, on a frame carried along it, so they follow
  a lashing tail without twisting. The jewelled tail is an ornament and has
  none. The
  **monkey mask** (`attachments/maskBuilders.ts`) takes its shape from the
  ape head's distance field. Rays from the face's centre are traced in to
  the ape's surface and held clear of the man's face (the face fit), from
  above the brows to under the chin. Its fur-stroke paint is in vertex
  colours, which the merge keeps (`userData.akritiKeepAttributes`), and its
  colour in the item's settings. A worn mask hides the body's brows.
- **The soft face** (`rigging/faceFeatures.ts`, Roadmap 2, Phase 13.7) is
  four more face features:
  - *Soft face* smooths the face with the same Taubin smoothing as the
    body's soft morph (`engine/geometry/smoothing.ts`), kept along the
    normals and masked off the eyes, lids, nose, lips and ears. Pushes fill
    the jaw line and the lower cheeks and ease the chin, so the lower face
    narrows as a U, not a V.
  - *Eyes open* turns the upper lids with the expressions' lid turning
    (`addLidTurn`, now shared).
  - *Brow thickness* and *Lashes* reshape the brow mesh only. Its pieces
    (two brows, two lash lines) are told apart by height. A brow thins about
    its middle line, sliver by sliver; a lash line thins towards the lid's
    edge, and its wing past the eye's corner shortens.
- **The rest of the face** (`rigging/faceFeatures.ts`, Phase 13.7): 16 more
  features, each a morph built once per body, listed by section in Body →
  Face (`section` on each `ShapeParam`, `FACE_SECTIONS`).
  - Most are pushes, as the first features are (mouth width, cheekbones,
    the chin, the forehead, the nose).
  - Some are *fields* over the face (`addField`): the eye's region scaled
    (*Eye size*), slid (*Eye spacing*), turned (*Eye tilt*) or reshaped
    along the eyeball (*Eye shape*) about the eye's centre; the lips made
    taller about the line between them (*Lips*); the face below the eyes
    drawn down (*Face length*) or out (*Face width*, held clear of the
    eyes). The eye's own fields skip the eyeball clearance, since they move
    the lids with the eyeball.
  - **The eyeballs have morphs now** (part `'eyes'`): only the features that
    move them (*Eye size*, *Eye spacing* and *young*) are added, so they
    carry three.
  - **Age** is one slider driving two morphs: *young* below zero and *old*
    above (`morphInfluences`). Each is a mix of the others (`AGE_MIX`); old
    adds its own pushes (jowls, the fold from nose to mouth, eye bags,
    hollow temples, lower outer brows) and longer ears (`olderEars`, which
    finds the ears as the cut does: `findEars`, shared).
- **Face types and Vary** (Phase 13.7) are plain shape values
  (`data/bodies/faceTypes.ts`), applied by `applyFaceType`, `resetFace` and
  `varyFace` in `features/figures/shapeActions.ts`, each one undo step. The
  face and the body are kept apart there: a body type sets the body and the
  face sliders it names, and keeps the rest of the face; *Reset body* keeps
  the face; `matchingBodyType` compares the body (and the type's own face
  sliders), `matchingFaceType` the face.
- **Face cuts** (`rigging/faceFeatures.ts`): *Nose cut off* and *Ears cut
  off* are face features like the others (morphs on the head, sliders in
  Body → Face). They are not built from pushes. The nose is flattened onto
  a plane behind its tip; the ears are found on the mesh (the outermost
  point at their height) and pressed to the side of the head measured in
  front of and behind them. The wounds are a mark (`markingBuilders.ts`,
  `wounds-nose-ears`). It is laid on the face fit, which for a cut face is
  measured on the cut, and held to the cut while that fit is still being
  measured.
- **The face colour** is a sixth body colour part: `bodyRegions` writes the
  bare face's weight into its own attribute (`akritiFace`).
- **Characters** (`data/characters/characters.ts`) are looks as data.
  - `lookDocument` (`features/scenes/sceneDocument.ts`) turns a look into
    attachments, heads, shape, skin, colours and garments with new ids. It
    is shared by scenes (`withCharacter`) and by `applyCharacter`
    (`features/figures/characterActions.ts`).
  - `armsDocument` builds extra arms with their items and jewellery.
  - The picker is `components/panels/CharacterPicker.tsx`, in Body → Type.
  - A scene figure's `wornHair` merges with its character's item by item
    (Phase 13.9), so a scene can swing a tail and keep its fur colour.

## Scenery and the second piece (Roadmap 2, Phase 13.9)

- **Scenery** is a catalogue category of items with no mounts, which only
  stand in the scene (`placeInScene`, `features/accessories/attachmentActions.ts`).
  The bushes (`attachments/sceneryBuilders.ts`) are mounds of leafy clumps:
  a dark core in each (so light does not show through) under bent leaf
  blades, coloured light at the tips and dark within, their normals blended
  with the clump's so the mass reads soft. Each is built from a fixed seed,
  so a saved scene looks the same on every load, and drawn in three meshes
  (cores, stems, leaves; the leaves keep their colours through the merge).
- **The drawing hand** (`test/poseAuthoring.ts`, `secondProblem`): a string
  rolls freely in the hooked fingers, so besides the string's line through
  them the solver turns the palm to the face, across the string. Without it
  the hand could settle palm out, the wrist bent back. The generate test
  holds every drawing hand within 45° of that.

## Built props (Roadmap 2, Phase 15.7)

- **Props** are a catalogue category (`'prop'`) of things built to stand in
  the scene: the plinth, the lotus pedestal, the throne, the chariot, Shiva's
  broken bow and its chest, the bed of arrows, the boat, the standing lamp.
  Their builders are in `engine/attachments/propBuilders.ts` (measurements in
  `data/assets/props.ts`), each drawn through a `Batch` that merges one mesh
  per material.
- **A top to stand on** (`AssetDef.surface`, `PropSurface`): a prop's height,
  where on it a figure stands, and for the bed of arrows a lying place (where
  the feet go, how deep). `placeInScene` puts a prop with a top under the
  figure in hand and lifts the figure on, one undo step; `placementOn` gives a
  figure's placement on a placed prop (a lying figure is turned onto its back
  along it); `standOnProp` moves the figure in hand there. All in
  `features/accessories/attachmentActions.ts`.
- **Actions beyond the prop** (`features/accessories/propActions.ts`):
  `yokeHorses` adds four harnessed horses at a chariot's yoke, turned and
  moved with it; `floatOnWater` carries a boat out along the set's water
  (`waterEdge`) until its whole hull is in, its waterline at the water's
  level, moving whoever is aboard with it (`placeFigure`). Each is one undo
  step.
- **Lit items**: a builder can list lights on its group
  (`userData.akritiLights`, `ItemLight`); `instantiateAsset` adds a point light
  (no shadow) to each instance, since the item merge keeps only meshes.
  Materials marked `userData.akritiGlows` (flames, their glow) cast and take no
  shadows, and the glow's shader material stays out of model exports.

## Sets: sky, ground, backdrop, forest, water, halls and ramparts (Roadmap 2, Phases 15–15.9)

A set is data (`data/sets/sets.ts`, `SetDef`) drawn in code by `engine/sets`
in layers, near to far. The project keeps only which set and how it is lit
(`scene.set`: id, seed, hour, sun, ground, haze, detail, turn), so the set's
drawing can improve without touching saved files.

- **The stage** (`ground.ts`): a level disc where the figures stand exactly
  as on the studio floor, the ground rolling away beyond it
  (`groundHeight`, fbm relief). Rings close near the stage, wider far out, to
  96 m, or 220 m with water so a river meets the haze. The ground's colour,
  marks and stones are drawn in its shader by kind (`data/sets/grounds.ts`:
  earth, trampled, grass, sand, stone, shore, forest, snow).
- **The sky and the light** (`sky.ts`, `data/sets/hours.ts`): one table per
  hour drives both the sky dome and the studio's lights, so a figure is lit
  by the sky it stands under. The sun's direction is the set's `sunFrom`.
- **Painted panels** (`panels.ts`): rings or arcs of scenery at 40–95 m,
  painted once on a canvas by kind (hills, ridges with peaks and snowlines,
  tree lines that thin out at their ends, Lanka's city, Hampi's boulders),
  shaded from the sun's side and paled by distance, then stood as cylinders
  on the ground where they are. `turn` rotates the panels, forest and water
  together; the sun stays where it is.
- **Scatter** (`scatter.ts`): pebbles, grass, arrows, rocks and boughs near
  the figures, kept clear of their feet and off the water, a few instanced
  meshes.
- **The forest** (`grove.ts`, `trees.ts`, `data/sets/trees.ts`): real 3D
  trees in the middle distance. A tree is grown from its species' data and a
  seed (`treeParts`: wood, crown cores, leaves), at full detail for the
  library and light for a set. A set's forest builds two of each species and
  draws each many times over (instanced, one draw per part), the front rank
  finer; phones keep a third of it. Heaps of granite boulders the same way.
- **Water** (`water.ts`, `data/sets/waters.ts`): a river, lake, sea or ocean,
  placed as data. `waterEdge(x, z)` gives signed metres to its shore;
  `groundHeight` carves the bed from it, the land beside it kept low, and the
  ground shader darkens a wet band at the edge. The surface is a polar grid
  kept only over the water, coloured by the depth below it, with foam, surf,
  frozen ripples, sky and sun added in a patched standard material. Lotuses
  and reeds are instanced. Panels, the forest and the scatter stay on dry
  land, and tests hold them there.
- **Wind in the leaves** (`engine/materials/foliageWind.ts`): every leaf and
  branch vertex carries a `windSway` (lean, flutter); one shared uniform
  holds the scene's wind, and the vertex shader leans the foliage downwind
  in world space however it is turned or instanced. `windShift` is the same
  sum on the CPU, for the 3D download. A still scene changes nothing.
- **Halls** (`hall.ts`, Phase 15.7): a set can have a court (`SetDef.hall`):
  colonnades two pillars deep on three sides of the stage, open at the front,
  on a moulded plinth, with beams, a roof, eaves and a parapet; or a hall
  indoors (`SetDef.interior`): pillared aisles either side of a nave, walls
  all round with windows and a doorway, a coffered ceiling, a hanging, lamps.
  Pillars are instanced (one carved pillar, shaded per instance). An
  interior's walls and ceiling are single planes facing in, so a camera
  drawn back through them still sees inside. Hall meshes take the sun's
  shadow but cast none, since the shadow camera covers only the figures;
  their insides are shaded in their colours and a little emissive bounce.
  They turn with the backdrop and cannot be tapped.
- **Ramparts** (`rampart.ts`, Phase 15.9): a set can have a fortified wall
  behind the stage (`SetDef.rampart`): runs of wall (footing, body,
  pilasters, cornice, a frieze of gems, a parapet of merlons) turning back
  at their ends, round bastions at a spacing, each with a pavilion and a
  pennant, a gate tower (a portal with an arched gateway, doors swung
  inward, tiers of pavilions up to a vault), and a bridge over the moat to
  the gate. `rampartPlan` lays it out as numbers (tested without drawing);
  `rampartMeshes` builds it in a few meshes, repeated details instanced,
  weathered in vertex colours; lighter drawing leaves out the small parts.
  `rampartGround` says where a crowd may stand: not in the wall or the moat,
  but in the gateway and on the bridge's deck, at its height. A **moat** is
  a water kind: straight, a given length, still and dark.
- **Armies and paving**: a panel of kind `army` (`PanelDef.army`) paints
  ranks of soldiers, chariots, elephants and banners in profile, or a fallen
  field. The city panel can stand on the plain at full size with real storeys
  and no rampart (`plain`, `scale`, `storey`, `walls`). Grounds *sandstone*
  and *marble* are paved in slabs.
- **Export** (`setExport.ts`): the 3D model gets a *Set* group, baked from
  what is drawn (ground with its colours, panels as textured cylinders, the
  forest, the water coloured by depth, lotuses and reeds, a hall's built
  parts in their own colour and metal, glows left out). A published piece
  stores only its set (and wind) in `view.json`, and the gallery draws it
  live, so a set adds nothing to a piece's download.
- **Cost:** the Kishkindha forest is about 700k triangles on a laptop and
  220k on a phone, built once in 0.7 s. A water surface is 1k–8k triangles
  for a river, a lake or a shore, 23k for an ocean (half that on phones),
  built in about 10 ms; the ground is 12k, 16k when it reaches out round
  water.

## Crowds: light copies (Roadmap 2, Phase 15.9)

A crowd draws a host behind the composition from its own figures
(`scene.crowd`, `types/crowd.ts`): which figures it copies, its area on the
ground, facing and spread, how many, a seed, mirrored or not. It is data, so
it saves, loads and undoes like the rest; removing a figure prunes it from
its crowds (`crowdWithout`).

- **Light copies** (`engine/crowd/lightCopy.ts`): a figure is baked once with
  the 3D download's baker (`meshBaker`), brought into its own frame, its
  colours (skin, face, painted cloth read per vertex, a texture's average)
  written into vertex colours, in two materials (matte; metal for gold and
  iron). Solid surfaces are simplified by clustering on a grid (2 cm,
  growing until under 14,000 triangles, dropping collapsed and turned-over
  triangles); hair and fur are thinned to a budget of their own, fewer and
  wider strands. 11k–23k triangles a copy, baked in 0.1–0.5 s.
- **Drawing** (`CrowdScene.tsx`): one instanced mesh per copy and material
  (and mirror), at seeded spots (`crowdSpots.ts`: at least 1.1 m apart,
  1.3 m clear of the figures, off the water, out of a rampart, on the set's
  ground or a bridge's deck), each turned, sized and shaded a little. A
  watcher bakes a figure again once its look holds still (seen the same
  twice, 0.7 s apart), not at every step of a drag. No taps, no shadows;
  lighter drawing and phones keep a third.
- **Export** (`crowdExport.ts`): a *Crowd* group of instanced meshes
  (`EXT_mesh_gpu_instancing`, each copy's shade as its instance colour).
- **The panel** (`features/crowd/crowdActions.ts`, `CrowdPanel.tsx`,
  Library → Scene → Crowd): add, change, Vary, remove, each one undo step,
  up to 8 crowds of up to 120.

## Post-roadmap review (Roadmap 1)

- **Framing what is drawn** (`engine/scene/CameraRig.tsx`, `shownBox`): the
  box of the visible figures and free-standing items, sampled from their
  posed vertices (at most about 6,000 a mesh; instanced meshes by their
  bounds; strand hair skipped), stands in for the standing heights. The
  `framing.ts` fit takes the width across the view and keeps the bottom
  72 px clear of the floating buttons (`reserveBottom`). An untouched
  framed view (`framed` ref: its direction) is framed again, before paint,
  when the model is ready or the viewport changes size; a moved view keeps
  its scale through `sheetFov` (the field of view scaled to the canvas's
  share of the full height).
- **The Inspector on wide screens** floats over the canvas from 1280 px
  (`InspectorPanel`), and the viewport's overlays sit in a layer kept clear
  of it (`WorkspaceViewport`, `ClearOfInspector`); the canvas never resizes.
- **Taps that just miss** (`engine/picking/nearPick.ts`): the figure runtime's
  `nearestJoint` projects each selectable joint's bone segment (joint to
  child joints, base rig and extra limbs) and returns the nearest within
  the reach; `Viewport.missedTap` picks it, else deselects.
- **Keyboard shortcuts** (`app/shortcuts.ts`): one `keydown` handler; the
  list in Settings → View is the same `SHORTCUTS` data. F uses the runtime's
  `jointWorld`.
- **Notices with an action** (`store/projectStore.ts`, `NoticeAction`): a
  label, `run`, and `live` (shown only while it still applies: loading or
  adding a scene offers Undo while it is the last history step).
- **The starting pose** (`data/presets/startingPose.ts`): *Relaxed standing*
  for new projects and added figures; Reset pose still gives the rest pose.
- **One library search** (`features/library/librarySearch.ts`, pure, and
  `libraryActions.ts`, which applies a result as its own tab would);
  `components/panels/LibrarySearch.tsx` shows it in the library's header.
- **Adding a scene** (`addScene`, `features/projects/projectService.ts`):
  the scene's document with fresh figure, link and item ids, shifted
  right of the figures there, parked into the composition as one history
  step; the active figure and the scene settings stay.
- **Light drawing** (`workspaceStore.lightDrawing`, saved on the device):
  the canvas at pixel ratio 1, no shadow-casting light, no item reflections,
  every figure drawn `reduced` (least hair and fur, no shadow casting).
- **Two-handed holds in contacts** (`engine/posing/figureLinks.ts`):
  `solveLink` first notes whether the other hand grips the item the moving
  hand holds (its palm within 9 cm of the item's long axis, between its
  ends, holding nothing itself), and after the solve brings that palm back
  to the same place on the item, facing as it did, or slid up to 24 cm along
  it if the arm can't reach; kept only if it lands within 3 cm.
- **The rigged GLB** (`rigScene`, `export/modelExport.ts`): per figure, a
  copy of its frame (its bones and the nodes holding them, local matrices as
  drawn). Skinned meshes are rebuilt on it (`rigGeometry`: the vertices the
  triangles use, morphs and the cloth's push applied, joint indices as
  16-bit integers) and bound to the copied bones with the same inverses and
  bind matrix, so GLTFExporter writes skins that pose exactly as shown. Any
  other mesh is baked as in `bakeScene` and hung, in its local space, from
  the copy of its nearest bone. The materials go through the same steps as
  the posed export (`lookOf`). Item objects carry `userData.assetId`, which
  names their parts.

## Source layout

```
src/
├── app/                 App shell
├── components/
│   ├── common/          ErrorBoundary, Icon, IconButton, Button, NoticeToast, FilePicker
│   ├── controls/        AxisSlider, Segmented, BodyModelSelect
│   ├── dialogs/         ProjectsDialog
│   ├── layout/          TopBar, WorkspaceViewport (+ measure banner), ViewportControls, ViewportStatus, ModeSwitch, ViewsMenu (+ projection)
│   └── panels/          InspectorPanel, JointInspector (+ hips, arm mount), ArmMountControls, AttachmentInspector,
│                        FigureInspector (+ size, groups), JointList (+ extra arms), RigInfo, LibraryPanel (Poses / Mudras / Arms / Items / Body / Scene tabs), BodyTab, SceneTab (outline, look, guides)
├── features/
│   ├── figures/         compositionActions (figures: add, duplicate, remove, switch, arrange), limbActions (extra arms), shapeActions (sculpting), bodyLibrary ("My bodies"), labels
│   ├── accessories/     attachmentActions (items)
│   ├── crowd/           crowdActions (add, change, Vary, remove a crowd)
│   ├── posing/          poseActions (every edit path), poseOps (pure: mirror, copy limb)
│   └── projects/        projectDocument, projectService (autosave, lifecycle, import/export)
├── persistence/         schemas (Zod), database (IndexedDB), migrations, repositories/
├── export/              download helper (JSON files)
├── engine/              Rendering & rig logic — no UI
│   ├── camera/          framing.ts (fit subject or composition to aspect, ortho zoom), views.ts (named views)
│   ├── picking/         jointPicking.ts (skin weights → canonical joint)
│   ├── rendering/       WebGL detection
│   ├── rigging/         canonicalRig, rigMappings, jointFrames, rigBinding, grounding, limbRig, bodyProbe, bodyShape (pure three.js)
│   ├── attachments/     proceduralAssets (asset geometry builders, shared materials), propBuilders (built props, lamps), strandHair (ribbon hair shader), apeHead + apeHeadSkin, bodyFur (fur skinned to the body), maskBuilders, itemBuild + item.worker (long builds off the main thread)
│   ├── posing/          contacts (solver), bodyCollision (capsules), minimise (Nelder–Mead)
│   ├── fitting/         fitInput, skinField, garlandDrape, hairDrape, skullMeasure, handPoints, fitBody, fit.worker, fitClient
│   ├── drape/           bodyColliders (skinned skin), softChain (PBD), hairGuides, strands, softParts (soft item table), tailFur, drapeSolve, drape.worker, drapeClient, drapeScheduler, drapeFrames
│   ├── garments/        garmentSurface (cut, subdivide), fitted (fitted part), garmentBuild + garment.worker (layered builds), clothSolve (hanging cloth, PBD), clothYield (the give), textiles (cloth material), figureGarments (meshes on a figure)
│   ├── sets/            SetScene (the set in the scene), ground, sky, air (dust), panels (+ armies), scatter, grove + trees (forests), water, hall (courts and interiors), rampart (walls, bastions, gate, bridge), setExport, noise
│   ├── crowd/           light copies (lightCopy), crowd spots, CrowdScene (instanced), crowdExport
│   ├── materials/       shared clay materials, foliageWind (leaves in the wind)
│   └── scene/           Viewport (figures, lights, floor), FigureModel, figureParts, CameraRig (+ orthographic), Manipulators (gizmos), CornerGizmo, Guides (+ guideMath), liveView, figureRuntime, TestHooks
├── store/               figureStore (active figure), compositionStore (all figures), workspaceStore, historyStore, projectStore, selectionGuard
├── data/
│   ├── models/          body model catalogue (+ licence metadata)
│   ├── defaults/        skinTones, lighting (presets, background swatches)
│   ├── bodies/          shapeParams (sliders), bodyTypes, iconographic (with sources)
│   ├── characters/      characters.ts: looks to reuse, by class (Phase 13.5)
│   ├── sets/            sets (SetDef), hours, grounds, trees (species), waters
│   ├── assets/          catalogue.ts: attachable assets (hair, headwear, held objects)
│   └── presets/         poses.ts: 27 pose presets in 6 categories; handShapes.ts
└── types/               pose.ts, figure.ts
scripts/prepare-assets.mjs   source glTF → optimised GLB
scripts/audit-*.mjs          contact-sheet audits (presets, items, body types)
scripts/render-body-thumbs.mjs  body-type thumbnails → public/thumbs/bodies/
scripts/render-face-thumbs.mjs  face-type thumbnails → public/thumbs/faces/
public/models/               committed, optimised GLBs
e2e/                         Playwright specs
docs/                        this documentation + ADRs
```

## Performance choices

- **Code splitting:** the shell (React + UI, ~76 KB gzip) paints first; the
  3D chunk (three/R3F/drei, ~271 KB gzip) is lazy-loaded with the viewport.
- **`frameloop="demand"`:** no continuous rendering; frames only on change.
- **DPR capped at 2**, 1024² shadow map, PCF shadows, single shadow-casting light.
- **Shared materials** across figures; glTF loaded once and cloned per figure
  (`SkeletonUtils.clone`), so figures share GPU buffers.
- **Several figures** (Phase 6): switching figures re-creates nothing. On a
  phone, the figures not being edited draw Low hair and cast no shadow, and
  the pixel ratio is capped at 1.5. Measured on an Apple M2 laptop, three
  full figures (sculpt, long hair, malas, wind) orbit at 59 fps (about 650k
  triangles, 570 draw calls). See the Phase 6 report.
- **Drapes off the main thread**, only when the composition changes (never
  on orbit); coarse while dragging, full when idle. Hair detail by device
  (Low on touch screens).
- **Frustum culling disabled on skinned meshes** (only 3 per figure) so
  posed limbs outside the rest-pose bounds never vanish.

## Failure handling

| Failure | Behaviour |
|---|---|
| No WebGL | Detected before mounting the canvas; readable message; shell stays usable |
| Renderer throws | `ErrorBoundary` around the viewport with retry |
| WebGL context lost | Overlay with reload button |
| Model fails to load (404, corrupt) | In-canvas error boundary → error overlay; selecting another model recovers |

## Base path

`vite.config.ts` reads `BASE_PATH` (default `/`). All runtime asset URLs are
built from `import.meta.env.BASE_URL`, so the same code runs at a domain root
or under a subpath. Sourcemaps are opt-in (`SOURCEMAP=true`). See [DEPLOYMENT.md](DEPLOYMENT.md).
