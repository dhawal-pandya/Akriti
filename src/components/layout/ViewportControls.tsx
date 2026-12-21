import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';
import { ViewsMenu } from './ViewsMenu';

/** Floating viewport toolbar — reachable by thumb on mobile, unobtrusive on desktop. */
export function ViewportControls() {
  const showSkeleton = useWorkspaceStore((s) => s.showSkeleton);
  const toggleSkeleton = useWorkspaceStore((s) => s.toggleSkeleton);
  const showGrid = useWorkspaceStore((s) => s.showGrid);
  const toggleGrid = useWorkspaceStore((s) => s.toggleGrid);
  const materialMode = useWorkspaceStore((s) => s.materialMode);
  const setMaterialMode = useWorkspaceStore((s) => s.setMaterialMode);
  const requestCameraReset = useWorkspaceStore((s) => s.requestCameraReset);

  return (
    <div
      role="toolbar"
      aria-label="Viewport"
      className="pointer-events-auto absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg border border-line bg-surface/90 p-1 shadow-lg backdrop-blur"
    >
      <IconButton icon="reset" label="Reset camera" onClick={requestCameraReset} data-testid="camera-reset" />
      <ViewsMenu />
      <IconButton icon="bones" label="Show skeleton" active={showSkeleton} onClick={toggleSkeleton} data-testid="skeleton-toggle" />
      <IconButton icon="grid" label="Show grid" active={showGrid} onClick={toggleGrid} data-testid="grid-toggle" />
      <IconButton
        icon="sphere"
        label={materialMode === 'clay' ? 'Show textured material' : 'Show clay material'}
        active={materialMode === 'textured'}
        onClick={() => setMaterialMode(materialMode === 'clay' ? 'textured' : 'clay')}
        data-testid="material-toggle"
      />
    </div>
  );
}
