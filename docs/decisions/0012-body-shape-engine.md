# ADR 0012: Body shape engine

- **Status:** Accepted (Phase 5.5)
- **Date:** 2026-12-22

## Context

Users want many kinds of people: body types for men and women, and free
sculpting of each part, such as a bigger head, bigger fists, longer arms or
more muscle. The spec rules out breaking the rig with arbitrary bone scaling
(§4.2). All assets are built in-house on our two CC0 bodies; we do not buy
or bundle third-party meshes. A sculpted body must keep everything from
5.3 working: contacts, fitted items, extra arms and collision.

## Decision

**A shape is plain data:** `figure.shape = { type, values }`, a few slider
values. It is projected onto the loaded skeleton and mesh by
`engine/rigging/bodyShape.ts`, the same way the pose is. The rig is never
changed, and joint angles never change.

Three kinds of operation:

- **Sizes** scale a bone uniformly: the pelvis for height, the head, the
  hands, the feet. Everything below the bone grows with it, so joint angles
  remain valid. Uniform scale keeps every joint frame orthonormal.
- **Lengths** move a joint along its parent bone (`bone.position *= f`): the
  neck, collarbones (shoulder width), upper arm and forearm (arm length),
  thigh and shin (leg length). Hip width moves the hip joints sideways in
  figure space.
- **Morph targets**, generated in code once per mesh when the body loads,
  from the mesh's own skin weights:
  - *Mass* (muscle ×3 overall and ×6 by area, weight, belly, chest, waist,
    hips; since Phase 6.2 also bust and glutes, centred on apexes measured on
    the mesh): displacement along
    position-averaged normals, shaped by which bones a vertex follows and
    where it lies along them. The field is Laplacian-smoothed over the welded
    surface and faded round the crotch. Without that, creases fold over at
    full weight.
  - *Stretch*, one per length slider: a segment's skin moves with its end
    joint in proportion to how far along the segment it lies. Without it, a
    shorter limb crumples at the joint, because the joint moves but the skin
    above it does not.

  The morphs are relative morph targets blended on the GPU, so a slider drag
  costs no CPU skinning. Normal deltas come from recomputed normals.

After a change, the rest pose is re-grounded: the hips' rest height moves so
the lowest skin point is where the stock body's was.

Body types and iconographic proportions are bundled slider values:

- body types have common values plus per-gender overrides;
- iconographic proportions carry their textual sources and are offered as
  starting points, not as canon.

What follows from a reshape:

- **Body key** `<body>~<shape>` names the body. Fits for an unseen key are
  measured in the Web Worker (ADR 0011) and the items rebuild. Fit data is
  kept in the units of the bone it hangs from.
- **Contacts** the pose makes are detected before the change and re-solved
  on the reshaped body, in the same undo step.
- **Held items** divide their scale by the hand's cumulative size, so a
  bigger fist holds the same trishul. Head items scale with the head.
- **Extra arms** take the arm length, hand size and mass morphs. They keep
  their own mount scale.
- **Collision capsules** are re-fitted to the reshaped mesh.
- **Undo:** sculpting is its own undo step, never merged with a pose edit.

**Slider ranges are tested at both ends** on both bodies, for:

- triangles that turn over (< 0.05 % allowed);
- feet that leave the floor;
- contacts that fail;
- garlands or hair in the skin.

Ranges were narrowed where the mesh could not follow: hip width is 0.92–1.25,
because narrowing further folds the feminine crotch.

## Alternatives considered

- **Non-uniform bone scaling** (thicker limbs by scaling a bone's cross
  axes). It shears the children and breaks joint frames, which the spec rules
  out.
- **Authored blend shapes in a DCC tool.** Better hand control, but they must
  be made for each body and would not adapt to a new body. Generated morphs
  apply to any body bound to the canonical rig. Authored shape data remains
  possible later for what weights cannot describe (an aged posture).
- **Separate meshes per body type.** Many assets to build and license, and
  every pose and fit would need tuning for each. A shape on two bodies covers
  far more with no assets.

## Consequences

- Project format v5 adds `figure.shape` (v4 → `null`). Pose files v3 carry
  the contacts they made, re-made on import on any body. Neither carries
  fits.
- A new shape costs about 1.5 s of background fitting the first time. Until
  then the base body's fits are used.
- Elder has no stoop: posture is a pose, not a shape. Users pose it.
