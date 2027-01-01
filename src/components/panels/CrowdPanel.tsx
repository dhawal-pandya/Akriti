import { useState } from 'react';
import { CROWD_MAX } from '../../engine/crowd/crowdSpots';
import { addCrowd, CROWD_LIMITS, MAX_CROWDS, removeCrowd, setCrowdMirror, toggleCrowdFigure, updateCrowd, varyCrowd } from '../../features/crowd/crowdActions';
import { useCompositionStore } from '../../store/compositionStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { CrowdGroup } from '../../types/crowd';
import { AxisSlider } from '../controls/AxisSlider';

const HEADING = 'text-xs font-medium uppercase tracking-wider text-fg-subtle';
const SMALL_BUTTON = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent';

/**
 * Library → Scene → Crowd (Phase 15.9): hosts drawn as light copies of the
 * scene's own figures. Add a crowd of the figure in hand (or of those chosen
 * in the outline), then say how many, where, which way they face and how far
 * they turn from it; Vary draws it again, and the figures it copies can be
 * changed. Copies follow their figures and cannot be tapped.
 */
export function CrowdPanel() {
  const crowd = useCompositionStore((s) => s.crowd);
  const chosen = useWorkspaceStore((s) => s.figureGroup.length);
  const full = crowd.length >= MAX_CROWDS;
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="crowd-panel">
      <section className="space-y-2" aria-label="Crowds">
        <h3 className={HEADING}>Crowds</h3>
        <p className="text-xs leading-relaxed text-fg-subtle">
          A crowd fills the distance with copies of figures in this scene: pose a few fighters, then draw a host of them behind. The copies follow their figures, are lighter to draw, and cannot be selected.
        </p>
        <button type="button" className={`${SMALL_BUTTON} w-full`} data-testid="crowd-add" disabled={full} onClick={() => addCrowd()}>
          {chosen > 1 ? `Add a crowd of the ${chosen} chosen figures` : 'Add a crowd of this figure'}
        </button>
        {full && <p className="text-[11px] text-fg-subtle">A scene holds up to {MAX_CROWDS} crowds.</p>}
      </section>
      {crowd.length > 0 && (
        <ul className="space-y-3" data-testid="crowd-list">
          {crowd.map((g, i) => (
            <CrowdRow key={g.id} group={g} index={i} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CrowdRow({ group: g, index }: { group: CrowdGroup; index: number }) {
  const figures = useCompositionStore((s) => s.figures);
  const [open, setOpen] = useState(true);
  return (
    <li className="rounded-md border border-line" data-testid={`crowd-${index}`} data-count={g.count} data-of={g.of.length}>
      <div className="flex items-center gap-1 px-2 py-1.5">
        <button type="button" className="min-h-8 min-w-0 flex-1 truncate rounded px-1 text-left text-sm text-fg hover:bg-surface-hover" aria-expanded={open} onClick={() => setOpen(!open)} data-testid={`crowd-toggle-${index}`}>
          {g.name} <span className="text-xs text-fg-subtle">· {g.count}</span>
        </button>
        <button type="button" className={SMALL_BUTTON} data-testid={`crowd-vary-${index}`} title="Draw it again: other places, turns and copies" onClick={() => varyCrowd(g.id)}>
          Vary
        </button>
        <button type="button" className={SMALL_BUTTON} data-testid={`crowd-remove-${index}`} title="Remove (undo brings it back)" onClick={() => removeCrowd(g.id)}>
          Remove
        </button>
      </div>
      {open && (
        <div className="space-y-3 border-t border-line px-3 py-2">
          <fieldset className="space-y-1">
            <legend className="text-xs text-fg-muted">Copies of</legend>
            <div className="flex flex-wrap gap-1">
              {figures.map((f, k) => {
                const on = g.of.includes(f.id);
                return (
                  <label key={f.id} className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs ${on ? 'border-accent text-fg' : 'border-line text-fg-muted'}`}>
                    <input type="checkbox" className="accent-accent" checked={on} disabled={on && g.of.length === 1} onChange={() => toggleCrowdFigure(g.id, f.id)} data-testid={`crowd-${index}-of-${k}`} />
                    {f.name}
                  </label>
                );
              })}
            </div>
          </fieldset>
          <AxisSlider testId={`crowd-${index}-count`} label="How many" unit="" min={0} max={CROWD_MAX} step={1} value={g.count} onChange={(count) => updateCrowd(g.id, { count })} />
          <AxisSlider testId={`crowd-${index}-x`} label="Middle, left to right" unit="m" min={-CROWD_LIMITS.at} max={CROWD_LIMITS.at} step={0.5} value={g.at[0]} onChange={(x) => updateCrowd(g.id, { at: [x, g.at[1]] })} />
          <AxisSlider testId={`crowd-${index}-z`} label="Middle, near to far" unit="m" min={-CROWD_LIMITS.at} max={CROWD_LIMITS.at} step={0.5} value={-g.at[1]} onChange={(z) => updateCrowd(g.id, { at: [g.at[0], -z] })} />
          <AxisSlider testId={`crowd-${index}-width`} label="Across" unit="m" min={CROWD_LIMITS.width[0]} max={CROWD_LIMITS.width[1]} step={0.5} value={g.width} onChange={(width) => updateCrowd(g.id, { width })} />
          <AxisSlider testId={`crowd-${index}-depth`} label="Deep" unit="m" min={CROWD_LIMITS.depth[0]} max={CROWD_LIMITS.depth[1]} step={0.5} value={g.depth} onChange={(depth) => updateCrowd(g.id, { depth })} />
          <AxisSlider testId={`crowd-${index}-facing`} label="Facing" min={-180} max={180} step={5} value={g.facing} onChange={(facing) => updateCrowd(g.id, { facing })} />
          <AxisSlider testId={`crowd-${index}-spread`} label="Turned either way, up to" min={CROWD_LIMITS.spread[0]} max={CROWD_LIMITS.spread[1]} step={1} value={g.spread} onChange={(spread) => updateCrowd(g.id, { spread })} />
          <p className="text-[11px] text-fg-subtle">Facing 0° is towards you as you look at the scene from the front, 90° towards your right. Near to far counts away from you.</p>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input type="checkbox" className="accent-accent" checked={g.mirror} onChange={(e) => setCrowdMirror(g.id, e.target.checked)} data-testid={`crowd-${index}-mirror`} />
            Mirror half of them (a right-handed blow becomes a left-handed one)
          </label>
        </div>
      )}
    </li>
  );
}
