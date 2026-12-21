# ADR 0002 — Canonical rig with per-model bone mappings

- **Status:** Accepted (Phase 0)
- **Date:** 2026-12-21

## Context

Pose data, UI labels, presets, mudras and attachments must survive changes of
body model. Source files name bones differently (`upperarm_l`, `mixamorig:LeftArm`,
`shoulder.L`, …).

## Decision

Define one **canonical humanoid rig** (`src/engine/rigging/canonicalRig.ts`):
53 joints with stable IDs (`pelvis`, `spine1..3`, `upperArm.L`, `index2.R`, …),
a parent hierarchy, a side, a group and a user-facing **joint label**
("Left shoulder" for the `upperArm.L` segment).

Each source rig gets a **mapping** (`rigMappings.ts`) from its bone names to
canonical IDs. `bindRig()` resolves a loaded skeleton into a `RigBinding`
(canonical ID → `THREE.Bone`, plus rest quaternions) and a plain-data
`RigReport` (mapped / missing-required / missing-optional / unmapped).

Four layers are kept distinct, as the spec requires:

| Layer | Where | Example |
|---|---|---|
| Anatomical hierarchy | `CANONICAL_JOINTS[].parent` | `forearm.L` → `upperArm.L` |
| User-facing joint names | `CANONICAL_JOINTS[].label` | "Left elbow" |
| Control handles | Phase 1 (gizmos bound to canonical IDs) | — |
| Pose data | `Pose = Partial<Record<CanonicalJointId, {x,y,z}>>` | `{ "forearm.L": { x: 70, y: 0, z: 0 } }` |

Pose values are **offsets from the rest pose** in degrees, so `applyPose` is
idempotent and "reset joint" means "delete the key".

## Consequences

- Unit tests validate the bundled GLBs against the canonical hierarchy (each
  mapped bone's nearest mapped ancestor must be its canonical parent).
- Rotation axes are currently the **source bone's local axes**. Phase 1 adds a
  per-joint *joint frame* (anatomical flex/abduct/twist axes and limits) between
  pose data and bone rotation. Phase 0 findings for the UBC rig: forearm/shin
  local +X = flexion; forearm local Y = twist; thigh −X = hip flexion;
  upperArm.L −Z lowers the arm from T-pose.
- Additional arms (ADR 0004) extend pose keys with a limb-instance prefix
  rather than adding canonical joints.
