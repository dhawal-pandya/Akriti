import { useFigureStore } from '../../store/figureStore';
import { useCompositionStore } from '../../store/compositionStore';
import { setFigureTransform } from '../../features/figures/compositionActions';
import { FIGURE_SCALE_RANGE } from '../../types/figure';
import { asHistoryStep } from '../../store/historyStore';
import { BodyModelSelect } from '../controls/BodyModelSelect';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';

const AXES = ['X', 'Y', 'Z'] as const;

/** Whole-figure placement. Separate from joint rotations by design. */
export function FigureInspector() {
  const transform = useFigureStore((s) => s.transform);
  const setTransform = setFigureTransform;
  const group = useWorkspaceStore((s) => s.figureGroup);
  const figureName = useCompositionStore((s) => s.figures.find((f) => f.id === s.activeId)?.name ?? 'Figure');
  const resetTransform = () => setFigureTransform({ position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 });
  const gizmoMode = useWorkspaceStore((s) => s.figureGizmoMode);
  const setGizmoMode = useWorkspaceStore((s) => s.setFigureGizmoMode);

  const setAxis = (key: 'position' | 'rotation', i: number, v: number) => {
    const next = [...transform[key]] as [number, number, number];
    next[i] = v;
    setTransform({ [key]: next });
  };

  return (
    <section aria-label="Whole figure controls" data-testid="figure-inspector">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-base font-semibold text-fg" data-testid="figure-inspector-title">
          {group.length ? `${group.length + 1} figures` : figureName}
        </h3>
        <button
          type="button"
          data-testid="reset-figure"
          onClick={() => asHistoryStep(resetTransform)}
          className="h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover"
        >
          Reset placement
        </button>
      </div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs text-fg-muted" aria-hidden>
          Body
        </span>
        <BodyModelSelect id="figure-body-model" testId="figure-body-model" />
      </div>
      <div className="mb-3">
        <Segmented
          label="Gizmo"
          value={gizmoMode}
          onChange={setGizmoMode}
          options={[
            { value: 'translate', label: 'Move' },
            { value: 'rotate', label: 'Rotate' },
          ]}
        />
      </div>
      <div className="space-y-3">
        {AXES.map((a, i) => (
          <AxisSlider
            key={`p${a}`}
            testId={`figure-position-${a.toLowerCase()}`}
            label={`Position ${a}`}
            unit="m"
            step={0.01}
            min={-5}
            max={5}
            value={transform.position[i]!}
            onChange={(v) => setAxis('position', i, v)}
          />
        ))}
        <AxisSlider
          testId="figure-scale"
          label="Size"
          unit="×"
          step={0.01}
          min={FIGURE_SCALE_RANGE[0]}
          max={FIGURE_SCALE_RANGE[1]}
          value={transform.scale ?? 1}
          onChange={(v) => setTransform({ scale: v })}
        />
        {AXES.map((a, i) => (
          <AxisSlider
            key={`r${a}`}
            testId={`figure-rotation-${a.toLowerCase()}`}
            label={`Rotation ${a}`}
            min={-180}
            max={180}
            value={transform.rotation[i]!}
            onChange={(v) => setAxis('rotation', i, v)}
          />
        ))}
      </div>
    </section>
  );
}
