import { useState } from 'react';
import { PRESET_SCENES, type SceneKind, type SceneTemplate } from '../../data/scenes/sceneTemplates';
import { addScene, loadScene } from '../../features/projects/projectService';
import { scenesFor } from '../../features/scenes/sceneDocument';
import { figureLimit, presetLimit, useCompositionStore } from '../../store/compositionStore';
import { isNarrow, useWorkspaceStore } from '../../store/workspaceStore';

const GROUPS: { id: 'single' | SceneKind; label: string }[] = [
  { id: 'single', label: 'One figure' },
  { id: 'action', label: 'Action' },
  { id: 'gentle', label: 'Together' },
  { id: 'deity', label: 'Iconography' },
];

const groupOf = (t: SceneTemplate): 'single' | SceneKind => (t.figures.length === 1 ? 'single' : t.kind);

/** A scene's thumbnail (bundled, `public/thumbs/scenes/<id>.webp`); its initials while missing. */
function Thumbnail({ scene }: { scene: SceneTemplate }) {
  const [failed, setFailed] = useState(false);
  if (failed)
    return (
      <span aria-hidden className="flex aspect-square w-full items-center justify-center rounded-md bg-surface-raised text-lg font-semibold text-fg-subtle">
        {scene.name
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join('')}
      </span>
    );
  return (
    <img
      src={`${import.meta.env.BASE_URL}thumbs/scenes/${scene.id}.webp`}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="aspect-square w-full rounded-md bg-surface-raised object-cover"
    />
  );
}

/**
 * Library → Scene → Presets (Phase 6.5): load a ready-made scene into the
 * project being worked on, as one undo step. Each load builds a fresh copy
 * (the template never changes). Then the scene being built is shown (on a
 * phone, the viewport). A phone lists only one-figure scenes.
 */
export function ScenePresets() {
  const [busy, setBusy] = useState<string | null>(null);
  /** What tapping a scene does (post-roadmap review #8): replace the figures here, or add the scene's beside them. */
  const [adding, setAdding] = useState(false);
  const figureCount = useCompositionStore((s) => s.figures.length);
  const canAdd = figureLimit() > 1;
  const scenes = scenesFor(presetLimit(), PRESET_SCENES);
  const open = (id: string) => {
    setBusy(id);
    try {
      if (adding && canAdd ? addScene(id) : loadScene(id)) {
        const w = useWorkspaceStore.getState();
        w.setSceneSection('new');
        if (isNarrow()) w.setLibraryOpen(false);
      }
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="scenes-gallery">
      <p className="text-xs leading-relaxed text-fg-subtle">
        Load a ready-made scene into this project. Everything in it stays editable: poses, bodies, items and placement. Undo brings back what was here. For a separate project, start with Blank scene first.
      </p>
      {canAdd && (
        <div className="space-y-1">
          <div className="flex rounded-md border border-line p-0.5" role="radiogroup" aria-label="What a scene does to the figures here">
            {[
              { on: false, label: 'Replace the figures', id: 'replace' },
              { on: true, label: 'Add beside them', id: 'add' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={adding === m.on}
                data-testid={`scene-mode-${m.id}`}
                onClick={() => setAdding(m.on)}
                className={`h-8 flex-1 rounded px-2 text-xs font-medium ${adding === m.on ? 'bg-accent text-accent-fg' : 'text-fg-muted hover:text-fg'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-fg-subtle">
            {adding
              ? `The scene’s figures join the ${figureCount === 1 ? 'figure' : `${figureCount} figures`} here, to the right; the lighting and floor stay.`
              : 'The scene takes the place of the figures here, with its own lighting.'}
          </p>
        </div>
      )}
      <p className="text-xs leading-relaxed text-fg-subtle">
        Finished iconographic pieces, such as Nataraja and Durga, are in the{' '}
        <a href={`${import.meta.env.BASE_URL}gallery/`} className="text-accent underline underline-offset-2" data-testid="presets-gallery-link">
          Gallery
        </a>
        ; each opens in the studio as an editable copy.
      </p>
      {GROUPS.map((g) => {
        const list = scenes.filter((t) => groupOf(t) === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} aria-label={g.label} className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">{g.label}</h3>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {list.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    data-testid={`scene-${t.id}`}
                    disabled={busy !== null}
                    onClick={() => void open(t.id)}
                    title={t.description}
                    className="w-full rounded-lg border border-line p-1.5 text-left hover:border-accent hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
                  >
                    <Thumbnail scene={t} />
                    <span className="mt-1.5 block text-sm leading-tight text-fg">{t.name}</span>
                    <span className="mt-0.5 block text-xs text-fg-subtle">
                      {t.figures.length === 1 ? '1 figure' : `${t.figures.length} figures`}
                      {t.inspiredBy ? ' · inspired by' : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <SourceNotes scenes={scenes.filter((t) => t.inspiredBy)} />
    </div>
  );
}

/** Where the iconographic scenes come from: they are inspired by, never canonical. */
function SourceNotes({ scenes }: { scenes: SceneTemplate[] }) {
  if (!scenes.length) return null;
  return (
    <details className="rounded-md border border-line px-3 py-2 text-xs text-fg-muted" data-testid="scene-sources">
      <summary className="cursor-pointer text-fg">About the iconographic scenes</summary>
      <div className="mt-2 space-y-3">
        {scenes.map((t) => (
          <div key={t.id}>
            <p className="font-semibold text-fg">{t.name}</p>
            <p className="mt-0.5 leading-relaxed">{t.inspiredBy!.note}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {t.inspiredBy!.sources.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}
