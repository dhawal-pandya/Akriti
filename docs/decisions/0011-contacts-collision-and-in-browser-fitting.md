# ADR 0011: Declared contacts, body collision and in-browser fitting

- **Status:** Accepted (Phase 5.3)
- **Date:** 2026-12-22

## Context

Every preset, mudra and item was solved by hand for each of the two stock
bodies. Namaste needed different elbow angles on each body, and the trishul
needed a grip point measured per hand. Phase 5.5 will let users reshape the
body with sliders, so hand-solving per body cannot continue.

Users also asked for two things:

- body parts should not pass into the body, in the same way that joint limits
  stop impossible angles;
- the camera should not end up inside the model.

## Decision

- **Contacts are data.** Presets and mudras declare what must touch:
  - palms together;
  - a palm on a part;
  - a sole on a part;
  - two fingertips;
  - a foot flat on the floor;
  - a knee on the floor.
  A solver on the real skinned mesh (`engine/posing/contacts.ts`) adjusts
  only the joints near each contact:
  - Nelder–Mead, deterministic;
  - at most ±25° from the authored values;
  - within the joint limits;
  - with a small pull towards the authored values;
  - stopping when converged.
  It runs when a preset or mudra is applied and when the body is switched.
  The per-body hand-solved values remain as starting points: on their own
  body the contacts already hold, so nothing changes. Projects store the
  solved angles, so they reopen identically without solving.
- **Collision uses capsules fitted to the mesh**, not the mesh itself:
  - tapered capsules for the torso lobes, head and limb segments, fitted to
    the firm core of the skin when the body loads;
  - extra arms get capsules too.
  An edit may not push any pair deeper than it was, or deeper than 3 cm for
  resting contact. That is the overlap of the capsules' cores: resting flesh
  overlaps by 2–4 cm, while a part passing through another overlaps by
  12–15 cm. `setJoint` bisects to the furthest allowed rotation, and moving
  out is always allowed. Pairs that legitimately meet are exempt:
  - neighbouring parts;
  - torso with torso;
  - the thigh with the belly in deep hip bends;
  - an extra arm's shoulder with the torso.
  The same switch as the joint limits turns collision off. The camera is
  kept 15 cm outside the capsules.
- **Fitting runs in the browser.** The Phase 5 fitters (garland drape, skull
  grid, hair fall) and a new hand-point measurement now live in
  `engine/fitting/` and work on plain arrays read off the mesh. The same code
  generates the stored fits in Node and runs in a Web Worker in the browser.
  The stored fits are a cache for the stock bodies. A body without them is
  fitted in the browser, and its items are rebuilt when the fits arrive.

## Consequences

- New body shapes (Phase 5.5) need no hand-tuning: contacts re-solve and
  items re-fit.
- Collision is approximate. Capsules cannot represent fingers or the exact
  breast and buttock shapes, and preset application, mirror and paste are not
  collision-checked: presets are verified by test, and mirror keeps a valid
  pose valid. The hands and fingers are left to the contact solver.
- Fitting a body takes about 1.5 s in the worker on a desktop (garlands 1.3 s,
  about 30 ms per drape), and the UI never waits for it.
- Contact solves take at most 30 ms on a desktop and at most 92 ms under a
  4× CPU throttle.
