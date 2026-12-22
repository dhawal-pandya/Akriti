import { useState } from 'react';
import { MUDRAS, type MudraDefinition, type MudraGroup } from '../../data/mudras/mudras';
import { jointRefLabel } from '../../features/figures/labels';
import { allHands, applyHandShape, applyMudra, handOfJoint, sameHand, type HandRef } from '../../features/posing/handActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { SubTabs } from '../controls/SubTabs';
import { FingersPanel } from './FingersPanel';
import { MudraInfo, MyHands } from './HandEditor';

const handKey = (h: HandRef) => `${h.limbId ?? ''}/${h.side}`;

type Section = 'mudra' | 'hasta' | 'basic' | 'fingers' | 'mine';
const SECTIONS: { id: Section; label: string }[] = [
  { id: 'mudra', label: 'Mudras' },
  { id: 'hasta', label: 'Hastas' },
  { id: 'basic', label: 'Shapes' },
  { id: 'fingers', label: 'Fingers' },
  { id: 'mine', label: 'My hands' },
];
const NOTES: Record<MudraGroup, string> = {
  mudra: 'Gestures of iconography and yoga, with their customary arm placement.',
  hasta: 'The 28 single-hand gestures of the Abhinaya Darpana, as taught in Bharatanatyam.',
  basic: 'Everyday hand shapes: starting points for your own.',
};

/**
 * The Hands tab: pick a hand, then a mudra, a dance hasta, a basic shape,
 * bend single fingers, or use a saved hand. Everything applies to the chosen
 * hand (the selected one when a hand is selected).
 */
export function MudrasTab() {
  const limbs = useFigureStore((s) => s.limbs);
  const selection = useWorkspaceStore((s) => s.selection);
  const selectedHand = selection?.kind === 'joint' ? handOfJoint(selection) : null;
  const hands = allHands(limbs);
  const [chosen, setChosen] = useState<string | null>(null);
  const hand = hands.find((h) => handKey(h) === chosen) ?? selectedHand ?? hands[1]!;
  const [placeArm, setPlaceArm] = useState(true);
  const [shown, setShown] = useState<MudraDefinition | null>(null);
  const [section, setSection] = useState<Section>('mudra');
  const label = (h: HandRef) => jointRefLabel({ jointId: `hand.${h.side}`, limbId: h.limbId }, limbs).replace(/wrist$/i, 'hand');

  const apply = (m: MudraDefinition) => {
    if (m.group === 'basic' && !(placeArm && m.arm)) applyHandShape(hand, m.shape);
    else applyMudra(hand, m, { placeArm });
    setShown(m);
  };

  const row = (m: MudraDefinition) => (
    <li key={m.id}>
      <button
        type="button"
        data-testid={`library-mudra-${m.id}`}
        aria-pressed={shown?.id === m.id}
        onClick={() => apply(m)}
        className={`w-full rounded-md px-3 py-1.5 text-left hover:bg-surface-hover ${shown?.id === m.id ? 'bg-surface-active' : ''}`}
      >
        <span className="block text-sm font-medium text-fg">
          {m.name}
          {m.sanskrit && <span className="ml-2 text-xs font-normal text-fg-subtle">{m.sanskrit.split(' · ')[1]}</span>}
          {m.hands === 'both' && <span className="ml-2 text-[10px] text-fg-subtle">both hands</span>}
        </span>
        <span className="block text-xs leading-snug text-fg-muted">{m.description.split(/[:.]/)[0]}</span>
      </button>
    </li>
  );

  const group = section === 'mudra' || section === 'hasta' || section === 'basic' ? section : null;

  return (
    <>
      <div className="shrink-0 space-y-1.5 px-3 pt-2">
        <label className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          Hand
          <select
            data-testid="mudra-target-hand"
            value={handKey(hand)}
            onChange={(e) => setChosen(e.target.value)}
            className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface-raised px-1 text-xs text-fg"
          >
            {hands.map((h) => (
              <option key={handKey(h)} value={handKey(h)}>
                {label(h)}
                {selectedHand && sameHand(h, selectedHand) ? ' (selected)' : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      <SubTabs label="Hand gestures" value={section} options={SECTIONS} onChange={setSection} testIdPrefix="hands-section" />
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="mudras-tab">
        {group && (
          <>
            <p className="text-xs text-fg-subtle">{NOTES[group]}</p>
            <label className="flex items-center gap-2 text-xs text-fg-muted">
              <input type="checkbox" data-testid="library-mudra-place-arm" checked={placeArm} onChange={(e) => setPlaceArm(e.target.checked)} />
              {group === 'hasta' ? 'Also raise the hand to show it' : 'Also place the arm (customary position)'}
            </label>
            {shown && shown.group === group && <MudraInfo mudra={shown} placeArm={placeArm} />}
            <ul className="space-y-0.5" data-testid={`hands-list-${group}`}>
              {MUDRAS.filter((m) => m.group === group).map(row)}
            </ul>
          </>
        )}
        {section === 'fingers' && <FingersPanel hand={hand} />}
        {section === 'mine' && <MyHands hand={hand} />}
      </div>
    </>
  );
}
