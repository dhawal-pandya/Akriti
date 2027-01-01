import { CANONICAL_JOINT_MAP, mirrorJointId } from '../../engine/rigging/canonicalRig';
import { CREATURE_JOINT_MAP, creatureJointAndDescendants } from '../../engine/creatures/creatureJoints';
import { getJointFrame } from '../../engine/rigging/jointFrames';
import { copyLimbToOther, dropToFloor, resetHips, resetJoint, resetLimb, setHipsAxis, setJointAxis } from '../../features/posing/poseActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION } from '../../types/pose';
import { AxisSlider } from '../controls/AxisSlider';
import { jointRefLabel } from '../../features/figures/labels';
import { ArmMountControls } from './ArmMountControls';
import { limbRootJoint } from '../../features/figures/limbActions';
import { handOfJoint } from '../../features/posing/handActions';
import { HandEditor } from './HandEditor';

export function JointInspector({ jointId, limbId }: { jointId: string; limbId?: string }) {
  const rotation = useFigureStore((s) => (limbId ? s.limbs.find((l) => l.id === limbId)?.pose[jointId] : s.pose[jointId])) ?? ZERO_ROTATION;
  const limbs = useFigureStore((s) => s.limbs);
  const select = useWorkspaceStore((s) => s.select);
  const limb = limbId ? limbs.find((l) => l.id === limbId) : undefined;
  const limitsEnabled = useWorkspaceStore((s) => s.limitsEnabled);
  const frame = getJointFrame(jointId);
  const hasChildren = jointId !== 'head' && (CREATURE_JOINT_MAP.get(jointId) ? creatureJointAndDescendants(jointId).length > 1 : true);
  const other = mirrorJointId(jointId);
  const otherSide = !limbId && other !== jointId ? (CANONICAL_JOINT_MAP.get(other) ?? CREATURE_JOINT_MAP.get(other)) : undefined;
  // A creature's hips are its pelvis (Phase 14): the same hips controls.
  const hipsJoint = jointId === 'pelvis' || CREATURE_JOINT_MAP.get(jointId)?.boneId === 'pelvis';
  if (limbId && !limb) return null;
  const label = jointRefLabel({ jointId, limbId }, limbs);
  const rootJoint = limb ? limbRootJoint(limb) : null;
  const isArmRoot = Boolean(limb) && jointId === rootJoint;
  const hand = handOfJoint({ jointId, limbId });

  return (
    <section aria-label={`${label} controls`} data-testid="joint-inspector" data-joint={jointId} data-limb={limbId ?? ''}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-fg" data-testid="selected-joint-label">
          {label}
        </h3>
        <div className="flex gap-1">
          <button
            type="button"
            data-testid="reset-joint"
            onClick={() => resetJoint(jointId, limbId)}
            className="h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover"
          >
            Reset joint
          </button>
          {hasChildren && (
            <button
              type="button"
              data-testid="reset-limb"
              onClick={() => resetLimb(jointId, limbId)}
              title="Reset this joint and everything below it"
              className="h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover"
            >
              Reset limb
            </button>
          )}
        </div>
      </div>
      <div className="space-y-2 md:space-y-3">
        {frame.display.map((axis) => (
          <AxisSlider
            key={axis}
            testId={`axis-${axis}`}
            label={frame[axis].label}
            unit={frame[axis].unit}
            value={rotation[axis]}
            min={limitsEnabled ? frame[axis].min : -180}
            max={limitsEnabled ? frame[axis].max : 180}
            onChange={(v) => setJointAxis(jointId, axis, v, limbId)}
          />
        ))}
      </div>
      {otherSide && (
        <button
          type="button"
          data-testid="copy-to-other-side"
          onClick={() => copyLimbToOther(jointId)}
          title={`Copy this ${hasChildren ? 'limb' : 'joint'} to the ${otherSide.side === 'L' ? 'left' : 'right'} side, mirrored`}
          className="mt-3 h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover"
        >
          Copy to {otherSide.side === 'L' ? 'left' : 'right'} side
        </button>
      )}
      {hand && <HandEditor key={`${hand.limbId ?? ''}/${hand.side}`} hand={hand} selectedJointId={jointId} />}
      {hipsJoint && !limbId && <HipsControls />}
      {limb && isArmRoot && <ArmMountControls limbId={limb.id} />}
      {limb && !isArmRoot && (
        <button
          type="button"
          data-testid="select-arm-mount"
          onClick={() => select({ kind: 'joint', jointId: rootJoint!, limbId: limb.id })}
          className="mt-3 h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover"
        >
          {limb.template === 'head' ? 'Neck placement…' : 'Shoulder placement…'}
        </button>
      )}
    </section>
  );
}

const HIPS_AXES = [
  { index: 1, label: 'Up / down' },
  { index: 2, label: 'Forward / back' },
  { index: 0, label: 'Left / right' },
] as const;

/** Hips position: lets the body crouch, kneel or sit without moving the figure's placement. */
function HipsControls() {
  const hips = useFigureStore((s) => s.hips);
  return (
    <div className="mt-4 space-y-2 border-t border-line pt-3" data-testid="hips-controls">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-fg-muted">Hips position</h4>
        <div className="flex gap-1">
          <button type="button" data-testid="drop-to-floor" onClick={dropToFloor} className="h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover" title="Move the hips so the lowest part of the body touches the floor">
            Drop to floor
          </button>
          <button type="button" data-testid="reset-hips" onClick={resetHips} className="h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover">
            Reset
          </button>
        </div>
      </div>
      {HIPS_AXES.map((a) => (
        <AxisSlider
          key={a.index}
          testId={`hips-${a.index}`}
          label={a.label}
          unit="m"
          step={0.01}
          min={-1.5}
          max={1.5}
          value={hips[a.index]}
          onChange={(v) => setHipsAxis(a.index, v)}
        />
      ))}
    </div>
  );
}
