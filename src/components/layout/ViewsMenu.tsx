import { useEffect, useRef, useState } from 'react';
import { CAMERA_VIEWS } from '../../engine/camera/views';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';

/** Named camera views (front, back, sides, top, bottom, three-quarter). */
export function ViewsMenu() {
  const [open, setOpen] = useState(false);
  const requestView = useWorkspaceStore((s) => s.requestView);
  const requestCameraReset = useWorkspaceStore((s) => s.requestCameraReset);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <IconButton icon="views" label="Camera views" active={open} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="views-toggle" />
      {open && (
        <div
          role="menu"
          aria-label="Camera views"
          className="absolute bottom-full left-1/2 mb-2 grid w-64 -translate-x-1/2 grid-cols-3 gap-1 rounded-lg border border-line bg-surface p-2 shadow-xl"
        >
          {CAMERA_VIEWS.map((v) => (
            <button
              key={v.id}
              type="button"
              role="menuitem"
              data-testid={`view-${v.id}`}
              onClick={() => {
                requestView(v.id);
                setOpen(false);
              }}
              className="h-10 rounded-md text-xs text-fg hover:bg-surface-hover"
            >
              {v.label}
            </button>
          ))}
          <button
            type="button"
            role="menuitem"
            data-testid="view-default"
            onClick={() => {
              requestCameraReset();
              setOpen(false);
            }}
            className="h-10 rounded-md text-xs text-fg hover:bg-surface-hover"
          >
            Default
          </button>
        </div>
      )}
    </div>
  );
}
