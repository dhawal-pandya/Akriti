import { useMemo, useState } from 'react';
import { PRESET_SCENES } from '../../data/scenes/sceneTemplates';
import { applyLibraryResult } from '../../features/library/libraryActions';
import { LIBRARY_GROUPS, searchLibrary, type LibraryResult } from '../../features/library/librarySearch';
import { scenesFor } from '../../features/scenes/sceneDocument';
import { presetLimit } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';

const key = (r: LibraryResult) => `${r.kind}:${r.id}`;

/**
 * The library's one search (post-roadmap review #10): results from every tab
 * at once, in groups. Tapping one does what tapping it in its own tab does: a
 * pose or a hand gesture applies (to the selected hand, else the right), an
 * item goes on the figure or in a free hand, a scene loads (Undo brings the
 * figures back).
 */
export function LibrarySearch({ query }: { query: string }) {
  const [applied, setApplied] = useState<string | null>(null);
  const body = useFigureStore((s) => s.bodyModelId);
  const results = useMemo(() => searchLibrary(query, scenesFor(presetLimit(), PRESET_SCENES), body), [query, body]);
  if (!query.trim()) {
    return <p className="px-4 py-3 text-xs text-fg-subtle">Search poses, hand gestures, items, hair, characters and scenes: a name, a Sanskrit name or a word from a description.</p>;
  }
  if (!results.length) {
    return (
      <p className="px-4 py-3 text-xs text-fg-subtle" data-testid="library-search-empty">
        Nothing matches “{query.trim()}”.
      </p>
    );
  }
  return (
    <div data-testid="library-search-results" className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
      {LIBRARY_GROUPS.map((g) => {
        const list = results.filter((r) => r.kind === g.kind);
        if (!list.length) return null;
        return (
          <section key={g.kind} aria-label={g.label}>
            <h3 className="px-3 pb-1 text-xs font-medium uppercase tracking-wider text-fg-subtle">{g.label}</h3>
            <ul className="space-y-0.5">
              {list.map((r) => (
                <li key={key(r)}>
                  <button
                    type="button"
                    data-testid={`search-${r.kind}-${r.id}`}
                    aria-pressed={applied === key(r)}
                    onClick={() => {
                      if (applyLibraryResult(r)) setApplied(key(r));
                    }}
                    className={`w-full rounded-md px-3 py-1.5 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent ${applied === key(r) ? 'bg-surface-active' : ''}`}
                  >
                    <span className="block text-sm font-medium text-fg">{r.name}</span>
                    <span className="block truncate text-xs text-fg-muted">{r.note}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
