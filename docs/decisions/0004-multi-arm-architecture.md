# ADR 0004 — Additional arms as limb instances (proposed)

- **Status:** Proposed (Phase 0 design; implemented in Phase 3)
- **Date:** 2026-12-21

## Context

Deity figures need 4, 6, 8+ arms, each independently attachable, poseable,
with hands, mudras and held objects. The base rig must remain intact and
existing two-arm posing must keep working. No hardcoded maximum in the domain
model.

## Proposed design

**Domain model (plain data):**

```ts
interface LimbInstance {
  id: string;                 // stable UUID — never an array index
  template: 'arm';            // future: other limb templates
  side: 'L' | 'R';
  attach: {
    parentJoint: CanonicalJointId;   // usually 'spine3' (chest) or 'clavicle.L/R'
    offset: Vec3;                    // in the parent joint's frame
    rotation: Vec3;                  // shoulder orientation, degrees
    scale: number;                   // length/proportion
  };
  visible: boolean;
  pose: Partial<Record<ArmJointId, JointRotation>>; // clavicle..hand + fingers
}
interface Figure { …; limbs: LimbInstance[] }
```

The primary two arms remain the base rig's own bones; extra arms are
`LimbInstance`s. Pose keys for extra arms are namespaced by limb ID, so undo,
mirroring and attachments refer to `{limbId, jointId}` and removing a limb
deletes exactly its own data.

**Rendering:**

1. At load, extract an **arm template** from the base model: the arm bone chain
   (`clavicle → upperArm → forearm → hand → fingers`) and the subset of the
   body mesh whose vertices are predominantly weighted to those bones
   (plus a blended shoulder cap). Build a standalone `SkinnedMesh` with its own
   cloned `Skeleton` for that chain.
2. For each `LimbInstance`, clone the template (geometry shared, skeleton
   per-instance), parent its root to the bound canonical parent bone, apply
   `attach` as the root's local transform and the limb's pose to its bones.
3. Because the limb root is a child of the torso bone, the arm follows spine
   and chest movement automatically, satisfying "relative to the torso".

**Why this over alternatives:**

- *Editing the base skeleton/mesh to add bones* breaks the shared rig and
  re-skins per configuration — fragile and slow.
- *Separately authored arm assets* risk visual mismatch with the body; a
  template extracted from the same mesh matches skin, scale and topology.
- *Arbitrary world-space duplicates* don't follow the torso (rejected by spec).

**Risks to validate in Phase 3:** visible seam at the shoulder join (mitigate
with a soft shoulder cap and slight overlap; optional decorative armlet
attachment point), draw calls (one per extra arm; runtime soft limit e.g. 16
arms with a warning), and selection/gizmo disambiguation between overlapping arms.
