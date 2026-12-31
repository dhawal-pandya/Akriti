import { useFigureStore } from '../../store/figureStore';
import { useCompositionStore } from '../../store/compositionStore';
import { setFigureTransform } from '../../features/figures/compositionActions';
import { FIGURE_SCALE_RANGE } from '../../types/figure';
import { asHistoryStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';
import { isCreatureBody } from '../../engine/creatures/creatureJoints';
import { dismount, mountableCreatures, rideCreature, RIDING_STYLES, ridingStyleOf, type RidingStyle } from '../../features/figures/riderActions';

const AXES = ['X', 'Y', 'Z'] as const;

/**
 * Riding (Phase 14, task 9): a person can sit on any creature in the composition, astride
 * or side-saddle; its placement is then on the creature's seat. Shown only when there is a
 * creature to ride.
 */
function RidesControl() {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const transform = useFigureStore((s) => s.transform);
  // Re-read when figures come and go or are renamed.
  useCompositionStore((s) => s.figures);
  const creatures = mountableCreatures();
  if (isCreatureBody(bodyModelId) || (creatures.length === 0 && !transform.rides)) return null;
  const style = ridingStyleOf(transform);
  return (
    <div className="mb-3 space-y-2 border-b border-line pb-3">
      <label className="flex items-center justify-between gap-2 text-xs text-fg-muted">
        Rides
        <select
          data-testid="figure-rides"
          value={transform.rides ?? ''}
          onChange={(e) => (e.target.value ? rideCreature(e.target.value, style) : dismount())}
          className="h-8 max-w-[11rem] rounded-md border border-line bg-surface px-2 text-xs text-fg"
        >
          <option value="">Nothing (stands)</option>
          {creatures.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {transform.rides && (
        <Segmented
          label="Seat"
          value={style}
          onChange={(s: RidingStyle) => rideCreature(transform.rides!, s)}
          options={(Object.keys(RIDING_STYLES) as RidingStyle[]).map((s) => ({ value: s, label: RIDING_STYLES[s].label, testId: `figure-seat-${s}` }))}
        />
      )}
    </div>
  );
}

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

  const riding = transform.rides !== undefined;
  return (
    <section aria-label="Whole figure controls" data-testid="figure-inspector">
      <RidesControl />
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
            label={riding ? `On the seat ${a}` : `Position ${a}`}
            unit="m"
            step={0.01}
            min={riding ? -1 : -5}
            max={riding ? 1 : 5}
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
