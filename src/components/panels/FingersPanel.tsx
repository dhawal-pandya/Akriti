import { useState } from 'react';
import { DIGITS, type Digit } from '../../data/presets/handShapes';
import { getJointFrame } from '../../engine/rigging/jointFrames';
import { fingerCurl, fingerSpread, handJoint, resetHand, setFingerCurl, setFingerSpread, setHandJoint, SPREAD_MAX, type HandRef } from '../../features/posing/handActions';
import { useFigureStore } from '../../store/figureStore';
import { AxisSlider } from '../controls/AxisSlider';

const NAME: Record<Digit, string> = { thumb: 'Thumb', index: 'Index', middle: 'Middle', ring: 'Ring', pinky: 'Little' };
const JOINT = ['Base', 'Middle', 'Tip'];
const btn = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover';

/** Slider range of a finger joint axis, from the joint's own limits. */
function range(base: string, axis: 'y' | 'z'): [number, number] {
  const f = getJointFrame(`${base}.L` as never)[axis];
  return [f.min, f.max];
}

/**
 * Per-finger control of any hand, no joint picking needed: each finger's
 * overall curl, and (opened) each of its three joints and its sideways lean.
 * The thumb also swings across the palm.
 */
export function FingersPanel({ hand }: { hand: HandRef }) {
  // Subscribing to this hand's pose keeps the sliders current (undo, mudras).
  useFigureStore((s) => (hand.limbId ? s.limbs.find((l) => l.id === hand.limbId)?.pose : s.pose));
  const [open, setOpen] = useState<Digit | null>(null);

  return (
    <div className="space-y-3" data-testid="fingers-panel">
      {DIGITS.map((d) => (
        <div key={d} className="space-y-1.5 rounded-md border border-line p-2" data-testid={`finger-${d}`}>
          <AxisSlider testId={`curl-${d}`} label={`${NAME[d]}: curl`} unit="%" min={0} max={100} value={fingerCurl(hand, d)} onChange={(v) => setFingerCurl(hand, d, v)} />
          <button type="button" data-testid={`finger-more-${d}`} aria-expanded={open === d} onClick={() => setOpen(open === d ? null : d)} className="text-xs text-fg-muted underline hover:text-fg">
            {open === d ? 'Fewer controls' : 'Each joint…'}
          </button>
          {open === d && (
            <div className="space-y-2 pl-1">
              {[1, 2, 3].map((n) => {
                const base = `${d}${n}`;
                const [min, max] = range(base, 'z');
                return <AxisSlider key={n} testId={`joint-${base}-z`} label={`${JOINT[n - 1]} bend`} min={min} max={max} value={handJoint(hand, base).z} onChange={(v) => setHandJoint(hand, base, 'z', v)} />;
              })}
              {(() => {
                const base = `${d}1`;
                const [min, max] = range(base, 'y');
                return (
                  <AxisSlider
                    testId={`joint-${base}-y`}
                    label={d === 'thumb' ? 'Across palm ↔ out' : 'Lean to thumb ↔ little finger'}
                    min={min}
                    max={max}
                    value={handJoint(hand, base).y}
                    onChange={(v) => setHandJoint(hand, base, 'y', v)}
                  />
                );
              })()}
            </div>
          )}
        </div>
      ))}
      <AxisSlider testId="finger-spread" label="Spread all fingers" min={-SPREAD_MAX / 2} max={SPREAD_MAX} value={fingerSpread(hand)} onChange={(v) => setFingerSpread(hand, v)} />
      <div className="flex gap-1">
        <button type="button" data-testid="fingers-reset" onClick={() => resetHand(hand, { wrist: false })} className={btn}>
          Reset fingers
        </button>
      </div>
    </div>
  );
}
