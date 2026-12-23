# ADR 0017: Gallery pieces are published, frozen files

**Status:** accepted (Roadmap 2, Phase 8)

## Context

The Gallery shows finished compositions to anyone with a link, like a
pandal: staged once, then kept as it is. Later pieces will carry simulated
cloth, many figures, creatures and sets, more than a phone can simulate or
the studio's three-figure limit allows. A shared link should show a picture
in chat apps, which read the page without running it. The site is static
(GitHub Pages) and the studio must not get heavier.

## Decision

1. **A piece is authored as a scene template** marked `gallery: <piece id>`,
   with its story, note and sources in `src/data/gallery/pieces.ts`. The
   template is what *Open in studio* opens (`?scene=<id>`), as a new project.
2. **Publishing freezes it.** `scripts/publish-gallery.mjs` opens the scene
   in the studio (headless), lets contacts, hair and flowing items settle,
   and saves:
   - `piece.glb`: the Phase 7 model export (every visible mesh baked in
     world space), welded, quantised and meshopt-compressed (about 4×
     smaller);
   - `cover.webp`, `card.webp`, `share.jpg`: the Phase 7 image export
     (1920 × 1080), resized;
   - `view.json`: camera, field of view and aspect, light preset and
     strength, background, floor.

   The files are committed under `public/gallery/<id>/` and re-made when the
   piece or what it uses changes.
3. **The gallery is a second page** (`gallery/index.html`, its own small
   entry). It shows images and text; the 3D viewer is a separate chunk
   loaded on *View in 3D*. The viewer uses drei's `useGLTF` (already in the
   studio's bundle, with meshopt decoding; Draco off, so nothing is fetched
   from elsewhere) and the studio's light presets. A narrower screen widens
   the angle to keep the sides of the staged view.
4. **Every piece has a real page.** A Vite plugin (`vite/galleryPages.ts`)
   copies the built gallery page to `gallery/<id>/index.html` with the
   piece's own title, description and preview image (`og:*`, absolute when
   `SITE_ORIGIN` is set). It also writes `404.html` (the gallery, saying what
   is missing), which GitHub Pages serves for unknown addresses. The dev
   server rewrites piece addresses to the gallery page; `vite preview` serves
   404s as Pages does.

## Consequences

- Phones never run simulation in the gallery: they load baked geometry.
- Pieces are not limited to three figures; size is bounded by the download
  budget (a piece under 8 MB on first view; the first three are 0.5–3.5 MB).
- The studio downloads nothing new: its three.js chunk is unchanged.
- A frozen piece does not follow later improvements until it is published
  again. *Open in studio* always builds from the current template, so the
  editable copy can differ slightly from the frozen piece.
- The committed GLBs grow the repository on each republish; acceptable at
  this size, revisit (e.g. Git LFS) if pieces get large.
