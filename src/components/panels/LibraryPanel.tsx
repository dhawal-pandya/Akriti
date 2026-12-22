import { useWorkspaceStore, type LibraryTab } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';
import { ArmsTab } from './ArmsTab';
import { BodyTab } from './BodyTab';
import { ItemsTab } from './ItemsTab';
import { MudrasTab } from './MudrasTab';
import { PosesTab } from './PoseLibraryPanel';
import { SceneTab } from './SceneTab';

const TABS: { id: LibraryTab; label: string }[] = [
  { id: 'poses', label: 'Poses' },
  { id: 'mudras', label: 'Mudras' },
  { id: 'arms', label: 'Arms' },
  { id: 'items', label: 'Items' },
  { id: 'body', label: 'Body' },
  { id: 'scene', label: 'Scene' },
];

/**
 * The library: poses, mudras, the figure's arms, attachable items, the body, and the scene. Left sidebar on
 * desktop, bottom sheet on mobile (one sheet at a time — docs/MOBILE_UX.md).
 */
export function LibraryPanel() {
  const open = useWorkspaceStore((s) => s.libraryOpen);
  const setOpen = useWorkspaceStore((s) => s.setLibraryOpen);
  const tab = useWorkspaceStore((s) => s.libraryTab);
  const setTab = useWorkspaceStore((s) => s.setLibraryTab);

  if (!open) return null;

  return (
    <aside
      data-testid="pose-library"
      aria-label="Library"
      className="order-last flex max-h-[52%] shrink-0 flex-col rounded-t-xl border-t border-line bg-surface shadow-[0_-8px_24px_rgba(0,0,0,0.25)] md:order-first md:max-h-none md:w-80 md:rounded-none md:border-t-0 md:border-r md:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-line pl-2 pr-2">
        <div role="tablist" aria-label="Library sections" className="flex min-w-0 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              data-testid={`library-tab-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`h-11 shrink-0 border-b-2 px-1.5 text-[13px] font-semibold ${
                tab === t.id ? 'border-accent text-fg' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <IconButton icon="close" label="Close library" onClick={() => setOpen(false)} />
      </div>
      {tab === 'poses' && <PosesTab />}
      {tab === 'mudras' && <MudrasTab />}
      {tab === 'arms' && <ArmsTab />}
      {tab === 'items' && <ItemsTab />}
      {tab === 'body' && <BodyTab />}
      {tab === 'scene' && <SceneTab />}
    </aside>
  );
}
