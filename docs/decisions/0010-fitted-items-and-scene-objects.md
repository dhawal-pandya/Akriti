# ADR 0010: Items fitted per body, and free scene objects

- **Status:** Accepted (Phase 5)
- **Date:** 2026-12-22

## Context

The Phase 3 items were generic shapes placed by hand. A tilted dome stood in
for hair, rings for crowns and bands, and loops at fixed radii for garlands.
On real bodies these failed visibly:

- hair sat on the forehead like a beanie;
- crowns floated off the head, or the back of the skull poked through;
- garlands cut into the trapezius;
- held shafts missed the fist, because one grip point served two differently
  sized hands.

Users also need to put an item down in the scene, not only on the body.

## Decision

- **Fit to each body's real mesh, offline, and store the result as data.**
  The pose lab (Node, real skinned mesh) produces:
  - draped garland paths (`garlandFits.data.ts`): bead chains under gravity
    with skin collision, kept near the neck by friction;
  - a skull radius grid (`skullFits.data.ts`). Hair is built on it: a scalp
    layer to a natural hairline, and buns, braids and topknots placed on it.
    Crowns and bands sit on a band line round it, their walls kept clear of
    the head;
  - long-hair strands draped over the back (`hairFalls.data.ts`).

  Builders are keyed by body and cached per body. Generate tests fail when
  the stored data drifts from a fresh fit, and mesh tests check that nothing
  cuts into the skin. No simulation runs in the browser.
- **Hands: solve the Grip and the grip point together per body.** The finger
  curls wrap a 14 mm shaft with every phalanx touching it. `HAND_POINTS` (grip,
  palm, fingertip) make hand defaults per body. Catalogue entries store
  offsets from those points. Switching body refits items and grips still at
  their defaults.
- **Free scene objects** (`scene.objects`, project v3). They have world
  transforms, and share an id space with attachments so an item keeps its
  identity when detached or re-attached. The same item actions (resize,
  duplicate, delete, visibility, reset) handle both kinds.

## Consequences

- New bodies need fits generated: one command, documented in ASSET_PIPELINE.
  Without them, the default body's data is used.
- Fits are made in the rest pose and follow their joint rigidly. Long hair
  and garlands can cut into the body in extreme poses. Draping at pose time
  would fix this but costs runtime simulation, which is a non-goal.
- Generated data adds about 60 KB of source (compressible) to the viewport
  chunk.
