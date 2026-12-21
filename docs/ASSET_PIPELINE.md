# Akriti — Asset Pipeline

## Bundled assets

| File | Source | Licence | Author | Original format | Rig |
|---|---|---|---|---|---|
| `public/models/ubc-male.glb` | Universal Base Characters (Standard) — `Superhero_Male_FullBody.gltf` | CC0 1.0 | Quaternius | glTF 2.0 (.gltf + .bin + PNG) | UE mannequin naming, 65 joints |
| `public/models/ubc-female.glb` | Universal Base Characters (Standard) — `Superhero_Female_FullBody.gltf` | CC0 1.0 | Quaternius | glTF 2.0 | Same rig |

Source page: https://quaternius.com/packs/universalbasecharacters.html
(download via https://quaternius.itch.io/universal-base-characters, free tier).
Attribution is not required by CC0; we credit the author in-app regardless.
Known limitations: see [ADR 0001](decisions/0001-base-human-model.md).

## Regenerating the GLBs

1. Download *Universal Base Characters[Standard].zip* from the itch.io page above.
2. Copy the contents of `Base Characters/Godot - UE/` (both `.gltf`, both `.bin`,
   all `.png`) and `License_Standard.txt` into `asset-sources/quaternius-ubc/`.
   (`asset-sources/` is git-ignored: the raw pack is ~129 MB.)
3. Run `npm run assets:prepare`.

The script (`scripts/prepare-assets.mjs`):
- repairs two image references the male file makes to non-existent
  `*_png.png` files (falls back to the matching `.png`);
- strips unused `TEXCOORD_1..3` and `COLOR_0/1` (vertex colours would make
  three.js tint the material);
- resizes textures to ≤1024px and re-encodes as WebP (`EXT_texture_webp`);
- dedupes, prunes and writes a single binary GLB.

Result: ~20 MB of source → ~0.8 MB per model.

## Adding a body model

1. Confirm the licence permits redistribution in a public web app; record it.
2. Inspect the rig (joint names, hierarchy, rest pose, units, up-axis).
3. Add or reuse a `RigMapping` in `src/engine/rigging/rigMappings.ts`.
4. Add a `BodyModelDef` in `src/data/models/bodyModels.ts`.
5. `npm test` — `bundledModels.test.ts` verifies the file exists, is < 2 MiB,
   maps all required joints with the correct hierarchy and has the declared
   material names.

## Attachable assets (Phase 3)

The starter catalogue (`src/data/assets/catalogue.ts`) holds 11 items:

- Hair: short, long, jata.
- Headwear: mukut, headband, crescent moon.
- Held objects: trishul, damaru, lotus, chakra, kapala.

They are **procedural**: built at runtime from three.js primitives in
`src/engine/attachments/proceduralAssets.ts`, original to Akriti, with no
files to ship and no licence obligations. Each entry records its source,
mounts, defaults, licence and description
([ADR 0008](decisions/0008-attachments-and-asset-catalogue.md)).

**Adding an asset:**

1. Add a builder (or, later, a GLB source).
2. Add a catalogue entry with a default transform per mount point. Author it
   for the left side; the right side is mirrored automatically.

Unit tests fail if an entry has no geometry, licence or defaults. No engine
code changes.

Extra arms need no asset at all: they are cut from the body mesh at runtime
(ADR 0004).

## Not yet included

Quaternius hair assets (in the same pack, rigged to the head bone) are CC0.
They are a candidate for the Phase 5 asset library, replacing or adding to the
procedural hair.
