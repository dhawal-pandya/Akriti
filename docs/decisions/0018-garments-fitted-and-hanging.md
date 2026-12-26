# ADR 0018: Garments: a fitted part cut from the skin, hanging parts simulated

- **Status:** Accepted (Roadmap 2, Phase 10; the spike approved on 23 Dec 2026; amended as Phase 10 was built, 26 Dec 2026)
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

## Amendments (Phase 10, after the spike)

- **Built in a worker, in layers.** The fitted part is built in a worker and
  cached. A garment is built over the ones beneath (`layer`); the cloth
  beneath is widened and softened first, so an upper layer bridges its
  creases. This replaces "built on the main thread".
- **More cuts:** a band between two places (the uttariya) and a region (only
  the skin given joints carry), besides the top and bottom levels.
- **Rolled edges.** Waistbands and hems are turned over into rolls, and
  hanging cloth is drawn with two faces 2.5 mm apart. This replaces
  "single-sided cloth".
- **The cloth gives way.** A part of the body pressing into a fitted garment
  (a hand on the hip, a calf against the thigh) would come through it. With
  each drape, the worker moves the cloth there towards its own skin, just
  clear of the part pressing on it, as an offset per vertex added before
  skinning. It is measured from the bare skin: by the garments' own cover,
  every garment would lie inside itself.
- **The export keeps the border.** It is baked into textures read by the
  same distances from the hem and the top. The give is baked into the
  positions. This replaces "the shader border is not in a GLB export". The
  buti (drawn from the cloth's rest place) are not exported yet.
- **A stress bench** scores every garment, as drawn, in hard poses on two
  bodies (`scripts/garment-bench.mjs`).
- **The crotch stays wrapped round each leg** until the full drape (Phase 13).
  Two ways to span it were tried and dropped:
  - blending the skin weights across the crotch let the body through the
    cloth where it lagged behind the thighs;
  - a pinned cloth web sat as a taut shelf in wide stances.
