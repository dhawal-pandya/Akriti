# Akriti — Data Model

Only what exists is documented here. The Zod schemas in
`src/persistence/schemas.ts` are the authority; this page explains them.

## Canonical joint

Defined in `src/engine/rigging/canonicalRig.ts` (ADR 0002).

```ts
interface CanonicalJointDef {
  id: string;            // 'upperArm.L', 'index2.R', 'spine3', …
  label: string;         // user-facing joint name: 'Left shoulder'
  parent: string | null; // canonical hierarchy
  side: 'L' | 'R' | 'C';
  group: 'root' | 'torso' | 'head' | 'arm' | 'hand' | 'leg' | 'foot';
  required: boolean;     // models lacking a required joint are unsupported
}
```

53 joints: root, pelvis, spine1–3, neck, head; per side: clavicle, upperArm,
forearm, hand, 15 finger joints (thumb/index/middle/ring/pinky × 3), thigh,
shin, foot, toes.

**ID conventions:** `<segment>[N][.L|.R]`. `L`/`R` are the *figure's* left and right.
IDs name the bone segment; labels name the joint the user perceives.

## Pose

```ts
type Pose = Partial<Record<CanonicalJointId, { x: number; y: number; z: number }>>;
```

- Degrees, **offset from the rig's rest pose**, sparse (a joint at rest has no key; `{}` is the rest pose).
- **Anatomical and side-symmetric** ([ADR 0005](decisions/0005-joint-frames.md)):
  each axis has a per-joint meaning and positive direction, identical on L and R.

| Joint | x | y | z |
|---|---|---|---|
| pelvis | Tilt forward / back | Turn left / right | Lean left / right |
| spine1–3, neck, head | Bend forward / back | Turn left / right | Tilt left / right |
| clavicle | Twist | Forward / back | Shrug up / down |
| upperArm (shoulder) | Twist | Swing forward / back | Raise / lower |
| forearm (elbow) | Twist | Bend / straighten | Side bend |
| hand (wrist) | Twist | Tilt towards thumb / little finger | Flex / extend |
| thigh (hip) | Swing forward / back | Twist | Out / in |
| shin (knee) | Bend / straighten | Twist | Side bend |
| foot (ankle) | Point / flex | Turn out / in | Roll |
| fingers | Twist | Spread | Curl / extend |

Limits per axis live in `src/engine/rigging/jointFrames.ts`.

### Pose data (joints + hips)

```ts
interface PoseData { joints: Pose; hips: [x, y, z] }  // hips: pelvis offset from rest, metres, figure space
```
The hips offset lets a pose kneel, sit or crouch without touching the
figure's placement ([ADR 0007](decisions/0007-undo-history-and-hips.md)).
Presets, pose files, mirroring and undo all work on `PoseData`.

**Pose presets** (`src/data/presets/poses.ts`) are bundled data: `pose`
(authored on the default body) plus optional `bodies: { [bodyModelId]: Pose }`
joint overrides, merged by `presetPoseData(preset, bodyModelId)` when applied.
Bodies differ in proportions, so contact poses (palms together, hands on
thighs) need per-body values. Grounded presets also store a fallback hips
height per body (`FALLBACK_HIPS_Y`). Applying a preset copies plain
`PoseData` into the figure; saved projects never reference presets.

**Mirror:** side joints swap L↔R with values unchanged (they are
side-symmetric). Centre joints keep X and negate Y and Z. Hips X is negated.

## Figure transform

```ts
interface FigureTransform { position: [x, y, z]; rotation: [x, y, z] } // metres, degrees (XYZ)
```
Whole-figure placement, stored separately from the pose and never mixed with
joint rotations.

## Additional arms (`figure.limbs`)

```ts
interface LimbInstance {
  id: string; template: 'arm'; side: 'L' | 'R';
  attach: { parentJoint: 'spine3' | 'spine2' | 'spine1';
            offset: [out, up, forward];        // metres, from the natural shoulder
            rotation: [twist, swing, raise];   // degrees, upper-arm axes (ADR 0005 table)
            scale: number };                   // arm length/proportion, 0.25–3
  visible: boolean;
  pose: Pose;   // only this side's arm-chain ids: upperArm.L … pinky3.L
}
```

Attach values are side-symmetric, like pose values. Mirroring flips `side`
and re-keys `pose` L↔R; nothing else changes. Pose values on an extra arm mean
the same as on a natural arm, measured in the arm's mounted frame
([ADR 0004](decisions/0004-multi-arm-architecture.md)).

Display names are derived, not stored: "Left arm 2", "Left arm 3"… in list
order per side (the natural arm is 1).

## Attachments (`figure.attachments`)

```ts
interface Attachment {
  id: string; assetId: string;                     // catalogue id, e.g. 'trishul'
  target: { jointId: string; limbId?: string };    // a base joint, or a joint of an extra arm
  transform: { position: Vec3 /* m */; rotation: Vec3 /* °, XYZ */; scale: number };
  visible: boolean;
}
```

The transform is in the joint's attachment frame: figure axes carried by the
joint, origin at the joint, turned by the mount on extra arms
([ADR 0008](decisions/0008-attachments-and-asset-catalogue.md)).

On read, every reference must resolve:

- ids are unique;
- `limbId` names an arm in the same figure;
- `jointId` belongs to that arm's side.

Unknown `assetId`s are kept and drawn as placeholders.

## Scene objects (`scene.objects`, Phase 5)

Items detached from the body stand free in the scene:

```ts
interface SceneObject {
  id: string; assetId: string;
  transform: { position: Vec3 /* m, world */; rotation: Vec3 /* °, XYZ */; scale: number };
  visible: boolean;
}
```

Detaching keeps the item exactly where it was (its world placement is read
from the renderer). Attaching it again places it at the joint's default.
Ids are unique across attachments *and* scene objects, so an item keeps its id
(and its selection) when it moves between the two.

## Asset catalogue entry (bundled data)

`src/data/assets/catalogue.ts`:

```ts
interface AssetDef {
  id: string; name: string;
  category: 'hair' | 'headwear' | 'ornament' | 'weapon' | 'handheld';
  source: 'procedural:<builder>';
  mounts: ('head' | 'chest' | 'hand')[];          // chest = spine3
  defaults: { [mount]: transform (left side) };
  hold?: 'grip' | 'open' | 'none';                 // how a hand holds it (default grip)
  handPoint?: 'grip' | 'palm' | 'tip';             // what the hand default is measured from
  tags?: string[];                                  // search words: Sanskrit names, deities
  licence: string; description: string;
}
```

**Hand placement is per body.** `HAND_POINTS[body]` holds three points in the
left hand's frame:

- `grip`: the axis of a 14 mm shaft in that body's Grip shape;
- `palm`: the palm's centre;
- `tip`: the index fingertip.

A hand default is an offset from one of them. `defaultTransform(asset, joint,
body)` adds the point and mirrors the result for the right hand. Saved
projects store the resulting transform, not the offset.

**Fitted items** (garlands, hair, crowns, bands) are built per body from
generated data:

| Data | What | Generated by |
|------|------|--------------|
| `garlandFits.data.ts` | closed paths of each garland draped on the body (spine3 frame) | `fits.generate.test.ts` |
| `skullFits.data.ts` | skin distance from a head centre on a 5° grid of directions (head frame) | `fits.generate.test.ts` |
| `hairFalls.data.ts` | long-hair strands draped from the scalp over the back (head frame) | `fits.generate.test.ts` |

**Measured fits** (Phase 5.3, `measuredFits.ts`) are the same data measured
in the browser for a body without stored fits. They are keyed by body key
(a stock body's id, or `<bodyModelId>~<shape>` for a reshaped body). Lookups
try the measured fits, then the stored fits for the key, then those of its
base body. They are runtime only: a project stores the body, never its fits.

**Contacts** (Phase 5.3, `types/contact.ts`): presets and mudras may declare
what must touch: `palms`, `palm-on`, `sole-on`, `tips`, `foot-flat`,
`knee-down`. They are data on the preset, not on the project; the project
stores the solved joint angles, so it reopens identically.

**Workspace preferences** in LocalStorage: `akriti.theme` and
`akriti.gizmoPlacement` (`corner` | `body`: where the joint rotation handle
is drawn).

## Body model catalogue entry

```ts
interface BodyModelDef {
  id: string;               // stable — will be stored in projects
  name: string;
  path: string;             // relative to BASE_URL, e.g. 'models/ubc-male.glb'
  rigMappingId: string;     // e.g. 'ue-mannequin'
  heightM: number;
  licence: { name; url; attributionRequired; author; source };
  materialRoles: Record<string, 'skin' | 'eyes' | 'brows'>;
}
```

## Rig report (runtime, plain data)

Produced by `bindRig()`; stored in `figureStore.rigReport` for the inspector:
`{ mappingId, totalBones, mapped[], missingRequired[], missingOptional[], unmappedSourceBones[], supported }`.

## Camera state

```ts
interface CameraState { position: [x, y, z]; target: [x, y, z] }
```
Written to `workspaceStore.camera` when camera motion settles; saved with the
project and restored exactly on open.

## Project document (`akriti.project`, version 4)

```jsonc
{
  "format": "akriti.project", "version": 4,
  "id": "uuid", "name": "Raised arm study",
  "createdAt": "2026-12-21T10:00:00.000Z", "updatedAt": "…",
  "figures": [{                          // exactly one until Phase 6
    "id": "uuid", "bodyModelId": "ubc-male",
    "skin": { "mode": "natural", "tone": 0.35 },   // or { "mode": "custom", "rgb": "#2f4fa8" }, or null
    "transform": { "position": [0,0,0], "rotation": [0,30,0] },
    "pose": { "joints": { "upperArm.L": { "x": 0, "y": 6, "z": 35 } }, "hips": [0,0,0] },
    "limbs": [{ "id": "uuid-a", "template": "arm", "side": "L", "visible": true,
                "attach": { "parentJoint": "spine3", "offset": [-0.012,0.012,-0.035], "rotation": [0,-6,28], "scale": 1 },
                "pose": { "forearm.L": { "x": 0, "y": 90, "z": 0 } } }],
    "attachments": [{ "id": "uuid-b", "assetId": "trishul", "visible": true,
                      "target": { "jointId": "hand.L", "limbId": "uuid-a" },
                      "transform": { "position": [0.104,-0.0375,0.007], "rotation": [90,0,0], "scale": 1 } }]
  }],
  "scene": { "showGrid": true, "materialMode": "clay",
             "objects": [{ "id": "uuid-c", "assetId": "shield", "visible": true,
                           "transform": { "position": [0.4,1.0,0.3], "rotation": [0,0,0], "scale": 1 } }] },
  "camera": { "position": [0.6,1.3,3.9], "target": [0,0.9,0] }
}
```

Limits enforced on read: angles within ±360°, hips within ±3 m, position
within ±100 m, only canonical joint ids, no unknown fields, and known body
models. See [ADR 0006](decisions/0006-project-format-and-persistence.md).

**Versions:** v1 (Phase 2) files have no `limbs` or `attachments`. They are
upgraded on read by adding empty arrays (`PROJECT_MIGRATIONS[1]`). v2 (Phase 3–4)
files have no `scene.objects`; `PROJECT_MIGRATIONS[2]` adds an empty list.
v3 (Phase 5) files have no `skin`; `PROJECT_MIGRATIONS[3]` sets it to `null`.

**Skin colour** (`figure.skin`): `null` means none chosen (neutral clay, or
the body's own texture). `natural` holds a tone from 0 (deep ebony) to 1
(pale) on Akriti's natural scale (`src/data/defaults/skinTones.ts`, named
stops blended in OKLab). `custom` holds any sRGB colour as `#rrggbb`. Skin
colour is part of the composition: it is undoable and saved per figure.

## Pose document (`akriti.pose`, version 2)

```jsonc
{ "format": "akriti.pose", "version": 2, "rig": "akriti.canonical.v1",
  "name": "Front kick", "sourceBodyModelId": "ubc-male",
  "pose": { "joints": { … }, "hips": [0, 0.018, 0] },
  "limbPoses": { "uuid-a": { "forearm.L": { … } } } }   // optional: extra-arm poses by limb id
```
On import, `limbPoses` apply to arms with the same id. A pose for an arm on
the other side is mirrored onto it, and poses for arms the figure doesn't have
are skipped with a notice. v1 pose files load unchanged.
`rig` identifies the target rig: canonical joint ids with ADR 0005 axis
semantics. A pose applies to any body mapped onto that rig.

## Pose preset (bundled data)

`src/data/presets/poses.ts`: `{ id, name, category, description, note?, pose: PoseData, ground }`.
Applying a preset copies its data into the figure, so the preset itself is never mutated.

## Hand shape (side-less)

`src/data/presets/handShapes.ts`: `HandShape = Record<base, JointRotation>` keyed
by side-less base names (`index1` … `pinky3`, `thumb1` … `thumb3`, optionally
`hand` for the wrist). Joint values are anatomical and side-symmetric (ADR 0005),
so one shape fits the left hand, the right hand and any extra arm's hand; it is
written as `${base}.${side}` into the figure pose or the limb's pose.

## Mudra (bundled data)

`src/data/mudras/mudras.ts`: `{ id, name, sanskrit?, group: 'mudra'|'basic',
description, distinguish?, hands: 'one'|'both', intendedHand, placementNote?,
shape, arm?, armRight?, shapeRight?, bodies?, sources[] }`. `arm` is a side-less
shoulder/elbow/wrist placement (`upperArm`, `forearm`, `hand`); for two-handed
mudras `arm` is the left arm and `armRight` the right. `bodies[bodyId]`
overrides shape and placements per body, like presets (`mudraVariant()`).

Applying a mudra writes ordinary pose data: every finger joint of the hand is
replaced (joints the shape leaves out go back to rest), and with "place the arm"
the arm joints are set too. Projects store the resulting rotations, not a mudra
id, so a hand edited after applying a mudra saves exactly as shown.

## Saved hand (`akriti.hands`, version 1)

```jsonc
{ "format": "akriti.hands", "version": 1,
  "hands": [{ "id": "…", "name": "My chin", "createdAt": "…",
              "shape": { "hand": {…}, "index1": {…}, … } }] }
```

Shapes may only contain wrist, finger and thumb joints. Importing skips hands
whose id is already present.

## Storage

| Where | What |
|---|---|
| IndexedDB `akriti` → `projects` (key `id`) | full project documents (validated before every write) |
| IndexedDB `akriti` → `hands` (key `id`, since DB version 2) | saved hand configurations ("My hands") |
| LocalStorage `akriti.theme` | theme preference |
| LocalStorage `akriti.lastProjectId` | project to reopen after a refresh |
