import { useState } from 'react';
import { ASSET_MAP } from '../../data/assets/catalogue';
import { getBodyModel } from '../../data/models/bodyModels';
import { BACKGROUND_SWATCHES, LIGHTING_PRESETS } from '../../data/defaults/lighting';
import { activateFigure, addFigure, duplicateFigure, removeFigure, renameFigure, selectAllFigures, toggleInGroup } from '../../features/figures/compositionActions';
import { jointRefLabel } from '../../features/figures/labels';
import { limbLabel } from '../../features/figures/limbActions';
import { figureLimit, pickFigureData, useCompositionStore } from '../../store/compositionStore';
import { useShallow } from 'zustand/react/shallow';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore, type FloorStyle, type Guides } from '../../store/workspaceStore';
import type { FigureData } from '../../types/figure';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';

const HEADING = 'text-xs font-medium uppercase tracking-wider text-fg-subtle';
const SMALL_BUTTON = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent';

/**
 * The scene (Phase 6): its figures as an outline (each with its arms and items),
 * the scene's items, then the scene's look and the guides.
 */
export function SceneTab() {
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
      <FigureOutline />
      <SceneLook />
      <GuideControls />
    </div>
  );
}

function FigureOutline() {
  const figures = useCompositionStore((s) => s.figures);
  const activeId = useCompositionStore((s) => s.activeId);
  const parked = useCompositionStore((s) => s.parked);
  const live = useFigureStore(useShallow(pickFigureData));
  const sceneObjects = useFigureStore((s) => s.sceneObjects);
  const group = useWorkspaceStore((s) => s.figureGroup);
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const limit = figureLimit();
  const full = figures.length >= limit;

  const selectFigure = (id: string) => {
    activateFigure(id);
    select({ kind: 'figure' });
  };
  const selectItem = (figureId: string, itemId: string) => {
    activateFigure(figureId);
    select({ kind: 'attachment', id: itemId });
  };

  return (
    <section className="space-y-2" aria-label="Figures in the scene">
      <div className="flex items-center justify-between gap-2">
        <h3 className={HEADING}>
          Figures <span className="normal-case tracking-normal">({figures.length} of {limit})</span>
        </h3>
        {figures.length > 1 && (
          <button type="button" className={SMALL_BUTTON} data-testid="select-all-figures" onClick={selectAllFigures}>
            Select all
          </button>
        )}
      </div>
      <ul className="space-y-1" data-testid="figure-outline">
        {figures.map((f, i) => {
          const data: FigureData | undefined = f.id === activeId ? live : parked[f.id];
          if (!data) return null;
          const isActive = f.id === activeId;
          const selected = (isActive && selection?.kind === 'figure') || group.includes(f.id);
          return (
            <FigureRow
              key={f.id}
              index={i}
              id={f.id}
              name={f.name}
              data={data}
              active={isActive}
              selected={selected}
              grouped={group.includes(f.id)}
              canGroup={!isActive && figures.length > 1}
              canRemove={figures.length > 1}
              canDuplicate={!full}
              selectedItem={isActive && selection?.kind === 'attachment' ? selection.id : null}
              onSelect={() => selectFigure(f.id)}
              onSelectItem={(itemId) => selectItem(f.id, itemId)}
            />
          );
        })}
      </ul>
      <button type="button" data-testid="add-figure" disabled={full} onClick={() => addFigure()} className={`${SMALL_BUTTON} w-full`}>
        + Add figure
      </button>
      {full && limit === 1 && (
        <p className="text-xs text-fg-muted" data-testid="figure-limit-note">
          Phones edit one figure at a time. Projects made on a laptop keep all their figures here.
        </p>
      )}
      {sceneObjects.length > 0 && (
        <div className="pt-1">
          <h4 className="text-xs text-fg-muted">Free in the scene</h4>
          <ul className="mt-1 space-y-0.5" data-testid="scene-object-outline">
            {sceneObjects.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => select({ kind: 'attachment', id: o.id })}
                  className={`min-h-8 w-full truncate rounded-md px-2 text-left text-sm hover:bg-surface-hover ${selection?.kind === 'attachment' && selection.id === o.id ? 'bg-surface-active' : ''} ${o.visible ? 'text-fg' : 'text-fg-muted'}`}
                >
                  {ASSET_MAP.get(o.assetId)?.name ?? o.assetId}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

interface FigureRowProps {
  index: number;
  id: string;
  name: string;
  data: FigureData;
  active: boolean;
  selected: boolean;
  grouped: boolean;
  canGroup: boolean;
  canRemove: boolean;
  canDuplicate: boolean;
  selectedItem: string | null;
  onSelect: () => void;
  onSelectItem: (id: string) => void;
}

function FigureRow({ index, id, name, data, active, selected, grouped, canGroup, canRemove, canDuplicate, selectedItem, onSelect, onSelectItem }: FigureRowProps) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const body = getBodyModel(data.bodyModelId)?.name ?? data.bodyModelId;
  const children = data.limbs.length + data.attachments.length;

  return (
    <li className={`rounded-md border ${selected ? 'border-accent' : 'border-line'}`} data-testid={`figure-row-${index}`} data-active={active || undefined}>
      <div className="flex items-center gap-1 p-1">
        <button
          type="button"
          aria-label={open ? `Collapse ${name}` : `Expand ${name}`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          disabled={!children}
          className="h-8 w-6 shrink-0 rounded text-xs text-fg-muted hover:bg-surface-hover disabled:opacity-30"
          data-testid={`figure-expand-${index}`}
        >
          {open ? '▾' : '▸'}
        </button>
        {editing ? (
          <form
            className="min-w-0 flex-1"
            onSubmit={(e) => {
              e.preventDefault();
              renameFigure(id, draft);
              setEditing(false);
            }}
          >
            <input
              autoFocus
              aria-label="Figure name"
              data-testid={`figure-name-input-${index}`}
              value={draft}
              maxLength={60}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => {
                renameFigure(id, draft);
                setEditing(false);
              }}
              className="h-8 w-full rounded border border-line bg-surface-raised px-2 text-sm text-fg"
            />
          </form>
        ) : (
          <button type="button" data-testid={`figure-select-${index}`} onClick={onSelect} onDoubleClick={() => setEditing(true)} className="min-h-8 min-w-0 flex-1 rounded px-1 text-left hover:bg-surface-hover">
            <span className="block truncate text-sm font-medium text-fg">
              {name}
              {active && <span className="ml-1.5 text-xs font-normal text-accent">editing</span>}
            </span>
            <span className="block truncate text-xs text-fg-muted">
              {body}
              {(data.transform.scale ?? 1) !== 1 ? ` · ${(data.transform.scale ?? 1).toFixed(2)}×` : ''}
            </span>
          </button>
        )}
        {canGroup && (
          <label className="flex h-8 items-center gap-1 rounded px-1 text-xs text-fg-muted hover:bg-surface-hover" title="Move together with the figure being edited">
            <input type="checkbox" checked={grouped} onChange={() => toggleInGroup(id)} data-testid={`figure-group-${index}`} className="accent-accent" />
            With
          </label>
        )}
      </div>
      <div className="flex flex-wrap gap-1 px-1 pb-1">
        <button
          type="button"
          className={SMALL_BUTTON}
          data-testid={`figure-rename-${index}`}
          onClick={() => {
            setDraft(name);
            setEditing(true);
          }}
        >
          Rename
        </button>
        <button type="button" className={SMALL_BUTTON} disabled={!canDuplicate} data-testid={`figure-duplicate-${index}`} onClick={() => duplicateFigure(id)}>
          Duplicate
        </button>
        <button type="button" className={SMALL_BUTTON} disabled={!canRemove} data-testid={`figure-remove-${index}`} title="Remove (undo brings it back)" onClick={() => removeFigure(id)}>
          Remove
        </button>
      </div>
      {open && children > 0 && (
        <ul className="border-t border-line px-2 py-1" data-testid={`figure-children-${index}`}>
          {data.limbs.map((l) => (
            <li key={l.id} className={`truncate py-0.5 pl-6 text-xs ${l.visible ? 'text-fg' : 'text-fg-muted'}`}>
              {limbLabel(l, data.limbs)}
            </li>
          ))}
          {data.attachments.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => onSelectItem(a.id)}
                className={`w-full truncate rounded py-0.5 pl-6 text-left text-xs hover:bg-surface-hover ${selectedItem === a.id ? 'bg-surface-active' : ''} ${a.visible ? 'text-fg' : 'text-fg-muted'}`}
              >
                {ASSET_MAP.get(a.assetId)?.name ?? a.assetId} <span className="text-fg-subtle">· {jointRefLabel(a.target, data.limbs)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function SceneLook() {
  const lighting = useWorkspaceStore((s) => s.lighting);
  const intensity = useWorkspaceStore((s) => s.lightIntensity);
  const background = useWorkspaceStore((s) => s.background);
  const floor = useWorkspaceStore((s) => s.floor);
  const showGrid = useWorkspaceStore((s) => s.showGrid);
  const w = useWorkspaceStore.getState();
  const preset = LIGHTING_PRESETS.find((p) => p.id === lighting);

  return (
    <section className="space-y-3" aria-label="Scene look">
      <h3 className={HEADING}>Lighting</h3>
      <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="Lighting preset">
        {LIGHTING_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={lighting === p.id}
            title={p.description}
            data-testid={`lighting-${p.id}`}
            onClick={() => w.setLighting(p.id)}
            className={`h-9 rounded-md text-xs font-medium ${lighting === p.id ? 'bg-accent text-accent-fg' : 'border border-line text-fg-muted hover:text-fg'}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      {preset && <p className="text-xs text-fg-muted">{preset.description}</p>}
      <AxisSlider testId="light-intensity" label="Strength" unit="×" step={0.05} min={0.4} max={1.6} value={intensity} onChange={(v) => w.setLightIntensity(v)} />

      <h3 className={HEADING}>Background</h3>
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Background colour">
        <button
          type="button"
          role="radio"
          aria-checked={background === null}
          data-testid="background-theme"
          onClick={() => w.setBackground(null)}
          className={`h-8 rounded-md px-2 text-xs ${background === null ? 'bg-accent text-accent-fg' : 'border border-line text-fg-muted hover:text-fg'}`}
        >
          Theme
        </button>
        {BACKGROUND_SWATCHES.map((b) => (
          <button
            key={b.colour}
            type="button"
            role="radio"
            aria-checked={background === b.colour}
            aria-label={b.label}
            title={b.label}
            data-testid={`background-${b.colour.slice(1)}`}
            onClick={() => w.setBackground(b.colour)}
            className={`h-8 w-8 rounded-md border ${background === b.colour ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : 'border-line'}`}
            style={{ background: b.colour }}
          />
        ))}
        <label className="flex h-8 items-center gap-1 rounded-md border border-line px-1.5 text-xs text-fg-muted" title="Any colour">
          <input type="color" aria-label="Custom background colour" data-testid="background-custom" value={background ?? '#808080'} onChange={(e) => w.setBackground(e.target.value)} className="h-5 w-6 cursor-pointer bg-transparent" />
          Custom
        </label>
      </div>

      <h3 className={HEADING}>Floor</h3>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented<FloorStyle>
          label="Floor"
          value={floor}
          onChange={(f) => w.setFloor(f)}
          options={[
            { value: 'shadow', label: 'Shadows', testId: 'floor-shadow' },
            { value: 'solid', label: 'Solid', testId: 'floor-solid' },
            { value: 'none', label: 'None', testId: 'floor-none' },
          ]}
        />
        <label className="flex h-8 items-center gap-1.5 text-xs text-fg">
          <input type="checkbox" checked={showGrid} onChange={(e) => w.setShowGrid(e.target.checked)} data-testid="scene-grid" className="accent-accent" />
          Grid
        </label>
      </div>
    </section>
  );
}

const GUIDES: { key: keyof Guides; label: string; hint: string }[] = [
  { key: 'measure', label: 'Measure', hint: 'Tap two points on a body or the floor' },
  { key: 'angles', label: 'Joint angles', hint: 'The angle at the selected joint' },
  { key: 'heights', label: 'Heights', hint: 'Each figure’s height beside it' },
];

function GuideControls() {
  const guides = useWorkspaceStore((s) => s.guides);
  const setGuide = useWorkspaceStore((s) => s.setGuide);
  return (
    <section className="space-y-2" aria-label="Guides">
      <h3 className={HEADING}>Guides</h3>
      {GUIDES.map((g) => (
        <label key={g.key} className="flex items-start gap-2 text-sm text-fg">
          <input type="checkbox" className="mt-1 accent-accent" checked={guides[g.key]} onChange={(e) => setGuide(g.key, e.target.checked)} data-testid={`guide-${g.key}`} />
          <span>
            {g.label}
            <span className="block text-xs text-fg-muted">{g.hint}</span>
          </span>
        </label>
      ))}
    </section>
  );
}
