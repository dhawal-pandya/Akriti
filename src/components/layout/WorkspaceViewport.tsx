import { lazy, Suspense, useMemo } from 'react';
import { detectWebGL } from '../../engine/rendering/webgl';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore, type Selection } from '../../store/workspaceStore';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { ModeSwitch } from './ModeSwitch';
import { ViewportControls } from './ViewportControls';
import { ViewportStatus } from './ViewportStatus';

// The 3D stack is code-split so the shell paints before three.js downloads.
const Viewport = lazy(() => import('../../engine/scene/Viewport').then((m) => ({ default: m.Viewport })));
const CornerGizmo = lazy(() => import('../../engine/scene/CornerGizmo').then((m) => ({ default: m.CornerGizmo })));

/** `jointId`, `limbId/jointId`, `figure` or `attachment:id` (read by e2e tests). */
function selectionKey(selection: Selection): string {
  if (!selection) return '';
  if (selection.kind === 'joint') return selection.limbId ? `${selection.limbId}/${selection.jointId}` : selection.jointId;
  if (selection.kind === 'attachment') return `attachment:${selection.id}`;
  return 'figure';
}

export function WorkspaceViewport() {
  const webgl = useMemo(() => detectWebGL(), []);
  const modelStatus = useFigureStore((s) => s.modelStatus);
  const camera = useWorkspaceStore((s) => s.camera);
  const mode = useWorkspaceStore((s) => s.mode);
  const selection = useWorkspaceStore((s) => s.selection);
  const pose = useFigureStore((s) => s.pose);
  const transform = useFigureStore((s) => s.transform);
  const hips = useFigureStore((s) => s.hips);
  const limbs = useFigureStore((s) => s.limbs);
  const attachments = useFigureStore((s) => s.attachments);
  const sceneObjects = useFigureStore((s) => s.sceneObjects);
  const shape = useFigureStore((s) => s.shape);
  const wind = useFigureStore((s) => s.wind);

  return (
    <section
      aria-label="3D viewport"
      data-testid="viewport"
      data-webgl={webgl}
      data-model-status={modelStatus}
      data-camera={JSON.stringify(camera)}
      data-mode={mode}
      data-selection={selectionKey(selection)}
      data-pose={JSON.stringify(pose)}
      data-figure-transform={JSON.stringify(transform)}
      data-hips={JSON.stringify(hips)}
      data-limbs={JSON.stringify(limbs)}
      data-attachments={JSON.stringify(attachments)}
      data-scene-objects={JSON.stringify(sceneObjects)}
      data-shape={JSON.stringify(shape)}
      data-wind={JSON.stringify(wind)}
      className="relative min-h-0 min-w-0 flex-1 bg-viewport"
    >
      {webgl === 'none' ? (
        <RendererUnavailable reason="Your browser or device does not support WebGL, which Akriti needs to display 3D figures." />
      ) : (
        <ErrorBoundary
          onError={() => useWorkspaceStore.getState().setRendererStatus('failed')}
          fallback={(err, reset) => (
            <RendererUnavailable reason={`The 3D renderer failed to start: ${err.message}`} onRetry={reset} />
          )}
        >
          <Suspense fallback={null}>
            <Viewport />
            <CornerGizmo />
          </Suspense>
          <ViewportStatus />
          <ModeSwitch />
          <ViewportControls />
        </ErrorBoundary>
      )}
    </section>
  );
}

function RendererUnavailable({ reason, onRetry }: { reason: string; onRetry?: () => void }) {
  return (
    <div role="alert" data-testid="renderer-unavailable" className="flex h-full items-center justify-center p-6">
      <div className="max-w-md space-y-2 text-center">
        <p className="text-base font-medium text-fg">3D view unavailable</p>
        <p className="text-sm text-fg-muted">{reason}</p>
        <p className="text-sm text-fg-subtle">Try enabling hardware acceleration or opening Akriti in a current browser.</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="mt-2 rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-fg">
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
