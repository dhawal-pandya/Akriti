# ADR 0008 — Attachments and the asset catalogue

- **Status:** Accepted (Phase 3)
- **Date:** 2026-12-21

## Context

Hair, crowns and held objects must:

- attach to a body part and follow it;
- keep their placement relative to that part;
- be moved, rotated, scaled, hidden, duplicated and deleted;
- survive save, load, export and import.

New assets must not need bespoke integration code (Claude.md §7). Extra arms
(ADR 0004) must be valid targets.

## Decision

**Data** (`src/types/figure.ts`):

```ts
interface Attachment {
  id: string;
  assetId: string;                        // catalogue id
  target: { jointId: string; limbId?: string };
  transform: { position: Vec3; rotation: Vec3; scale: number };
  visible: boolean;
}
```

The transform is expressed in the joint's **attachment frame**: the figure
axes carried by the joint's motion, with the origin at the joint.

- Metres, and XYZ Euler degrees.
- The frame is the same on both sides, so a right-hand default is the
  left-hand default reflected (x negated; y and z rotation negated). Mirroring
  the figure reflects items the same way.
- On an extra arm, the frame is additionally turned by the arm's mount, so one
  "held in the fist" default works on every hand.
- Items on lengthened arms keep their real size: the anchor cancels the arm's
  scale.

**Rendering** (`figureParts.ts`):

- Each item is an anchor `Object3D` under the target bone. The anchor's local
  rotation is the inverse of the joint's rest rotation in figure space, so the
  item follows the bone through every pose.
- The scene is rebuilt from store data. It never owns the truth.
- The gizmo edits the item in this same frame.

**Catalogue** (`src/data/assets/catalogue.ts`) is data. Each entry has:

- id, name and category;
- a `source`;
- compatible mount points (`head`, `hand`) with defaults authored for the left
  side;
- licence;
- a short description, with cultural attribution phrased as association, not
  canon.

**Geometry.** Phase 3 assets are procedural (`procedural:<builder>`): simple
three.js primitives, original to Akriti, with no external files or licence
obligations.

- Builders run once per asset. Instances clone them, sharing geometry and a
  small set of shared materials.
- A future `models/….glb` source plugs into the same `instantiateAsset` seam.
  The posing engine is unaffected.

**Behaviour.**

- Hair replaces hair: one hairstyle per head.
- Adding a held object curls the hand's fingers around it, unless the fingers
  are already posed (one undo step).
- New hand-held items go to the selected arm's hand, otherwise the first free
  hand.
- Removing an arm removes its items. Undo restores both.

**Missing assets.**

- An unknown `assetId` in a file is not an error. The item is kept and saved
  back unchanged, drawn as a placeholder box, with a notice.
- An unknown joint or arm reference *is* rejected at import with a precise
  message, because it cannot be placed.

## Consequences

- Adding an asset means adding a catalogue entry and a builder (later, a file).
  No engine change is needed. Tests check every entry has geometry, licence
  and defaults.
- Items attach to joints, not to surfaces. Garlands that drape over the body
  (Phase 5) will need a torso/neck mount with their own shape.
- Procedural shapes are deliberately simple reference props. A curated GLB
  library is Phase 5 scope.
