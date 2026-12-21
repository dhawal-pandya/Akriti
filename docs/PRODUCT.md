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

## Current state (Phase 2)

What a user can do today:
- Pose a CC0, fully rigged human figure (masculine or feminine). Tap a body
  part and use the rotation handles or anatomical sliders. Move the hips to
  kneel, sit or crouch, and use "drop to floor".
- Start from 27 pose presets (basic, everyday, athletic, yoga, dance,
  martial arts). Every preset stays fully editable.
- Undo/redo; reset or mirror the whole pose; copy a limb to the other side.
- Named projects with autosave, recovered after a refresh. Duplicate, delete
  and switch between projects.
- Export or import whole projects and poses as JSON files that work in any browser.
- Named camera views, Camera/Edit modes, light/dark theme, mobile layout.

Not yet: multiple arms, mudras and finger posing, accessories, multiple
figures, PNG/GLB export. See [PHASES.md](PHASES.md).

## Non-goals

Backend services, accounts, cloud sync, social/sharing infrastructure, AI
generation, animation timelines, physics, multiplayer, clothing (initially).
