import { useEffect, useRef, useState } from 'react';
import { bodyTypesFor, genderOf, type BodyGender } from '../../data/bodies/bodyTypes';
import { ICONOGRAPHIC } from '../../data/bodies/iconographic';
import { FACE_SECTIONS, SHAPE_PARAMS, shapeValue, type FaceSection as FaceSectionId, type ShapeParam } from '../../data/bodies/shapeParams';
import { deleteBody, exportBodies, importBodies, refreshBodies, saveBody, useBodyLibrary } from '../../features/figures/bodyLibrary';
import { applyBodyType, applyFaceType, applyIconographic, applyShapeValues, matchingBodyType, matchingFaceType, resetFace, resetShape, setShapeValue, varyFace } from '../../features/figures/shapeActions';
import { useFigureStore } from '../../store/figureStore';
import { AxisSlider } from '../controls/AxisSlider';
import { Button } from '../common/Button';
import { ASSET_MAP, ASSETS } from '../../data/assets/catalogue';
import { HAIR_STYLES } from '../../data/assets/hairStyles';
import { addAttachment, removeFacialHair, removeHair, removeSlot, toggleBodyItem } from '../../features/accessories/attachmentActions';
import { useWorkspaceStore, type BodySection } from '../../store/workspaceStore';
import { BodyModelSelect } from '../controls/BodyModelSelect';
import { CREATURE_COATS } from '../../engine/creatures/creatureModel';
import { getCreatureBody, isCreatureBody } from '../../engine/creatures/creatureJoints';
import { SERPENTS } from '../../engine/creatures/serpentRig';
import { Segmented } from '../controls/Segmented';
import { SkinColourControl } from '../controls/SkinColourControl';
import { SubTabs } from '../controls/SubTabs';
import { ArmsTab } from './ArmsTab';
import { CharacterPicker } from './CharacterPicker';
import { HeadsTab } from './HeadsTab';
import { MudrasTab } from './MudrasTab';
import { FacialHairControls, HairControls, WindControls } from './SoftItemControls';
import { FACE_EXPRESSION_INFO } from '../../data/defaults/faceExpressions';
import { FACE_TYPES } from '../../data/bodies/faceTypes';
import { BODY_COLOUR_PARTS, type BodyColourPart } from '../../data/defaults/bodyColours';
import { asHistoryStep } from '../../store/historyStore';
import { setFaceAmount, setFaceExpression } from '../../features/figures/faceActions';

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
 * The body: Type (base body, body types, iconographic proportions), Shape
 * (sliders, My bodies), Face (expression), Hair, Arms, Heads, Hands (mudras, hastas, fingers) and Skin. Sculpting never changes the pose.
 */
export function BodyTab() {
  const chosen = useWorkspaceStore((s) => s.bodySection);
  const setSection = useWorkspaceStore((s) => s.setBodySection);
  // A creature (Phase 14) has its type and its coat; the human body's other sections aren't shown.
  const creature = useFigureStore((s) => isCreatureBody(s.bodyModelId));
  const sections = creature ? CREATURE_SECTIONS : SECTIONS;
  const section = sections.some((s) => s.id === chosen) ? chosen : 'type';
  if (creature)
    return (
      <>
        <SubTabs label="Body sections" value={section} options={sections} onChange={setSection} testIdPrefix="body-section" />
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="body-tab">
          {section === 'type' ? <CreatureTypeSection /> : <CoatSection />}
        </div>
      </>
    );
  return (
    <>
      <SubTabs label="Body sections" value={section} options={sections} onChange={setSection} testIdPrefix="body-section" />
      {section === 'arms' ? (
        <ArmsTab />
      ) : section === 'heads' ? (
        <HeadsTab />
      ) : section === 'hands' ? (
        <MudrasTab />
      ) : (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] px-4 py-3 pb-[calc(1rem+env(safe-area-inset-bottom))]" data-testid="body-tab">
          {section === 'type' && <TypeSection />}
          {section === 'shape' && <ShapeSection />}
          {section === 'face' && <FaceSection />}
          {section === 'hair' && <HairSection />}
          {section === 'skin' && <SkinSection />}
        </div>
      )}
    </>
  );
}

const SECTIONS: { id: BodySection; label: string }[] = [
  { id: 'type', label: 'Type' },
  { id: 'shape', label: 'Shape' },
  { id: 'face', label: 'Face' },
  { id: 'hair', label: 'Hair' },
  { id: 'arms', label: 'Arms' },
  { id: 'heads', label: 'Heads' },
  { id: 'hands', label: 'Hands' },
  { id: 'skin', label: 'Skin' },
];

/** A creature's sections: its type, and its coat where a figure's skin is. */
const CREATURE_SECTIONS: { id: BodySection; label: string }[] = [
  { id: 'type', label: 'Type' },
  { id: 'skin', label: 'Coat' },
];

/** A creature's Type: the base body row, and what a creature has. */
function CreatureTypeSection() {
  const body = useFigureStore((s) => s.bodyModelId);
  const name = (getCreatureBody(body)?.name ?? 'creature').toLowerCase();
  const a = /^[aeiou]/.test(name) ? 'An' : 'A';
  // A serpent (Phase 16) has no knees: its parts are its neck, hood and body, its poses made from curves.
  const serpent = SERPENTS.some((s) => s.id === body);
  const parts = serpent ? 'the neck, the hood, a length of the body' : 'the neck, a knee, the tail';
  return (
    <>
      <section className="space-y-2">
        <h3 className={heading}>Base body</h3>
        <BodyModelSelect />
      </section>
      <p className="text-xs text-fg-subtle" data-testid="creature-note">
        {a} {name} is posed, moved, mirrored and saved like a figure: tap a part ({parts}) and turn it. Its poses are in Poses{serpent ? ', made from curves: coiled, reared, lying' : ''}; its coat under Coat. The human body&rsquo;s shape,
        face, hair, arms, hands and items aren&rsquo;t shown for {a.toLowerCase()} {name}.
      </p>
    </>
  );
}

/** A creature's coat (Phase 14): its species' own (a horse's five, a lion's four). */
function CoatSection() {
  const body = useFigureStore((s) => s.bodyModelId);
  const skin = useFigureStore((s) => s.skin);
  const set = CREATURE_COATS[body];
  if (!set) return null;
  const current = skin?.mode === 'coat' && set.coats[skin.coat] ? skin.coat : set.default;
  return (
    <section className="space-y-2">
      <h3 className={heading}>Coat</h3>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Coat">
        {Object.entries(set.coats).map(([id, coat]) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={current === id}
            data-testid={`coat-${id}`}
            onClick={() => current !== id && asHistoryStep(() => useFigureStore.getState().setSkin({ mode: 'coat', coat: id }))}
            className={`flex h-10 items-center gap-2 rounded-md border px-2 text-sm ${current === id ? 'border-accent bg-accent/10 text-fg' : 'border-line text-fg-muted hover:bg-surface-hover hover:text-fg'}`}
          >
            <span aria-hidden className="h-5 w-5 shrink-0 rounded-full border border-line" style={{ background: `linear-gradient(135deg, ${coat.body} 55%, ${coat.mane} 55%)` }} />
            {set.names[id] ?? id}
          </button>
        ))}
      </div>
    </section>
  );
}

/** The base body (masculine or feminine), body types and iconographic proportions. */
function TypeSection() {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const shape = useFigureStore((s) => s.shape);
  const gender = genderOf(bodyModelId);
  // Its body, and the face sliders the type names (Phase 13.7: the rest of the face is the face's own).
  void shape;
  const activeType = matchingBodyType();
  return (
    <>
      <section className="space-y-2">
        <h3 className={heading}>Base body</h3>
        <BodyModelSelect />
      </section>
      <CharacterPicker />
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className={heading}>Body type</h3>
          <button type="button" data-testid="shape-reset" disabled={!shape} onClick={resetShape} className="text-xs text-fg-muted hover:text-fg disabled:opacity-40">
            Reset body
          </button>
        </div>
        <p className="text-xs text-fg-subtle">On the {gender} body. Types and sliders reshape the figure; its pose stays the same.</p>
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Body types">
          {bodyTypesFor(gender).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`body-type-${t.id}`}
              aria-pressed={activeType === t.id}
              onClick={() => applyBodyType(t.id)}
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

    </>
  );
}

/** Every shape slider, then saved bodies. */
function ShapeSection() {
  const shape = useFigureStore((s) => s.shape);
  return (
    <>
      <div className="flex items-center justify-between">
        <p className="text-xs text-fg-subtle">Reshape the figure; its pose stays the same.</p>
        <button type="button" disabled={!shape} onClick={resetShape} className="text-xs text-fg-muted hover:text-fg disabled:opacity-40">
          Reset body
        </button>
      </div>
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

      <section className="space-y-3" data-testid="shape-areas">
        <h3 className={heading}>Muscle by area</h3>
        {SHAPE_PARAMS.filter((p) => p.group === 'areas').map((p) => (
          <ShapeSlider key={p.id} param={p} />
        ))}
      </section>

      <section className="space-y-3" data-testid="shape-curves">
        <h3 className={heading}>Bust &amp; glutes</h3>
        {SHAPE_PARAMS.filter((p) => p.group === 'curves').map((p) => (
          <ShapeSlider key={p.id} param={p} />
        ))}
      </section>

      <MyBodies />
    </>
  );
}

const HAIRS = ASSETS.filter((a) => a.category === 'hair');
/** Hairstyles in groups, so each kind is easy to find; any style not listed goes under Other. */
const HAIR_GROUPS: { label: string; ids: string[] }[] = [
  { label: 'Short', ids: ['hair-short', 'hair-crew', 'hair-side-part', 'hair-swept', 'hair-tousled'] },
  { label: 'Long and loose', ids: ['hair-long', 'hair-shoulder', 'hair-curly', 'hair-wild', 'hair-dreads'] },
  { label: 'Tied and braided', ids: ['hair-ponytail', 'hair-bun', 'hair-topknot', 'hair-braid', 'hair-braids'] },
  { label: 'Traditional', ids: ['hair-jata', 'hair-shikha'] },
];
const GROUPED = new Set(HAIR_GROUPS.flatMap((g) => g.ids));
const HAIR_SECTIONS = [
  ...HAIR_GROUPS.map((g) => ({ label: g.label, styles: g.ids.map((id) => HAIRS.find((a) => a.id === id)).filter((a): a is (typeof HAIRS)[number] => !!a) })),
  { label: 'Other', styles: HAIRS.filter((a) => !GROUPED.has(a.id)) },
].filter((g) => g.styles.length);

/** Hair: one style at a time (or none), then its own settings and the wind. */
function HairSection() {
  const attachments = useFigureStore((s) => s.attachments);
  const hair = attachments.find((a) => ASSET_MAP.get(a.assetId)?.category === 'hair');
  const select = useWorkspaceStore((s) => s.select);
  const tile = (on: boolean) => `rounded-md border px-2 py-2 text-left text-sm ${on ? 'border-accent bg-accent/10 text-fg' : 'border-line text-fg hover:bg-surface-hover'}`;
  return (
    <>
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className={heading}>Hairstyle</h3>
          <button type="button" data-testid="hair-none" aria-pressed={!hair} onClick={removeHair} className={`${tile(!hair)} py-1`}>
            None
          </button>
        </div>
        {HAIR_SECTIONS.map((g) => (
          <div key={g.label} className="space-y-1">
            <h4 className="text-xs text-fg-subtle">{g.label}</h4>
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={`${g.label} hairstyles`}>
              {g.styles.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  data-testid={`asset-${a.id}`}
                  aria-pressed={hair?.assetId === a.id}
                  title={a.description}
                  onClick={() => (hair?.assetId === a.id ? select({ kind: 'attachment', id: hair.id }) : addAttachment(a.id, undefined, { select: false }))}
                  className={tile(hair?.assetId === a.id)}
                >
                  {a.name.replace(/ hair$/i, '')}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>
      {hair && HAIR_STYLES[hair.assetId] && (
        <>
          <HairControls item={hair} />
          <WindControls />
          <button type="button" data-testid="hair-adjust" onClick={() => select({ kind: 'attachment', id: hair.id })} className="text-xs text-fg-muted underline hover:text-fg">
            Move, turn or resize the hair…
          </button>
        </>
      )}
    </>
  );
}

/** The face's expression and its strength. */
function FaceSection() {
  const face = useFigureStore((s) => s.face);
  const options = [{ id: null, name: 'Neutral', note: 'The face as modelled, at rest.' }, ...FACE_EXPRESSION_INFO];
  const current = options.find((o) => o.id === (face?.expression ?? null))!;
  return (
    <section className="space-y-2">
      <FaceTypeSection />
      <h3 className={`${heading} border-t border-line pt-3`}>Expression</h3>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Expressions">
        {options.map((o) => (
          <button
            key={o.id ?? 'neutral'}
            type="button"
            data-testid={`face-${o.id ?? 'neutral'}`}
            aria-pressed={current.id === o.id}
            onClick={() => setFaceExpression(o.id)}
            className={`h-9 rounded-md border px-2 text-sm ${current.id === o.id ? 'border-accent bg-accent/10 font-medium text-fg' : 'border-line text-fg hover:bg-surface-hover'}`}
          >
            {o.name}
          </button>
        ))}
      </div>
      <p className="text-xs text-fg-subtle" data-testid="face-note">{current.note}</p>
      {face && (
        <AxisSlider testId="face-amount" label="Strength" value={Math.round(face.amount * 100)} min={5} max={100} step={1} unit="%" onChange={(v) => setFaceAmount(v / 100)} />
      )}
      <p className="text-xs text-fg-subtle">About 50% is the usual look; 100% is the extreme. Expressions move the skin, brows, lashes and eyelids, on every body shape; the eyeballs stay put.</p>
      <section className="space-y-3 pt-2" data-testid="face-features">
        <h3 className={heading}>Features</h3>
        <p className="text-xs text-fg-subtle">Reshape the face itself; beards, marks and masks follow. The muzzle at full is a vanara’s face.</p>
        {FACE_SECTIONS.map((sec) => (
          <FeatureGroup key={sec.id} section={sec.id} label={sec.label} />
        ))}
      </section>
      <FacialHairSection />
      <FaceMarksSection />
      <BodyColoursSection />
    </section>
  );
}

const faceThumbs = `${import.meta.env.BASE_URL}thumbs/faces/`;

/**
 * Face types (Phase 13.7): a face for a woman or a man in one step, every
 * slider below still editable; *Vary* nudges them all a little, for crowds.
 * The figure's own body's types are listed first; the others are a tap away.
 */
function FaceTypeSection() {
  const bodyModelId = useFigureStore((s) => s.bodyModelId);
  const shape = useFigureStore((s) => s.shape);
  const [chosen, setChosen] = useState<BodyGender | null>(null);
  const gender = chosen ?? genderOf(bodyModelId);
  void shape;
  const active = matchingFaceType();
  const tile = (on: boolean) => `flex flex-col items-center gap-1 rounded-md border p-1.5 text-center ${on ? 'border-accent bg-accent/10' : 'border-line hover:bg-surface-hover'}`;
  const options = [
    { id: '', name: 'As modelled', description: 'The face as modelled: every face slider in the middle', thumb: `${genderOf(bodyModelId)}-stock` },
    ...FACE_TYPES.filter((t) => t.gender === gender).map((t) => ({ id: t.id, name: t.name, description: t.description, thumb: t.id })),
  ];
  const note = active === null ? 'Your own face: changed from a type, or by the sliders below.' : (options.find((o) => o.id === active)?.description ?? FACE_TYPES.find((t) => t.id === active)?.description);
  return (
    <section className="space-y-2" data-testid="face-types">
      <div className="flex items-center justify-between gap-2">
        <h3 className={heading}>Face type</h3>
        <Segmented
          label="Face types for"
          value={gender}
          onChange={setChosen}
          options={[
            { value: 'feminine', label: 'Women', testId: 'face-types-feminine' },
            { value: 'masculine', label: 'Men', testId: 'face-types-masculine' },
          ]}
        />
      </div>
      <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Face types">
        {options.map((o) => (
          <button
            key={o.id || 'stock'}
            type="button"
            data-testid={`face-type-${o.id || 'stock'}`}
            aria-pressed={active === o.id}
            onClick={() => (o.id ? applyFaceType(o.id) : resetFace())}
            title={o.description}
            className={tile(active === o.id)}
          >
            <img
              src={`${faceThumbs}${o.thumb}.webp`}
              alt=""
              width={56}
              height={56}
              loading="lazy"
              className="h-14 w-14 rounded bg-surface-raised object-cover"
              onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')}
            />
            <span className="text-xs font-medium leading-tight text-fg">{o.name}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-fg-subtle" data-testid="face-type-note">
        {note}
      </p>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-fg-subtle">A starting point: every slider below stays yours. Vary nudges them all a little, so a crowd isn’t cloned.</p>
        <Button data-testid="face-vary" onClick={() => varyFace()}>
          Vary
        </Button>
      </div>
    </section>
  );
}

/** One part of the face's sliders (Phase 13.7), folded but for Age; its header says how many are changed. */
function FeatureGroup({ section, label }: { section: FaceSectionId; label: string }) {
  const params = SHAPE_PARAMS.filter((p) => p.group === 'face' && p.section === section);
  const changed = useFigureStore((s) => params.filter((p) => shapeValue(s.shape?.values, p.id) !== p.default).length);
  return (
    <details open={section === 'age'} data-testid={`face-group-${section}`} className="group rounded-md">
      <summary className="flex h-9 cursor-pointer list-none items-center justify-between rounded-md px-1 text-xs font-semibold text-fg-muted hover:bg-surface-hover">
        <span>
          {label}
          {changed > 0 && <span className="ml-1.5 font-normal text-fg-subtle">· {changed} changed</span>}
        </span>
        <span aria-hidden className="transition-transform group-open:rotate-90">
          ›
        </span>
      </summary>
      <div className="space-y-3 px-1 pb-3 pt-1">
        {params.map((p) => (
          <ShapeSlider key={p.id} param={p} />
        ))}
      </div>
    </details>
  );
}

const FACIAL_HAIRS = ASSETS.filter((a) => a.category === 'facial-hair');

/** Moustache or beard (Phase 11): one at a time on the body's own head (or none), then its length, curl and colour. */
function FacialHairSection() {
  const attachments = useFigureStore((s) => s.attachments);
  const worn = attachments.find((a) => ASSET_MAP.get(a.assetId)?.category === 'facial-hair' && !a.target.limbId);
  const tile = (on: boolean) => `rounded-md border px-2 py-2 text-left text-sm ${on ? 'border-accent bg-accent/10 text-fg' : 'border-line text-fg hover:bg-surface-hover'}`;
  return (
    <section className="space-y-2 border-t border-line pt-3" data-testid="facial-hair">
      <div className="flex items-center justify-between gap-2">
        <h3 className={heading}>Facial hair</h3>
        <button type="button" data-testid="facial-hair-none" aria-pressed={!worn} onClick={removeFacialHair} className={`${tile(!worn)} py-1`}>
          None
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Moustaches and beards">
        {FACIAL_HAIRS.map((a) => (
          <button
            key={a.id}
            type="button"
            data-testid={`asset-${a.id}`}
            aria-pressed={worn?.assetId === a.id}
            title={a.description}
            onClick={() => worn?.assetId !== a.id && addAttachment(a.id, { jointId: 'head' }, { select: false })}
            className={tile(worn?.assetId === a.id)}
          >
            {a.name}
          </button>
        ))}
      </div>
      {worn && <FacialHairControls item={worn} />}
      <p className="text-xs text-fg-subtle">Grown on this face; extra heads take it with Heads → Dress like the first.</p>
    </section>
  );
}

const markTile = (on: boolean) => `rounded-md border px-2 py-2 text-left text-sm ${on ? 'border-accent bg-accent/10 text-fg' : 'border-line text-fg hover:bg-surface-hover'}`;
const MARKS = ASSETS.filter((a) => a.category === 'markings');

/** A mark on the forehead (one at a time, or none), and fangs (Phase 11). */
function FaceMarksSection() {
  const attachments = useFigureStore((s) => s.attachments);
  const own = (id: string) => attachments.some((a) => a.assetId === id && !a.target.limbId);
  const forehead = MARKS.filter((a) => a.slot === 'forehead');
  const worn = forehead.find((a) => own(a.id));
  return (
    <section className="space-y-2 border-t border-line pt-3" data-testid="face-marks">
      <div className="flex items-center justify-between gap-2">
        <h3 className={heading}>Forehead mark</h3>
        <button type="button" data-testid="forehead-none" aria-pressed={!worn} onClick={() => removeSlot('forehead')} className={`${markTile(!worn)} py-1`}>
          None
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Forehead marks">
        {forehead.map((a) => (
          <button key={a.id} type="button" data-testid={`asset-${a.id}`} aria-pressed={worn?.id === a.id} title={a.description} onClick={() => worn?.id !== a.id && addAttachment(a.id, { jointId: 'head' }, { select: false })} className={markTile(worn?.id === a.id)}>
            {a.name}
          </button>
        ))}
        <button type="button" data-testid="asset-fangs" aria-pressed={own('fangs')} title={ASSET_MAP.get('fangs')?.description} onClick={() => toggleBodyItem('fangs')} className={markTile(own('fangs'))}>
          Fangs
        </button>
      </div>
    </section>
  );
}

/** Marks on the body (Phase 11): paste and ash on the chest, scars; each on or off. */
function BodyMarksSection() {
  const attachments = useFigureStore((s) => s.attachments);
  const own = (id: string) => attachments.some((a) => a.assetId === id && !a.target.limbId);
  return (
    <section className="space-y-2 border-t border-line pt-3" data-testid="body-marks">
      <h3 className={heading}>On the skin</h3>
      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Marks on the skin">
        {MARKS.filter((a) => a.mounts[0] === 'chest').map((a) => (
          <button key={a.id} type="button" data-testid={`asset-${a.id}`} aria-pressed={own(a.id)} title={a.description} onClick={() => toggleBodyItem(a.id)} className={markTile(own(a.id))}>
            {a.name}
          </button>
        ))}
      </div>
      <p className="text-xs text-fg-subtle">Fitted to this body’s chest and shoulders; paste and ash take each other’s place.</p>
    </section>
  );
}

/** Colours of the eyes, lips, eyelids, palms and soles (Phase 9.5): as modelled, a swatch, or any colour. */
function BodyColoursSection() {
  const colours = useFigureStore((s) => s.colours);
  const setColours = useFigureStore((s) => s.setColours);
  const set = (part: BodyColourPart, hex: string | null) => asHistoryStep(() => setColours({ [part]: hex }));
  return (
    <section className="space-y-3 border-t border-line pt-3" data-testid="body-colours">
      <div className="flex items-center justify-between">
        <h3 className={heading}>Colours</h3>
        <button type="button" data-testid="colours-reset" disabled={!colours} onClick={() => asHistoryStep(() => setColours(null))} className="text-xs text-fg-muted hover:text-fg disabled:opacity-40">
          All as modelled
        </button>
      </div>
      {BODY_COLOUR_PARTS.map((part) => {
        const value = colours?.[part.id] ?? null;
        return (
          <div key={part.id} className="space-y-1" data-testid={`colour-${part.id}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-fg" title={part.note}>
                {part.name}
              </span>
              <span className="text-xs text-fg-subtle" data-testid={`colour-${part.id}-value`}>
                {value ? (part.swatches.find((s) => s.hex === value)?.name ?? value) : 'As modelled'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`${part.name} colour`}>
              <button
                type="button"
                data-testid={`colour-${part.id}-none`}
                aria-pressed={!value}
                title="As modelled"
                onClick={() => set(part.id, null)}
                className={`h-7 rounded-md border px-2 text-xs ${!value ? 'border-accent text-fg' : 'border-line text-fg-muted hover:text-fg'}`}
              >
                As is
              </button>
              {part.swatches.map((s) => (
                <button
                  key={s.hex}
                  type="button"
                  data-testid={`colour-${part.id}-${s.name.toLowerCase().replace(/\s+/g, '-')}`}
                  aria-pressed={value === s.hex}
                  aria-label={`${part.name}: ${s.name}`}
                  title={s.name}
                  onClick={() => set(part.id, s.hex)}
                  className={`h-7 w-7 rounded-full border-2 ${value === s.hex ? 'border-accent' : 'border-line'}`}
                  style={{ background: s.hex }}
                />
              ))}
              <label className="relative h-7 w-7 cursor-pointer overflow-hidden rounded-full border-2 border-dashed border-line" title="Any colour">
                <span className="sr-only">{part.name}: any colour</span>
                <input
                  type="color"
                  data-testid={`colour-${part.id}-pick`}
                  value={value ?? part.swatches[0]!.hex}
                  onChange={(e) => setColours({ [part.id]: e.target.value })}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>
          </div>
        );
      })}
      <p className="text-xs text-fg-subtle">The iconographic skins can bring their own: Shyama comes with pink lids, lips, palms and soles.</p>
    </section>
  );
}

/** Clay or textured, and the skin colour (which applies to both). */
function SkinSection() {
  const materialMode = useWorkspaceStore((s) => s.materialMode);
  const setMaterialMode = useWorkspaceStore((s) => s.setMaterialMode);
  return (
    <>
      <section className="flex items-center justify-between gap-2">
        <h3 className={heading}>Material</h3>
        <Segmented
          label="Material"
          value={materialMode}
          onChange={setMaterialMode}
          options={[
            { value: 'clay', label: 'Clay', testId: 'material-clay' },
            { value: 'textured', label: 'Textured', testId: 'material-textured' },
          ]}
        />
      </section>
      <SkinColourControl />
      <BodyMarksSection />
    </>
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
