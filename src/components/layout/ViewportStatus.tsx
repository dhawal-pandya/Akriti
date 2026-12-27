import type { ReactNode } from 'react';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';

/** DOM overlay for load / error states, so they are readable and accessible. */
export function ViewportStatus() {
  const status = useFigureStore((s) => s.modelStatus);
  const error = useFigureStore((s) => s.modelError);
  const renderer = useWorkspaceStore((s) => s.rendererStatus);

  if (renderer === 'lost') {
    return (
      <Overlay>
        <p className="font-medium text-fg">The 3D renderer stopped responding.</p>
        <p className="text-fg-muted">This can happen when the device runs low on graphics memory.</p>
        <button type="button" className="mt-2 rounded-md bg-accent px-3 py-2 font-medium text-accent-fg" onClick={() => location.reload()}>
          Reload viewport
        </button>
      </Overlay>
    );
  }
  if (status === 'loading') {
    return (
      <div role="status" className="pointer-events-none absolute inset-x-0 top-4 z-10 flex justify-center">
        <span className="rounded-full border border-line bg-surface/90 px-3 py-1 text-sm text-fg-muted">Loading figure…</span>
      </div>
    );
  }
  if (status === 'error') {
    return (
      <Overlay>
        <p className="font-medium text-fg">The figure could not be loaded.</p>
        <p className="text-sm break-words text-fg-muted">{error}</p>
      </Overlay>
    );
  }
  return null;
}

function Overlay({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="absolute inset-0 z-10 flex items-center justify-center p-6">
      <div className="pointer-events-auto max-w-sm space-y-1 rounded-lg border border-line bg-surface p-4 text-center shadow-lg">{children}</div>
    </div>
  );
}
