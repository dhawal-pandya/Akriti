import { GALLERY_PIECE_MAP, PIECE_FILES } from '../data/gallery/pieces';

/**
 * Addresses in the gallery (Roadmap 2, Phase 8), under the site's base path:
 *
 * - `<base>gallery/`: every piece;
 * - `<base>gallery/<id>/`: one piece (a real page at build time, with its own
 *   preview tags; the dev server rewrites it to the gallery page).
 */

export type GalleryRoute = { kind: 'index' } | { kind: 'piece'; id: string } | { kind: 'missing'; id: string } | { kind: 'not-found' };

/** `gallery/<id>/` (with or without the trailing slash or index.html) under the base: the piece id, else null. */
export function pieceIdFromPath(path: string, base: string): string | null {
  const clean = path.split(/[?#]/)[0]!;
  if (!clean.startsWith(`${base}gallery/`)) return null;
  const rest = clean.slice(`${base}gallery/`.length).replace(/index\.html$/, '').replace(/\/$/, '');
  return /^[a-z0-9-]+$/.test(rest) ? rest : null;
}

/**
 * What a path shows. The gallery page also serves as the site's 404 page
 * (`404.html`, which GitHub Pages returns for any unknown address), so an
 * address outside the gallery is "not found".
 */
export function galleryRoute(pathname: string, base: string): GalleryRoute {
  const clean = pathname.split(/[?#]/)[0]!;
  if ([`${base}gallery`, `${base}gallery/`, `${base}gallery/index.html`].includes(clean)) return { kind: 'index' };
  const id = pieceIdFromPath(clean, base);
  if (!id) return { kind: 'not-found' };
  return GALLERY_PIECE_MAP.has(id) ? { kind: 'piece', id } : { kind: 'missing', id };
}

/** The gallery, or one piece's page. */
export const galleryHref = (base: string, id?: string) => (id ? `${base}gallery/${id}/` : `${base}gallery/`);

/** A published file of a piece. */
export const pieceFile = (base: string, id: string, file: keyof typeof PIECE_FILES) => `${base}gallery/${id}/${PIECE_FILES[file]}`;

/** The studio, opening an editable copy of a scene as a new project. */
export const studioHref = (base: string, sceneId?: string) => (sceneId ? `${base}?scene=${encodeURIComponent(sceneId)}` : base);
