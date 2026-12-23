import { lazy, Suspense, useEffect, useState } from 'react';
import { GALLERY_PIECES, GALLERY_PIECE_MAP, type GalleryPiece } from '../data/gallery/pieces';
import { Icon } from '../components/common/Icon';
import { galleryHref, galleryRoute, pieceFile, studioHref } from './route';

/**
 * The Gallery (Roadmap 2, Phase 8): finished pieces, staged once and kept as
 * they are, like a pandal. A page of its own, apart from the studio: it shows
 * images and text, and loads the 3D viewer only when asked.
 */

const BASE = import.meta.env.BASE_URL;
const PieceViewer = lazy(() => import('./PieceViewer'));

export function GalleryApp() {
  const route = galleryRoute(window.location.pathname, BASE);
  return (
    <div className="min-h-full bg-surface text-fg">
      <Header />
      <main className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        {route.kind === 'index' && <GalleryIndex />}
        {route.kind === 'piece' && <PiecePage piece={GALLERY_PIECE_MAP.get(route.id)!} />}
        {route.kind === 'missing' && <Missing id={route.id} />}
        {route.kind === 'not-found' && <NotFound />}
      </main>
    </div>
  );
}

function useTheme(): [boolean, () => void] {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    try {
      localStorage.setItem('akriti.theme', next ? 'dark' : 'light');
    } catch {
      /* the choice holds for this visit */
    }
    setDark(next);
  };
  return [dark, toggle];
}

function Header() {
  const [dark, toggle] = useTheme();
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface/95 pt-[env(safe-area-inset-top)] backdrop-blur" data-testid="gallery-header">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:px-6">
        <a href={galleryHref(BASE)} className="flex items-baseline gap-2">
          <span className="font-display text-lg font-semibold tracking-wide">Akriti</span>
          <span className="text-sm text-fg-muted">Gallery</span>
        </a>
        <nav className="ml-auto flex items-center gap-1">
          <a
            href={studioHref(BASE)}
            className="inline-flex h-11 items-center rounded-md px-3 text-sm text-fg-muted hover:bg-surface-hover hover:text-fg"
            data-testid="gallery-studio-link"
          >
            Studio
          </a>
          <button
            type="button"
            onClick={toggle}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-md text-fg-muted hover:bg-surface-hover hover:text-fg"
          >
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
        </nav>
      </div>
    </header>
  );
}

/** A piece's image; a quiet placeholder until it is published. */
function PieceImage({ piece, file, className }: { piece: GalleryPiece; file: 'cover' | 'card'; className: string }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <div className={`flex items-center justify-center bg-surface-raised text-sm text-fg-subtle ${className}`} data-testid="piece-image-missing">
        Not published yet
      </div>
    );
  return <img src={pieceFile(BASE, piece.id, file)} alt={`${piece.title}: ${piece.summary}`} onError={() => setFailed(true)} className={`bg-surface-raised object-cover ${className}`} />;
}

function GalleryIndex() {
  useEffect(() => {
    document.title = 'Gallery · Akriti';
  }, []);
  return (
    <>
      <section className="py-8 sm:py-12">
        <h1 className="font-display text-3xl font-semibold tracking-wide sm:text-4xl">Gallery</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-fg-muted sm:text-base">
          Finished pieces, staged once and kept as they are, like a pandal. Walk around each one in 3D, read the story it comes from and its sources, or open an editable copy in the studio.
        </p>
      </section>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" data-testid="gallery-pieces">
        {GALLERY_PIECES.map((p) => (
          <li key={p.id}>
            <a href={galleryHref(BASE, p.id)} className="group block rounded-lg border border-line bg-surface-raised p-2 hover:border-accent focus-visible:outline-2 focus-visible:outline-accent" data-testid={`gallery-piece-${p.id}`}>
              <PieceImage piece={p} file="card" className="aspect-video w-full rounded-md" />
              <div className="px-1.5 pb-1.5 pt-3">
                <h2 className="text-base font-semibold leading-snug group-hover:text-accent">{p.title}</h2>
                <p className="mt-0.5 text-xs uppercase tracking-wide text-fg-subtle">{p.tradition}</p>
                <p className="mt-2 text-sm leading-relaxed text-fg-muted">{p.summary}</p>
              </div>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

function PiecePage({ piece }: { piece: GalleryPiece }) {
  const [inThreeD, setInThreeD] = useState(false);
  useEffect(() => {
    document.title = `${piece.title} · Akriti`;
  }, [piece]);
  const others = GALLERY_PIECES.filter((p) => p.id !== piece.id);
  return (
    <article className="py-6" data-testid="gallery-piece" data-piece={piece.id}>
      <a href={galleryHref(BASE)} className="inline-flex h-9 items-center text-sm text-fg-muted hover:text-fg" data-testid="back-to-gallery">
        ← Gallery
      </a>
      <div className="mt-2 overflow-hidden rounded-lg border border-line bg-viewport">
        {inThreeD ? (
          <div className="aspect-[4/5] w-full sm:aspect-video">
            <Suspense fallback={<p className="flex h-full items-center justify-center text-sm text-fg-subtle">Loading the 3D view…</p>}>
              <PieceViewer id={piece.id} />
            </Suspense>
          </div>
        ) : (
          <PieceImage piece={piece} file="cover" className="aspect-video w-full" />
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setInThreeD((v) => !v)}
          className="inline-flex h-11 items-center rounded-md border border-accent bg-accent px-4 text-sm font-medium text-accent-fg hover:opacity-90"
          data-testid="view-3d"
          aria-pressed={inThreeD}
        >
          {inThreeD ? 'Show the image' : 'View in 3D'}
        </button>
        <a
          href={studioHref(BASE, piece.scene)}
          className="inline-flex h-11 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-surface-hover"
          data-testid="open-in-studio"
        >
          Open in studio
        </a>
        <ShareButton piece={piece} />
      </div>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-wide">{piece.title}</h1>
          <p className="mt-1 text-xs uppercase tracking-wide text-fg-subtle">{piece.tradition}</p>
          <div className="mt-5 space-y-4 text-[15px] leading-relaxed text-fg-muted" data-testid="piece-story">
            {piece.story.map((para) => (
              <p key={para}>{para}</p>
            ))}
          </div>
        </div>
        <aside className="space-y-5 text-sm">
          <section className="rounded-lg border border-line p-4" data-testid="piece-note">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">Inspired by</h2>
            <p className="mt-2 leading-relaxed text-fg-muted">{piece.note}</p>
          </section>
          <section data-testid="piece-sources">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">Sources</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 leading-relaxed text-fg-muted">
              {piece.sources.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {others.length > 0 && (
        <nav className="mt-12 border-t border-line pt-6" aria-label="More pieces">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">More from the gallery</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.map((p) => (
              <li key={p.id}>
                <a href={galleryHref(BASE, p.id)} className="inline-flex h-9 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-hover">
                  {p.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </article>
  );
}

/** The system's share sheet where there is one; otherwise the link is copied, or shown to copy. */
function ShareButton({ piece }: { piece: GalleryPiece }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const url = new URL(galleryHref(BASE, piece.id), window.location.origin).href;
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: piece.title, text: piece.summary, url });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      setState('manual');
    }
  };
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => void share()} className="inline-flex h-11 items-center rounded-md border border-line px-4 text-sm font-medium hover:bg-surface-hover" data-testid="share-piece">
        Share
      </button>
      {state === 'copied' && (
        <span role="status" className="text-xs text-fg-subtle" data-testid="share-copied">
          Link copied
        </span>
      )}
      {state === 'manual' && (
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link to this piece" className="h-9 w-64 rounded-md border border-line bg-surface-raised px-2 text-xs" data-testid="share-url" />
      )}
    </div>
  );
}

function NotFound() {
  useEffect(() => {
    document.title = 'Not found · Akriti';
  }, []);
  return (
    <section className="py-16" data-testid="page-not-found">
      <h1 className="font-display text-2xl font-semibold">Nothing here</h1>
      <p className="mt-3 text-sm text-fg-muted">This address is not part of Akriti.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <a href={studioHref(BASE)} className="inline-flex h-11 items-center rounded-md border border-line px-4 text-sm hover:bg-surface-hover">
          Open the studio
        </a>
        <a href={galleryHref(BASE)} className="inline-flex h-11 items-center rounded-md border border-line px-4 text-sm hover:bg-surface-hover">
          See the gallery
        </a>
      </div>
    </section>
  );
}

function Missing({ id }: { id: string }) {
  useEffect(() => {
    document.title = 'Not in the gallery · Akriti';
  }, []);
  return (
    <section className="py-16" data-testid="gallery-missing">
      <h1 className="font-display text-2xl font-semibold">Not in the gallery</h1>
      <p className="mt-3 text-sm text-fg-muted">
        There is no piece called “{id}”. It may have been renamed or taken down.
      </p>
      <a href={galleryHref(BASE)} className="mt-6 inline-flex h-11 items-center rounded-md border border-line px-4 text-sm hover:bg-surface-hover">
        See every piece
      </a>
    </section>
  );
}
