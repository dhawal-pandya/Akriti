import { HAIR_RANGES, HAIR_STYLES, hairSettings } from '../../data/assets/hairStyles';
import { FACIAL_HAIR_LENGTH, facialHairSettings } from '../../data/assets/facialHair';
import { TAIL_COLOUR } from '../../engine/drape/softParts';
import { FUR_COLOUR } from '../../engine/attachments/apeHead';
import { MASK_COLOUR } from '../../engine/attachments/maskBuilders';
import { resetAttachmentHair, setAttachmentHair } from '../../features/accessories/attachmentActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore, type HairQualityPref } from '../../store/workspaceStore';
import type { Attachment, HairParams } from '../../types/figure';
import { AxisSlider } from '../controls/AxisSlider';
import { Segmented } from '../controls/Segmented';

const small = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover';

/** Natural hair colours, then a few painted ones. */
const HAIR_SWATCHES = ['#0d0b0a', '#1b1410', '#3b2417', '#6a4325', '#a8763e', '#d8b77a', '#8d8a86', '#e8e4dc', '#1d2a5c', '#5a1a2e'];

const pct = (v: number) => Math.round(v * 100);


/**
 * Settings of hair and flowing items (Phase 5.8): the hair's own settings,
 * the scene's wind, and how much detail is drawn.
 */
export function SoftItemControls({ item }: { item: Attachment }) {
  const style = HAIR_STYLES[item.assetId];
  return (
    <div className="mt-4 space-y-4 border-t border-line pt-3">
      {style && <HairControls item={item} />}
      {TAILS.has(item.assetId) && <TailControls item={item} />}
      <WindControls />
      <QualityControl />
    </div>
  );
}

export function HairControls({ item }: { item: Attachment }) {
  const style = HAIR_STYLES[item.assetId]!;
  const h = hairSettings(item.assetId, item.hair);
  const set = (patch: HairParams) => setAttachmentHair(item.id, patch);
  const strands = style.render === 'strands';
  return (
    <section aria-label="Hair" data-testid="hair-controls" className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-fg">Hair</h4>
        <button type="button" data-testid="hair-reset" onClick={() => resetAttachmentHair(item.id)} className={small}>
          Reset hair
        </button>
      </div>
      <AxisSlider testId="hair-length" label="Length" unit="%" min={pct(HAIR_RANGES.length[0])} max={pct(HAIR_RANGES.length[1])} value={pct(h.length)} onChange={(v) => set({ length: v / 100 })} />
      {strands && <AxisSlider testId="hair-volume" label="Volume" unit="%" min={0} max={100} value={pct(h.volume)} onChange={(v) => set({ volume: v / 100 })} />}
      {strands && <AxisSlider testId="hair-curl" label="Curl" unit="%" min={0} max={100} value={pct(h.curl)} onChange={(v) => set({ curl: v / 100 })} />}
      {strands && <AxisSlider testId="hair-wave" label="Wave" unit="%" min={0} max={100} value={pct(h.wave)} onChange={(v) => set({ wave: v / 100 })} />}
      {strands && <AxisSlider testId="hair-flyaways" label="Flyaways" unit="%" min={0} max={100} value={pct(h.flyaways)} onChange={(v) => set({ flyaways: v / 100 })} />}
      {style.tied && <AxisSlider testId="hair-tie" label="Tie height" unit="%" min={0} max={100} value={pct(h.tie)} onChange={(v) => set({ tie: v / 100 })} />}
      {strands && !style.tied && (
        <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
          Parting
          <Segmented
            label="Parting"
            value={h.parting}
            onChange={(parting) => set({ parting })}
            options={[
              { value: 'left', label: 'Left', testId: 'hair-parting-left' },
              { value: 'centre', label: 'Centre', testId: 'hair-parting-centre' },
              { value: 'right', label: 'Right', testId: 'hair-parting-right' },
              { value: 'none', label: 'Back', testId: 'hair-parting-none' },
            ]}
          />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Hair colour">
        {HAIR_SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Hair colour ${c}`}
            aria-pressed={h.colour === c}
            data-testid={`hair-colour-${c.slice(1)}`}
            onClick={() => set({ colour: c })}
            className={`h-6 w-6 rounded-full border ${h.colour === c ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
            style={{ background: c }}
          />
        ))}
        <input type="color" aria-label="Custom hair colour" data-testid="hair-colour-custom" value={h.colour} onChange={(e) => set({ colour: e.target.value })} className="h-6 w-8 cursor-pointer rounded border border-line bg-transparent" />
      </div>
    </section>
  );
}

const TAILS = new Set(['vanara-tail', 'tail-ornament']);
/** Fur colours for a tail: tawny, golden, brown, grey, black, white. */
const FUR_SWATCHES = ['#8a5a2b', '#b98a52', '#d6a95a', '#5a3a22', '#7d7670', '#1b1410', '#e8e4dc'];

/** A tail's colour, length, the curl of its tip (Phase 13.5), its swing to a side and its lash (Phase 13.9). */
export function TailControls({ item }: { item: Attachment }) {
  const colour = item.hair?.colour ?? TAIL_COLOUR;
  const set = (patch: HairParams) => setAttachmentHair(item.id, patch);
  return (
    <section aria-label="Tail" data-testid="tail-controls" className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-fg">Tail</h4>
        <button type="button" data-testid="tail-reset" onClick={() => resetAttachmentHair(item.id)} className={small}>
          Reset tail
        </button>
      </div>
      <AxisSlider testId="tail-length" label="Length" unit="%" min={50} max={150} value={pct(item.hair?.length ?? 1)} onChange={(v) => set({ length: v / 100 })} />
      <AxisSlider testId="tail-curl" label="Tip curl" unit="%" min={0} max={100} value={pct(item.hair?.curl ?? 0.6)} onChange={(v) => set({ curl: v / 100 })} />
      {/* Right (−) to left (+), as the figure sees it. */}
      <AxisSlider testId="tail-swing" label="Swing (right … left)" unit="%" min={-100} max={100} value={pct(item.hair?.swing ?? 0)} onChange={(v) => set({ swing: v / 100 })} />
      <AxisSlider testId="tail-lash" label="Lash" unit="%" min={0} max={100} value={pct(item.hair?.wave ?? 0)} onChange={(v) => set({ wave: v / 100 })} />
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Tail colour">
        {FUR_SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Tail colour ${c}`}
            aria-pressed={colour === c}
            data-testid={`tail-colour-${c.slice(1)}`}
            onClick={() => set({ colour: c })}
            className={`h-6 w-6 rounded-full border ${colour === c ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
            style={{ background: c }}
          />
        ))}
        <input type="color" aria-label="Custom tail colour" data-testid="tail-colour-custom" value={colour} onChange={(e) => set({ colour: e.target.value })} className="h-6 w-8 cursor-pointer rounded border border-line bg-transparent" />
      </div>
    </section>
  );
}

/** A vanara head's fur colour (Phase 13.5): the tail's swatches, so the two can match. */
export function FurControls({ item }: { item: Attachment }) {
  const colour = item.hair?.colour ?? FUR_COLOUR;
  const set = (patch: HairParams) => setAttachmentHair(item.id, patch);
  return (
    <section aria-label="Fur" data-testid="fur-controls" className="mt-4 space-y-2 border-t border-line pt-3">
      <h4 className="text-sm font-semibold text-fg">Fur colour</h4>
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Fur colour">
        {FUR_SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Fur colour ${c}`}
            aria-pressed={colour === c}
            data-testid={`fur-colour-${c.slice(1)}`}
            onClick={() => set({ colour: c })}
            className={`h-6 w-6 rounded-full border ${colour === c ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
            style={{ background: c }}
          />
        ))}
        <input type="color" aria-label="Custom fur colour" data-testid="fur-colour-custom" value={colour} onChange={(e) => set({ colour: e.target.value })} className="h-6 w-8 cursor-pointer rounded border border-line bg-transparent" />
      </div>
    </section>
  );
}

/** Mask colours: Hanuman's twilight red, gold, a tawny brown, green, a dark grey, white. */
const MASK_SWATCHES = ['#b5452f', '#d6a23c', '#8a5a2b', '#3f6b3a', '#4a4440', '#e8e4dc'];

/** A monkey mask's face colour (Phase 13.5). */
export function MaskControls({ item }: { item: Attachment }) {
  const colour = item.hair?.colour ?? MASK_COLOUR;
  const set = (patch: HairParams) => setAttachmentHair(item.id, patch);
  return (
    <section aria-label="Mask" data-testid="mask-controls" className="mt-4 space-y-2 border-t border-line pt-3">
      <h4 className="text-sm font-semibold text-fg">Mask colour</h4>
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Mask colour">
        {MASK_SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Mask colour ${c}`}
            aria-pressed={colour === c}
            data-testid={`mask-colour-${c.slice(1)}`}
            onClick={() => set({ colour: c })}
            className={`h-6 w-6 rounded-full border ${colour === c ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
            style={{ background: c }}
          />
        ))}
        <input type="color" aria-label="Custom mask colour" data-testid="mask-colour-custom" value={colour} onChange={(e) => set({ colour: e.target.value })} className="h-6 w-8 cursor-pointer rounded border border-line bg-transparent" />
      </div>
    </section>
  );
}

/** A moustache's or beard's length and colour (Body → Face). */
export function FacialHairControls({ item }: { item: Attachment }) {
  const h = facialHairSettings(item.assetId, item.hair);
  const set = (patch: HairParams) => setAttachmentHair(item.id, patch);
  return (
    <section aria-label="Facial hair settings" data-testid="facial-hair-controls" className="space-y-2">
      <AxisSlider testId="facial-hair-length" label="Length" unit="%" min={pct(FACIAL_HAIR_LENGTH[0])} max={pct(FACIAL_HAIR_LENGTH[1])} value={pct(h.length)} onChange={(v) => set({ length: v / 100 })} />
      <AxisSlider testId="facial-hair-curl" label="Curl" unit="%" min={0} max={100} value={pct(h.curl)} onChange={(v) => set({ curl: v / 100 })} />
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Facial hair colour">
        {HAIR_SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Facial hair colour ${c}`}
            aria-pressed={h.colour === c}
            data-testid={`facial-hair-colour-${c.slice(1)}`}
            onClick={() => set({ colour: c })}
            className={`h-6 w-6 rounded-full border ${h.colour === c ? 'border-accent ring-2 ring-accent' : 'border-line'}`}
            style={{ background: c }}
          />
        ))}
        <input type="color" aria-label="Custom facial hair colour" data-testid="facial-hair-colour-custom" value={h.colour} onChange={(e) => set({ colour: e.target.value })} className="h-6 w-8 cursor-pointer rounded border border-line bg-transparent" />
      </div>
    </section>
  );
}

export function WindControls() {
  const wind = useFigureStore((s) => s.wind);
  const setWind = useFigureStore((s) => s.setWind);
  return (
    <section aria-label="Wind" data-testid="wind-controls" className="space-y-2">
      <h4 className="text-sm font-semibold text-fg">Wind</h4>
      <p className="text-xs text-fg-muted">Blows on all hair, flowing items and hanging cloth. Direction: 0° towards the front, 90° towards the figure’s left.</p>
      <AxisSlider testId="wind-strength" label="Strength" unit="%" min={0} max={100} value={pct(wind.strength)} onChange={(v) => setWind({ ...wind, strength: v / 100 })} />
      <AxisSlider testId="wind-direction" label="Direction" min={0} max={359} value={wind.direction} onChange={(v) => setWind({ ...wind, direction: v })} />
    </section>
  );
}

export function QualityControl() {
  const quality = useWorkspaceStore((s) => s.hairQuality);
  const setQuality = useWorkspaceStore((s) => s.setHairQuality);
  return (
    <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
      Detail
      <Segmented<HairQualityPref>
        label="Hair detail"
        value={quality}
        onChange={setQuality}
        options={[
          { value: 'solid', label: 'Solid', testId: 'hair-quality-solid' },
          { value: 'low', label: 'Low', testId: 'hair-quality-low' },
          { value: 'medium', label: 'Med', testId: 'hair-quality-medium' },
          { value: 'high', label: 'High', testId: 'hair-quality-high' },
        ]}
      />
    </div>
  );
}
