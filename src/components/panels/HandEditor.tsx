import { useEffect, useRef, useState } from 'react';
import { MUDRAS, type MudraDefinition } from '../../data/mudras/mudras';
import { DIGITS, type Digit } from '../../data/presets/handShapes';
import { jointRefLabel } from '../../features/figures/labels';
import { deleteHand, exportHands, importHands, refreshHands, saveHand, useHandLibrary } from '../../features/mudras/handLibrary';
import {
  allHands,
  applyHandShape,
  applyMudra,
  copyHand,
  fingerCurl,
  fingerSpread,
  resetHand,
  sameHand,
  setFingerCurl,
  setFingerSpread,
  SPREAD_MAX,
  type HandRef,
} from '../../features/posing/handActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { AxisSlider } from '../controls/AxisSlider';

const DIGIT_LABEL: Record<Digit, string> = { thumb: 'Thumb', index: 'Index', middle: 'Middle', ring: 'Ring', pinky: 'Little' };
const btn = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover disabled:opacity-40';
const handKey = (h: HandRef) => `${h.limbId ?? ''}/${h.side}`;

/**
 * Hand editor (Phase 4), shown when a wrist or finger joint is selected:
 * mudras and basic shapes, per-finger curl and joint selection, copy to
 * another hand, reset, and the user's saved hands.
 */
export function HandEditor({ hand, selectedJointId }: { hand: HandRef; selectedJointId: string }) {
  // Subscribing to the pose and limbs keeps the derived curl values current.
  useFigureStore((s) => (hand.limbId ? s.limbs.find((l) => l.id === hand.limbId)?.pose : s.pose));
  const limbs = useFigureStore((s) => s.limbs);
  const onFinger = !selectedJointId.startsWith('hand.');

  return (
    <div className="mt-4 space-y-1 border-t border-line pt-3" data-testid="hand-editor">
      <Section title="Mudras & shapes" testId="hand-mudras" defaultOpen={!onFinger}>
        <MudraPicker hand={hand} />
      </Section>
      <Section title="Fingers" testId="hand-fingers" defaultOpen={onFinger}>
        <FingerControls hand={hand} selectedJointId={selectedJointId} />
      </Section>
      <Section title="Copy, reset & save" testId="hand-actions">
        <HandActions hand={hand} limbs={limbs} />
      </Section>
    </div>
  );
}

function Section({ title, testId, defaultOpen = false, children }: { title: string; testId: string; defaultOpen?: boolean; children: React.ReactNode }) {
  return (
    <details open={defaultOpen} data-testid={testId} className="group rounded-md">
      <summary className="flex h-9 cursor-pointer list-none items-center justify-between rounded-md px-1 text-xs font-semibold text-fg-muted hover:bg-surface-hover">
        {title}
        <span aria-hidden className="transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="px-1 pb-3 pt-1">{children}</div>
    </details>
  );
}

function MudraPicker({ hand }: { hand: HandRef }) {
  const [placeArm, setPlaceArm] = useState(true);
  const [shown, setShown] = useState<MudraDefinition | null>(null);
  const mudras = MUDRAS.filter((m) => m.group === 'mudra');
  const hastas = MUDRAS.filter((m) => m.group === 'hasta');
  const basics = MUDRAS.filter((m) => m.group === 'basic');
  const apply = (m: MudraDefinition) => {
    if (m.group === 'basic' && !(placeArm && m.arm)) applyHandShape(hand, m.shape);
    else applyMudra(hand, m, { placeArm });
    setShown(m);
  };
  const chip = (m: MudraDefinition) => (
    <button
      key={m.id}
      type="button"
      data-testid={`mudra-${m.id}`}
      aria-pressed={shown?.id === m.id}
      onClick={() => apply(m)}
      title={m.description}
      className={`h-9 rounded-md border px-2 text-sm ${shown?.id === m.id ? 'border-accent bg-surface-active text-accent' : 'border-line text-fg hover:bg-surface-hover'}`}
    >
      {m.name}
      {m.hands === 'both' && !hand.limbId && <span className="ml-1 text-[10px] text-fg-subtle">2 hands</span>}
    </button>
  );
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-1">{mudras.map(chip)}</div>
      <label className="flex items-center gap-2 text-xs text-fg-muted">
        <input type="checkbox" data-testid="mudra-place-arm" checked={placeArm} onChange={(e) => setPlaceArm(e.target.checked)} />
        Also place the arm (customary position)
      </label>
      <h5 className="pt-1 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">Dance hastas</h5>
      <div className="grid grid-cols-3 gap-1">{hastas.map(chip)}</div>
      <h5 className="pt-1 text-[11px] font-medium uppercase tracking-wider text-fg-subtle">Basic shapes (fingers only)</h5>
      <div className="grid grid-cols-4 gap-1">{basics.map(chip)}</div>
      {shown && <MudraInfo mudra={shown} placeArm={placeArm} />}
    </div>
  );
}

export function MudraInfo({ mudra, placeArm }: { mudra: MudraDefinition; placeArm: boolean }) {
  return (
    <div className="space-y-1.5 rounded-md bg-surface-raised p-2 text-xs text-fg-muted" data-testid="mudra-info">
      <p className="text-sm font-semibold text-fg">
        {mudra.name}
        {mudra.sanskrit && <span className="ml-2 text-xs font-normal text-fg-subtle">{mudra.sanskrit}</span>}
      </p>
      <p>{mudra.description}</p>
      {mudra.distinguish && <p>{mudra.distinguish}</p>}
      {mudra.intendedHand !== 'either' && mudra.group !== 'basic' && <p className="text-fg-subtle">Customary hand: {mudra.intendedHand}.</p>}
      {placeArm && mudra.placementNote && <p className="text-fg-subtle">{mudra.placementNote}</p>}
      {mudra.sources.length > 0 && (
        <ul className="list-disc pl-4 text-fg-subtle">
          {mudra.sources.map((s) => (
            <li key={s.title}>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noreferrer noopener" className="underline hover:text-fg">
                  {s.title}
                </a>
              ) : (
                s.title
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FingerControls({ hand, selectedJointId }: { hand: HandRef; selectedJointId: string }) {
  const select = useWorkspaceStore((s) => s.select);
  const pick = (id: string) => select({ kind: 'joint', jointId: id, limbId: hand.limbId });
  const joint = (id: string, label: string) => (
    <button
      key={id}
      type="button"
      data-testid={`finger-joint-${id.split('.')[0]}`}
      aria-pressed={selectedJointId === id}
      aria-label={`Select ${label}`}
      onClick={() => pick(id)}
      className={`h-7 w-7 rounded text-xs ${selectedJointId === id ? 'bg-surface-active text-accent' : 'border border-line text-fg-muted hover:bg-surface-hover'}`}
    >
      {label.slice(-1)}
    </button>
  );
  return (
    <div className="space-y-3">
      <p className="text-xs text-fg-subtle">Curl a whole finger here, or pick a joint (1 = base, 3 = tip) to set it exactly with the sliders above or the gizmo.</p>
      <button type="button" data-testid="finger-joint-hand" aria-pressed={selectedJointId.startsWith('hand.')} onClick={() => pick(`hand.${hand.side}`)} className={btn}>
        Wrist
      </button>
      {DIGITS.map((d) => (
        <div key={d} className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-fg">{DIGIT_LABEL[d]}</span>
            <div className="flex gap-1">{[1, 2, 3].map((n) => joint(`${d}${n}.${hand.side}`, `${DIGIT_LABEL[d]} joint ${n}`))}</div>
          </div>
          <AxisSlider testId={`curl-${d}`} label={`${DIGIT_LABEL[d]} curl`} unit="%" min={0} max={100} value={fingerCurl(hand, d)} onChange={(v) => setFingerCurl(hand, d, v)} />
        </div>
      ))}
      <AxisSlider testId="finger-spread" label="Spread fingers" min={-SPREAD_MAX / 2} max={SPREAD_MAX} value={fingerSpread(hand)} onChange={(v) => setFingerSpread(hand, v)} />
    </div>
  );
}

function HandActions({ hand, limbs }: { hand: HandRef; limbs: ReturnType<typeof useFigureStore.getState>['limbs'] }) {
  const others = allHands(limbs).filter((h) => !sameHand(h, hand));
  const [target, setTarget] = useState(() => (others[0] ? handKey(others[0]) : ''));
  const [withWrist, setWithWrist] = useState(true);
  const targetHand = others.find((h) => handKey(h) === target) ?? others[0];
  const label = (h: HandRef) => jointRefLabel({ jointId: `hand.${h.side}`, limbId: h.limbId }, limbs).replace(/wrist$/i, 'hand');

  return (
    <div className="space-y-3">
      {targetHand && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <select
              aria-label="Copy to hand"
              data-testid="copy-hand-target"
              value={handKey(targetHand)}
              onChange={(e) => setTarget(e.target.value)}
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface-raised px-1 text-xs text-fg"
            >
              {others.map((h) => (
                <option key={handKey(h)} value={handKey(h)}>
                  {label(h)}
                </option>
              ))}
            </select>
            <button type="button" data-testid="copy-hand" onClick={() => copyHand(hand, targetHand, { wrist: withWrist })} className={btn}>
              Copy hand
            </button>
          </div>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input type="checkbox" data-testid="copy-hand-wrist" checked={withWrist} onChange={(e) => setWithWrist(e.target.checked)} />
            Include the wrist (mirrored when copying to the other side)
          </label>
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        <button type="button" data-testid="reset-hand" onClick={() => resetHand(hand, { wrist: true })} className={btn}>
          Reset hand
        </button>
        <button type="button" data-testid="reset-fingers" onClick={() => resetHand(hand, { wrist: false })} className={btn}>
          Reset fingers
        </button>
      </div>
      <MyHands hand={hand} />
    </div>
  );
}

export function MyHands({ hand }: { hand: HandRef }) {
  const { hands, loaded, error } = useHandLibrary();
  const [name, setName] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!loaded) void refreshHands();
  }, [loaded]);

  const run = async (fn: () => Promise<string | void>) => {
    try {
      const msg = await fn();
      setStatus(msg ?? null);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Something went wrong');
    }
  };

  return (
    <div className="space-y-2 border-t border-line pt-3" data-testid="my-hands">
      <h5 className="text-[11px] font-medium uppercase tracking-wider text-fg-subtle">My hands</h5>
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const saved = await saveHand(hand, name);
            setName('');
            return `Saved “${saved.name}”.`;
          });
        }}
      >
        <input
          aria-label="Name for this hand"
          data-testid="save-hand-name"
          value={name}
          maxLength={80}
          placeholder="Name this hand…"
          onChange={(e) => setName(e.target.value)}
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface-raised px-2 text-xs text-fg"
        />
        <button type="submit" data-testid="save-hand" className={btn}>
          Save
        </button>
      </form>
      {error && <p className="text-xs text-danger">{error}</p>}
      {hands.length === 0 ? (
        <p className="text-xs text-fg-subtle">Saved hands appear here and can be applied to any hand.</p>
      ) : (
        <ul className="space-y-1" data-testid="saved-hands">
          {hands.map((h) => (
            <li key={h.id} className="flex items-center gap-1" data-testid="saved-hand">
              <button type="button" onClick={() => applyHandShape(hand, h.shape, { wrist: true })} className="h-8 min-w-0 flex-1 truncate rounded-md px-2 text-left text-sm text-fg hover:bg-surface-hover" title="Apply to this hand">
                {h.name}
              </button>
              <button type="button" aria-label={`Delete ${h.name}`} onClick={() => void run(() => deleteHand(h.id))} className="h-8 w-8 rounded-md text-fg-muted hover:bg-surface-hover">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-1">
        <button type="button" data-testid="export-hands" disabled={hands.length === 0} onClick={exportHands} className={btn}>
          Export
        </button>
        <button type="button" data-testid="import-hands" onClick={() => fileRef.current?.click()} className={btn}>
          Import…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="import-hands-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void run(async () => `Added ${await importHands(await file.text())} hand(s).`);
          }}
        />
      </div>
      {status && (
        <p role="status" className="text-xs text-fg-muted" data-testid="hands-status">
          {status}
        </p>
      )}
    </div>
  );
}
