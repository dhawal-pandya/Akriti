import { describe, expect, it } from 'vitest';
import { galleryHref, galleryRoute, pieceFile, pieceIdFromPath, studioHref } from './route';

describe('gallery addresses', () => {
  it('read a piece id from its address, under any base', () => {
    for (const base of ['/', '/Akriti/']) {
      expect(pieceIdFromPath(`${base}gallery/nataraja/`, base)).toBe('nataraja');
      expect(pieceIdFromPath(`${base}gallery/nataraja`, base)).toBe('nataraja');
      expect(pieceIdFromPath(`${base}gallery/nataraja/index.html`, base)).toBe('nataraja');
      expect(pieceIdFromPath(`${base}gallery/nataraja/?x=1#y`, base)).toBe('nataraja');
      expect(pieceIdFromPath(`${base}gallery/`, base)).toBeNull();
      expect(pieceIdFromPath(`${base}gallery/index.html`, base)).toBeNull();
      expect(pieceIdFromPath(`${base}gallery/a/b/`, base)).toBeNull();
      expect(pieceIdFromPath(`${base}`, base)).toBeNull();
    }
    expect(pieceIdFromPath('/gallery/nataraja/', '/Akriti/')).toBeNull();
  });

  it('route to the index, a piece, or a missing piece', () => {
    expect(galleryRoute('/Akriti/gallery/', '/Akriti/')).toEqual({ kind: 'index' });
    expect(galleryRoute('/Akriti/gallery/durga-mahishasuramardini/', '/Akriti/')).toEqual({ kind: 'piece', id: 'durga-mahishasuramardini' });
    expect(galleryRoute('/Akriti/gallery/no-such-piece/', '/Akriti/')).toEqual({ kind: 'missing', id: 'no-such-piece' });
    expect(galleryRoute('/Akriti/gallery/index.html', '/Akriti/')).toEqual({ kind: 'index' });
    // As the site's 404 page: anything else is not found.
    expect(galleryRoute('/Akriti/elsewhere', '/Akriti/')).toEqual({ kind: 'not-found' });
  });

  it('link to pieces, their files and the studio', () => {
    expect(galleryHref('/Akriti/')).toBe('/Akriti/gallery/');
    expect(galleryHref('/Akriti/', 'nataraja')).toBe('/Akriti/gallery/nataraja/');
    expect(pieceFile('/Akriti/', 'nataraja', 'model')).toBe('/Akriti/gallery/nataraja/piece.glb');
    expect(studioHref('/Akriti/', 'single.nataraja')).toBe('/Akriti/?scene=single.nataraja');
    expect(studioHref('/Akriti/')).toBe('/Akriti/');
  });
});
