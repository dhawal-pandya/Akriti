import { CANONICAL_JOINT_MAP } from '../../engine/rigging/canonicalRig';
import { getJointFrame } from '../../engine/rigging/jointFrames';
import { resetJoint, resetLimb, setJointAxis } from '../../features/posing/poseActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { ZERO_ROTATION } from '../../types/pose';
import { AxisSlider } from '../controls/AxisSlider';

export function JointInspector({ jointId }: { jointId: string }) {
  const rotation = useFigureStore((s) => s.pose[jointId]) ?? ZERO_ROTATION;
  const limitsEnabled = useWorkspaceStore((s) => s.limitsEnabled);
  const def = CANONICAL_JOINT_MAP.get(jointId);
  const frame = getJointFrame(jointId);
  const hasChildren = jointId !== 'head';

  return (
    <section aria-label={`${def?.label ?? jointId} controls`} data-testid="joint-inspector" data-joint={jointId}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-fg" data-testid="selected-joint-label">
          {def?.label ?? jointId}
        </h3>
        <div className="flex gap-1">
          <button
            type="button"
            data-testid="reset-joint"
            onClick={() => resetJoint(jointId)}
            className="h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover"
          >
            Reset joint
          </button>
          {hasChildren && (
            <button
              type="button"
              data-testid="reset-limb"
              onClick={() => resetLimb(jointId)}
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
            value={rotation[axis]}
            min={limitsEnabled ? frame[axis].min : -180}
            max={limitsEnabled ? frame[axis].max : 180}
            onChange={(v) => setJointAxis(jointId, axis, v)}
          />
        ))}
      </div>
    </section>
  );
}
