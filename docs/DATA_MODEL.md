# Akriti — Data Model

Only what exists is documented here. The versioned project schema (Zod) is
Phase 2.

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

## Figure transform

```ts
interface FigureTransform { position: [x, y, z]; rotation: [x, y, z] } // metres, degrees (XYZ)
```
Whole-figure placement, stored separately from the pose and never mixed with
joint rotations.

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
Written to `workspaceStore.camera` when camera motion settles; will be part of
the saved project in Phase 2.
