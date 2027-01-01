import { GROUND_LOOKS } from '../../data/sets/grounds';
import { HOURS } from '../../data/sets/hours';
import { SET_MAP, SETS } from '../../data/sets/sets';
import { chooseSet, setSetDetail, setSetGround, setSetHaze, setSetHour, setSetSun, setSetTurn, varySet } from '../../features/sets/setActions';
import { useFigureStore } from '../../store/figureStore';
import { GROUND_KINDS, SET_HOURS, type SetDetail } from '../../types/set';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';

const HEADING = 'text-xs font-medium uppercase tracking-wider text-fg-subtle';
const CHOICE = 'rounded-md text-xs font-medium';
const on = (active: boolean) => (active ? 'bg-accent text-accent-fg' : 'border border-line text-fg-muted hover:text-fg');

/**
 * Library → Scene → Set (Phase 15): the ground, backdrop and sky behind the
 * figures. Pick a set (or the studio's grey), then its hour, where the sun
 * stands, the ground, the haze and how much is drawn; Vary draws it again.
 */
export function SetPanel() {
  const set = useFigureStore((s) => s.set);
  const def = set ? SET_MAP.get(set.id) : undefined;
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="set-panel">
      <section className="space-y-2" aria-label="Sets">
        <h3 className={HEADING}>Set</h3>
        <div className="grid gap-1.5" role="radiogroup" aria-label="Set">
          <button type="button" role="radio" aria-checked={!set} data-testid="set-studio" onClick={() => chooseSet(null)} className={`${CHOICE} px-3 py-2 text-left ${on(!set)}`}>
            <span className="block">Studio</span>
            <span className={`block text-[11px] font-normal ${set ? 'text-fg-subtle' : 'opacity-80'}`}>A plain grey ground and background, lit by the scene’s lighting.</span>
          </button>
          {SETS.map((s) => (
            <button key={s.id} type="button" role="radio" aria-checked={set?.id === s.id} data-testid={`set-${s.id}`} onClick={() => chooseSet(s.id)} className={`${CHOICE} px-3 py-2 text-left ${on(set?.id === s.id)}`}>
              <span className="block">{s.name}</span>
              <span className={`block text-[11px] font-normal ${set?.id === s.id ? 'opacity-80' : 'text-fg-subtle'}`}>{s.description}</span>
            </button>
          ))}
        </div>
        {def?.note && <p className="text-[11px] leading-relaxed text-fg-subtle">{def.note}</p>}
      </section>

      {set && (
        <>
          <section className="space-y-2" aria-label="Hour">
            <h3 className={HEADING}>Hour</h3>
            <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Hour">
              {SET_HOURS.map((h) => (
                <button key={h} type="button" role="radio" aria-checked={set.hour === h} data-testid={`set-hour-${h}`} onClick={() => setSetHour(h)} className={`${CHOICE} h-9 ${on(set.hour === h)}`}>
                  {HOURS[h].label}
                </button>
              ))}
            </div>
            <AxisSlider testId="set-sun" label={set.hour === 'night' ? 'Moon from' : 'Sun from'} min={-180} max={180} step={5} value={set.sunFrom} onChange={setSetSun} />
            <p className="text-[11px] text-fg-subtle">0° is in front of the figures, 90° to their left (your right as you face them), 180° behind them.</p>
            <AxisSlider testId="set-turn" label="Backdrop turned" min={-180} max={180} step={1} value={set.turn ?? 0} onChange={setSetTurn} />
            <p className="text-[11px] text-fg-subtle">Turns the hills, woods and city round the figures, to stand them before what matters (the sun stays where it is).</p>
          </section>

          <section className="space-y-2" aria-label="Ground">
            <h3 className={HEADING}>Ground</h3>
            <div className="grid grid-cols-3 gap-1" role="radiogroup" aria-label="Ground">
              {GROUND_KINDS.map((g) => (
                <button key={g} type="button" role="radio" aria-checked={set.ground === g} data-testid={`set-ground-${g}`} onClick={() => setSetGround(g)} className={`${CHOICE} h-9 ${on(set.ground === g)}`}>
                  {GROUND_LOOKS[g].label}
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3" aria-label="Air and detail">
            <h3 className={HEADING}>Air</h3>
            <AxisSlider testId="set-haze" label="Haze" unit="%" min={0} max={100} step={5} value={Math.round(set.haze * 100)} onChange={(v) => setSetHaze(v / 100)} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented<SetDetail>
                label="Detail"
                value={set.detail}
                onChange={setSetDetail}
                options={[
                  { value: 'full', label: 'Full', testId: 'set-detail-full' },
                  { value: 'light', label: 'Light', testId: 'set-detail-light' },
                ]}
              />
              <button type="button" data-testid="set-vary" title="Draw the set again: new ridges, stones and scatter" onClick={() => varySet()} className="h-8 rounded-md border border-line px-3 text-xs text-fg hover:bg-surface-hover">
                Vary
              </button>
            </div>
            <p className="text-[11px] text-fg-subtle">Light draws the sky, ground and the two farthest panels, with nothing scattered: phones and Light drawing always use it.</p>
          </section>
        </>
      )}
    </div>
  );
}
