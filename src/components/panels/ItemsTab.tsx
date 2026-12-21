import { ASSET_CATEGORIES, ASSET_MAP, ASSETS } from '../../data/assets/catalogue';
import { addAttachment, deleteAttachment, setAttachmentVisible } from '../../features/accessories/attachmentActions';
import { jointRefLabel } from '../../features/figures/labels';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';

/** Attachable items by category, then what this figure is wearing / holding. */
export function ItemsTab() {
  const attachments = useFigureStore((s) => s.attachments);
  const limbs = useFigureStore((s) => s.limbs);
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const selectedId = selection?.kind === 'attachment' ? selection.id : null;

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <section className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">On this figure</h3>
        {attachments.length === 0 ? (
          <p className="text-sm text-fg-muted" data-testid="no-items">
            Nothing yet. Add hair, a crown or an object below.
          </p>
        ) : (
          <ul className="space-y-0.5" data-testid="item-list">
            {attachments.map((a, i) => (
              <li key={a.id} className={`flex items-center gap-1 rounded-md ${selectedId === a.id ? 'bg-surface-active' : ''}`}>
                <button
                  type="button"
                  data-testid={`item-row-${i}`}
                  onClick={() => select({ kind: 'attachment', id: a.id })}
                  className={`min-h-9 flex-1 rounded-md px-2 py-1 text-left hover:bg-surface-hover ${a.visible ? '' : 'opacity-50'}`}
                >
                  <span className="block truncate text-sm text-fg">{ASSET_MAP.get(a.assetId)?.name ?? `Missing asset “${a.assetId}”`}</span>
                  <span className="block truncate text-xs text-fg-muted">{jointRefLabel(a.target, limbs)}</span>
                </button>
                <button
                  type="button"
                  data-testid={`item-visible-${i}`}
                  aria-pressed={a.visible}
                  onClick={() => setAttachmentVisible(a.id, !a.visible)}
                  className="h-9 rounded-md px-2 text-xs text-fg-muted hover:bg-surface-hover"
                >
                  {a.visible ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  data-testid={`item-remove-${i}`}
                  aria-label={`Remove ${ASSET_MAP.get(a.assetId)?.name ?? 'item'}`}
                  title="Remove from the figure (undo brings it back)"
                  onClick={() => deleteAttachment(a.id)}
                  className="h-9 w-9 rounded-md text-base text-fg-muted hover:bg-surface-hover hover:text-danger"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {ASSET_CATEGORIES.map((c) => (
        <section key={c.id} className="space-y-1">
          <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">{c.label}</h3>
          <ul className="space-y-0.5">
            {ASSETS.filter((a) => a.category === c.id).map((asset) => (
              <li key={asset.id}>
                <button
                  type="button"
                  data-testid={`asset-${asset.id}`}
                  onClick={() => addAttachment(asset.id)}
                  title={c.id === 'handheld' ? 'Adds to the selected hand, or the next free hand' : undefined}
                  className="w-full rounded-md px-3 py-1.5 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="block text-sm font-medium text-fg">{asset.name}</span>
                  <span className="block text-xs leading-snug text-fg-muted">{asset.description}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-xs leading-snug text-fg-subtle">Starter set of simple shapes; a fuller asset library arrives in a later phase.</p>
    </div>
  );
}
