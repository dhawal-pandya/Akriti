import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';
import { NARROW, useMediaQuery } from '../common/useMediaQuery';
import { ViewsMenu } from './ViewsMenu';

/**
 * Floating viewport toolbar, reachable by thumb on mobile: the library, reset
 * the camera and named views, each with a word under its icon (post-roadmap
 * review #5: Reset view's arrow had read as Undo). Material is in Body → Skin, the grid in Scene, the skeleton in Settings.
 */
export function ViewportControls({ camera = true }: { camera?: boolean }) {
  const requestCameraReset = useWorkspaceStore((s) => s.requestCameraReset);
  const libraryOpen = useWorkspaceStore((s) => s.libraryOpen);
  const setLibraryOpen = useWorkspaceStore((s) => s.setLibraryOpen);
  // With a sheet open on a phone, icons only: a lower bar over the smaller view.
  const narrow = useMediaQuery(NARROW);
  const compact = useWorkspaceStore((s) => narrow && (s.libraryOpen || (s.inspectorOpen && s.mode === 'edit')));
  return (
    <div
      role="toolbar"
      aria-label="Viewport"
      className="pointer-events-auto absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-line bg-surface/90 p-1 shadow-lg backdrop-blur"
    >
      <IconButton
        icon="library"
        label={libraryOpen ? 'Close library' : 'Open library (body, poses, items, scene)'}
        caption={compact ? undefined : 'Library'}
        active={libraryOpen}
        onClick={() => setLibraryOpen(!libraryOpen)}
        data-testid="library-toggle"
      />
      {camera && (
        <>
          <span className="mx-0.5 h-6 w-px bg-line" aria-hidden />
          <IconButton icon="frame" label="Reset view: frame the figure from the front" caption={compact ? undefined : 'Reset view'} onClick={requestCameraReset} data-testid="camera-reset" />
          <ViewsMenu compact={compact} />
        </>
      )}
    </div>
  );
}
