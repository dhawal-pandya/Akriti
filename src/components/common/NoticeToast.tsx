import { useEffect } from 'react';
import { dismissNotice, useProjectStore } from '../../store/projectStore';

/** Transient messages (import results, errors). Errors stay until dismissed. */
export function NoticeToast() {
  const notice = useProjectStore((s) => s.notice);
  useEffect(() => {
    if (notice?.kind !== 'info') return;
    const t = setTimeout(dismissNotice, 4000);
    return () => clearTimeout(t);
  }, [notice]);
  if (!notice) return null;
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
        <button type="button" onClick={dismissNotice} className="shrink-0 text-xs text-fg-muted hover:text-fg" aria-label="Dismiss message">
          ✕
        </button>
      </div>
    </div>
  );
}
