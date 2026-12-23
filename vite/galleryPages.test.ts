// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GALLERY_PIECES, type GalleryPiece } from '../src/data/gallery/pieces';
import { notFoundHtml, pieceHead, pieceHtml } from './galleryPages';

const template = readFileSync('gallery/index.html', 'utf8');
const piece = GALLERY_PIECES[0]!;

describe('gallery pages (Phase 8)', () => {
  it('give each piece its own title, description and preview image', () => {
    const html = pieceHtml(template, piece, { base: '/Akriti/', origin: 'https://example.github.io' });
    expect(html).toContain(`<title>${piece.title.replace(/&/g, '&amp;')} · Akriti</title>`);
    expect(html).toContain(`<meta property="og:image" content="https://example.github.io/Akriti/gallery/${piece.id}/share.jpg" />`);
    expect(html).toContain(`<meta property="og:url" content="https://example.github.io/Akriti/gallery/${piece.id}/" />`);
    expect(html).toContain('summary_large_image');
    // The gallery's own tags are replaced, the rest of the page kept.
    expect(html).not.toContain('<title>Gallery · Akriti</title>');
    expect(html).toContain('<div id="root"></div>');
    expect(html.match(/<title>/g)).toHaveLength(1);
  });

  it('escape text that would break the markup', () => {
    const tricky: GalleryPiece = { ...piece, title: 'A "quoted" <title> & more', summary: 'x < y & "z"' };
    const head = pieceHead(tricky, { base: '/' });
    expect(head).toContain('A &quot;quoted&quot; &lt;title&gt; &amp; more');
    expect(head).toContain('content="x &lt; y &amp; &quot;z&quot;"');
    // Without an origin, addresses are relative to the site.
    expect(head).toContain(`content="/gallery/${piece.id}/share.jpg"`);
  });

  it('make a 404 page that search engines skip', () => {
    const html = notFoundHtml(template);
    expect(html).toContain('<title>Not found · Akriti</title>');
    expect(html).toContain('noindex');
    expect(html).not.toContain('og:title');
  });

  it('refuse a page without the markers', () => {
    expect(() => pieceHtml('<html><head></head></html>', piece, { base: '/' })).toThrow(/markers/);
  });
});
