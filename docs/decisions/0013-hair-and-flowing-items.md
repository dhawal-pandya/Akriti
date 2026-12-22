# ADR 0013: Hair and flowing items (drape engine)

- **Status:** Accepted (Phase 5.8)
- **Date:** 2026-12-22

## Context

Static hair shells and pre-fitted garlands look the same in every pose: bend
forward and the hair stays glued to the back, a mala stays on the chest. The
user wanted hair that responds to the pose and looks alive from every angle,
and the same for anything that can hang or flow (malas, garlands, the pasha
rope, the damaru's cords, the serpent). All of it has to be built in-house
(public repo, no bought assets), run in the browser on phones, and keep
saved projects reproducible. Continuous physics is a spec non-goal (§18).

## Decision

**One drape engine for every soft item** (`src/engine/drape/`):

- **Soft chains** (`softChain.ts`): point chains settled by position-based
  dynamics (Verlet, distance and bend constraints, pins, holds) under gravity
  and wind. Each solve starts from the item's rest shape carried into the
  current pose. It runs a fixed number of steps with no randomness, so a
  drape is a **pure function of body, shape, pose, items and wind**. Drapes
  are never saved; only their inputs are.
- **Colliders are the skinned body itself** (`bodyColliders.ts`), not a
  stand-in:
  - a ~1 cm subsample of the body mesh, with skin weights and normals, is
    read once per body key (sculpt included);
  - each solve skins it to the pose by linear blend, as the renderer does,
    and hashes it in 2.5 cm cells;
  - a point is pushed out along its nearest skin point's normal, and out
    along both normals in a concave crease;
  - where no skin is within reach, the body's posed collision capsules catch
    points deep inside.

  A first version used rigid per-bone patches. It disagreed at bent joints
  (a shoulder is half clavicle, half arm) and let hair into the shoulders,
  so it was replaced.
- **A table of soft definitions** (`softParts.ts`), keyed by catalogue
  builder: what chains an item has (rest shape, pins, stiffness, clearance)
  and how to redraw it from settled chains. Hair styles, garlands, mund mala,
  serpent, pasha, damaru cords, japa mala and the garland held in two hands
  are all entries. A new soft item is a new entry, with no engine change.
  Pins can be on the item (it moves with its joint) or on another joint (the
  held garland's far end is in the other hand).
- **Hair** (`hairGuides.ts`, `strands.ts`, `strandHair.ts`):
  - a few dozen guide chains root on the measured skull fit and settle;
  - thousands of drawn strands each follow their three nearest guides, as a
    smooth curve at about 1.5 cm a segment, with volume, wave, curl and
    flyaways, and are kept out of the skin;
  - strands are drawn as camera-facing ribbons with Kajiya–Kay shading (one
    draw call per head), so the highlight slides along the hair as the
    camera turns;
  - near the face, strands only follow guides on their own side of the
    parting, and a keep-out zone in front of the face sends hair round it
    rather than over it;
  - braids and locks are tubes along their guides.
- **A Web Worker** (`drape.worker.ts`) does all of it. The main thread only
  reads matrices (skeleton bones, capsules, anchor frames) and sends plain
  arrays. While things change, a coarse drape (60 steps) runs at most every
  100 ms, one at a time; a full drape (220 steps) follows 250 ms after the
  last change. Results older than one already shown are dropped.
- **Settings are composition data:** `attachment.hair` (length, volume, curl,
  wave, parting, colour, flyaways, tie height) and `scene.wind` (direction,
  strength). Project format v6. Both are undoable. Detail (strand count, or
  Solid) is a device preference in LocalStorage; it defaults to Low on touch
  screens and Medium elsewhere. Solid, and browsers without workers, draw
  the static shapes.

## Consequences

- Hair, malas and ropes hang with world gravity in any pose, including when
  the whole figure is rotated or lying down, and stream with the wind.
- Orbiting the camera never re-drapes. Nothing moves on its own; the drape
  only changes when the composition changes.
- The drape is approximate where the nearest-skin estimate is weak: drawn
  strands can sit a few millimetres into a pinched crease (a folded elbow,
  the neck under a tilted head). Tests allow 1 cm for drawn strands and 4 mm
  for chains.
- Soft items are built per instance (not cloned from the asset cache), and
  their geometry is freed when removed.
- The floor is not a collider: very long hair on a low pose can pass through
  it.
- Extra arms are colliders only through their capsules, not their skin.
