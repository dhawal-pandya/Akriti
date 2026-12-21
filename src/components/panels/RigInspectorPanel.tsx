import { RIG_CHECK_POSE } from '../../data/presets/rigCheckPose';
import { getBodyModel } from '../../data/models/bodyModels';
import { CANONICAL_JOINT_MAP, type JointGroup } from '../../engine/rigging/canonicalRig';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';

const GROUP_LABEL: Record<JointGroup, string> = {
  root: 'Root',
  torso: 'Torso',
  head: 'Head & neck',
  arm: 'Arms',
  hand: 'Hands & fingers',
  leg: 'Legs',
  foot: 'Feet',
};

/**
 * Phase 0 technical panel: proves the model's skeleton is exposed, mapped to
 * the canonical rig, and controllable from application state.
 */
export function RigInspectorPanel() {
  const open = useWorkspaceStore((s) => s.inspectorOpen);
  const setOpen = useWorkspaceStore((s) => s.setInspectorOpen);
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const status = useFigureStore((s) => s.modelStatus);
  const report = useFigureStore((s) => s.rigReport);
  const pose = useFigureStore((s) => s.pose);
  const setPose = useFigureStore((s) => s.setPose);
  const resetPose = useFigureStore((s) => s.resetPose);
  const model = getBodyModel(bodyModelId);

  if (!open) return null;

  const rigCheckActive = Object.keys(pose).length > 0;
  const grouped = new Map<JointGroup, { id: string; label: string; source: string }[]>();
  for (const m of report?.mapped ?? []) {
    const def = CANONICAL_JOINT_MAP.get(m.id);
    if (!def) continue;
    const list = grouped.get(def.group) ?? [];
    list.push({ id: m.id, label: def.label, source: m.sourceName });
    grouped.set(def.group, list);
  }

  return (
    <aside
      data-testid="rig-inspector"
      aria-label="Rig inspector"
      className="absolute inset-x-0 bottom-0 z-20 flex max-h-[60%] flex-col rounded-t-xl border-t border-line bg-surface shadow-2xl md:static md:z-auto md:max-h-none md:w-80 md:shrink-0 md:rounded-none md:border-t-0 md:border-l md:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-1">
        <h2 className="text-sm font-semibold text-fg">Rig inspector</h2>
        <IconButton icon="close" label="Close rig inspector" onClick={() => setOpen(false)} />
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-sm">
        <section>
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">Model</h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-fg-muted">
            <dt>Name</dt>
            <dd className="text-fg">{model?.name ?? '—'}</dd>
            <dt>Status</dt>
            <dd className="text-fg" data-testid="inspector-status">
              {status}
            </dd>
            <dt>Licence</dt>
            <dd>
              {model ? (
                <a className="text-accent underline-offset-2 hover:underline" href={model.licence.url} target="_blank" rel="noreferrer">
                  {model.licence.name}
                </a>
              ) : (
                '—'
              )}
            </dd>
            <dt>Author</dt>
            <dd>
              {model ? (
                <a className="text-accent underline-offset-2 hover:underline" href={model.licence.source} target="_blank" rel="noreferrer">
                  {model.licence.author}
                </a>
              ) : (
                '—'
              )}
            </dd>
          </dl>
        </section>

        {report && (
          <section>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">Skeleton</h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-fg-muted">
              <dt>Bones in file</dt>
              <dd className="text-fg tabular-nums" data-testid="rig-total-bones">
                {report.totalBones}
              </dd>
              <dt>Mapped joints</dt>
              <dd className="text-fg tabular-nums" data-testid="rig-mapped-joints">
                {report.mapped.length}
              </dd>
              <dt>Missing required</dt>
              <dd className={report.missingRequired.length ? 'text-danger' : 'text-fg'} data-testid="rig-missing-required">
                {report.missingRequired.length ? report.missingRequired.join(', ') : 'none'}
              </dd>
              <dt>Unposed bones</dt>
              <dd className="text-fg-muted" title={report.unmappedSourceBones.join(', ')}>
                {report.unmappedSourceBones.length} (finger/toe tips)
              </dd>
            </dl>
          </section>
        )}

        <section>
          <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">Programmatic control</h3>
          <p className="mb-3 text-fg-muted">
            Applies a fixed test pose from application state to verify that joint rotations reach the mesh.
          </p>
          <button
            type="button"
            data-testid="rig-check-toggle"
            disabled={status !== 'ready'}
            aria-pressed={rigCheckActive}
            onClick={() => (rigCheckActive ? resetPose() : setPose(RIG_CHECK_POSE))}
            className="h-10 w-full rounded-md border border-line bg-surface-raised px-3 font-medium text-fg hover:bg-surface-hover disabled:opacity-40"
          >
            {rigCheckActive ? 'Return to rest pose' : 'Apply rig test pose'}
          </button>
        </section>

        {grouped.size > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">Canonical joints</h3>
            <div className="space-y-1">
              {[...grouped.entries()].map(([group, joints]) => (
                <details key={group} className="rounded-md border border-line">
                  <summary className="cursor-pointer px-3 py-2 text-fg">
                    {GROUP_LABEL[group]} <span className="text-fg-subtle tabular-nums">({joints.length})</span>
                  </summary>
                  <ul className="space-y-0.5 px-3 pb-2 text-xs">
                    {joints.map((j) => (
                      <li key={j.id} className="flex justify-between gap-2">
                        <span className="text-fg-muted">{j.label}</span>
                        <code className="text-fg-subtle">{j.source}</code>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  );
}
