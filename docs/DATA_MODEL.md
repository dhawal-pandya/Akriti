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

- Degrees, XYZ Euler order, **offset from the rig's rest pose**.
- Missing key ⇒ joint at rest. `{}` is the rest pose.
- Currently axes are the bone's local axes; Phase 1 introduces anatomical
  joint frames (the stored format will gain a version field before any pose is
  persisted, in Phase 2).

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
