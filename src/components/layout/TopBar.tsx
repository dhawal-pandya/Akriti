import { useHistoryStore, redo, undo } from '../../store/historyStore';
import { useProjectStore, type SaveStatus } from '../../store/projectStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Icon } from '../common/Icon';
import { IconButton } from '../common/IconButton';

const STATUS_TEXT: Record<SaveStatus, string> = {
  // Before the first change: a promise, not a warning (post-roadmap review #6).
  new: 'Saves automatically on this device',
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
    <span data-testid="save-status" data-status={status} title={message ?? STATUS_TEXT[status]} className={`text-xs ${bad ? 'text-danger' : 'text-fg-subtle'} ${className}`}>
      {status === 'new' ? (
        <>
          <span className="hidden sm:inline">{STATUS_TEXT.new}</span>
          <span className="sm:hidden">Auto-saves</span>
        </>
      ) : (
        STATUS_TEXT[status]
      )}
    </span>
  );
}

export function TopBar() {
  const theme = useWorkspaceStore((s) => s.theme);
  const toggleTheme = useWorkspaceStore((s) => s.toggleTheme);
  const settingsOpen = useWorkspaceStore((s) => s.settingsOpen);
  const openSettings = useWorkspaceStore((s) => s.openSettings);
  const projectName = useProjectStore((s) => s.name);
  const canUndo = useHistoryStore((s) => s.past.length > 0);
  const canRedo = useHistoryStore((s) => s.future.length > 0);

  return (
    <header data-testid="top-bar" data-project-name={projectName} className="flex h-14 shrink-0 items-center gap-1 border-b border-line bg-surface px-1.5 pt-[env(safe-area-inset-top)] sm:gap-2 sm:px-3">
      <div className="flex min-w-0 items-baseline gap-2 px-1.5">
        <h1 className="font-display text-lg font-semibold tracking-wide text-fg">Akriti</h1>
        <SaveStatusText className="truncate" />
      </div>

      <div className="ml-auto flex items-center">
        <IconButton icon="undo" label="Undo (Ctrl Z)" onClick={() => undo()} disabled={!canUndo} data-testid="undo" />
        <IconButton icon="redo" label="Redo (Ctrl Shift Z)" onClick={() => redo()} disabled={!canRedo} data-testid="redo" />
        <span className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden />
        <a
          href={`${import.meta.env.BASE_URL}gallery/`}
          aria-label="Gallery"
          title="Gallery"
          className="inline-flex h-11 w-11 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
          data-testid="gallery-link"
        >
          <Icon name="gallery" />
        </a>
        <IconButton
          icon={theme === 'dark' ? 'sun' : 'moon'}
          label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={toggleTheme}
          data-testid="theme-toggle"
        />
        <IconButton icon="settings" label="Settings" active={!!settingsOpen} onClick={() => openSettings()} data-testid="settings-toggle" />
      </div>
    </header>
  );
}
