import { useEffect, useRef, useState } from 'react';
import { BODY_TYPES, bodyTypeValues, genderOf } from '../../data/bodies/bodyTypes';
import { ICONOGRAPHIC } from '../../data/bodies/iconographic';
import { normaliseShapeValues, SHAPE_PARAMS, shapeValue, type ShapeParam } from '../../data/bodies/shapeParams';
import { deleteBody, exportBodies, importBodies, refreshBodies, saveBody, useBodyLibrary } from '../../features/figures/bodyLibrary';
import { applyBodyType, applyIconographic, applyShapeValues, resetShape, setShapeValue } from '../../features/figures/shapeActions';
import { useFigureStore } from '../../store/figureStore';
import { AxisSlider } from '../controls/AxisSlider';
import { Button } from '../common/Button';

const heading = 'text-xs font-medium uppercase tracking-wider text-fg-subtle';
const thumbs = `${import.meta.env.BASE_URL}thumbs/bodies/`;

/** Sliders show percentages: of the stock size for proportions, of the full effect for amounts. */
function ShapeSlider({ param }: { param: ShapeParam }) {
  const value = useFigureStore((s) => shapeValue(s.shape?.values, param.id));
  const pct = (v: number) => Math.round(v * 100);
  return (
    <div title={param.hint || undefined}>
      <AxisSlider
        testId={`shape-${param.id}`}
        label={param.label}
        value={pct(value)}
        min={pct(param.min)}
        max={pct(param.max)}
        step={1}
        unit="%"
        onChange={(v) => setShapeValue(param.id, v / 100)}
      />
    </div>
  );
}

/**
 * The body (Phase 5.5): built-in body types, iconographic proportions, every
 * shape slider, and "My bodies". Sculpting never changes the pose.
 */
export function BodyTab() {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const shape = useFigureStore((s) => s.shape);
  const gender = genderOf(bodyModelId);
  const current = JSON.stringify(normaliseShapeValues(shape?.values));
  const activeType = BODY_TYPES.find((t) => JSON.stringify(normaliseShapeValues(bodyTypeValues(t, gender))) === current)?.id ?? null;

  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="body-tab">
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className={heading}>Body type</h3>
          <button type="button" data-testid="shape-reset" disabled={!shape} onClick={resetShape} className="text-xs text-fg-muted hover:text-fg disabled:opacity-40">
            Reset body
          </button>
        </div>
        <p className="text-xs text-fg-subtle">On the {gender} body. Types and sliders reshape the figure; its pose stays the same.</p>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Body types">
          {BODY_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`body-type-${t.id}`}
              aria-pressed={activeType === t.id}
              onClick={() => (t.id === 'superhero' ? resetShape() : applyBodyType(t.id))}
              title={t.description}
              className={`flex items-center gap-2 rounded-md border p-1.5 text-left ${activeType === t.id ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface-hover'}`}
            >
              <img
                src={`${thumbs}${gender}-${t.id}.webp`}
                alt=""
                width={36}
                height={54}
                loading="lazy"
                className="h-[54px] w-9 shrink-0 rounded bg-surface-raised object-cover"
                onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')}
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-fg">{t.name}</span>
                <span className="line-clamp-2 block text-[11px] leading-tight text-fg-subtle">{t.description}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h3 className={heading}>Iconographic proportions</h3>
        <p className="text-xs text-fg-subtle">Starting points from traditional descriptions, applied on top of the current body. Not canon: texts and schools differ.</p>
        <ul className="space-y-1.5">
          {ICONOGRAPHIC.map((p) => (
            <li key={p.id} className="rounded-md border border-line p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-fg">{p.name}</span>
                <Button data-testid={`iconographic-${p.id}`} onClick={() => applyIconographic(p.id)}>
                  Apply
                </Button>
              </div>
              <p className="mt-1 text-xs text-fg-muted">{p.description}</p>
              <p className="mt-1 text-[11px] text-fg-subtle">Source: {p.source}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3" data-testid="shape-proportions">
        <h3 className={heading}>Proportions</h3>
        {SHAPE_PARAMS.filter((p) => p.group === 'proportions').map((p) => (
          <ShapeSlider key={p.id} param={p} />
        ))}
      </section>

      <section className="space-y-3" data-testid="shape-mass">
        <h3 className={heading}>Muscle &amp; weight</h3>
        {SHAPE_PARAMS.filter((p) => p.group === 'mass').map((p) => (
          <ShapeSlider key={p.id} param={p} />
        ))}
      </section>

      <MyBodies />
    </div>
  );
}

function MyBodies() {
  const bodies = useBodyLibrary((s) => s.bodies);
  const loaded = useBodyLibrary((s) => s.loaded);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!loaded) void refreshBodies();
  }, [loaded]);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    setNote(null);
    try {
      const r = await fn();
      if (typeof r === 'string') setNote(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    }
  };
  const btn = 'h-8 rounded-md border border-line px-2 text-xs text-fg hover:bg-surface-hover disabled:opacity-40';

  return (
    <section className="space-y-2 border-t border-line pt-3" data-testid="my-bodies">
      <h3 className={heading}>My bodies</h3>
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const saved = await saveBody(name);
            setName('');
            return `Saved “${saved.name}”.`;
          });
        }}
      >
        <input
          aria-label="Name for this body"
          data-testid="save-body-name"
          value={name}
          maxLength={80}
          placeholder="Name this body…"
          onChange={(e) => setName(e.target.value)}
          className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface-raised px-2 text-xs text-fg"
        />
        <button type="submit" data-testid="save-body" className={btn}>
          Save
        </button>
      </form>
      {error && <p className="text-xs text-danger">{error}</p>}
      {note && <p className="text-xs text-fg-muted">{note}</p>}
      {bodies.length === 0 ? (
        <p className="text-xs text-fg-subtle">Saved bodies appear here and apply to either base body.</p>
      ) : (
        <ul className="space-y-1" data-testid="saved-bodies">
          {bodies.map((b) => (
            <li key={b.id} className="flex items-center gap-1" data-testid="saved-body">
              <button type="button" onClick={() => applyShapeValues(b.shape.values, b.shape.type)} className="h-8 min-w-0 flex-1 truncate rounded-md px-2 text-left text-sm text-fg hover:bg-surface-hover" title="Apply to the figure">
                {b.name}
              </button>
              <button type="button" aria-label={`Delete ${b.name}`} onClick={() => void run(() => deleteBody(b.id))} className="h-8 w-8 rounded-md text-fg-muted hover:bg-surface-hover">
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-1">
        <button type="button" data-testid="export-bodies" disabled={bodies.length === 0} onClick={exportBodies} className={btn}>
          Export
        </button>
        <button type="button" data-testid="import-bodies" onClick={() => fileRef.current?.click()} className={btn}>
          Import…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          data-testid="import-bodies-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void run(async () => `Added ${await importBodies(await file.text())} body shape(s).`);
          }}
        />
      </div>
    </section>
  );
}
