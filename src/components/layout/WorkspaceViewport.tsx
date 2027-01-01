import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import { useMediaQuery, WIDE } from '../common/useMediaQuery';
import { detectWebGL } from '../../engine/rendering/webgl';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore, type Selection } from '../../store/workspaceStore';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { ModeSwitch } from './ModeSwitch';
import { FirstRunHint } from './FirstRunHint';
import { ViewportControls } from './ViewportControls';
import { ViewportStatus } from './ViewportStatus';
import { useCompositionStore } from '../../store/compositionStore';
import { measureLabel } from '../../engine/scene/guideMath';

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
  const set = useFigureStore((s) => s.set);
  const figures = useCompositionStore((s) => s.figures);
  const activeId = useCompositionStore((s) => s.activeId);
  const figureGroup = useWorkspaceStore((s) => s.figureGroup);
  const lighting = useWorkspaceStore((s) => s.lighting);
  const projection = useWorkspaceStore((s) => s.projection);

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
      data-set={JSON.stringify(set)}
      data-figures={JSON.stringify(figures.map((f) => f.id))}
      data-active-figure={activeId}
      data-figure-group={JSON.stringify(figureGroup)}
      data-lighting={lighting}
      data-projection={projection}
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
          </Suspense>
          <ClearOfInspector>
            <Suspense fallback={null}>
              <CornerGizmo />
            </Suspense>
            <ViewportStatus />
            <MeasureBanner />
            <ModeSwitch />
            <FirstRunHint />
          </ClearOfInspector>
        </ErrorBoundary>
      )}
      {/* Outside the renderer: the library opens even when 3D is unavailable. */}
      <ClearOfInspector>
        <ViewportControls camera={webgl !== 'none'} />
      </ClearOfInspector>
    </section>
  );
}

/**
 * The viewport's buttons, kept in the part not covered by the Inspector when it
 * floats over the canvas on a wide screen (the canvas itself stays full width).
 */
function ClearOfInspector({ children }: { children: ReactNode }) {
  const wide = useMediaQuery(WIDE);
  const covered = useWorkspaceStore((s) => wide && s.inspectorOpen && s.mode === 'edit');
  return (
    <div className="pointer-events-none absolute inset-y-0 left-0" style={{ right: covered ? '20rem' : 0 }} data-testid="viewport-overlay">
      {children}
    </div>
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

/** While measuring: what to do, the distance, and a way out. */
function MeasureBanner() {
  const on = useWorkspaceStore((s) => s.guides.measure);
  const points = useWorkspaceStore((s) => s.measurePoints);
  if (!on) return null;
  const [a, b] = points;
  const d = a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : null;
  const w = useWorkspaceStore.getState();
  return (
    <div className="pointer-events-auto absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-surface/95 px-3 py-1.5 text-xs text-fg shadow" data-testid="measure-banner" role="status">
      <span>{d !== null ? `Distance ${measureLabel(d)}` : points.length === 1 ? 'Tap the second point' : 'Measuring: tap a point on a body or the floor'}</span>
      {points.length > 0 && (
        <button type="button" className="rounded px-1.5 py-0.5 text-fg-muted hover:bg-surface-hover" onClick={() => w.clearMeasure()} data-testid="measure-clear">
          Clear
        </button>
      )}
      <button type="button" className="rounded px-1.5 py-0.5 font-medium text-accent hover:bg-surface-hover" onClick={() => w.setGuide('measure', false)} data-testid="measure-done">
        Done
      </button>
    </div>
  );
}
