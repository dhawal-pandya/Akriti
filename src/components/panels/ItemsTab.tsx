import { useState } from 'react';
import { ASSET_CATEGORIES, ASSET_MAP, ASSETS, searchAssets, standsAlone, type AssetCategory, type AssetDef } from '../../data/assets/catalogue';
import { SubTabs } from '../controls/SubTabs';
import { addAttachment, chooseTarget, deleteAttachment, holdInHand, mountTargets, placeInScene, setAttachmentVisible } from '../../features/accessories/attachmentActions';
import { limbLabel } from '../../features/figures/limbActions';
import type { JointRef } from '../../types/figure';
import { jointRefLabel } from '../../features/figures/labels';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { isCreatureBody } from '../../engine/creatures/creatureJoints';

type ItemSection = 'figure' | Exclude<AssetCategory, 'hair' | 'facial-hair' | 'markings'>;
const SECTIONS: { id: ItemSection; label: string }[] = [
  { id: 'figure', label: 'On figure' },
  { id: 'headwear', label: 'Headwear' },
  { id: 'jewellery', label: 'Jewellery' },
  { id: 'ornament', label: 'Ornaments' },
  { id: 'weapon', label: 'Weapons' },
  { id: 'handheld', label: 'Held' },
  { id: 'scenery', label: 'Scenery' },
  { id: 'prop', label: 'Props' },
];
/** Hair, facial hair and marks are chosen in Body (Hair, Face, Skin); the item catalogue is everything else. */
const onBody = (assetId: string) => {
  const c = ASSET_MAP.get(assetId)?.category;
  return c === 'hair' || c === 'facial-hair' || c === 'markings';
};
/** A person's items; a creature's are its trappings (Phase 14), each offered to the species it is made for. */
const ITEMS = ASSETS.filter((a) => !onBody(a.id) && !a.creature);
const TRAPPINGS = ASSETS.filter((a) => a.creature);
const CREATURE_SECTIONS: { id: ItemSection; label: string }[] = [
  { id: 'figure', label: 'On it' },
  { id: 'trappings', label: 'Trappings' },
];

/**
 * Items in sub-tabs: what this figure wears and holds (and items free in the
 * scene), then one tab per kind. A search looks through every kind at once.
 */
export function ItemsTab() {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const creature = isCreatureBody(bodyModelId);
  const attachments = useFigureStore((s) => s.attachments);
  const sceneObjects = useFigureStore((s) => s.sceneObjects);
  const limbs = useFigureStore((s) => s.limbs);
  const selection = useWorkspaceStore((s) => s.selection);
  const select = useWorkspaceStore((s) => s.select);
  const [query, setQuery] = useState('');
  /** The held item whose hand picker is open. */
  const [picking, setPicking] = useState<string | null>(null);
  const [chosen, setSection] = useState<ItemSection>(() => (attachments.some((a) => !onBody(a.assetId)) ? 'figure' : creature ? 'trappings' : 'headwear'));
  const offered = creature ? TRAPPINGS.filter((a) => a.creature!.species.includes(bodyModelId)) : ITEMS;
  const sections = creature ? CREATURE_SECTIONS : SECTIONS;
  // Switching between a person and a creature keeps the tab on a section it has.
  const section = sections.some((s) => s.id === chosen) ? chosen : sections[1]!.id;
  const selectedId = selection?.kind === 'attachment' ? selection.id : null;
  const searching = query.trim().length > 0;
  const results = searchAssets(query, offered);

  const rows = [
    // Hair and facial hair are set in Body, so they aren't listed here.
    ...attachments.filter((a) => !onBody(a.assetId)).map((a) => ({ id: a.id, assetId: a.assetId, visible: a.visible, where: jointRefLabel(a.target, limbs) })),
    ...sceneObjects.map((o) => ({ id: o.id, assetId: o.assetId, visible: o.visible, where: 'Free in the scene' })),
  ];

  const held = heldNames(attachments);
  const handName = (h: JointRef) => {
    const limb = h.limbId ? limbs.find((l) => l.id === h.limbId) : undefined;
    return limb ? `${limbLabel(limb, limbs)}` : h.jointId === 'hand.R' ? 'Right hand' : 'Left hand';
  };

  const assetButton = (asset: AssetDef) => {
    const inHand = asset.mounts[0] === 'hand';
    const open = picking === asset.id;
    return (
      <li key={asset.id}>
        <button
          type="button"
          data-testid={`asset-${asset.id}`}
          data-hold={inHand ? (asset.hold ?? 'grip') : undefined}
          aria-expanded={inHand ? open : undefined}
          onClick={() => (inHand ? setPicking(open ? null : asset.id) : standsAlone(asset) ? placeInScene(asset.id) : addAttachment(asset.id))}
          title={
            inHand ? 'Choose the hand that holds it' : asset.surface ? 'Goes under the figure, lifting it onto its top' : standsAlone(asset) ? 'Stands in the scene, in front of the figure' : undefined
          }
          className={`w-full rounded-md px-3 py-1.5 text-left hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent ${open ? 'bg-surface-hover' : ''}`}
        >
          <span className="block text-sm font-medium text-fg">{asset.name}</span>
          <span className="block text-xs leading-snug text-fg-muted">{asset.description}</span>
        </button>
        {open && (
          <div className="flex flex-wrap gap-1.5 px-3 pb-2 pt-1" role="group" aria-label={`Which hand holds the ${asset.name}`} data-testid="hand-picker">
            {handChoices(asset).map(({ hand: h, suggested }) => {
              const key = h.limbId ?? h.jointId;
              const now = held.get(key);
              return (
                <button
                  key={key}
                  type="button"
                  data-testid={`hand-pick-${key}`}
                  data-suggested={suggested || undefined}
                  title={suggested ? 'The selected arm, or the first free hand' : undefined}
                  onClick={() => {
                    holdInHand(asset.id, h);
                    setPicking(null);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs text-fg hover:border-accent hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-accent ${suggested ? 'border-accent' : 'border-line'}`}
                >
                  {handName(h)}
                  {now && <span className="text-fg-subtle"> · {now}</span>}
                </button>
              );
            })}
          </div>
        )}
      </li>
    );
  };

  return (
    <>
      <div className="shrink-0 px-3 pt-2">
        <input
          type="search"
          data-testid="item-search"
          aria-label="Search items"
          placeholder={creature ? 'Search trappings (e.g. saddle, bells)…' : 'Search items (e.g. trishul, Durga, garland)…'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-9 w-full rounded-md border border-line bg-surface-raised px-3 text-sm text-fg placeholder:text-fg-subtle"
        />
      </div>
      {!searching && <SubTabs label="Item kinds" value={section} options={sections} onChange={setSection} testIdPrefix="items-section" />}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {searching ? (
          results.length === 0 ? (
            <p className="text-sm text-fg-muted">No items match “{query}”.</p>
          ) : (
            ASSET_CATEGORIES.map((c) => {
              const inCategory = results.filter((a) => a.category === c.id);
              if (!inCategory.length) return null;
              return (
                <section key={c.id} className="space-y-1">
                  <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">{c.label}</h3>
                  <ul className="space-y-0.5">{inCategory.map(assetButton)}</ul>
                </section>
              );
            })
          )
        ) : section === 'figure' ? (
          <OnFigure rows={rows} selectedId={selectedId} select={select} />
        ) : (
          <ul className="space-y-0.5" data-testid={`items-${section}`}>
            {offered.filter((a) => a.category === section).map(assetButton)}
          </ul>
        )}
        <p className="text-xs leading-snug text-fg-subtle">
          {creature
            ? 'Trappings are made for Akriti and fitted to this animal’s body: they move as it moves. One of each kind at a time.'
            : 'All items are simple procedural shapes made for Akriti. Garlands are fitted to each body. Hair is in Body → Hair.'}
        </p>
      </div>
    </>
  );
}

interface Row {
  id: string;
  assetId: string;
  visible: boolean;
  where: string;
}

function OnFigure({ rows, selectedId, select }: { rows: Row[]; selectedId: string | null; select: (s: { kind: 'attachment'; id: string }) => void }) {
  return (
      <section className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">On this figure</h3>
        {rows.length === 0 ? (
          <p className="text-sm text-fg-muted" data-testid="no-items">
            Nothing yet. Pick a crown, garland, weapon or held object from the other tabs.
          </p>
        ) : (
          <ul className="space-y-0.5" data-testid="item-list">
            {rows.map((a, i) => {
              const name = ASSET_MAP.get(a.assetId)?.name ?? `Missing asset “${a.assetId}”`;
              return (
                <li key={a.id} className={`flex items-center gap-1 rounded-md ${selectedId === a.id ? 'bg-surface-active' : ''}`}>
                  <button
                    type="button"
                    data-testid={`item-row-${i}`}
                    onClick={() => select({ kind: 'attachment', id: a.id })}
                    className={`min-h-9 min-w-0 flex-1 rounded-md px-2 py-1 text-left hover:bg-surface-hover ${a.visible ? '' : 'opacity-50'}`}
                  >
                    <span className="block truncate text-sm text-fg">{name}</span>
                    <span className="block truncate text-xs text-fg-muted">{a.where}</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`item-visible-${i}`}
                    aria-pressed={a.visible}
                    onClick={() => setAttachmentVisible(a.id, !a.visible)}
                    className="h-9 rounded-md px-2 text-xs text-fg-muted hover:bg-surface-hover"
                  >
                    {a.visible ? 'Hide' : 'Show'}
                  </button>
                  <button
                    type="button"
                    data-testid={`item-remove-${i}`}
                    aria-label={`Remove ${name}`}
                    title="Remove (undo brings it back)"
                    onClick={() => deleteAttachment(a.id)}
                    className="h-9 w-9 rounded-md text-base text-fg-muted hover:bg-surface-hover hover:text-danger"
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

  );
}

/** What each hand holds now, by hand ('hand.L', 'hand.R' or an extra arm's id): item names. */
function heldNames(attachments: readonly { assetId: string; target: JointRef }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const a of attachments) {
    if (!a.target.jointId.startsWith('hand.')) continue;
    const key = a.target.limbId ?? a.target.jointId;
    const name = ASSET_MAP.get(a.assetId)?.name ?? a.assetId;
    out.set(key, out.has(key) ? `${out.get(key)}, ${name}` : name);
  }
  return out;
}

/**
 * The hands to offer for a held item: the suggested one first (the selected
 * arm's hand, else the first free hand), then the rest in their usual order.
 */
function handChoices(asset: AssetDef): { hand: JointRef; suggested: boolean }[] {
  const all = mountTargets('hand');
  const pick = chooseTarget(asset);
  const same = (h: JointRef) => !!pick && h.jointId === pick.jointId && (h.limbId ?? null) === (pick.limbId ?? null);
  return [...all.filter(same), ...all.filter((h) => !same(h))].map((hand) => ({ hand, suggested: same(hand) }));
}
