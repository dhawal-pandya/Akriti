# ADR 0009 — Hand shapes and mudras as side-less data

- **Status:** Accepted (Phase 4)
- **Date:** 2026-12-21

## Context

Mudras must apply to any compatible hand: left, right, or an extra arm's
hand. After applying one, the user must be able to edit it, mirror it to
another hand, and save their own hand configurations. Some mudras involve
both hands (Anjali, Dhyana). Many also have a customary arm position, for
example Abhaya raised with the palm out. Users may want that position, or
only the finger shape on an arm they have already posed.

Both bodies differ in finger length and arm proportions, so a contact such
as the thumb tip meeting the index tip needs per-body values.

## Decision

- **Side-less hand shapes.** A hand shape is `Record<base, JointRotation>`,
  keyed by `index1`, `thumb2`, and so on, with `hand` as the wrist. Joint
  values are anatomical and side-symmetric (ADR 0005), so a shape lands on a
  side by suffixing `.L` or `.R`. No mirroring maths is needed. Copying a
  hand to the opposite side mirrors the gesture.
- **Mudras are bundled data** (`src/data/mudras/mudras.ts`), holding:
  - a shape;
  - an optional side-less arm placement (shoulder, elbow, wrist);
  - for two-handed mudras, separate right-arm and right-shape values;
  - per-body overrides, merged by `mudraVariant()` as presets are;
  - descriptions, the "how it differs" text, and sources.
  Where traditions disagree, as on which of Chin and Jnana faces the palm
  up, the data says so instead of picking a side silently.
- **Applying a mudra writes ordinary pose data** (`handActions.ts`):
  - It replaces every finger joint of the hand, so the result is exactly the
    mudra rather than a blend with the previous shape.
  - With "place the arm" on, it also sets the arm joints.
  - A two-handed mudra applied to a natural hand sets both natural hands; on
    an extra arm it sets that hand alone.
  - Every operation is one store update and one undo step, with joint limits
    applied.
  - Projects store rotations, not mudra ids. Edits after applying are
    therefore never lost or overridden, and no project-format change was
    needed.
- **Custom hands** ("My hands") are side-less shapes in a new IndexedDB
  store, `hands` (database version 2). They are portable as an
  `akriti.hands` JSON file, validated with Zod, and may contain only wrist,
  finger and thumb joints.
- **Values are solved on the real meshes** with the pose lab and checked by
  `mudras.contacts.test.ts` on both bodies and both hands.

## Consequences

- Any hand, including those of future limb templates that use the canonical
  finger names, gets mudras, copy, reset and saved hands for free.
- Applied mudras are not recorded by name in projects. A "which mudra is
  this?" label would need an explicit field later.
- Arm placements assume a typical context. Chin, Jnana and Dhyana are made
  for a cross-legged seat, and the UI notes this.
