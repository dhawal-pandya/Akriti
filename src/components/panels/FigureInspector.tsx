import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { BodyModelSelect } from '../controls/BodyModelSelect';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';
import { SkinColourControl } from '../controls/SkinColourControl';

const AXES = ['X', 'Y', 'Z'] as const;

/** Whole-figure placement. Separate from joint rotations by design. */
export function FigureInspector() {
  const transform = useFigureStore((s) => s.transform);
  const setTransform = useFigureStore((s) => s.setTransform);
  const resetTransform = useFigureStore((s) => s.resetTransform);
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
        <h3 className="text-base font-semibold text-fg">Whole figure</h3>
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
      <div className="mb-4 border-b border-line pb-4">
        <SkinColourControl />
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
