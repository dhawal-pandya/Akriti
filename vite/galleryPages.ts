import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { GALLERY_PIECES, PIECE_FILES, type GalleryPiece } from '../src/data/gallery/pieces';
import { pieceIdFromPath } from '../src/gallery/route';

/**
 * Gallery pages (Roadmap 2, Phase 8). Every piece gets a real page at
 * `<base>gallery/<id>/index.html`, a copy of the gallery's page with the
 * piece's own title, description and preview image, so a shared link shows
 * the piece (chat apps and search engines read the page without running it).
 *
 * - Build: after the bundle is written, one page per piece.
 * - Dev server: `gallery/<id>/` is served the gallery page (the app reads
 *   the piece from the address).
 *
 * `SITE_ORIGIN` (e.g. `https://dhawal-pandya.github.io`) makes the preview
 * image and page addresses absolute, as link previews need.
 */

const START = '<!-- meta:start -->';
const END = '<!-- meta:end -->';

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface PageOptions {
  /** The site's base path, e.g. `/Akriti/` (starts and ends with "/"). */
  base: string;
  /** e.g. `https://dhawal-pandya.github.io`; empty for relative addresses. */
  origin?: string;
}

/** The head tags of a piece's page. */
export function pieceHead(piece: GalleryPiece, { base, origin = '' }: PageOptions): string {
  const url = `${origin}${base}gallery/${piece.id}/`;
  const image = `${url}${PIECE_FILES.share}`;
  const title = `${piece.title} · Akriti`;
  return [
    `<title>${escapeAttr(title)}</title>`,
    `<meta name="description" content="${escapeAttr(piece.summary)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Akriti" />`,
    `<meta property="og:title" content="${escapeAttr(title)}" />`,
    `<meta property="og:description" content="${escapeAttr(piece.summary)}" />`,
    `<meta property="og:url" content="${escapeAttr(url)}" />`,
    `<meta property="og:image" content="${escapeAttr(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join('\n    ');
}

/** The site's 404 page: the gallery page, which says what is missing; not indexed. */
export function notFoundHtml(galleryHtml: string): string {
  return replaceHead(galleryHtml, ['<title>Not found · Akriti</title>', '<meta name="robots" content="noindex" />'].join('\n    '));
}

function replaceHead(galleryHtml: string, head: string): string {
  const a = galleryHtml.indexOf(START);
  const b = galleryHtml.indexOf(END);
  if (a < 0 || b < a) throw new Error('gallery/index.html has no meta markers');
  return galleryHtml.slice(0, a + START.length) + '\n    ' + head + '\n    ' + galleryHtml.slice(b);
}

/** The gallery page with its head tags replaced by a piece's. */
export function pieceHtml(galleryHtml: string, piece: GalleryPiece, options: PageOptions): string {
  return replaceHead(galleryHtml, pieceHead(piece, options));
}

export function galleryPages(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'akriti-gallery-pages',
    configResolved(c) {
      config = c;
    },
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const id = req.url ? pieceIdFromPath(req.url, config.base) : null;
        // Published files (cover, model…) are served as they are; the piece's address gets the gallery page.
        if (id && req.url && !/\.[a-z0-9]+$/i.test(req.url.split(/[?#]/)[0]!)) req.url = `${config.base}gallery/index.html`;
        next();
      });
    },
    // `vite preview` stands in for GitHub Pages: an unknown address gets 404.html with a 404 status.
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split(/[?#]/)[0]!;
        const page = join(config.root, config.build.outDir, '404.html');
        const known = existsSync(join(config.root, config.build.outDir, path.slice(config.base.length), /\.[a-z0-9]+$/i.test(path) ? '' : 'index.html'));
        if (!path.startsWith(config.base) || known || !existsSync(page)) return next();
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(readFileSync(page));
      });
    },
    writeBundle() {
      const outDir = join(config.root, config.build.outDir);
      const indexPath = join(outDir, 'gallery', 'index.html');
      if (!existsSync(indexPath)) return;
      const html = readFileSync(indexPath, 'utf8');
      const origin = (process.env.SITE_ORIGIN ?? '').replace(/\/$/, '');
      writeFileSync(join(outDir, '404.html'), notFoundHtml(html));
      for (const piece of GALLERY_PIECES) {
        const dir = join(outDir, 'gallery', piece.id);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'index.html'), pieceHtml(html, piece, { base: config.base, origin }));
      }
    },
  };
}
