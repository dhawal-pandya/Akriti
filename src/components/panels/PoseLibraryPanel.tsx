import { useState } from 'react';
import { POSE_CATEGORIES, POSE_PRESETS, presetPoseData, type PosePresetCategory } from '../../data/presets/poses';
import { applyPoseData, mirrorWholePose, resetWholePose } from '../../features/posing/poseActions';
import { exportPoseFile, importPoseText } from '../../features/projects/projectService';
import { Button } from '../common/Button';
import { pickJsonFile } from '../common/FilePicker';
import { useFigureStore } from '../../store/figureStore';

/**
 * Poses tab: whole-pose actions and bundled presets. Applying a preset copies
 * its data into the figure (one undo step); it stays fully editable.
 */
export function PosesTab() {
  const [category, setCategory] = useState<PosePresetCategory>('basic');
  const [lastApplied, setLastApplied] = useState<string | null>(null);
  const presets = POSE_PRESETS.filter((p) => p.category === category);

  return (
    <>
      <div className="shrink-0 space-y-2 border-b border-line px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          <Button data-testid="reset-pose" onClick={resetWholePose} title="All joints and the hips back to rest">
            Reset pose
          </Button>
          <Button data-testid="mirror-pose" onClick={mirrorWholePose} title="Swap left and right (arms and items too)">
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
                // Per-body values: contacts (palms together, hands on thighs) depend on proportions.
                applyPoseData(presetPoseData(p, useFigureStore.getState().bodyModelId), { ground: p.ground });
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
    </>
  );
}
