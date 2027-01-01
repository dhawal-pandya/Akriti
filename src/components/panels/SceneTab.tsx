import { useEffect, useMemo, useState } from 'react';
import { ASSET_MAP } from '../../data/assets/catalogue';
import { bodyName } from '../../data/models/bodyModels';
import { BACKGROUND_SWATCHES, LIGHTING_PRESETS } from '../../data/defaults/lighting';
import { activateFigure, duplicateFigure, removeFigure, renameFigure, selectAllFigures, toggleInGroup } from '../../features/figures/compositionActions';
import { addFigureOf, BASE_BODY_GROUPS } from '../../features/figures/baseBodyActions';
import { jointRefLabel } from '../../features/figures/labels';
import { limbLabel } from '../../features/figures/limbActions';
import { figureLimit, pickFigureData, useCompositionStore } from '../../store/compositionStore';
import { useShallow } from 'zustand/react/shallow';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore, type FloorStyle, type Guides } from '../../store/workspaceStore';
import type { Finish } from '../../engine/materials/finishes';
import type { FigureData } from '../../types/figure';
import type { FigureLink } from '../../types/link';
import { linkState, remakeLinks, removeLink } from '../../features/scenes/linkActions';
import { onFigureProbe } from '../../engine/scene/figureProbes';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';
import { SubTabs } from '../controls/SubTabs';
import { ScenePresets } from './ScenePresets';
import { SetPanel } from './SetPanel';
import { CrowdPanel } from './CrowdPanel';
import { newProject } from '../../features/projects/projectService';
import { SET_MAP } from '../../data/sets/sets';

const HEADING = 'text-xs font-medium uppercase tracking-wider text-fg-subtle';
const SMALL_BUTTON = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover disabled:opacity-40 disabled:hover:bg-transparent';

const SECTIONS = [
  { id: 'new', label: 'New scene' },
  { id: 'presets', label: 'Presets' },
  { id: 'set', label: 'Set' },
  { id: 'crowd', label: 'Crowd' },
] as const;

/**
 * The scene, in four sub-tabs (6.5, 15, 15.9). New scene: the scene being
 * built — its figures as an outline (each with its arms and items), the
 * scene's items, the contacts between figures, the look and the guides.
 * Presets: ready-made scenes to start a project from. Set: the ground,
 * backdrop and sky behind them. Crowd: hosts of copies of its figures.
 */
export function SceneTab() {
  const section = useWorkspaceStore((s) => s.sceneSection);
  const setSection = useWorkspaceStore((s) => s.setSceneSection);
  return (
    <>
      <SubTabs label="Scene sections" value={section} options={SECTIONS} onChange={setSection} testIdPrefix="scene-section" />
      {section === 'presets' ? (
        <ScenePresets />
      ) : section === 'set' ? (
        <SetPanel />
      ) : section === 'crowd' ? (
        <CrowdPanel />
      ) : (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="scene-tab">
          <BlankScene />
          <FigureOutline />
          <ContactList />
          <SceneLook />
          <GuideControls />
        </div>
      )}
    </>
  );
}

/** Start over with one figure at rest (the current project stays saved). */
function BlankScene() {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs leading-relaxed text-fg-subtle">Build your own: add figures, pose them and arrange them. Or start from a preset.</p>
      <button type="button" className={`${SMALL_BUTTON} shrink-0`} data-testid="blank-scene" title="Start a new project with one figure (this one stays saved)" onClick={() => void newProject()}>
        Blank scene
      </button>
    </div>
  );
}

const sideName = (s: 'L' | 'R') => (s === 'L' ? 'left' : 'right');

/** "Attacker's sword", "Elder's right palm", "Defender's shield". */
function reachLabel(name: string, data: FigureData | undefined, part: FigureLink['reach'] | FigureLink['goal']): string {
  if (part.kind === 'palm') return `${name}'s ${sideName(part.side)} palm`;
  if (part.kind === 'sole') return `${name}'s ${sideName(part.side)} foot`;
  if (part.kind === 'item') {
    const item = data?.attachments.find((a) => a.target.jointId === `hand.${part.side}` && !a.target.limbId);
    return `${name}'s ${(item && ASSET_MAP.get(item.assetId)?.name.replace(/ \(.*\)$/, '').toLowerCase()) ?? `${sideName(part.side)}-hand item`}`;
  }
  return `${name}'s ${jointRefLabel({ jointId: part.joint }, []).toLowerCase()}`;
}

/**
 * Contacts between figures (Phase 6.5): what touches what, whether it holds
 * now, Re-make (after posing by hand pulled one apart) and Remove.
 */
function ContactList() {
  const links = useCompositionStore((s) => s.links);
  const figures = useCompositionStore((s) => s.figures);
  const parked = useCompositionStore((s) => s.parked);
  const activeId = useCompositionStore((s) => s.activeId);
  const live = useFigureStore(useShallow(pickFigureData));
  // A figure finishing loading changes no data, but makes its contacts measurable.
  const [loaded, setLoaded] = useState(0);
  useEffect(() => onFigureProbe(() => setLoaded((n) => n + 1)), []);
  // Re-measured whenever a figure changes (cheap: a few probe reads per contact).
  const states = useMemo(() => links.map((l) => linkState(l)), [links, live, parked, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!links.length) return null;
  const nameOf = (id: string) => figures.find((f) => f.id === id)?.name ?? 'Missing figure';
  const dataOf = (id: string) => (id === activeId ? live : parked[id]);
  return (
    <section className="space-y-2" aria-label="Contacts between figures" data-testid="contact-list">
      <div className="flex items-center justify-between gap-2">
        <h3 className={HEADING}>Contacts</h3>
        <button type="button" className={SMALL_BUTTON} data-testid="remake-contacts" onClick={() => remakeLinks()} title="Make every contact touch again">
          Re-make
        </button>
      </div>
      <ul className="space-y-1">
        {links.map((l, i) => {
          const st = states[i]!;
          const status =
            st.kind === 'holds' ? 'Touching' : st.kind === 'apart' ? `${Math.round(st.distance * 100)} cm apart` : st.kind === 'waiting' ? 'Loading…' : 'Missing (an item or figure is gone)';
          return (
            <li key={l.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-surface-hover" data-testid={`contact-${i}`} data-state={st.kind}>
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${st.kind === 'holds' ? 'bg-accent' : st.kind === 'waiting' ? 'bg-fg-subtle' : 'bg-danger'}`} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-fg">
                  {reachLabel(nameOf(l.from), dataOf(l.from), l.reach)} → {reachLabel(nameOf(l.to), dataOf(l.to), l.goal)}
                </span>
                <span className="block text-xs text-fg-subtle">{status}</span>
              </span>
              <button type="button" className="h-8 rounded px-2 text-xs text-fg-muted hover:text-fg" data-testid={`contact-remove-${i}`} onClick={() => removeLink(l.id)} aria-label="Remove this contact">
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs leading-relaxed text-fg-subtle">Contacts are made again when a body, a placement or a held item changes. Posing by hand never fights them.</p>
    </section>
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
          Figures <span className="normal-case tracking-normal">({figures.length > limit ? figures.length : `${figures.length} of ${limit}`})</span>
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
      <div role="group" aria-labelledby="add-figure-heading">
        <h4 id="add-figure-heading" className="text-xs text-fg-muted">
          Add a figure
        </h4>
        {BASE_BODY_GROUPS.map((g) => (
          <div key={g.label} role="group" aria-label={g.label} className="mt-1">
            <p className="mb-1 text-[11px] text-fg-subtle">{g.label}</p>
            <div className="grid grid-cols-3 gap-1.5">
              {g.bodies.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  // The man (the default) keeps the plain id.
                  data-testid={b.id === 'man' ? 'add-figure' : `add-figure-${b.id}`}
                  disabled={full}
                  onClick={() => addFigureOf(b.id)}
                  title={b.hint}
                  className={`${SMALL_BUTTON} w-full`}
                >
                  + {b.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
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
  const body = bodyName(data.bodyModelId);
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

const FINISH_NOTES: Record<Finish, string> = {
  natural: 'Skin, hair and ornaments in their own colours.',
  bronze: 'The whole composition cast in one piece of bronze, as a Chola murti.',
  stone: 'The whole composition carved in dark temple stone.',
};

function SceneLook() {
  const lighting = useWorkspaceStore((s) => s.lighting);
  const intensity = useWorkspaceStore((s) => s.lightIntensity);
  const background = useWorkspaceStore((s) => s.background);
  const floor = useWorkspaceStore((s) => s.floor);
  const finish = useWorkspaceStore((s) => s.finish);
  const showGrid = useWorkspaceStore((s) => s.showGrid);
  const w = useWorkspaceStore.getState();
  const preset = LIGHTING_PRESETS.find((p) => p.id === lighting);
  const setName = useFigureStore((s) => (s.set ? (SET_MAP.get(s.set.id)?.name ?? null) : null));

  return (
    <section className="space-y-3" aria-label="Scene look">
      <h3 className={HEADING}>Lighting</h3>
      {setName && (
        <p className="text-xs text-fg-muted" data-testid="look-under-set">
          {setName} is on: its sun lights the scene, and its sky and ground stand in for the background and floor (Set tab). Strength and finish still apply.
        </p>
      )}
      <div className={`grid grid-cols-4 gap-1 ${setName ? 'pointer-events-none opacity-40' : ''}`} role="radiogroup" aria-label="Lighting preset" aria-disabled={!!setName}>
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

      <h3 className={HEADING}>Finish</h3>
      <Segmented<Finish>
        label="Finish"
        value={finish}
        onChange={(f) => w.setFinish(f)}
        options={[
          { value: 'natural', label: 'As is', testId: 'finish-natural' },
          { value: 'bronze', label: 'Bronze', testId: 'finish-bronze' },
          { value: 'stone', label: 'Stone', testId: 'finish-stone' },
        ]}
      />
      <p className="text-xs text-fg-muted">{FINISH_NOTES[finish]}</p>

      <h3 className={HEADING}>Background</h3>
      <div className={`flex flex-wrap items-center gap-1.5 ${setName ? 'pointer-events-none opacity-40' : ''}`} role="radiogroup" aria-label="Background colour" aria-disabled={!!setName}>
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
      <div className={`flex flex-wrap items-center gap-2 ${setName ? '[&>div]:pointer-events-none [&>div]:opacity-40' : ''}`}>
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
