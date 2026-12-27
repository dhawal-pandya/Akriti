# ADR 0022: The saree as wrapped pieces and hanging cloth, its weaves as data

- **Status:** Accepted (Roadmap 2, Phase 13.8)
- **Date:** 2026-12-27

## Context

The saree is one strip of cloth about 5.5 m long, tucked, pleated, wrapped
round the hips and taken over a shoulder. The first saree (Phase 13) looked
painted on: a breast band hugging each breast, a pallu that was a stiff
board, a thin strip of pleats, shiny silk and one small motif all over.

Solving the whole strip as one cloth, along the path a woman drapes it, was
the plan's goal (Phase 13.8, row 5). It needs a cloth that is tucked into
itself, pleated and layered several deep at the waist; the draped dhoti
(Phase 13) shows such a solve is possible for a simpler path, but it is the
slowest garment to settle, and a saree is longer and more layered.

## Decision

1. **The nivi saree is built from pieces worn together**, each made by the
   engine that suits it:
   - a **breast band** (`kuchabandha`, or a stitched **blouse** in three
     cuts) and the **pallu across the chest** are fitted garments that are
     **wrapped**: pushed out from the spine to the body's outline, so they
     span the cleavage and the crease under the bust;
   - the **skirt** hangs from a snug yoke as cloth, with a panel of knife
     pleats that lie flat where tucked and fan out to the hem;
   - the pallu's **fall** hangs from the band behind the left shoulder as a
     fan of pleats, settled by the cloth solve and blown by the wind.
2. **The pieces read as one cloth where they meet.** A band's ends have no
   border or roll; the fall covers the band's end; the band is pleated along
   its length and gathered in to the pin, and the fall carries the same
   pleats on. Hanging cloth is kept outside the skirt.
3. **Weaves are data** (`weaves.ts`), laid over any garment's own look and
   saved with the garment (`weave`, nullable). A weave a file names that
   this version lacks is kept, and the garment shows its own pattern.
4. **New garment abilities are spec fields, not code per garment:**
   `wrapped`, `neckline`, `sleeves`, `band.back`, `band.widthTo`,
   `band.pleats`, `hugsHips`, a pleat fan hung `from` a place, `pressed`,
   and `end`.

## Consequences

- The nivi looks right standing and in ordinary poses, and builds and
  settles about as fast as the Phase 13 saree.
- The skirt and the pallu are still two cloths: there is no second wrap round
  the hips, and the pallu does not continue from the skirt's tuck. The
  regional drapes (seedha pallu, athpourey, nauvari, Kodava), which take the
  cloth over different paths, need either more pieces or the one-strip
  solve. Both are deferred to Phase 18 (the saree, further), with the
  pallu's other options, fabrics, the fit bench and the saree in the studio.
- A new weave needs no code; a new drape that fits the pieces needs none
  either.
