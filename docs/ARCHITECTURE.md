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
- **Modes:** Camera / Edit (see MOBILE_UX.md). The gizmo shows only in Edit.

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
  - mass (muscle, weight, belly, chest, waist, hips) along smoothed normals,
    faded round the crotch;
  - stretch: as a length slider moves a segment's end joint, the segment's
    skin follows in proportion to how far along it lies.
  They are relative morph targets on the GPU.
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

## Source layout

```
src/
├── app/                 App shell
├── components/
│   ├── common/          ErrorBoundary, Icon, IconButton, Button, NoticeToast, FilePicker
│   ├── controls/        AxisSlider, Segmented, BodyModelSelect
│   ├── dialogs/         ProjectsDialog
│   ├── layout/          TopBar, WorkspaceViewport, ViewportControls, ViewportStatus, ModeSwitch, ViewsMenu
│   └── panels/          InspectorPanel, JointInspector (+ hips, arm mount), ArmMountControls, AttachmentInspector,
│                        FigureInspector, JointList (+ extra arms), RigInfo, LibraryPanel (Poses / Mudras / Arms / Items / Body tabs), BodyTab
├── features/
│   ├── figures/         limbActions (extra arms), shapeActions (sculpting), bodyLibrary ("My bodies"), labels
│   ├── accessories/     attachmentActions (items)
│   ├── posing/          poseActions (every edit path), poseOps (pure: mirror, copy limb)
│   └── projects/        projectDocument, projectService (autosave, lifecycle, import/export)
├── persistence/         schemas (Zod), database (IndexedDB), migrations, repositories/
├── export/              download helper (JSON files)
├── engine/              Rendering & rig logic — no UI
│   ├── camera/          framing.ts (fit subject to aspect), views.ts (named views)
│   ├── picking/         jointPicking.ts (skin weights → canonical joint)
│   ├── materials/       shared clay materials
│   ├── rendering/       WebGL detection
│   ├── rigging/         canonicalRig, rigMappings, jointFrames, rigBinding, grounding, limbRig, bodyProbe, bodyShape (pure three.js)
│   ├── attachments/     proceduralAssets (asset geometry builders, shared materials), strandHair (ribbon hair shader)
│   ├── posing/          contacts (solver), bodyCollision (capsules), minimise (Nelder–Mead)
│   ├── fitting/         fitInput, skinField, garlandDrape, hairDrape, skullMeasure, handPoints, fitBody, fit.worker, fitClient
│   ├── drape/           bodyColliders (skinned skin), softChain (PBD), hairGuides, strands, softParts (soft item table), drapeSolve, drape.worker, drapeClient, drapeScheduler, drapeFrames
│   └── scene/           Viewport, FigureModel, figureParts, CameraRig, Manipulators (gizmos), CornerGizmo, liveView, figureRuntime, TestHooks
├── store/               figureStore, workspaceStore, historyStore, projectStore, selectionGuard
├── data/
│   ├── models/          body model catalogue (+ licence metadata)
│   ├── bodies/          shapeParams (sliders), bodyTypes, iconographic (with sources)
│   ├── assets/          catalogue.ts: attachable assets (hair, headwear, held objects)
│   └── presets/         poses.ts: 27 pose presets in 6 categories; handShapes.ts
└── types/               pose.ts, figure.ts
scripts/prepare-assets.mjs   source glTF → optimised GLB
scripts/audit-*.mjs          contact-sheet audits (presets, items, body types)
scripts/render-body-thumbs.mjs  body-type thumbnails → public/thumbs/bodies/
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
  (`SkeletonUtils.clone`) so future multi-figure scenes share GPU buffers.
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
