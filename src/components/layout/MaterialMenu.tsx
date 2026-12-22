import { useEffect, useRef, useState } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { IconButton } from '../common/IconButton';
import { Segmented } from '../controls/Segmented';
import { SkinColourControl } from '../controls/SkinColourControl';

/**
 * The figure's look, from the viewport toolbar: clay or textured material,
 * and the skin colour (which applies in both).
 */
export function MaterialMenu() {
  const [open, setOpen] = useState(false);
  const materialMode = useWorkspaceStore((s) => s.materialMode);
  const setMaterialMode = useWorkspaceStore((s) => s.setMaterialMode);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <IconButton
        icon="sphere"
        label="Material and skin colour"
        active={open || materialMode === 'textured'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        data-testid="material-menu"
      />
      {open && (
        <div
          role="dialog"
          aria-label="Material and skin colour"
          data-testid="material-panel"
          className="absolute bottom-full right-0 mb-2 w-72 max-w-[calc(100vw-1.5rem)] space-y-3 rounded-lg border border-line bg-surface p-3 shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-fg-muted">Material</span>
            <Segmented
              label="Material"
              value={materialMode}
              onChange={setMaterialMode}
              options={[
                { value: 'clay', label: 'Clay', testId: 'material-clay' },
                { value: 'textured', label: 'Textured', testId: 'material-textured' },
              ]}
            />
          </div>
          <SkinColourControl />
        </div>
      )}
    </div>
  );
}
