import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import {
  DEFAULT_SKIN,
  hexToRgb,
  ICONIC_SKINS,
  type IconicSkin,
  naturalSkinHex,
  nearestNaturalTone,
  nearestSkinStop,
  NEUTRAL_CLAY_HEX,
  normaliseHex,
  rgbToHex,
  skinHex,
  SKIN_STOPS,
} from '../../data/defaults/skinTones';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { Segmented } from './Segmented';

type Mode = 'natural' | 'custom';

const TRACK = `linear-gradient(to right, ${SKIN_STOPS.map((s) => `${s.hex} ${Math.round(s.tone * 100)}%`).join(', ')})`;
const CHANNELS = ['R', 'G', 'B'] as const;

/**
 * Skin colour of the figure: natural (deep ebony to pale) or any RGB colour.
 * Neither chosen = the neutral clay (or the body's own texture). Slider and
 * picker drags coalesce into one undo step; mode switches are their own step.
 */
export function SkinColourControl() {
  const skin = useFigureStore((s) => s.skin);
  const setSkin = useFigureStore((s) => s.setSkin);
  const setColours = useFigureStore((s) => s.setColours);
  // A creature's coat isn't a skin colour: shown as the natural tab here.
  const skinMode = skin && skin.mode !== 'coat' ? skin.mode : undefined;
  const [tab, setTab] = useState<Mode>(skinMode ?? 'natural');
  useEffect(() => {
    if (skinMode) setTab(skinMode); // follow undo / load
  }, [skinMode]);

  const shown = skinHex(skin) ?? NEUTRAL_CLAY_HEX;
  // Nothing chosen: the slider starts at the default (Sand), not at the clay's nearest tone.
  const tone = useMemo(() => (skin?.mode === 'natural' ? skin.tone : skin ? nearestNaturalTone(shown) : DEFAULT_SKIN.tone), [skin, shown]);

  const switchTab = (next: Mode) => {
    setTab(next);
    if (!skin || skin.mode === next) return;
    // Keep the look when switching: custom starts from the current colour, natural from its nearest tone.
    asHistoryStep(() => setSkin(next === 'custom' ? { mode: 'custom', rgb: shown } : { mode: 'natural', tone: nearestNaturalTone(shown) }));
  };

  return (
    <div className="space-y-2" data-testid="skin-control">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-fg-muted">Skin colour</span>
        <div className="flex items-center gap-2">
          <span
            aria-hidden
            data-testid="skin-swatch"
            className="h-5 w-5 rounded-full border border-line"
            style={{ background: shown }}
          />
          <button
            type="button"
            data-testid="skin-reset"
            disabled={!skin}
            onClick={() => asHistoryStep(() => setSkin(null))}
            className="h-7 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover disabled:opacity-50"
            title="Back to the neutral clay (or the body's own texture)"
          >
            Neutral
          </button>
        </div>
      </div>
      <Segmented
        label="Skin colour mode"
        value={tab}
        onChange={switchTab}
        options={[
          { value: 'natural', label: 'Natural', testId: 'skin-mode-natural' },
          { value: 'custom', label: 'Custom RGB', testId: 'skin-mode-custom' },
        ]}
      />
      {tab === 'natural' ? (
        <NaturalTone tone={tone} chosen={skin?.mode === 'natural'} onChange={(t) => setSkin({ mode: 'natural', tone: t })} />
      ) : (
        <CustomColour
          hex={shown}
          onChange={(rgb) => setSkin({ mode: 'custom', rgb })}
          onIconic={(s) =>
            asHistoryStep(() => {
              setSkin({ mode: 'custom', rgb: s.hex });
              if (s.colours) setColours(s.colours);
            })
          }
        />
      )}
      {!skin && <p className="text-xs text-fg-subtle">Not chosen: the figure shows neutral clay.</p>}
    </div>
  );
}

function NaturalTone({ tone, chosen, onChange }: { tone: number; chosen: boolean; onChange: (tone: number) => void }) {
  const id = useId();
  const stop = nearestSkinStop(tone);
  const step = 0.01;
  const nudge = (d: number) => onChange(Math.min(1, Math.max(0, Math.round((tone + d) * 1000) / 1000)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs text-fg-muted">
          Ebony → Pale
        </label>
        <div className="flex items-center gap-0.5">
          <button type="button" aria-label="Darker" className="h-7 w-7 rounded text-fg-muted hover:bg-surface-hover" onClick={() => nudge(-step)}>
            −
          </button>
          <span data-testid="skin-tone-name" className="min-w-20 text-center text-xs tabular-nums text-fg">
            {chosen ? stop.name : `(${stop.name})`}
          </span>
          <button type="button" aria-label="Lighter" className="h-7 w-7 rounded text-fg-muted hover:bg-surface-hover" onClick={() => nudge(step)}>
            +
          </button>
        </div>
      </div>
      <input
        id={id}
        data-testid="skin-tone"
        type="range"
        className="ak-range ak-range-gradient w-full"
        style={{ '--ak-track': TRACK } as CSSProperties}
        min={0}
        max={1000}
        step={1}
        value={Math.round(tone * 1000)}
        aria-valuetext={`${stop.name} (${naturalSkinHex(tone)})`}
        onChange={(e) => onChange(e.target.valueAsNumber / 1000)}
      />
    </div>
  );
}

function CustomColour({ hex, onChange, onIconic }: { hex: string; onChange: (hex: string) => void; onIconic: (skin: IconicSkin) => void }) {
  const [draft, setDraft] = useState(hex);
  useEffect(() => setDraft(hex), [hex]);
  const rgb = hexToRgb(hex);
  const setChannel = (i: number, v: number) => {
    if (!Number.isFinite(v)) return;
    const next = [...rgb];
    next[i] = Math.round(Math.min(255, Math.max(0, v)));
    onChange(rgbToHex(next));
  };
  const valid = normaliseHex(draft) !== null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Iconographic colours">
        {ICONIC_SKINS.map((s) => (
          <button
            key={s.id}
            type="button"
            data-testid={`skin-iconic-${s.id}`}
            title={s.note}
            aria-pressed={hex === s.hex}
            onClick={() => onIconic(s)}
            className={`flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs ${hex === s.hex ? 'border-accent text-fg' : 'border-line text-fg-muted hover:text-fg'}`}
          >
            <span aria-hidden className="h-3.5 w-3.5 rounded-full border border-line" style={{ background: s.hex }} />
            {s.name}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <label className="sr-only" htmlFor="skin-picker">
          Pick a colour
        </label>
        <input
          id="skin-picker"
          data-testid="skin-picker"
          type="color"
          value={hex}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded border border-line bg-surface-raised p-0.5"
        />
        <label className="sr-only" htmlFor="skin-hex">
          Hex colour
        </label>
        <input
          id="skin-hex"
          data-testid="skin-hex"
          type="text"
          inputMode="text"
          spellCheck={false}
          autoComplete="off"
          value={draft}
          aria-invalid={!valid}
          onChange={(e) => {
            setDraft(e.target.value);
            const n = normaliseHex(e.target.value);
            if (n) onChange(n);
          }}
          onBlur={() => setDraft(hex)}
          className={`h-9 w-24 rounded border bg-surface-raised px-2 font-mono text-xs text-fg ${valid ? 'border-line' : 'border-danger'}`}
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {CHANNELS.map((c, i) => (
          <label key={c} className="flex items-center gap-1 text-xs text-fg-muted">
            {c}
            <input
              type="number"
              data-testid={`skin-${c.toLowerCase()}`}
              aria-label={`${c} (0–255)`}
              min={0}
              max={255}
              step={1}
              value={rgb[i]}
              onChange={(e) => setChannel(i, e.target.valueAsNumber)}
              className="h-8 w-full rounded border border-line bg-surface-raised px-1 text-right text-xs tabular-nums text-fg"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
