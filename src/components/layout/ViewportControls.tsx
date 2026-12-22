import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';
import { ViewsMenu } from './ViewsMenu';

/**
 * Floating viewport toolbar, reachable by thumb on mobile: reset the camera and
 * named views. Material is in Body → Skin, the grid in Scene, the skeleton in Settings.
 */
export function ViewportControls() {
  const requestCameraReset = useWorkspaceStore((s) => s.requestCameraReset);
  return (
    <div
      role="toolbar"
      aria-label="Viewport"
      className="pointer-events-auto absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-line bg-surface/90 p-1 shadow-lg backdrop-blur"
    >
      <IconButton icon="reset" label="Reset camera" onClick={requestCameraReset} data-testid="camera-reset" />
      <ViewsMenu />
    </div>
  );
}
