import { useEffect } from 'react';
import { useHistoryStore } from '../../store/historyStore';
import { dismissNotice, useProjectStore } from '../../store/projectStore';

/** Transient messages (import results, errors). Errors stay until dismissed. */
export function NoticeToast() {
  const notice = useProjectStore((s) => s.notice);
  // Seen again whenever the undo history changes, so an action that no longer applies goes.
  useHistoryStore((s) => s.past);
  useEffect(() => {
    if (notice?.kind !== 'info') return;
    // Longer with a button to reach for.
    const t = setTimeout(dismissNotice, notice.action ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [notice]);
  if (!notice) return null;
  const action = notice.action && (notice.action.live?.() ?? true) ? notice.action : null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-3">
      <div
        role={notice.kind === 'error' ? 'alert' : 'status'}
        data-testid="notice"
        data-kind={notice.kind}
        className={`pointer-events-auto flex max-w-md items-start gap-3 rounded-lg border bg-surface-raised px-4 py-3 text-sm shadow-xl ${
          notice.kind === 'error' ? 'border-danger text-fg' : 'border-line text-fg'
        }`}
      >
        <p className="whitespace-pre-line">{notice.message}</p>
        {action && (
          <button
            type="button"
            onClick={() => {
              action.run();
              dismissNotice();
            }}
            className="-my-1 shrink-0 rounded-md border border-line px-3 py-1 text-sm font-medium text-accent hover:bg-surface-hover"
            data-testid="notice-action"
          >
            {action.label}
          </button>
        )}
        <button type="button" onClick={dismissNotice} className="shrink-0 text-xs text-fg-muted hover:text-fg" aria-label="Dismiss message">
          ✕
        </button>
      </div>
    </div>
  );
}
