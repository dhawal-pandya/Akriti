import { useWorkspaceStore } from '../../store/workspaceStore';

const MODES = {
  camera: { emoji: '📷', label: 'Camera mode: drag to look around. Tap for Edit mode (E).' },
  edit: { emoji: '✋', label: 'Edit mode: drag to pose. Tap for Camera mode (C).' },
} as const;

/**
 * One tap toggles Camera and Edit, so camera gestures and posing never compete
 * (especially on touch screens). It shows the current mode.
 */
export function ModeSwitch() {
  const mode = useWorkspaceStore((s) => s.mode);
  const toggleMode = useWorkspaceStore((s) => s.toggleMode);
  const m = MODES[mode];
  return (
    <button
      type="button"
      role="switch"
      aria-checked={mode === 'edit'}
      aria-label={m.label}
      title={m.label}
      data-testid="mode-toggle"
      data-mode={mode}
      onClick={toggleMode}
      className={`pointer-events-auto absolute top-3 left-3 z-10 flex h-12 w-12 items-center justify-center rounded-full border bg-surface/90 text-2xl leading-none shadow-lg backdrop-blur transition-colors hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent ${
        mode === 'edit' ? 'border-accent ring-2 ring-accent' : 'border-line'
      }`}
    >
      <span aria-hidden>{m.emoji}</span>
    </button>
  );
}
