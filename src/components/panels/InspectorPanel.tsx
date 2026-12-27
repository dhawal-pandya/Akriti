import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';
import { AttachmentInspector } from './AttachmentInspector';
import { FigureInspector } from './FigureInspector';
import { JointInspector } from './JointInspector';
import { JointList } from './JointList';

/**
 * Context-sensitive inspector (Edit mode only): controls for the current selection
 * first, then the joint list. Rarely used options are in Settings → View. Right sidebar on desktop; bottom sheet on
 * mobile (docs/MOBILE_UX.md). On wide screens it floats over the viewport, so opening it (entering Edit mode)
 * never narrows the canvas and the figure stays where it is (post-roadmap review #9).
 */
export function InspectorPanel() {
  const open = useWorkspaceStore((s) => s.inspectorOpen);
  const setOpen = useWorkspaceStore((s) => s.setInspectorOpen);
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const mode = useWorkspaceStore((s) => s.mode);

  // The inspector belongs to Edit mode (Camera mode keeps the view clear).
  if (!open || mode !== 'edit') return null;

  return (
    <aside
      data-testid="inspector"
      aria-label="Inspector"
      className="flex max-h-[52%] shrink-0 flex-col rounded-t-xl border-t border-line bg-surface shadow-[0_-8px_24px_rgba(0,0,0,0.25)] md:max-h-none md:w-80 md:rounded-none md:border-t-0 md:border-l md:shadow-none xl:absolute xl:inset-y-0 xl:right-0 xl:z-20 xl:shadow-[-8px_0_24px_rgba(0,0,0,0.18)]"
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
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <JointList />

      </div>
    </aside>
  );
}
