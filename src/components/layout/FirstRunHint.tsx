import { useEffect, useState } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';

const KEY = 'akriti.hint.seen';
const inTests = typeof location !== 'undefined' && new URLSearchParams(location.search).has('e2e');

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

/**
 * A first visit's one hint: how to start posing and where everything is, and
 * a way straight into a ready-made scene (post-roadmap review #3). It shows
 * once, beside the mode switch, and goes for good when dismissed or when the
 * user switches to Edit or opens the library (they have found their way).
 */
export function FirstRunHint() {
  const [open, setOpen] = useState(() => !inTests && !seen());
  const mode = useWorkspaceStore((s) => s.mode);
  const libraryOpen = useWorkspaceStore((s) => s.libraryOpen);

  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage unavailable: shows again next visit */
    }
  };
  useEffect(() => {
    if (open && (mode === 'edit' || libraryOpen)) dismiss();
  }, [open, mode, libraryOpen]);

  if (!open) return null;
  return (
    <div
      role="note"
      data-testid="first-run-hint"
      className="pointer-events-auto absolute top-3 left-[4.25rem] z-10 max-w-[17rem] rounded-lg border border-line bg-surface/95 p-3 text-xs leading-relaxed text-fg shadow-lg backdrop-blur"
    >
      <p>
        <strong className="font-semibold">To pose:</strong> tap <span aria-hidden>📷</span> to switch to Edit <span aria-hidden>✋</span>, then tap a body part
        and drag the ring.
      </p>
      <p className="mt-1 text-fg-muted">The library (bottom) has bodies, poses, items and ready-made scenes. Everything saves on this device.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={dismiss} className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-accent-fg">
          Got it
        </button>
        <button
          type="button"
          onClick={() => {
            dismiss();
            useWorkspaceStore.getState().showScenePresets();
          }}
          className="rounded-md border border-line px-3 py-1 text-xs font-semibold text-fg hover:bg-surface-hover"
          data-testid="hint-start-from-scene"
        >
          Start from a scene
        </button>
      </div>
    </div>
  );
}
