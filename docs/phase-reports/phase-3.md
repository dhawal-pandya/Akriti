# Phase 3 report: Modular deity figure system

```text
PHASE: 3 (Modular deity figure system)
STATUS: COMPLETE
```

## Implemented

- **Modular limb architecture** (ADR 0004, now accepted).
  - Extra arms are `LimbInstance` data on the figure, with stable ids,
    independent of the base rig.
  - One joint-reference type `{jointId, limbId?}` is shared by selection,
    gizmo, inspector, attachments and tests.
- **Additional-arm rigging.** Each arm is cut from the body's own mesh, so
  skin, scale and topology match.
  - Every instance gets its own cloned bone chain and skinned mesh, hung from
    a socket under a torso bone, so it follows the chest and spine.
  - A fitted shoulder cap closes the cut.
  - With the default mount the extra arm coincides exactly with the natural
    arm (tested on the real GLB).
- **Configurable arm count.**
  - Add pair, add left or add right.
  - One-tap **2 / 4 / 6 / 8** arrangements in a symmetric fan. Existing arms
    keep their poses.
  - Remove one arm or all of them.
  - No maximum in the data model. Files accept up to 64 arms; the runtime cap
    is 16, enforced with a message.
- **Shoulder attachment transforms.** Set per arm:
  - which torso joint it hangs from (chest, mid or lower spine);
  - offset (up/down, forward/back, out/in);
  - mount angle (raise, swing, twist);
  - length.
  Values are side-symmetric and relative to the natural shoulder.
- **Independent posing.** Every extra-arm joint can be posed with the same
  gizmo and sliders as the natural arms, picked on the figure or from the
  joint list. Pose values mean the same as on the natural arm, measured in the
  arm's mounted frame, so elbows still hinge however an arm is mounted.
  - Reset joint and reset limb work on extra arms.
  - "Copy natural arm's pose" and "Mirror to other side" are available.
- **Arm visibility.** Hide or show an arm. Hidden arms can't be picked.
- **Additional-hand attachment.** Every extra arm has a full hand: wrist and
  fingers are posed with the arm and are valid targets for held objects.
  Finger-level UI is Phase 4.
- **Attachment system** (ADR 0008).
  - Items attach to any compatible joint on the base rig or an extra arm, and
    follow it through every pose.
  - Move or rotate with a gizmo or sliders; also resize, hide, duplicate,
    delete, re-attach and reset placement.
  - Adding a held object closes the hand around it.
  - Removing an arm removes what it held; undo restores both.
- **Modular hairstyles:** short, long and jata (matted topknot with falling
  locks). Hair replaces hair.
- **Headwear and crowns:** mukut (kirita-style), headband and crescent moon.
- **Initial held objects:** trishul, damaru, lotus, chakra and kapala.
  - All are procedural and data-driven through `data/assets/catalogue.ts`.
  - Descriptions attribute objects to figures as associations, not canon.
- **Persistence and portability.**
  - Project format **v2** (`limbs`, `attachments`) with an automatic v1 → v2
    upgrade.
  - Reference validation rejects dangling or inconsistent references with
    readable messages. Unknown assets are kept and drawn as placeholders, with
    a notice.
  - Pose format **v2** carries extra-arm poses; v1 pose files still load.
  - Undo/redo, autosave and the whole-figure mirror cover arms and items.
  - A store-level guard clears a selection whose arm or item disappeared.
- **UI.**
  - The library has **Poses / Arms / Items** tabs (sidebar on desktop, sheet
    on mobile).
  - The inspector shows extra-arm joints with shoulder placement, an item
    inspector, and per-arm sections in the joint list.

## Tests

- `npm run typecheck`: clean.
- `npm test`: **171 / 171** in 19 files (was 146).
  - New `limbRig.test.ts` runs on the real skeleton and body mesh: template
    cut; coincidence to 1 mm; pose, mount, offset, scale and mirror maths;
    follows the chest.
  - New `modularFigure.test.ts` (17 tests): arm operations, the cap,
    independence, attachment targeting and grip, reference cleanup with
    undo/redo, catalogue integrity, mirroring, format v2 and migration, and
    rejection cases.
- `npm run test:e2e`: **37 passed, 23 skipped by design** (each spec runs only
  in its own viewport). New `phase3.spec.ts`: the full happy path with
  world-position checks, reload, and export to a fresh browser context;
  arm-removal cleanup; visibility, mirror and arrangements; and the mobile
  touch flow.
  - Phases 0–2 specs all still pass, including two-arm posing.
- Visual review in a real browser at 4 and 8 arms, front, side and back; with
  items; head close-ups of every hairstyle and headwear item; and mobile.
  - Fixed: the hair cap let the scalp show at the forehead, and the crown was
    oversized. The cap was enlarged over the cut seam.
- Build: index 55 kB gzip, three 277 kB gzip.

## Happy path

1. Start with one figure and add four extra arms.
2. Arrange one by offset and angle.
3. Bend an extra arm's elbow. Only that arm moves; the natural arm and the
   other arms keep exact world positions.
4. Drag the gizmo on an extra shoulder, and tap an extra arm on screen to
   select it.
5. Attach a trishul to the extra arm and a crown to the head.
6. Move the arm: the trishul stays in the hand.

This is verified end to end on desktop, with a shorter touch flow on mobile.

## Win condition

| Criterion | Result |
|---|---|
| Additional arms can be added and removed | **PASS** (unit and e2e: pair, single, 4/6/8, remove one or all, cap) |
| Each arm can be posed independently | **PASS** (unit; e2e world positions of other arms unchanged; gizmo and sliders on extra arms) |
| Arm placement persists after save/load | **PASS** (e2e reload: attach values and world shoulder position identical) |
| Objects remain attached when their parent limb moves | **PASS** (e2e: hand-to-trishul distance constant to 0.1 mm while the arm rotates) |
| The figure can be exported and re-imported without losing its configuration | **PASS** (e2e: new browser context; arms, poses and items identical, including world positions) |
| Existing two-arm posing remains functional | **PASS** (Phase 1 and 2 e2e and unit suites unchanged and passing) |

## Known limitations

- **Shoulder join.**
  - A faint seam can show where the cap meets the cut edge.
  - Seen closely from behind, the cap reads as a rounded deltoid.
  - Arms mounted far from the shoulder show the cap as a ball joint.
- Extra arms are not counted when grounding the figure ("Drop to floor",
  grounded presets).
- Pose presets don't include extra arms. Applying a preset leaves extra arms
  as they are, which is intended: presets describe the human pose.
- **Starter props.** The procedural props are simple reference shapes:
  - hair doesn't deform with the neck;
  - items attach to joints, not surfaces, so draping garlands need Phase 5.
- Finger joints of extra arms are posable through data (presets, grip, pose
  files) but not individually in the UI until Phase 4. The same applies to the
  natural arms.
- **Items on hidden arms:** items held by a hidden arm are hidden with it,
  but the list doesn't mark them as hidden.
- Earlier limitations still apply: gimbal behaviour near ±90° in gizmo
  values, no "focus selected", no physical-device testing yet, and two tabs
  editing one project overwrite each other's saves (last write wins).

## Architectural decisions

- **ADR 0004** (accepted): extra arms are limb instances cut from the body
  mesh. They have side-symmetric mounts and pose in the mounted frame.
- **ADR 0008:** attachments live in joint frames. The asset catalogue is data
  with procedural sources. Missing assets are kept, and unresolvable
  references are rejected.

## Files / modules

New:
- `types/figure.ts` (limbs, attachments, joint refs)
- `engine/rigging/limbRig.ts`
- `engine/scene/figureParts.ts`
- `engine/attachments/proceduralAssets.ts`
- `data/assets/catalogue.ts`, `data/presets/handShapes.ts`
- `features/figures/{limbActions,labels}.ts`
- `features/accessories/attachmentActions.ts`
- `store/selectionGuard.ts`
- `components/panels/{LibraryPanel,ArmsTab,ItemsTab,ArmMountControls,AttachmentInspector}.tsx`
- `e2e/phase3.spec.ts`
- tests: `limbRig.test.ts`, `modularFigure.test.ts`
- ADR 0008

Changed:
- stores: figure (limbs, attachments), history and workspace (selection kinds,
  library tab)
- `poseActions` (limb-aware) and `poseOps` (whole-figure mirror)
- schemas and migrations (v2), `projectDocument` and `projectService`
- `rigBinding` (rest matrices)
- `FigureModel`, `Manipulators`, `TestHooks`
- inspectors, joint list and the poses tab
- the GLB test loader (skinned meshes)
- docs

## Next phase

Phase 4: hands, fingers and mudras.
- Finger-level controls in the UI, for every hand including extra arms.
- Thumb articulation.
- The mudra schema and a well-sourced starter library: Abhaya, Varada,
  Anjali, Chin, Jnana, Dhyana, Vitarka.
- Apply and mirror mudras, reset a hand, and save custom hand poses.

## Resume instructions

1. `npm install && npx playwright install chromium`
2. `npm run typecheck && npm test && npm run test:e2e`
3. Read ADRs 0004, 0005 and 0008 before touching limbs, joint frames or
   attachments.
4. Finger joints already have frames and limits (`jointFrames.ts`, marked
   `selectable: false`). Phase 4 can start by exposing them in the joint list
   and inspector for `{jointId, limbId?}`.
