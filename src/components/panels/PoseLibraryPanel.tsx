import { useState } from 'react';
import { POSE_CATEGORIES, POSE_PRESETS, type PosePresetCategory } from '../../data/presets/poses';
import { applyPoseData, mirrorWholePose, resetWholePose } from '../../features/posing/poseActions';
import { exportPoseFile, importPoseText } from '../../features/projects/projectService';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { Button } from '../common/Button';
import { pickJsonFile } from '../common/FilePicker';
import { IconButton } from '../common/IconButton';

/**
 * Pose library: whole-pose actions and bundled presets. Applying a preset
 * copies its data into the figure (one undo step); it stays fully editable.
 * Left sidebar on desktop, bottom sheet on mobile.
 */
export function PoseLibraryPanel() {
  const open = useWorkspaceStore((s) => s.libraryOpen);
  const setOpen = useWorkspaceStore((s) => s.setLibraryOpen);
  const [category, setCategory] = useState<PosePresetCategory>('basic');
  const [lastApplied, setLastApplied] = useState<string | null>(null);

  if (!open) return null;
  const presets = POSE_PRESETS.filter((p) => p.category === category);

  return (
    <aside
      data-testid="pose-library"
      aria-label="Pose library"
      className="order-last flex max-h-[52%] shrink-0 flex-col rounded-t-xl border-t border-line bg-surface shadow-[0_-8px_24px_rgba(0,0,0,0.25)] md:order-first md:max-h-none md:w-72 md:rounded-none md:border-t-0 md:border-r md:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-line px-4 py-0.5">
        <h2 className="text-sm font-semibold text-fg">Poses</h2>
        <IconButton icon="close" label="Close pose library" onClick={() => setOpen(false)} />
      </div>

      <div className="shrink-0 space-y-2 border-b border-line px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          <Button data-testid="reset-pose" onClick={resetWholePose} title="All joints and the hips back to rest">
            Reset pose
          </Button>
          <Button data-testid="mirror-pose" onClick={mirrorWholePose} title="Swap left and right">
            Mirror
          </Button>
          <Button data-testid="export-pose" onClick={exportPoseFile} title="Download this pose as a .pose.json file">
            Export
          </Button>
          <Button
            data-testid="import-pose"
            title="Apply a .pose.json file to this figure"
            onClick={async () => {
              const text = await pickJsonFile();
              if (text !== null) importPoseText(text);
            }}
          >
            Import…
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label="Pose categories" className="flex shrink-0 gap-1 overflow-x-auto border-b border-line px-3 py-2 [scrollbar-width:none]">
        {POSE_CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={category === c.id}
            data-testid={`pose-category-${c.id}`}
            onClick={() => setCategory(c.id)}
            className={`h-8 shrink-0 rounded-full px-3 text-xs font-medium ${
              category === c.id ? 'bg-accent text-accent-fg' : 'text-fg-muted hover:bg-surface-hover hover:text-fg'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-2 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]" role="tabpanel">
        {presets.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              data-testid={`preset-${p.id}`}
              onClick={() => {
                applyPoseData(p.pose, { ground: p.ground });
                setLastApplied(p.id);
              }}
              className={`w-full rounded-md px-3 py-2 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent ${
                lastApplied === p.id ? 'bg-surface-active' : ''
              }`}
            >
              <span className="block text-sm font-medium text-fg">{p.name}</span>
              <span className="block text-xs leading-snug text-fg-muted">{p.description}</span>
              {p.note && <span className="mt-0.5 block text-[11px] italic leading-snug text-fg-subtle">{p.note}</span>}
            </button>
          </li>
        ))}
      </ul>
    </aside>
  );
}
