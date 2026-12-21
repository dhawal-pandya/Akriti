# AKRITI
## Master Product & Engineering Specification

You are the principal software architect, 3D graphics engineer, UX designer and implementation agent responsible for building Akriti.

Your task is to build a high-quality, browser-based 3D posing and composition studio for human figures and Hindu deity representations.

Do not treat this as a conventional website with a 3D model embedded in it. The 3D workspace is the product itself.

---

# 1. Product vision

Akriti is a tool for creating visual references of human and divine figures.

Users should be able to:

1. Choose an anatomical human figure.
2. Customise its body type and proportions.
3. Manipulate its skeletal joints to create poses.
4. Add additional arms and customise their placement.
5. Change hairstyles, crowns, head ornaments and other attributes.
6. Create complex hand gestures, including traditional mudras.
7. Attach objects such as tridents, damarus, bowls, garlands and weapons.
8. View the composition from any perspective.
9. Save, revisit, duplicate and share their creations.
10. Export their work as images, pose data and 3D models.

The application should eventually support representations of deities such as Shiva, Kali, Durga, Vishnu and other figures through configurable body structures and reusable assets.

It must not rely on a fixed model for each deity.

## Core philosophy

- The figure is modular.
- The skeleton is editable.
- Every attachment is configurable.
- Every pose is reproducible.
- Every saved project is portable.
- The user retains control over the composition.
- The application works without an AI chatbot or backend service.

The initial product is a static pose editor, not an animation studio.

---

# 2. Product principles

These principles are non-negotiable.

### 2.1 Frontend-first

The entire application must run in the browser.

No backend server, database server, authentication service, cloud API or server-side rendering dependency should be necessary.

### 2.2 Static hosting

The application must be deployable on GitHub Pages.

All runtime assets should be bundled or loaded from assets that are explicitly configured and documented.

The application must work when hosted under a repository subpath, not just at the root domain.

### 2.3 Local ownership

Users own their compositions.

Projects must be stored locally and exportable as files. A user must never be forced to rely on a particular browser installation or cloud account to retain their work.

### 2.4 Modular 3D architecture

Do not hardcode deity-specific character meshes.

A deity configuration should be assembled from reusable components:

- Base body.
- Skeleton and rig.
- Additional limbs.
- Hands.
- Hairstyles.
- Headwear.
- Jewellery.
- Garlands.
- Handheld objects.
- Other accessories.

### 2.5 Mobile-first interaction

Mobile is a primary platform, not a reduced desktop version.

The entire workspace, including selection, camera control, joint manipulation and object placement, must be usable on touch devices.

### 2.6 Incremental delivery

Never attempt to implement the entire product in one pass.

Follow the implementation phases in this document. Each phase has its own happy path, acceptance tests and completion criteria.

Do not move to the next phase merely because the code compiles.

---

# 3. Technology stack

Use the following stack unless a concrete technical limitation justifies a documented change.

| Layer | Technology |
|---|---|
| Framework | React |
| Build tooling | Vite |
| Language | TypeScript |
| 3D rendering | Three.js |
| React integration | React Three Fiber |
| 3D helpers | Drei |
| Styling | Tailwind CSS |
| UI primitives | shadcn/ui where suitable |
| State management | Zustand |
| Local structured storage | IndexedDB |
| Lightweight preferences | LocalStorage |
| Validation | Zod |
| Testing | Vitest |
| Component testing | React Testing Library |
| Browser testing | Playwright |

Use a stable set of compatible package versions. Avoid unnecessary dependencies.

## 3.1 Architectural separation

Keep the following concerns separate:

- Application shell and navigation.
- 3D rendering.
- Figure and rig management.
- Pose manipulation.
- Camera management.
- Asset library.
- Project persistence.
- Import/export.
- UI state.
- Domain data and presets.

The 3D scene must not become the source of truth for application state.

The application state should describe the intended composition. The rendering layer should translate that state into a Three.js scene.

This distinction is essential for reliable save/load, undo/redo, import/export and testing.

## 3.2 Suggested project structure

Adapt as necessary, but maintain similar separation.

```text
src/
├── app/
│   ├── App.tsx
│   ├── routes/
│   └── providers/
│
├── components/
│   ├── layout/
│   ├── toolbar/
│   ├── panels/
│   ├── controls/
│   └── common/
│
├── features/
│   ├── workspace/
│   ├── figures/
│   ├── posing/
│   ├── camera/
│   ├── accessories/
│   ├── presets/
│   ├── mudras/
│   ├── projects/
│   └── export/
│
├── engine/
│   ├── scene/
│   ├── rigging/
│   ├── manipulation/
│   ├── attachments/
│   ├── geometry/
│   ├── materials/
│   └── rendering/
│
├── store/
│   ├── figureStore.ts
│   ├── projectStore.ts
│   ├── workspaceStore.ts
│   └── historyStore.ts
│
├── data/
│   ├── presets/
│   ├── mudras/
│   ├── assets/
│   └── defaults/
│
├── persistence/
│   ├── database.ts
│   ├── repositories/
│   └── migrations/
│
├── export/
│   ├── imageExport.ts
│   ├── projectExport.ts
│   └── modelExport.ts
│
├── types/
│   ├── figure.ts
│   ├── pose.ts
│   ├── project.ts
│   └── assets.ts
│
└── utils/
```

Do not create empty abstractions simply to fill this structure. Add modules as the corresponding features are implemented.

---

# 4. The 3D figure system

This is the most important technical part of Akriti.

## 4.1 Base human model

Start with a single anatomical human model.

The model should:

- Have recognisable human proportions.
- Have anatomically plausible limbs and joints.
- Support skeletal deformation.
- Be neutral enough to represent different characters.
- Be visually clean and suitable for artistic references.
- Have a usable head, torso, pelvis, arms, legs, hands and feet.

Do not spend the first phase building a photorealistic human from scratch.

Prefer a suitable rigged GLB/GLTF model with a permissive licence.

Investigate available assets and their licences before selecting one.

Record:
- Source.
- Licence.
- Attribution requirements.
- Original file format.
- Rigging information.
- Known limitations.

Do not assume that a model found online is free to redistribute.

If a suitable model cannot be bundled immediately, build a clearly labelled development mannequin with a proper skeletal hierarchy. Do not let placeholder geometry become an excuse to postpone the actual rigging architecture.

## 4.2 Multiple body types

Eventually support:

- Male.
- Female.
- Neutral.
- Different heights.
- Different body proportions.
- Different muscularity and builds.

Body types should be based on compatible models, blend shapes or controlled proportions.

Do not achieve body variation by arbitrarily scaling individual bones in ways that break the rig.

## 4.3 Skeletal rig

The base rig should support:

- Head.
- Neck.
- Spine.
- Chest.
- Pelvis.
- Shoulders.
- Upper arms.
- Elbows.
- Forearms.
- Wrists.
- Hands.
- Fingers.
- Thighs.
- Knees.
- Ankles.
- Feet.
- Toes.

Begin with major joints. Gradually expose more granular controls.

Use a consistent bone naming and identification scheme.

The system should distinguish between:
- Anatomical bone hierarchy.
- User-facing joint names.
- Control handles.
- Pose data.

Do not make UI labels dependent on the original model's bone names.

## 4.4 Multiple arms

Additional arms are a foundational requirement.

Support configurable figures with 2, 4, 6, 8 or more arms.

Avoid a hardcoded maximum in the domain model. Set a reasonable default and enforce practical performance limits at runtime.

Each additional arm must have:

- An independently configurable shoulder attachment.
- An upper arm.
- An elbow.
- A forearm.
- A wrist.
- A hand.
- Independent pose controls.
- Optional hand gestures.
- Optional attached objects.

Additional arms must be positioned relative to the torso, not simply duplicated at arbitrary world coordinates.

The user must be able to adjust:
- Attachment position.
- Shoulder angle.
- Arm orientation.
- Length or proportion where supported.
- Visibility.
- Pose.
- Hand configuration.

The system must prevent invalid references when arms are removed or rearranged.

### Important

Do not assume all divine figures have a conventional human skeleton.

The figure system should allow configurable limb groups and attachments while keeping the base human rig intact.

The additional-arm system should be reusable and extensible.

---

# 5. Head, hair and deity customisation

These must be modular, independently selectable assets.

## 5.1 Hair

Support multiple hair configurations:

- Short hair.
- Long hair.
- Curly hair.
- Tied hair.
- Braided hair.
- Elaborate traditional hairstyles.
- Jata / matted hair.
- Other deity-specific hair arrangements.

Hair should be attachable to the head and adjustable where feasible.

## 5.2 Crowns and headwear

Build an extensible library supporting:

- Mukut.
- Kirita-style crowns.
- Traditional head ornaments.
- Decorative headbands.
- Crescent moon attachments.
- Other symbolic head accessories.

Users must be able to change scale, position and rotation.

## 5.3 Face

Begin with a neutral facial model.

Eventually support selectable facial styles and adjustable facial features.

Do not make facial customisation a blocker for the initial product.

---

# 6. Hands and mudras

Hands are a major part of this application's long-term purpose.

## 6.1 Initial implementation

Start with basic hand positioning and wrist rotation.

Gradually implement individual finger articulation.

The target hand rig should support:

- Thumb.
- Index finger.
- Middle finger.
- Ring finger.
- Little finger.

Each finger should have independently controllable joints.

## 6.2 Mudra presets

Mudras should be represented as reusable, structured pose definitions.

Examples to investigate and include:

- Abhaya Mudra.
- Varada Mudra.
- Anjali Mudra.
- Chin Mudra.
- Jnana Mudra.
- Dhyana Mudra.
- Vitarka Mudra.
- Other relevant traditional hand gestures.

Store each mudra with:

- Name.
- Description.
- Hand configuration.
- Finger joint rotations.
- Wrist orientation.
- Intended hand.
- Optional icon or reference image.
- Source or cultural reference where available.

Do not assume that all mudras are interchangeable or that their meaning is universal across traditions.

Provide accurate descriptions and distinguish between gestures with similar appearances.

Users should be able to apply a mudra to any compatible hand, then edit the result.

---

# 7. Accessories and objects

Create a reusable attachment system.

The initial object library should eventually support:

### Head
- Crowns.
- Head ornaments.
- Crescent moon.
- Other decorative attachments.

### Neck and torso
- Necklaces.
- Rudraksha malas.
- Mund malas.
- Other garlands and ornaments.

### Hands
- Trishul.
- Damaru.
- Bow.
- Arrow.
- Sword.
- Chakra.
- Lotus.
- Kapala / skull bowl.
- Other symbolic objects.

### General
- Independently positioned objects.
- Decorative elements.
- Other reusable 3D props.

These are examples of assets to support, not a requirement to create every asset immediately.

## 7.1 Attachment behaviour

Every object should support:

- Attach to a bone or body part.
- Detach into the scene.
- Position adjustment.
- Rotation adjustment.
- Scaling.
- Visibility toggle.
- Duplication.
- Deletion.

Objects must preserve their relative position when the parent body part moves.

Provide an attachment hierarchy that can be saved and restored.

An accessory should not need its own bespoke integration code every time a new asset is introduced.

## 7.2 Object library

Create a reusable asset catalogue.

Each asset should have metadata:

- ID.
- Name.
- Category.
- Asset path.
- Preview image.
- Attachment compatibility.
- Default transform.
- Licence information.

Assets should be loaded only when needed where practical.

---

# 8. Pose engine

## 8.1 Manipulation modes

Support two methods of manipulation.

### Direct manipulation

Users select joints or body parts and manipulate them using 3D gizmos.

Support:
- Rotation.
- Translation where appropriate.
- Axis constraints.
- Local and world coordinate modes where useful.

### Inspector manipulation

Users select a joint and adjust numeric values through sliders or input fields.

Provide:
- X rotation.
- Y rotation.
- Z rotation.
- Reset joint.
- Reset limb.
- Fine-grained adjustments.

The two manipulation methods must update the same underlying pose state.

## 8.2 Joint constraints

Use sensible joint constraints to prevent obviously impossible movement.

Do not apply rigid constraints that prevent legitimate artistic poses.

Provide an option to relax or disable constraints when useful.

## 8.3 Pose presets

Create categories:

### Basic
- T-pose.
- A-pose.
- Neutral standing.
- Relaxed standing.

### Everyday
- Walking.
- Sitting.
- Crouching.
- Bending.
- Kneeling.

### Athletic
- Running.
- Jumping.
- Squatting.
- Stretching.

### Yoga
- Meditation.
- Common asanas.
- Balance poses.

### Dance
- Bharatanatyam.
- Odissi.
- Kathakali.
- Contemporary dance.

### Martial arts
- Standing stances.
- Fighting positions.
- Kicks.
- Punches.

### Deity and traditional iconography
- Shiva Nataraja-inspired configuration.
- Standing deity configurations.
- Seated deity configurations.
- Meditation.
- Abhaya and Varada hand positions.
- Multi-arm configurations.
- Other documented traditional postures.

Presets must be editable after application.

Do not hardcode a preset as an irreversible model.

Store pose presets as data.

Where cultural or religious references are used, prefer documented references and avoid presenting invented configurations as canonical iconography.

## 8.4 Pose editing utilities

Implement:

- Undo.
- Redo.
- Reset selected joint.
- Reset selected limb.
- Reset entire pose.
- Mirror pose.
- Copy limb pose.
- Paste limb pose.
- Symmetry mode.
- Duplicate figure.

These operations must be part of the underlying pose system, not just visual UI controls.

---

# 9. Camera and scene

The camera is a central part of the reference workflow.

## 9.1 Camera modes

Create a dedicated Camera Mode.

Provide clear view buttons:

- Front.
- Back.
- Left.
- Right.
- Top.
- Bottom.
- Front-left.
- Front-right.
- Free orbit.

Also support:

- Perspective camera.
- Orthographic camera.
- Pan.
- Zoom.
- Orbit.
- Focus selected object.
- Focus entire figure.
- Reset camera.

Camera transitions should be smooth but not unnecessarily animated.

## 9.2 Scene appearance

Start with a clean studio environment.

Provide:

- Neutral background.
- Optional floor.
- Optional grid.
- Adjustable lighting.
- Soft shadows.
- Ambient lighting.
- Multiple lighting presets.

Avoid overly decorative backgrounds that distract from the figure.

## 9.3 Multiple figures

Support up to three figures in a composition.

Initially, only one figure needs to be created by default.

Users should be able to:

- Add another figure.
- Select an individual figure.
- Move the entire figure.
- Rotate the entire figure.
- Scale the figure.
- Duplicate the figure.
- Delete the figure.

The scene should support independently posed figures.

Do not confuse moving a whole figure with changing its individual joint angles.

---

# 10. Mobile-first UX

Mobile is a primary target.

Do not simply shrink the desktop UI.

## 10.1 Desktop layout

Suggested arrangement:

- Left sidebar: figure and asset library.
- Centre: 3D viewport.
- Right sidebar: selected object/joint inspector.
- Top toolbar: project actions, camera controls, undo/redo.
- Bottom or contextual panel: pose controls.

## 10.2 Mobile layout

Use a viewport-first layout.

Suggested arrangement:

- Main screen: large 3D viewport.
- Top bar: project title and core actions.
- Floating controls: camera and editing mode.
- Bottom sheet: contextual inspector.
- Asset drawer: searchable, categorised library.

The viewport must remain the dominant visual element.

## 10.3 Touch gestures

Design and implement clear gesture rules.

Suggested default:

- One finger in Camera Mode: orbit.
- Two fingers: pan and zoom.
- Tap: select.
- Drag in Edit Mode: manipulate selected control.
- Dedicated controls for fine adjustments.

Do not allow camera gestures and joint gestures to fight each other.

Implement an explicit Camera Mode / Edit Mode switch.

Support undo/redo as an easy-to-reach action on mobile.

## 10.4 Responsive behaviour

Test at:
- Small mobile screens.
- Large mobile screens.
- Tablets.
- Desktop.
- Wide desktop.

The application must remain usable in portrait and landscape orientation.

---

# 11. Project storage and portability

Persistence is essential.

Users must be able to leave the project and return later without losing work.

## 11.1 Local storage

Use IndexedDB for saved projects and larger data.

Use LocalStorage only for lightweight preferences.

Implement:
- Autosave.
- Named projects.
- Project list.
- Rename.
- Duplicate.
- Delete.
- Last modified timestamp.
- Recovery after accidental refresh.

Do not rely solely on browser memory or LocalStorage for large project data.

## 11.2 Portable project format

Define a versioned JSON project schema.

A saved project must preserve:

- Project metadata.
- Figures.
- Body model identifiers.
- Body configuration.
- Joint transforms.
- Additional arms.
- Hand configurations.
- Mudras.
- Hairstyles.
- Crowns.
- Accessories.
- Attachment relationships.
- Object transforms.
- Scene configuration.
- Camera state.

The format must be independent of React components and Three.js runtime objects.

Do not serialise Three.js class instances directly.

## 11.3 Import and export

Support:

- Export complete project as JSON.
- Import complete project from JSON.
- Export pose-only JSON.
- Import pose-only JSON.
- Export screenshot as PNG.
- Export 3D model as GLB/GLTF.

The GLB/GLTF export should preserve the figure, accessories, transforms and scene content as far as supported.

Pose-only export must have a documented way of identifying the target body rig.

Validate imported files before applying them.

Handle:
- Unsupported versions.
- Missing assets.
- Invalid transforms.
- Missing attachment targets.
- Corrupted files.

Provide useful error messages instead of crashing the application.

## 11.4 Asset portability

A project must not silently depend on temporary external URLs.

For bundled assets, use stable asset identifiers.

For user-imported assets, define how files are retained or packaged with exported projects.

Document any asset that cannot be included in a portable project.

---

# 12. Performance and reliability

The application must remain usable on ordinary mobile hardware.

Prioritise:

- Efficient geometry.
- Reusable materials.
- Lazy asset loading.
- Limited unnecessary rerenders.
- Sensible shadow quality.
- Controlled draw calls.
- Efficient state updates.
- Appropriate pixel ratios.
- Memory cleanup when removing objects.

Avoid excessive physics or simulation systems. They are not needed for a static posing tool.

Provide graceful handling of WebGL failure.

Do not allow a broken 3D renderer to leave the entire application unusable.

Keep the 3D scene responsive while sliders are being manipulated.

Use realistic performance targets and test on actual mobile browsers.

---

# 13. Testing requirements

Testing is required at every phase.

Use:

- Vitest for domain logic.
- React Testing Library for UI behaviour.
- Playwright for end-to-end workflows.

Test domain logic independently of the rendering engine wherever possible.

Important test areas:

- Joint transforms.
- Rig hierarchy.
- Arm addition and removal.
- Attachment relationships.
- Pose application.
- Mirroring.
- Undo/redo.
- Project serialisation.
- Import validation.
- Autosave.
- Asset resolution.
- Camera presets.
- Export operations.

Do not claim a feature is implemented merely because its UI exists.

A working button must produce the advertised outcome.

---

# 14. Implementation roadmap

This is the governing implementation plan.

Follow the phases in order unless a documented technical dependency requires a change.

Every phase must end with:

1. A working application.
2. Automated tests.
3. A manual happy-path test.
4. A clear list of known limitations.
5. A working build.
6. A Git commit representing the phase.
7. A short handoff report.

The project must be safe to pause after any completed phase.

## Phase 0 — Foundation and technical validation

**Goal:** Establish the project and validate the 3D technology choices.

Implement:
- React + Vite + TypeScript.
- Tailwind CSS.
- Three.js / React Three Fiber.
- Zustand.
- Basic routing or workspace structure.
- GitHub Pages-compatible deployment configuration.
- Basic error handling.
- Testing setup.
- Initial project documentation.

Investigate and select the initial rigged human asset.

Validate that the asset can:
- Load.
- Render.
- Expose its skeleton.
- Be inspected.
- Be controlled programmatically.

Do not spend time building the full UI.

**Happy path:** Open the application, see a human model in a 3D viewport, and rotate the camera.

**Win condition:**
- Production build succeeds.
- GitHub Pages deployment works under a repository subpath.
- Human model loads.
- Camera can orbit, pan and zoom.
- No backend or runtime API dependency exists.
- Basic mobile rendering works.

**Pause checkpoint:** A working 3D application shell with a validated model and deployment path.

---

## Phase 1 — Core posing engine

**Goal:** Make one human figure genuinely poseable.

Implement:
- Rig identification.
- Skeleton hierarchy mapping.
- Joint selection.
- Rotation controls.
- Direct manipulation gizmos.
- Inspector sliders.
- Joint reset.
- Whole-body positioning.
- Camera presets.
- Camera/Edit Mode separation.

Start with major joints:
- Shoulders.
- Elbows.
- Wrists.
- Spine.
- Neck.
- Head.
- Hips.
- Knees.
- Ankles.

**Happy path:** Select a shoulder, rotate the arm, adjust an elbow, change the torso posture, and inspect the result from another camera angle.

**Win condition:**
- Joint changes visibly deform the figure.
- Gizmos and inspector controls update the same state.
- Switching camera perspectives does not alter the pose.
- Resetting a joint works.
- No major rig deformation errors in tested poses.
- Touch interaction works on mobile.

**Pause checkpoint:** A useful single-human posing tool, even without deity customisation.

---

## Phase 2 — Pose library and project persistence

**Goal:** Make poses reusable and work portable.

Implement:
- Basic pose presets.
- Pose data schema.
- Applying presets.
- Editing applied presets.
- Undo/redo.
- Reset pose.
- Mirror pose.
- IndexedDB persistence.
- Named projects.
- JSON import/export.
- Project versioning.

Initial preset categories:
- Basic.
- Everyday.
- Athletic.
- Yoga.
- Dance.
- Martial arts.

**Happy path:** Load a standing preset, modify the arm, save the project, refresh the browser, reopen it and recover the exact pose.

**Win condition:**
- Projects survive browser refresh.
- Exported JSON can be imported into a fresh browser session.
- Pose presets remain editable.
- Undo/redo works reliably.
- Invalid project files are rejected safely.
- A project can be duplicated without sharing mutable state.

**Pause checkpoint:** A complete basic posing application with persistent, portable projects.

---

## Phase 3 — Modular deity figure system

**Goal:** Extend the human model into configurable divine forms.

Implement:
- Modular limb architecture.
- Additional arm attachments.
- Configurable arm count.
- Shoulder attachment transforms.
- Independent additional-arm rigging.
- Arm visibility.
- Additional-hand attachment.
- Modular hairstyles.
- Headwear and crowns.
- Initial accessory attachment system.

Begin with a modest set of compatible assets.

Do not try to create an exhaustive deity asset library.

**Happy path:** Start with one human figure, add four additional arms, arrange them around the torso, give them independent poses, and attach different objects.

**Win condition:**
- Additional arms can be added and removed.
- Each arm can be posed independently.
- Arm placement persists after save/load.
- Objects remain attached when their parent limb moves.
- The figure can be exported and re-imported without losing its configuration.
- Existing two-arm posing remains functional.

**Pause checkpoint:** A configurable multi-armed figure engine.

---

## Phase 4 — Hands, fingers and mudras

**Goal:** Enable detailed hand expression.

Implement:
- Finger-level rigging.
- Individual finger controls.
- Thumb articulation.
- Wrist controls.
- Mudra data schema.
- Mudra preset library.
- Mudra application.
- Mirroring mudras.
- Hand pose reset.
- Custom mudra saving.

Start with a small, well-tested collection.

Expand the library gradually using reliable cultural and anatomical references.

**Happy path:** Select a hand, apply Abhaya Mudra, adjust individual fingers, mirror the gesture to another hand and save the composition.

**Win condition:**
- Individual finger joints are controllable.
- Mudras produce reproducible hand configurations.
- Mudras can be applied to different hands.
- Mudra configurations survive save/load.
- Users can save their own hand configurations.

**Pause checkpoint:** A functional hand-expression and mudra editor.

---

## Phase 5 — Accessory and object studio

**Goal:** Make deity compositions visually expressive.

Implement:
- Asset catalogue.
- Crowns.
- Hair variants.
- Necklaces.
- Rudraksha malas.
- Mund malas.
- Tridents.
- Damarus.
- Bow and arrow.
- Swords.
- Lotus.
- Kapala.
- Other initial props.

Implement:
- Attach.
- Detach.
- Move.
- Rotate.
- Scale.
- Duplicate.
- Delete.
- Visibility.
- Independent scene placement.

**Happy path:** Create a multi-armed figure, add a crown, hairstyle, garland, skull bowl and trident, assign objects to hands and adjust their placements.

**Win condition:**
- Assets can be independently manipulated.
- Attachment transforms remain stable.
- Objects are correctly restored after import.
- The asset library is data-driven.
- New compatible assets can be added without changing the core posing engine.

**Pause checkpoint:** A usable deity composition studio.

---

## Phase 6 — Advanced figure and scene composition

**Goal:** Support richer reference compositions.

Implement:
- Multiple body types.
- Figure duplication.
- Up to three figures.
- Whole-figure transforms.
- Multi-figure selection.
- Scene object hierarchy.
- More lighting presets.
- Background controls.
- Grid and floor controls.
- Orthographic and perspective views.
- Measurement and angle guides.

**Happy path:** Create a composition containing three figures, pose them independently, arrange them in the scene and view the result from several perspectives.

**Win condition:**
- Up to three figures can coexist.
- Each figure retains independent pose data.
- Whole-figure transforms do not corrupt joint transforms.
- Scene state persists.
- Performance remains acceptable on supported mobile hardware.

**Pause checkpoint:** A multi-figure 3D reference composition tool.

---

## Phase 7 — Export and finishing

**Goal:** Make the product useful outside the browser.

Implement:
- High-quality PNG export.
- Transparent-background export where supported.
- GLB/GLTF export.
- Complete project export.
- Pose-only export.
- Import validation improvements.
- Asset portability improvements.
- Export settings.

Improve:
- Mobile usability.
- Loading states.
- Error handling.
- Empty states.
- Accessibility.
- Performance.
- Visual consistency.

**Happy path:** Build a deity composition, save it, export a PNG, export a GLB, open the exported project in a fresh browser session and reproduce the original scene.

**Win condition:**
- Exports are valid.
- Imported projects reproduce the original composition.
- No required backend exists.
- All core workflows work on desktop and mobile.
- GitHub Pages deployment succeeds.

**Pause checkpoint:** A usable, distributable first major version of Akriti.

---

# 15. Phase execution protocol

The agent must follow this process throughout the project.

## Before starting a phase

1. Read the existing project structure.
2. Read the current implementation documentation.
3. Review the previous phase's completion report.
4. Inspect the existing tests.
5. Identify the precise scope of the current phase.
6. Identify dependencies and risks.
7. Write a concise implementation plan.

Do not rebuild existing working systems unnecessarily.

## During implementation

1. Implement the smallest coherent increment.
2. Keep the application runnable.
3. Add tests alongside functionality.
4. Avoid unrelated refactors.
5. Keep the data model compatible with future phases.
6. Document important architectural choices.
7. Test the actual user workflow.

## At the end of each phase

Produce a phase report containing:

```text
PHASE:
STATUS: COMPLETE / BLOCKED / PARTIAL

IMPLEMENTED:
- ...

TESTS:
- ...

HAPPY PATH:
- ...

WIN CONDITION:
- PASS / FAIL

KNOWN LIMITATIONS:
- ...

ARCHITECTURAL DECISIONS:
- ...

FILES / MODULES CHANGED:
- ...

NEXT PHASE:
- ...

RESUME INSTRUCTIONS:
- ...
```

Commit the completed phase to Git.

Use a meaningful commit message, for example:

feat(phase-1): implement core human posing engine

Never mark a phase complete when its win condition has not been met.

## Stopping and resuming

A user may pause development after any phase.

When asked to pause:
- Do not start another phase.
- Ensure the current work is in a coherent state.
- Run the relevant tests.
- Record incomplete work.
- Write the phase report.
- State the exact next action required to resume.

When asked to resume:
- Inspect the actual repository state.
- Read the last phase report.
- Run tests.
- Verify the last completed phase.
- Continue from the next incomplete task.

Never assume that a previous agent's claimed completion is accurate without checking the repository.

---

# 16. Documentation requirements

Maintain the following documents:

```text
docs/
├── PRODUCT.md
├── ARCHITECTURE.md
├── DATA_MODEL.md
├── ASSET_PIPELINE.md
├── MOBILE_UX.md
├── PHASES.md
├── TESTING.md
├── DEPLOYMENT.md
└── decisions/
```

Use Architecture Decision Records (ADRs) for decisions that materially affect the architecture.

Examples:
- Choice of base human model.
- Rigging approach.
- Additional-arm architecture.
- Project data format.
- Persistence strategy.
- Asset portability.
- Mobile gesture handling.

Update documentation as implementation evolves.

Do not let documentation describe features that do not exist.

---

# 17. Design direction

The application should feel like a professional creative tool.

Avoid:
- Generic SaaS dashboards.
- Excessive cards.
- Unnecessary gradients.
- Overly decorative UI.
- Huge sidebars on mobile.
- Too many controls visible simultaneously.

Prioritise:
- The 3D figure.
- Clear selection feedback.
- Precise controls.
- Good spatial awareness.
- Easy camera movement.
- Context-sensitive panels.
- Clean typography.
- Consistent spacing.

The visual direction should be explored during Phase 0 and refined during subsequent phases.

Do not lock into a dark or light theme prematurely. Test both against the 3D viewport and choose based on visibility, contrast and ease of use.

The interface should support a theme switch if this does not add undue complexity.

---

# 18. Explicit non-goals

Do not implement these unless specifically requested later:

- Backend services.
- User accounts.
- Cloud synchronisation.
- Social features.
- Public pose sharing infrastructure.
- Chatbots.
- AI-generated poses.
- AI-generated deity models.
- Animation timelines.
- Video generation.
- Physics simulation.
- Multiplayer editing.
- Clothing customisation in the initial roadmap.

Keep the architecture open to future expansion without implementing these prematurely.

---

# 19. Final engineering rules

1. Never sacrifice working functionality for visual polish.
2. Never implement a fake UI control that does nothing.
3. Never make the scene renderer the source of truth.
4. Never hardcode deity-specific geometry into the core figure system.
5. Never make saved projects dependent on transient runtime objects.
6. Never assume a 3D asset has a compatible rig without inspecting it.
7. Never ignore asset licensing.
8. Never make mobile an afterthought.
9. Never silently discard user work.
10. Never proceed to another phase without satisfying the current phase's win condition.
11. Keep the application deployable throughout development.
12. Prefer small, tested and reversible architectural changes.
13. Avoid unnecessary abstractions, but preserve clean separation between domain state, rendering and UI.
14. Use deterministic, data-driven presets.
15. Ensure that a user can export and recover their work without a server.

---

# 20. Initial task

Begin with Phase 0 only.

Do not implement Phase 1 or any later phase yet.

Your first response should contain:

1. Your understanding of Akriti.
2. A proposed technical architecture.
3. A comparison of suitable rigged human model options, including licence and rig compatibility.
4. Your proposed approach to modular multi-arm rigging.
5. A proposed initial UI layout for desktop and mobile.
6. The Phase 0 task breakdown.
7. The Phase 0 acceptance tests.

After presenting the plan, proceed with Phase 0 implementation if the environment permits.

Do not ask the user to make decisions that can reasonably be settled through technical research and sensible defaults.

If a genuine blocker exists, explain it and ask only the necessary question.

**The first deliverable is a working browser-based 3D human viewport, not a mockup of the eventual product.**

Build Akriti incrementally, preserving a usable product at every phase.