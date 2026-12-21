import { useHistoryStore, redo, undo } from '../../store/historyStore';
import { useProjectStore, type SaveStatus } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Icon } from '../common/Icon';
import { IconButton } from '../common/IconButton';
import { BodyModelSelect } from '../controls/BodyModelSelect';

const STATUS_TEXT: Record<SaveStatus, string> = {
  new: 'Not saved yet',
  unsaved: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Save failed',
  unavailable: 'Not saving',
};

export function SaveStatusText({ className = '' }: { className?: string }) {
  const status = useProjectStore((s) => s.status);
  const message = useProjectStore((s) => s.statusMessage);
  const bad = status === 'error' || status === 'unavailable';
  return (
    <span data-testid="save-status" data-status={status} title={message ?? undefined} className={`text-xs ${bad ? 'text-danger' : 'text-fg-subtle'} ${className}`}>
      {STATUS_TEXT[status]}
    </span>
  );
}

export function TopBar({ onOpenProjects }: { onOpenProjects: () => void }) {
  const theme = useWorkspaceStore((s) => s.theme);
  const toggleTheme = useWorkspaceStore((s) => s.toggleTheme);
  const inspectorOpen = useWorkspaceStore((s) => s.inspectorOpen);
  const setInspectorOpen = useWorkspaceStore((s) => s.setInspectorOpen);
  const libraryOpen = useWorkspaceStore((s) => s.libraryOpen);
  const setLibraryOpen = useWorkspaceStore((s) => s.setLibraryOpen);
  const projectName = useProjectStore((s) => s.name);
  const canUndo = useHistoryStore((s) => s.past.length > 0);
  const canRedo = useHistoryStore((s) => s.future.length > 0);

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-1.5 pt-[env(safe-area-inset-top)] sm:gap-2 sm:px-3">
      <h1 className="sr-only px-1 font-display text-lg font-semibold tracking-wide text-fg md:not-sr-only">Akriti</h1>

      <button
        type="button"
        data-testid="project-menu"
        onClick={onOpenProjects}
        className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent md:max-w-xs md:flex-none"
        aria-label={`Projects — current: ${projectName}`}
      >
        <Icon name="folder" className="shrink-0 text-fg-muted" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-fg" data-testid="project-name">
            {projectName}
          </span>
          <SaveStatusText className="block truncate leading-tight" />
        </span>
        <Icon name="chevronDown" width={16} height={16} className="shrink-0 text-fg-subtle" />
      </button>

      <div className="ml-auto flex items-center">
        <IconButton icon="undo" label="Undo" onClick={() => undo()} disabled={!canUndo} data-testid="undo" />
        <IconButton icon="redo" label="Redo" onClick={() => redo()} disabled={!canRedo} data-testid="redo" />
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden />
        <div className="hidden md:block">
          <BodyModelSelect id="body-model" testId="body-model-select" />
        </div>
        <IconButton
          icon={theme === 'dark' ? 'sun' : 'moon'}
          label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={toggleTheme}
          data-testid="theme-toggle"
        />
        <IconButton
          icon="library"
          label={libraryOpen ? 'Close library' : 'Open library (poses, arms, items)'}
          active={libraryOpen}
          onClick={() => setLibraryOpen(!libraryOpen)}
          data-testid="library-toggle"
        />
        <IconButton
          icon="inspect"
          label={inspectorOpen ? 'Close inspector' : 'Open inspector'}
          active={inspectorOpen}
          onClick={() => setInspectorOpen(!inspectorOpen)}
          data-testid="inspector-toggle"
        />
      </div>
    </header>
  );
}
