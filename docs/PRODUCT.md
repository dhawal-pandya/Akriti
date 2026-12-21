# Akriti — Product

**Akriti** (आकृति, "form / figure") is a browser-based 3D posing and composition
studio for creating visual references of human and divine figures. The
canonical specification is [`Claude.md`](../Claude.md); this file summarises
the product as currently understood and built.

## Who it is for

Artists, illustrators, sculptors, students of iconography and dance, and
anyone who needs an accurate, adjustable 3D reference for a figure: including
multi-armed deity forms, hand gestures (mudras) and held attributes.

## What makes it different

- **Modular divinity, not fixed models.** A Shiva, Durga or Vishnu reference is
  assembled from reusable parts (base body, extra arms, hair, crowns,
  ornaments, held objects) on one rig, not shipped as a bespoke mesh.
- **Hands matter.** Full finger rig from day one; mudras are structured data
  with descriptions and sources.
- **Your work is yours.** Runs entirely in the browser; projects are stored
  locally and export to portable files. No account, no server.
- **Mobile is first-class.** Viewport-first layout and explicit gesture rules.

## Current state (Phase 0)

What a user can do today:
- Open the app and see a CC0, fully rigged human figure (masculine or feminine).
- Orbit, pan and zoom with mouse or touch; reset the camera.
- Toggle clay/textured material, skeleton overlay, grid, and light/dark theme.
- Open the rig inspector to see the skeleton mapping and apply a test pose.

Not yet: joint posing UI, presets, saving, multiple arms, mudras, accessories,
export. See [PHASES.md](PHASES.md).

## Non-goals

Backend services, accounts, cloud sync, social/sharing infrastructure, AI
generation, animation timelines, physics, multiplayer, clothing (initially).
