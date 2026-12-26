# ADR 0020: The full drape: skirts hung from a yoke, cloth over cloth, hides drawn in code

- **Status:** Accepted (Roadmap 2, Phase 13)
- **Date:** 2026-12-27

## Context

Phase 10 (ADR 0018) dressed figures in fitted garments, cut from the body's
own surface and skinned to its bones, with small hanging parts settled in the
drape worker: a pleat fan, the end of a cloth, a loop. A fitted garment
follows each leg on its own. That is right for a kaccha dhoti on a standing
figure, but it cannot hang free. A long skirt, a saree or an ankle-length
veshti would be dragged by the thighs. In a wide stance the dhoti leaves a
V at the crotch. Hides and bark cloth have no weave and no border to draw.

The pieces ahead need Sita, Lakshmi and Parvati in sarees, exiles in bark
cloth, Shiva in a tiger skin and sages in deer skins.

## Decision

1. **A skirt hangs from a yoke.** A garment is a short fitted part round the
   hips (the yoke) plus a `skirt`: a grid of points hung from the yoke's
   bottom edge, pinned all round it, settled in the drape worker as the bones
   move from rest into the pose. The same grid takes several forms:
   - a tube welded at its seam: the lehenga, gathered at the top; the saree,
     with a panel of pressed pleats that keep their depth to the hem;
   - a wrap, round once and on over itself, its ends free, so it opens when
     the legs part (the veshti, the tiger skin, bark cloth). A layer
     constraint keeps the outer layer over the inner one where no skin holds
     them apart;
   - worn kaccha: the hem's middle at the front and at the back joined under
     the crotch (`joins`), so each half goes round a leg and the cloth spans
     between the legs in a wide stance (the draped dhoti).
   A yoke that carries a skirt draws no border along its lower edge.
2. **The solver gains what long cloth needs**, for all hanging cloth:
   friction on the skin, so cloth stays on a cross-legged lap; the middle of
   a taut stretch lifted clear of the skin, so a knee does not show through;
   points near the skin pushed out every few passes; joined points.
3. **Cloth lies over a skirt.** Skirts are settled first, and their state is
   recorded at each stage of the pose. Every other hanging part is settled
   after them and kept outside them, along the skirt's outward normal, as
   the skirt lay at the same stage. A pleat fan therefore never ends up
   behind the dhoti it hangs over, and is never dragged through it at the
   end. Pushes apply only where a point lies right over the skirt, not off
   to its side.
4. **Hides and bark are drawn in code.** A textile may carry a `hide`: a
   tiger's stripes, a deer's spots, a blackbuck's patches or bark's fibres,
   from value noise on where the cloth lay at rest (read round the body and
   up it). The same function exists in GLSL for the shader and in TypeScript
   (`hideAt`). The 3D model export writes it into the vertices' colours
   over a white texture, since the border texture is laid out by distance
   to the edges and cannot hold a pattern laid out over the cloth. A skirt
   may have a `ragged` hem for a hide's or bark's edge.
5. **The wind was already there.** Gravity and wind act on every hanging
   point. The uttariya's end, the fan, the pallu and the skirts all blow
   downwind; tests now cover it.

## Consequences

- A full drape takes about 1 s on a desktop (the veshti 0.9 s, the saree and
  the lehenga 1.1 s), against 0.3 s for a fitted dhoti. The fitted garments
  stay the default where they serve; the draped dhoti is a separate garment,
  and the published pieces keep the fitted one.
- Cloth over cloth is one way: hanging parts over skirts. Two skirts on one
  figure do not see each other, and fitted garments are kept out through the
  body's colliders as before.
- Cross-legged, cloth caught between the legs and the floor stays there, up
  to about 2% of a skirt on a heavy body.
- The elephant hide of Gajasurasamhara is held stretched behind the figure
  by its hands. That needs cloth pinned to bones, not to a garment, so it
  waits for Phase 16.
