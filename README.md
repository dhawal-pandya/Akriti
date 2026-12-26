# Akriti · आकृति

A browser-based 3D posing and composition studio for human figures and Hindu
deity representations. It runs entirely in the browser: no backend, no account,
and your work stays on your device.

**Try it:** https://dhawal-pandya.github.io/Akriti/

## What you can do

- **Pose a figure.** Tap a body part and turn it with the ring, or use the
  sliders. Joint limits are sensible, and limbs are kept out of the body.
  Undo/redo, mirror, copy and paste a limb, and reset a joint, limb or pose.
- **Shape the body.** Masculine and feminine bodies in several builds, with
  sliders for proportions and muscle (head, shoulders, chest, arms, hips,
  thighs and more). Skin tones run from ebony to pale, iconographic colours
  (Shyama, Nila, Kala, Bhasma, Gaura), or any colour. Faces take an
  expression: serene, smiling or fierce, at any strength.
- **Build divine forms.** Add arms (four, six, eight or more), each with its
  own attachment point, pose, hand shape and held item.
- **Shape the hands.** Individual finger joints and 41 mudras and hastas
  (Abhaya, Varada, Chin, Dhyana, Pataka, Mayura and more), each with a
  description and source. Apply one to any hand, edit it, mirror it or save
  your own.
- **Dress and equip.** 55 items: 17 hairstyles (with hair that falls with the
  pose and lifts in a leap), crowns, crescent moon, horns, malas and garlands,
  and weapons and props such as trishul, damaru, bow, sword, chakra, lotus,
  kapala, gada, shankha and the ring of fire. Choose which hand holds an item;
  move, rotate, scale, detach or duplicate it.
- **Start from a pose or a scene.** 66 pose presets (basic, everyday,
  athletic, yoga, dance, martial, action, together, iconography) and 23
  ready-made scenes: duels, battles, and gentle moments such as ashirwad,
  pranam and an embrace. Everything stays editable.
- **Visit the Gallery.** Finished pieces, so far Rama and Ravana, Durga
  Mahishasuramardini and Nataraja, each at its own shareable link with the story it comes from
  and its sources. Walk around them in 3D, or open an editable copy in the
  studio.
- **Compose a scene.** Up to three figures (one on a phone), each posed and
  placed on its own, with contacts between them (a blade on a shield, a hand
  on a head). Lighting presets, background, floor and grid, measurement and
  angle guides. Turn the whole composition to bronze or temple stone; gold
  and stones reflect the lights.
- **Camera.** Orbit, pan, zoom, front/back/side/top views, perspective or
  orthographic. A separate Camera mode and Edit mode, so touch gestures never
  fight.
- **Keep and share your work.** Projects autosave in the browser (IndexedDB)
  and can be named, duplicated and deleted. Export a project or a pose as
  JSON, a PNG up to 4K (optionally transparent), or a GLB model for Blender
  and other 3D tools. Imported files are checked and repaired where possible.

It works on phones and tablets as well as desktops, in portrait and
landscape.

## Quick start

```bash
npm install
npm run dev            # http://localhost:5173/
npm test               # unit and component tests
npx playwright install chromium   # once
npm run test:e2e       # end-to-end tests (desktop and phone)
npm run build          # static production build → dist/
```

The build is a static site; it is deployed to GitHub Pages under the
`/Akriti/` subpath ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).

## Documentation

- [Product](docs/PRODUCT.md) · [Architecture](docs/ARCHITECTURE.md) · [Data model](docs/DATA_MODEL.md)
- [Asset pipeline](docs/ASSET_PIPELINE.md) · [Mobile UX](docs/MOBILE_UX.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md)
- [Roadmap and status](docs/PHASES.md) · [Phase reports](docs/phase-reports/) · [Decisions (ADRs)](docs/decisions/)
- Full specification: [Claude.md](Claude.md)

## Credits

Base human models: **Universal Base Characters** by
[Quaternius](https://quaternius.com/packs/universalbasecharacters.html), CC0 1.0.
Hair, headwear, ornaments, weapons and props are built in this repository.
