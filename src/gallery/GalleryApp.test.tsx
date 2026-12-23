import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { GALLERY_PIECES } from '../data/gallery/pieces';
import { GalleryApp } from './GalleryApp';

const at = (path: string) => window.history.pushState(null, '', path);

afterEach(() => at('/'));

describe('the gallery page', () => {
  it('lists every piece, each linking to its own page', () => {
    at('/gallery/');
    render(<GalleryApp />);
    const list = screen.getByTestId('gallery-pieces');
    for (const p of GALLERY_PIECES) {
      const card = within(list).getByTestId(`gallery-piece-${p.id}`);
      expect(card.getAttribute('href')).toBe(`/gallery/${p.id}/`);
      expect(card.textContent).toContain(p.title);
    }
  });

  it('shows a piece with its story, note and sources, and opens it in the studio', () => {
    const p = GALLERY_PIECES.find((x) => x.id === 'nataraja')!;
    at(`/gallery/${p.id}/`);
    render(<GalleryApp />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(p.title);
    expect(screen.getByTestId('piece-story').textContent).toContain('ananda tandava');
    expect(screen.getByTestId('piece-note').textContent).toContain(p.note);
    expect(screen.getByTestId('piece-sources').querySelectorAll('li')).toHaveLength(p.sources.length);
    expect(screen.getByTestId('open-in-studio').getAttribute('href')).toBe('/?scene=single.nataraja');
    // The 3D view waits until it is asked for.
    expect(screen.queryByTestId('piece-viewer')).toBeNull();
    expect(screen.getByTestId('view-3d').textContent).toBe('View in 3D');
    expect(document.title).toBe(`${p.title} · Akriti`);
  });

  it('says so when a piece does not exist', () => {
    at('/gallery/no-such-piece/');
    render(<GalleryApp />);
    expect(screen.getByTestId('gallery-missing').textContent).toContain('no-such-piece');
  });
});
