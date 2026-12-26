import { CANONICAL_JOINT_MAP } from '../../engine/rigging/canonicalRig';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { limbLabel } from '../../features/figures/limbActions';

const ARM_JOINTS = ['upperArm', 'forearm', 'hand'] as const;
const HEAD_JOINTS = ['neck', 'head'] as const;

/** Body regions for the joint list (anatomical order, not file order). */
const REGIONS: { label: string; joints: string[] }[] = [
  { label: 'Torso & head', joints: ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head'] },
  { label: 'Left arm', joints: ['clavicle.L', 'upperArm.L', 'forearm.L', 'hand.L'] },
  { label: 'Right arm', joints: ['clavicle.R', 'upperArm.R', 'forearm.R', 'hand.R'] },
  { label: 'Left leg', joints: ['thigh.L', 'shin.L', 'foot.L'] },
  { label: 'Right leg', joints: ['thigh.R', 'shin.R', 'foot.R'] },
];

/** "Left shoulder" → "Shoulder" (the region heading already says which side). */
function shortLabel(id: string): string {
  const label = CANONICAL_JOINT_MAP.get(id)?.label.replace(/^(Left|Right) /, '') ?? id;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Selecting from a list is precise on small screens and accessible by keyboard. */
export function JointList() {
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const pose = useFigureStore((s) => s.pose);
  const hipsMoved = useFigureStore((s) => s.hips.some((v) => v !== 0));
  const limbs = useFigureStore((s) => s.limbs);
  const selectedId = selection?.kind === 'joint' && !selection.limbId ? selection.jointId : null;
  const selectedLimbJoint = selection?.kind === 'joint' && selection.limbId ? `${selection.limbId}/${selection.jointId}` : null;

  const item = (active: boolean) =>
    `flex h-9 w-full items-center justify-between rounded-md px-2 text-left text-sm ${
      active ? 'bg-surface-active text-accent' : 'text-fg hover:bg-surface-hover'
    }`;

  return (
    <nav aria-label="Joints" className="space-y-3" data-testid="joint-list">
      <button
        type="button"
        data-testid="select-figure"
        aria-pressed={selection?.kind === 'figure'}
        onClick={() => select({ kind: 'figure' })}
        className={item(selection?.kind === 'figure')}
      >
        Whole figure
      </button>
      {REGIONS.map((region) => (
        <div key={region.label}>
          <h4 className="mb-1 px-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">{region.label}</h4>
          <ul className="grid grid-cols-2 gap-0.5">
            {region.joints.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  data-testid={`joint-${id}`}
                  aria-pressed={selectedId === id}
                  onClick={() => select({ kind: 'joint', jointId: id })}
                  className={item(selectedId === id)}
                >
                  <span className="truncate">{shortLabel(id)}</span>
                  {(pose[id] || (id === 'pelvis' && hipsMoved)) && <span aria-label="posed" className="ml-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {limbs.map((limb, i) => (
        <div key={limb.id} data-testid={`limb-joints-${i}`}>
          <h4 className="mb-1 px-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">{limbLabel(limb, limbs)}</h4>
          <ul className="grid grid-cols-2 gap-0.5">
            {(limb.template === 'head' ? HEAD_JOINTS : ARM_JOINTS).map((base) => {
              const id = limb.template === 'head' ? base : `${base}.${limb.side}`;
              const active = selectedLimbJoint === `${limb.id}/${id}`;
              return (
                <li key={id}>
                  <button
                    type="button"
                    data-testid={`limb-joint-${i}-${base}`}
                    aria-pressed={active}
                    onClick={() => select({ kind: 'joint', jointId: id, limbId: limb.id })}
                    className={item(active)}
                  >
                    <span className="truncate">{shortLabel(id)}</span>
                    {limb.pose[id] && <span aria-label="posed" className="ml-1 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
