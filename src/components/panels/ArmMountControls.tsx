import { CANONICAL_JOINT_MAP } from '../../engine/rigging/canonicalRig';
import {
  copyBaseArmPose,
  mirrorArmToOtherSide,
  removeArm,
  resetArmAttach,
  setArmAttach,
  setArmAttachAxis,
  setArmVisible,
} from '../../features/figures/limbActions';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import type { LimbParentJoint } from '../../types/figure';
import { AxisSlider } from '../controls/AxisSlider';

const OFFSET_AXES = [
  { i: 1, label: 'Up / down' },
  { i: 2, label: 'Forward / back' },
  { i: 0, label: 'Out / in' },
] as const;

const ANGLE_AXES = [
  { i: 2, label: 'Raise / lower' },
  { i: 1, label: 'Swing forward / back' },
  { i: 0, label: 'Twist' },
] as const;

/** A head's angles: in the neck's axes, outward on its own side. */
const HEAD_ANGLE_AXES = [
  { i: 1, label: 'Turn out / in' },
  { i: 2, label: 'Tilt out / in' },
  { i: 0, label: 'Nod forward / back' },
] as const;

const PARENTS: LimbParentJoint[] = ['spine3', 'spine2', 'spine1'];

const small = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover';

/**
 * Where an additional arm attaches to the torso: relative to the natural
 * shoulder, side-symmetric. A head's: relative to the base of the body's neck.
 */
export function ArmMountControls({ limbId }: { limbId: string }) {
  const limb = useFigureStore((s) => s.limbs.find((l) => l.id === limbId));
  if (!limb) return null;
  const { attach } = limb;
  const head = limb.template === 'head';
  const word = head ? 'head' : 'arm';

  return (
    <div className="mt-4 space-y-2 border-t border-line pt-3" data-testid="arm-mount">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-fg-muted">{head ? 'Neck placement' : 'Shoulder placement'}</h4>
        <button type="button" data-testid="reset-arm-mount" onClick={() => resetArmAttach(limbId)} className={small} title={head ? "Back to this head's place in the row" : "Back to this arm's place in the fan"}>
          Reset
        </button>
      </div>
      {!head && (
        <label className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          Hangs from
          <select
            data-testid="arm-parent"
            value={attach.parentJoint}
            onChange={(e) => asHistoryStep(() => setArmAttach(limbId, { parentJoint: e.target.value as LimbParentJoint }))}
            className="h-8 rounded-md border border-line bg-surface px-2 text-xs text-fg"
          >
            {PARENTS.map((p) => (
              <option key={p} value={p}>
                {CANONICAL_JOINT_MAP.get(p)?.label ?? p}
              </option>
            ))}
          </select>
        </label>
      )}
      {OFFSET_AXES.map((a) => (
        <AxisSlider
          key={`o${a.i}`}
          testId={`arm-offset-${a.i}`}
          label={a.label}
          unit="m"
          step={0.005}
          min={-0.4}
          max={0.4}
          value={attach.offset[a.i]}
          onChange={(v) => setArmAttachAxis(limbId, 'offset', a.i, v)}
        />
      ))}
      {(head ? HEAD_ANGLE_AXES : ANGLE_AXES).map((a) => (
        <AxisSlider
          key={`r${a.i}`}
          testId={`arm-angle-${a.i}`}
          label={a.label}
          min={-180}
          max={180}
          value={attach.rotation[a.i]}
          onChange={(v) => setArmAttachAxis(limbId, 'rotation', a.i, v)}
        />
      ))}
      <AxisSlider
        testId="arm-scale"
        label={head ? 'Size' : 'Length'}
        unit="×"
        step={0.01}
        min={head ? 0.6 : 0.5}
        max={head ? 1.4 : 1.6}
        value={attach.scale}
        onChange={(v) => Number.isFinite(v) && setArmAttach(limbId, { scale: v })}
      />
      <div className="flex flex-wrap gap-1 pt-1">
        <button type="button" data-testid="arm-toggle-visible" onClick={() => setArmVisible(limbId, !limb.visible)} className={small}>
          {limb.visible ? `Hide ${word}` : `Show ${word}`}
        </button>
        <button
          type="button"
          data-testid="arm-copy-base-pose"
          onClick={() => copyBaseArmPose(limbId)}
          className={small}
          title={head ? "Turn this head like the body's own" : 'Pose this arm like the natural arm on the same side'}
        >
          {head ? "Copy the body's head pose" : "Copy natural arm's pose"}
        </button>
        <button type="button" data-testid="arm-mirror" onClick={() => mirrorArmToOtherSide(limbId)} className={small} title="Add a mirrored copy on the other side">
          Mirror to other side
        </button>
        <button type="button" data-testid="arm-remove" onClick={() => removeArm(limbId)} className={`${small} text-danger`}>
          Remove {word}
        </button>
      </div>
    </div>
  );
}
