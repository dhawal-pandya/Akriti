import { useState } from 'react';
import { MUDRAS, type MudraDefinition } from '../../data/mudras/mudras';
import { jointRefLabel } from '../../features/figures/labels';
import { allHands, applyHandShape, applyMudra, handOfJoint, sameHand, type HandRef } from '../../features/posing/handActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { MudraInfo, MyHands } from './HandEditor';

const handKey = (h: HandRef) => `${h.limbId ?? ''}/${h.side}`;

/**
 * Library tab listing every mudra and hand shape, applied to the chosen hand
 * (the selected hand when one is selected). The same actions as the hand
 * editor in the inspector, which adds per-finger control.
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
        <span className="block text-xs leading-snug text-fg-muted">{m.description.split(':')[0]}</span>
      </button>
    </li>
  );

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="mudras-tab">
      <div className="space-y-2">
        <label className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          Apply to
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
        <label className="flex items-center gap-2 text-xs text-fg-muted">
          <input type="checkbox" data-testid="library-mudra-place-arm" checked={placeArm} onChange={(e) => setPlaceArm(e.target.checked)} />
          Also place the arm (customary position)
        </label>
      </div>
      <section className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">Mudras</h3>
        <ul className="space-y-0.5">{MUDRAS.filter((m) => m.group === 'mudra').map(row)}</ul>
      </section>
      {shown && <MudraInfo mudra={shown} placeArm={placeArm} />}
      <section className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wider text-fg-subtle">Basic hand shapes</h3>
        <ul className="space-y-0.5">{MUDRAS.filter((m) => m.group === 'basic').map(row)}</ul>
      </section>
      <MyHands hand={hand} />
      <p className="text-xs leading-snug text-fg-subtle">To bend single fingers, select a wrist (joint list → Wrist): the hand editor appears in the inspector.</p>
    </div>
  );
}
