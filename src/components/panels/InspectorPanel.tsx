import { enforceLimits } from '../../features/posing/poseActions';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';
import { Segmented } from '../controls/Segmented';
import { AttachmentInspector } from './AttachmentInspector';
import { FigureInspector } from './FigureInspector';
import { JointInspector } from './JointInspector';
import { JointList } from './JointList';
import { RigInfo } from './RigInfo';

/**
 * Context-sensitive inspector: controls for the current selection first, then
 * the joint list, then settings. Right sidebar on desktop; bottom sheet on
 * mobile (docs/MOBILE_UX.md).
 */
export function InspectorPanel() {
  const open = useWorkspaceStore((s) => s.inspectorOpen);
  const setOpen = useWorkspaceStore((s) => s.setInspectorOpen);
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const mode = useWorkspaceStore((s) => s.mode);
  const limitsEnabled = useWorkspaceStore((s) => s.limitsEnabled);
  const setLimitsEnabled = useWorkspaceStore((s) => s.setLimitsEnabled);
  const gizmoSpace = useWorkspaceStore((s) => s.gizmoSpace);
  const setGizmoSpace = useWorkspaceStore((s) => s.setGizmoSpace);
  const gizmoPlacement = useWorkspaceStore((s) => s.gizmoPlacement);
  const setGizmoPlacement = useWorkspaceStore((s) => s.setGizmoPlacement);

  if (!open) return null;

  return (
    <aside
      data-testid="inspector"
      aria-label="Inspector"
      className="flex max-h-[52%] shrink-0 flex-col rounded-t-xl border-t border-line bg-surface shadow-[0_-8px_24px_rgba(0,0,0,0.25)] md:max-h-none md:w-80 md:rounded-none md:border-t-0 md:border-l md:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-0.5">
        <h2 className="text-sm font-semibold text-fg">Inspector</h2>
        <div className="flex items-center">
          {selection && (
            <button type="button" onClick={() => select(null)} className="h-9 rounded-md px-2 text-xs text-fg-muted hover:bg-surface-hover" data-testid="clear-selection">
              Deselect
            </button>
          )}
          <IconButton icon="close" label="Close inspector" onClick={() => setOpen(false)} />
        </div>
      </div>

      {/* Controls for the current selection stay pinned; the list scrolls beneath. */}
      <div className="max-h-[60%] shrink-0 overflow-y-auto overscroll-contain border-b border-line px-4 py-3">
        {selection?.kind === 'joint' && <JointInspector key={`${selection.limbId ?? ''}/${selection.jointId}`} jointId={selection.jointId} limbId={selection.limbId} />}
        {selection?.kind === 'attachment' && <AttachmentInspector id={selection.id} />}
        {selection?.kind === 'figure' && <FigureInspector />}
        {!selection && (
          <p className="text-sm text-fg-muted" data-testid="selection-hint">
            Tap a body part on the figure, or choose a joint below.
          </p>
        )}
        {selection && mode === 'camera' && (
          <p className="mt-2 text-xs text-fg-subtle">Switch to Edit mode to drag the on-figure handles.</p>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <JointList />

        <section className="space-y-3 border-t border-line pt-4">
          <label className="flex items-center justify-between gap-3 text-sm text-fg">
            <span>
              Anatomical limits
              <span className="block text-xs text-fg-subtle">Joints stay in range and body parts stay out of the body. Turn off for stylised or impossible poses.</span>
            </span>
            <input
              type="checkbox"
              data-testid="limits-toggle"
              className="h-5 w-5 accent-[var(--ak-accent)]"
              checked={limitsEnabled}
              onChange={(e) => {
                setLimitsEnabled(e.target.checked);
                if (e.target.checked) enforceLimits();
              }}
            />
          </label>
          <div className="flex items-center justify-between gap-3 text-sm text-fg">
            <span>Handle axes</span>
            <Segmented
              label="Handle axes"
              value={gizmoSpace}
              onChange={setGizmoSpace}
              options={[
                { value: 'local', label: 'Joint', testId: 'gizmo-space-local' },
                { value: 'world', label: 'World', testId: 'gizmo-space-world' },
              ]}
            />
          </div>
          <div className="flex items-center justify-between gap-3 text-sm text-fg">
            <span>Joint handle</span>
            <Segmented
              label="Joint handle"
              value={gizmoPlacement}
              onChange={setGizmoPlacement}
              options={[
                { value: 'corner', label: 'Corner', testId: 'gizmo-placement-corner' },
                { value: 'body', label: 'On body', testId: 'gizmo-placement-body' },
              ]}
            />
          </div>
        </section>

        <RigInfo />
      </div>
    </aside>
  );
}
