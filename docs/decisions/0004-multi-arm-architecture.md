# ADR 0004 — Additional arms as limb instances

- **Status:** Accepted (proposed in Phase 0, implemented in Phase 3)
- **Date:** 2026-12-21

## Context

Deity figures need 4, 6, 8+ arms. Each must be independently attachable,
poseable and able to hold objects (mudras come in Phase 4). The base rig must
stay intact, and existing two-arm posing must keep working. The domain model
has no hardcoded maximum.

## Decision

### Domain model (plain data, `src/types/figure.ts`)

```ts
interface LimbInstance {
  id: string;            // stable UUID — never an array index
  template: 'arm';       // future: other limb templates
  side: 'L' | 'R';
  attach: {
    parentJoint: 'spine3' | 'spine2' | 'spine1'; // torso joint it follows
    offset: Vec3;        // [out, up, forward] m, from the natural shoulder
    rotation: Vec3;      // [twist, swing forward, raise] °, upper-arm axes
    scale: number;       // length / proportion (1 = same as the body's arms)
  };
  visible: boolean;
  pose: Pose;            // keys are canonical ids of its side: 'forearm.L', 'index2.L'…
}
```

The two natural arms remain the base rig's own bones. Extra arms live in
`figure.limbs`.

- **Joint references.** A joint is `{jointId, limbId?}` everywhere: selection,
  attachments, the gizmo and the inspector. Removing an arm removes exactly its
  own data and anything attached to it.
- **Side-symmetric values.** As with pose values (ADR 0005), `attach` values
  read the same on both sides: `out` means away from the midline. So mirroring
  an arm only flips `side` and re-keys its pose. Mirroring the whole figure is
  a pure function, and applying it twice returns the original.
- **Limits.** Files accept up to 64 arms, as a sanity limit. The app enforces
  a soft runtime cap of 16 extra arms (`MAX_EXTRA_ARMS`), shown in the UI.

### Rendering (`src/engine/rigging/limbRig.ts`, `src/engine/scene/figureParts.ts`)

1. **Arm template, built once per side and body.** It is cut from the body
   mesh itself:
   - Keep the triangles whose three vertices each carry at least 50% skin
     weight on the upper-arm chain.
   - Re-skin them onto that chain. Off-chain weight (the shoulder blend) is
     folded into the upper arm.
   - Keep the chain's original inverse bind matrices and the mesh's bind
     matrix.
   The template therefore matches the body's skin, scale and topology exactly.
2. **Per instance.** Clone the chain's bones under a **socket** `Object3D`,
   which is a child of the chosen torso bone. Skin a `SkinnedMesh` in
   *attached* bind mode. Each vertex lands at
   `Σ w · boneWorld · boneInverse · bindMatrix · v`, independent of where the
   arm mesh sits in the graph. With the default attachment, the clone
   coincides exactly with the natural arm; this is tested on the real GLB.
3. **Socket transform.** In figure space at rest, the socket is
   `T(shoulder + offset) · R(mount) · S(scale)`, expressed relative to the
   parent bone's rest. The socket hangs from the torso bone, so the arm follows
   spine and chest motion.
4. **Joint frames: the mounted frame.** Pose values on an extra arm mean
   exactly what they mean on a natural arm, measured in the arm's mounted
   frame (the figure axes turned by the mount rotation).
   - The cloned upper arm uses `P = identity`; its children use the base
     joints' `P`.
   - So a mount of "raise 40°" with no pose looks exactly like a natural arm
     posed "raise 40°".
   - The elbow still hinges perpendicular to the arm however the arm is
     mounted. Tested.
5. **Shoulder cap.** The cut edge is covered by a sphere fitted to the cut's
   open-edge loop. The sphere is rigid with the upper arm and uses the body
   material.
6. **Picking.** Each arm has its own bone → joint map. Hits on hidden arms are
   ignored, because three.js raycasts do not check visibility.

## Alternatives rejected

- *Adding bones to the base skeleton or re-skinning the body per
  configuration.* This breaks the shared rig, and saved poses would depend on
  arm count.
- *Separately authored arm meshes.* These risk visible mismatch with the body.
- *World-space duplicates.* They don't follow the torso, which the spec
  rejects.
- *Pose keys namespaced into the base pose (`limb:<id>:forearm.L`).* This
  mixes arm data into the base pose. With a per-limb pose, mirroring and
  "copy the natural arm's pose" become plain key swaps.

## Consequences

- One extra draw call per arm, plus one for its cap. The arm geometry is
  shared per side.
- Body-type switches rebuild templates. Arms persist, because they are data.
- Known limitations:
  - A faint seam can show where the cap meets the cut, and the cap shows as a
    round "deltoid" when viewed closely from behind.
  - Extra arms are not counted when grounding the figure ("Drop to floor").
  - Templates are built from the current body model. Arms on the feminine body
    are cut from that body.
