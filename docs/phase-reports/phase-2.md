# Phase 2 report: Pose library and project persistence

```text
PHASE: 2 (Pose library & project persistence)
STATUS: COMPLETE
```

## Implemented

- **Pose data schema.** Pose data is `{ joints, hips }`, validated with Zod.
  - The **hips offset** lets a pose kneel, sit or crouch without moving the
    figure's placement (ADR 0007).
- **Pose presets.** 27 presets in 6 categories: Basic, Everyday, Athletic,
  Yoga, Dance and Martial arts.
  - Stored as plain data and checked against the anatomical limits.
  - Grounded presets re-measure the hips height on the current body's skinned
    mesh, so they rest on the floor. A measured fallback is used when there's
    no WebGL.
  - Dance forms are labelled as approximations.
- **Applying presets.** A preset is copied into the figure as one undo step
  and stays fully editable.
- **Undo/redo.** Covers pose, hips, placement and body model.
  - Available from top-bar buttons and keyboard shortcuts.
  - A gizmo drag is one step; slider bursts merge into one step; discrete
    actions are always their own step. Capped at 200 steps (ADR 0007).
- **Pose actions.** Reset pose, mirror pose, and "Copy to other side" for a
  limb. Hips position sliders and "Drop to floor" in the Hips inspector.
- **IndexedDB persistence** (ADR 0006).
  - Named projects with autosave (600 ms debounce, plus a flush when the page
    is hidden).
  - The last project reopens after a refresh.
  - New, open, rename, duplicate (deep copy) and delete.
  - Visible save status: Not saved yet / Unsaved / Saving / Saved / Save
    failed / Not saving.
- **Versioned JSON.**
  - Project files: `akriti.project` v1. Pose files: `akriti.pose` v1, tied to
    the rig `akriti.canonical.v1`.
  - Import goes through format, version, migration, schema and asset checks,
    and shows readable errors.
  - Importing never overwrites an existing project.
- **UI.**
  - Pose library: left sidebar on desktop, bottom sheet on mobile. Only one
    sheet is open at a time on phones.
  - Projects dialog and top-bar project button with save status.
  - Notices (toasts) for import results and errors.
- **Camera.** Restored exactly when a project opens. A figure with raised hips
  (e.g. jumping) is framed correctly.

## Tests

- `npm run typecheck`: clean.
- `npm test`: **146 / 146** in 17 files (was 94). New: pose ops (including
  exact mirror symmetry on the real rig), presets, history, documents and
  validation, the project service on fake-indexeddb, and Phase 2 UI tests.
- `npm run test:e2e`: **33 passed, 19 skipped by design**, on desktop Chrome
  and Pixel 7.
  - New `phase2.spec.ts` tests include the happy path with a real reload,
    export to a fresh browser context and import, invalid files, grounding,
    undo of a gizmo drag, duplicating, and the mobile sheet flow.
- Visual review: every preset was rendered from front, side and ¾ views, and
  fixed where needed.
  - Fixes: hip twist direction for turned-out legs, hands on hips, guard, and
    bending at the hips.
  - Fixed after user review: the tribhanga now crosses the free leg, and
    namaste palms touch.

## Happy path

Load Neutral standing → raise and bend the left arm → rename → autosave
("Saved") → refresh → the same project reopens with the identical pose, hips
and camera. This is verified by e2e on desktop and mobile.

## Win condition

| Criterion | Result |
|---|---|
| Projects survive browser refresh | **PASS** (unit with fake-indexeddb; e2e real reload on desktop and mobile) |
| Exported JSON can be imported into a fresh browser session | **PASS** (e2e: new browser context with empty storage) |
| Pose presets remain editable | **PASS** (component and e2e) |
| Undo/redo works reliably | **PASS** (9 unit tests, component and e2e, including a slow gizmo drag as one step) |
| Invalid project files are rejected safely | **PASS** (13 validation cases; e2e: broken and future-version files leave work untouched) |
| A project can be duplicated without sharing mutable state | **PASS** (unit and e2e) |

## Known limitations

- Two tabs editing the same project overwrite each other's saves (last write wins).
- If storage is blocked (some private modes), nothing is saved. The app warns
  "Not saving" and export still works.
- Finger shapes in presets (relaxed hand, fist) are rough until finger posing
  arrives in Phase 4.
- Preset fallback heights are measured on the Masculine body; they're only
  used without WebGL.
- Presets have no thumbnails yet.
- Phase 1 limitations still apply: gimbal near ±90° in gizmo values, no
  "focus selected", no physical-device testing yet.

## Architectural decisions

- ADR 0006: Project format, persistence and portability.
- ADR 0007: Undo history recorded by observing the store; hips offset as part of the pose.

## Files / modules

New:
- `persistence/{schemas,database}.ts`, `persistence/migrations/`,
  `persistence/repositories/projectRepository.ts`
- `features/projects/{projectDocument,projectService}.ts`,
  `features/posing/poseOps.ts`
- `store/{historyStore,projectStore}.ts`
- `engine/rigging/grounding.ts`, `engine/scene/figureRuntime.ts`
- `data/presets/poses.ts`, `export/download.ts`
- `components/{dialogs/ProjectsDialog,panels/PoseLibraryPanel,controls/BodyModelSelect,common/{Button,NoticeToast,FilePicker}}`
- `e2e/phase2.spec.ts`, plus unit tests

Changed: `rigBinding` (hips), the figure store, `FigureModel`, `CameraRig`,
`Manipulators` (gesture history), the top bar, App (shortcuts, layout), the
inspectors, `main.tsx` (boot) and the docs.

Dev dependency added: `fake-indexeddb`.

## Next phase

Phase 3: modular deity figure system.
- Limb-instance architecture (ADR 0004).
- Additional arms with shoulder attachment transforms and independent posing.
- Arm visibility.
- Hair and headwear slots.
- An initial attachment system.

## Resume instructions

1. `npm install && npx playwright install chromium`
2. `npm run typecheck && npm test && npm run test:e2e`
3. Read ADRs 0004–0007 before changing pose or project data. Adding limbs
   needs project format v2 and a migration step.
