# ADR 0018: Garments: a fitted part cut from the skin, hanging parts simulated

- **Status:** Accepted (Roadmap 2, Phase 10; the spike approved on 23 Dec 2026)
- **Date:** 2026-12-23

## Context

The gallery needs clothes that read as cloth beside Chola bronzes and temple
stone, on every body type and sculpt, through hard poses (cross-legged,
lunge, kneeling, a seated archer). Everything is built in-house on our CC0
bodies, with no backend. The studio already drapes hair and malas with
position-based dynamics in a worker, against the skinned skin.

Simulating a whole dhoti every pose change is costly and fragile on a phone
(the wrap between the legs and the tuck are self-colliding, layered cloth).
A garment modelled once in a fixed pose breaks the moment a body is reshaped.

## Decision

1. **Two parts per garment.** The *fitted* part, the cloth that follows the
   body closely, is not simulated. The *hanging* parts, the cloth that falls
   free (the pleat fan, later scarf and sash ends), are simulated.
2. **The fitted part is cut from the body's own mesh.** At rest, between a
   waistline and a hem measured on the skeleton (so they suit any body),
   with the cut snapped so it leaves no sliver triangles. It keeps the
   skin's bone weights and copies the shape morphs that move it, so it
   follows every pose, body type and sculpt with no extra work per frame.
3. **Shaped as cloth, not as a second skin.** Built as an envelope first:
   pushed off the skin and smoothed until it bridges over muscle (cloth
   hangs from high points; it does not sink into the groove between
   muscles), kept clear of the skin after each round; then subdivided and
   eased out towards the hem, with folds. A last pass keeps it clear of the
   skin in the creases.
4. **Hanging parts are PBD cloth in the drape worker,** on the same
   colliders and scheduler as hair (coarse while dragging, full when idle).
   They are pinned to points on the fitted garment, so they ride the waist.
   A full solve walks the bones from rest to the pose in stages, so a rising
   thigh lifts the cloth instead of jumping through it. The floor is a
   collider.
5. **Colliders carry the cloth's clearance,** so hair, malas and hanging
   cloth lie on the garment, not on the skin under it.
6. **Borders and weave are drawn in the shader** from a per-vertex distance
   to the hem and the top, with no textures to load.

## Consequences

- Cheap: the fitted part costs nothing per frame beyond skinning; a full
  cloth solve is about 0.2–0.3 s in the worker.
- Body types and sculpts are free; a new garment is data (cut lines, ease,
  folds, hanging parts, look).
- The fitted part cannot slide over the body, wrinkle at bends or swing:
  where real cloth would bunch (behind a bent knee), it stretches like skin.
  Garments that hang free over a large area (the saree's pallu, skirts) need
  the full drape of Phase 13.
- Single-sided cloth: edges look paper-thin up close. A thickness or rolled
  edge is a later refinement.
- The shader border is not in a GLB export (the export carries the base
  colour).
- The fitted part is built on the main thread (a few hundred ms when the
  garment or body changes); moving it to the worker is possible later.
