import { useWorkspaceStore } from '../../store/workspaceStore';
import { Icon } from '../common/Icon';

/**
 * Explicit Camera / Edit switch so camera gestures and joint manipulation
 * never compete (especially on touch screens).
 */
export function ModeSwitch() {
  const mode = useWorkspaceStore((s) => s.mode);
  const setMode = useWorkspaceStore((s) => s.setMode);
  const btn = (active: boolean) =>
    `flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors ${
      active ? 'bg-accent text-accent-fg' : 'text-fg-muted hover:text-fg'
    }`;
  return (
    <div
      role="radiogroup"
      aria-label="Interaction mode"
      className="pointer-events-auto absolute top-3 left-3 z-10 flex gap-0.5 rounded-lg border border-line bg-surface/90 p-1 shadow-lg backdrop-blur"
    >
      <button type="button" role="radio" aria-checked={mode === 'camera'} data-testid="mode-camera" onClick={() => setMode('camera')} className={btn(mode === 'camera')}>
        <Icon name="camera" width={18} height={18} />
        Camera
      </button>
      <button type="button" role="radio" aria-checked={mode === 'edit'} data-testid="mode-edit" onClick={() => setMode('edit')} className={btn(mode === 'edit')}>
        <Icon name="pose" width={18} height={18} />
        Edit
      </button>
    </div>
  );
}
