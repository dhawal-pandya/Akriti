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

## Attachable assets (Phases 3 and 5)

The catalogue (`src/data/assets/catalogue.ts`) holds 55 items:

- **Hair:** short, crew cut, side part, swept back, tousled, curly, shoulder
  length, long, ponytail, braid, two braids, bun, top knot, shikha, dreads,
  jata, wild loose hair (Kali).
- **Headwear:** mukut, karanda mukuta, headband, crescent moon, peacock
  feather, buffalo horns.
- **Garlands & ornaments (chest):** necklace, rudraksha mala, flower garland,
  mund mala, serpent.
- **Weapons:** trishul, chakra, bow, arrow, sword, shield, gada, parashu,
  vajra, ankusha, pasha, spear, talwar, katar, staff, drawn bow.
- **Held objects:** damaru, lotus, kapala, shankha, pustaka, kalasha, japa
  mala, garland held in two hands, laddu, agni (flame on the palm), prabha
  (ring of fire).

They are **procedural**: built at runtime from three.js primitives, original
to Akriti, with no files to ship and no licence obligations. Builders live in
`src/engine/attachments/`:

| File | Contents |
|------|----------|
| `assetKit.ts` | shared materials and helpers |
| `proceduralAssets.ts` | the registry; plain items |
| `weaponBuilders.ts` | weapons and held objects |
| `ornamentBuilders.ts` | garlands, feather |
| `hairBuilders.ts` | hair |
| `headwearBuilders.ts` | crowns and bands |

A prototype is built the first time an item is used, per body for fitted
items, and cloned for each instance
([ADR 0008](decisions/0008-attachments-and-asset-catalogue.md),
[ADR 0010](decisions/0010-fitted-items-and-scene-objects.md)).

**Soft items (Phase 5.8).** Hair styles, garlands, the serpent, pasha,
damaru, japa mala and the held garland also have an entry in
`src/engine/drape/softParts.ts`: their chains (rest shape in the item frame,
pins, stiffness, clearance) and how to redraw them from a drape. Hair styles
are data in `src/data/assets/hairStyles.ts`: render kind, length, guide
rows, stiffness, strand density and width, default settings. To add a soft
item, add its catalogue entry and a soft definition; its static builder is
the Solid fallback ([ADR 0013](decisions/0013-hair-and-flowing-items.md)).

**Frames.** Held items: origin where the fist closes, +Y along the shaft.
Flat parts (blades, the bow) lie in the item's XY plane.

### Fitted items: regenerating the fits

Garlands, hair, crowns, bands and held items are shaped to each body from
data measured on that body's mesh. The fitters live in `src/engine/fitting/`
and run on plain arrays read off the mesh (`extractFitInput`), so the same
code runs in the pose lab (Node) and in the browser (a Web Worker):

- **Garlands** are draped as bead chains under gravity (`garlandDrape.ts`).
- **The skull** is measured as a radius grid (`skullMeasure.ts`).
- **Long hair** is draped as strands (`hairDrape.ts`).
- **Hand points** (`handPoints.ts`): the palm centre and index fingertip are
  measured; the grip is the axis of the 14 mm shaft the body's closed Grip
  shape touches without entering.

The stored fits (`*.data.ts`, `HAND_POINTS`) are a cache for the stock
bodies. A body without stored fits (a sculpted body, Phase 5.5) is fitted in
the browser in about 1.5 s, off the main thread, and its items are rebuilt
when the fits arrive.

After changing a body model or a fitter, regenerate and re-check:

```sh
AKRITI_WRITE_FITS=1 npx vitest run src/data/assets/fits.generate.test.ts
npx vitest run src/data/assets src/engine/fitting
```

Without `AKRITI_WRITE_FITS`, the generate test fails when the stored data no
longer matches a fresh fit. `HAND_POINTS` is checked against the fitter by
`engine/fitting/fitBody.test.ts`. The Grip shape itself was solved per body
(see `itemFits.test.ts`); a sculpted body uses its base body's shape.

### Sculpted bodies (Phase 5.5)

A sculpted body needs no asset: sizes, lengths and morph targets are applied
in code to the stock mesh (ADR 0012). Its fits are measured in the browser
for each new shape, keyed `<body>~<shape>`. Fit data is stored in the units
of the bone it hangs from, so a resized head or hand uses the same data.

Body-type thumbnails (`public/thumbs/bodies/<masculine|feminine>-<type>.webp`,
72×108) are rendered from the app. Re-render them after changing a body type
or a base body:

```sh
npx vite --port 5173 &   # dev server
npm run thumbs:bodies
npm run audit:bodies     # every preset on every body type → audit-bodies/
```

### Adding an asset

1. Add a builder (or, later, a GLB source).
2. Add a catalogue entry with a default transform per mount point. Author it
   for the left side; the right side is mirrored automatically. For hand
   items, give it as an offset from the grip point (or `handPoint`), and set
   `hold` if it is not gripped.
3. Run `npm run audit:items` with the dev server running. It renders the item
   on every body from four views into `audit-items/` (git-ignored). Look at it.

Unit tests fail if an entry has no geometry on some body, or no licence or
defaults. No engine code changes.

Extra arms need no asset at all: they are cut from the body mesh at runtime
(ADR 0004).

## Gallery pieces (Roadmap 2, Phase 8)

Published, frozen files per piece, in `public/gallery/<id>/`, made by
`node scripts/publish-gallery.mjs [baseUrl] [id,…]` while the dev server
runs:

| File | What |
|---|---|
| `piece.glb` | the staged scene baked as shown (Phase 7 export), welded, quantised, meshopt-compressed (EXT_meshopt_compression) |
| `cover.webp` | 1600 × 900, the piece page's image |
| `card.webp` | 800 × 450, the gallery card |
| `share.jpg` | 1200 × 630, the link-preview image |
| `view.json` | camera, field of view, aspect, light preset and strength, background, floor |

Re-publish a piece when its scene, a pose, an item or a body it uses
changes.

The budget is under 8 MB a model (the test allows 10). A crowded piece that
would be over it gets a `lod` in its entry in `src/data/gallery/pieces.ts`
(Phase 15.9): its hair, fur and leaves keep every n-th whole strand, tuft or
leaf (a ribbon cut short or simplified is ruined; one left out whole is
not missed from the piece's camera), more left out of a very dense mesh and
of figures far from the camera; its solid meshes and the crowd's light
copies are simplified a little further. *The sortie at Lanka's gates* is
129.5 MB baked, 15.2 MB published as the others are, and 7.96 MB with its
`lod`. Set one to the least that brings the piece under budget, and compare
the piece in the gallery's 3D view with and without it. The compression tools (`@gltf-transform/*`, `meshoptimizer`, MIT)
are development dependencies only; the viewer decodes with the meshopt
decoder that drei already ships.

## Heads, tails and masks generated in code (Roadmap 2, Phase 13.5)

No model is downloaded for the vanaras. The ape's head (`vanara-head`) is
built in the browser on first use, for each body it is worn on, from that
body's skull, face and neck fits. It takes about 1.7 s on a laptop, and
every vanara on the same build shares one head. What it needs is stored as
vertex attributes: the bare face and ears (the face colour), the lips and
lids, shading in its creases, and the neck share for skinning. The tails and the monkey mask are procedural like
every other item. The mask is traced on the ape head's shape (about 0.9 s a
body, built once and kept), so it has the same muzzle, brow and lips. The
wounds of the nose and ears cut off are a mark, drawn on each body's face fit. A new head form would be another item with slot
`head-form`; it needs no change to the figure code.

## Sets, trees, water, halls and ramparts (Roadmap 2, Phases 15–15.9)

Nothing in a set is a file: the ground, the painted backdrops (armies
included), the trees, boulders, water, lotuses and reeds, and a court's or
hall's pillars, walls and ceiling, and a rampart's walls, bastions, gate
tower and bridge (Phase 15.9) are all built in code from the data in
`src/data/sets/` (sets, hours, grounds, tree species, water looks) and a
seed. To add a set, add a `SetDef` to `sets.ts` with a note of its sources;
to add a tree, a `TreeSpecies` to `trees.ts` (its height, girth, bole, crown,
bark, leaves and blossom, with its source). The tests check that every set
has a note, that its panels stand on dry land and that its forest stays off
the clearing. Set scenes' thumbnails are rendered by
`scripts/render-scene-thumbs.mjs`, one scene id at a time.

A crowd's copies (Phase 15.9) are not files either: each is baked in the
browser from a figure of the composition, and kept only while it is drawn.

## Built props (Roadmap 2, Phase 15.7)

Props are procedural like every other item: each is a builder in
`src/engine/attachments/propBuilders.ts`, its measurements in
`src/data/assets/props.ts`, and a catalogue entry of category `prop` (no
mounts). To make a new prop something a figure stands on, give its entry a
`surface` (the top's height and where on it the figure stands); nothing else
in the posing engine changes. A lamp's light is data on its build
(`userData.akritiLights`), added to each instance. The references for each prop
are in `docs/references/props.md`.

## Not yet included

- File-based (GLB) items. Every item is procedural and built on first use, so
  there is nothing to lazy-load yet.
- Quaternius hair assets (in the same pack, rigged to the head bone) are CC0.
  They remain a candidate if the procedural hair proves too plain.
