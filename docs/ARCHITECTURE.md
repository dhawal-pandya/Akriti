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
| Validation | Zod | 4.6 (installed for Phase 2 schemas; not yet used) |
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

## Source layout

```
src/
├── app/                 App shell
├── components/
│   ├── common/          ErrorBoundary, Icon, IconButton
│   ├── controls/        AxisSlider, Segmented
│   ├── layout/          TopBar, WorkspaceViewport, ViewportControls, ViewportStatus, ModeSwitch, ViewsMenu
│   └── panels/          InspectorPanel, JointInspector, FigureInspector, JointList, RigInfo
├── features/posing/     poseActions: the single path for all joint edits (limits, reset limb)
├── engine/              Rendering & rig logic — no UI
│   ├── camera/          framing.ts (fit subject to aspect), views.ts (named views)
│   ├── picking/         jointPicking.ts (skin weights → canonical joint)
│   ├── materials/       shared clay materials
│   ├── rendering/       WebGL detection
│   ├── rigging/         canonicalRig, rigMappings, jointFrames, rigBinding (pure three.js)
│   └── scene/           Viewport, FigureModel, CameraRig, Manipulators (gizmos), TestHooks
├── store/               figureStore, workspaceStore
├── data/
│   ├── models/          body model catalogue (+ licence metadata)
└── types/               pose.ts, figure.ts
scripts/prepare-assets.mjs   source glTF → optimised GLB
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
