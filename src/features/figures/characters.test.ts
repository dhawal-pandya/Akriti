import { beforeEach, describe, expect, it } from 'vitest';
import { ASSET_MAP } from '../../data/assets/catalogue';
import { FACE_TYPE_MAP } from '../../data/bodies/faceTypes';
import { bodyKeyOf } from '../../data/bodies/shapeParams';
import { CHARACTER_CLASSES, CHARACTER_MAP, CHARACTERS, withCharacter } from '../../data/characters/characters';
import { SCENE_TEMPLATE_MAP, SCENE_TEMPLATES } from '../../data/scenes/sceneTemplates';
import { POSE_PRESETS } from '../../data/presets/poses';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, undo } from '../../store/historyStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addAttachment } from '../accessories/attachmentActions';
import { lookDocument, sceneDocument } from '../scenes/sceneDocument';
import { applyCharacter, matchingCharacter, matchingCharacters } from './characterActions';
import { addArm } from './limbActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();
const worn = () => fig().attachments.filter((a) => !a.target.limbId).map((a) => a.assetId);

describe('characters (data)', () => {
  it('every character builds: its items, garments, body type and heads all exist', () => {
    for (const c of CHARACTERS) {
      expect(() => lookDocument(c.look), c.id).not.toThrow();
      expect(CHARACTER_CLASSES.some((k) => k.id === c.class), c.id).toBe(true);
    }
    expect(new Set(CHARACTERS.map((c) => c.id)).size).toBe(CHARACTERS.length);
  });

  it('every class has characters, and the classes Phase 13.5 asks for are there', () => {
    for (const k of CHARACTER_CLASSES) expect(CHARACTERS.filter((c) => c.class === k.id).length, k.id).toBeGreaterThanOrEqual(3);
    for (const id of ['ravana', 'kumbhakarna', 'rakshasa-tall', 'rakshasa-pot-bellied', 'hanuman', 'sugriva', 'vali', 'hanuman-masked', 'hanuman-mendicant', 'indra'])
      expect(CHARACTER_MAP.has(id), id).toBe(true);
  });

  it('the vanaras with monkey faces share one body, so the ape head is built once for them all', () => {
    const vanaras = CHARACTERS.filter((c) => c.class === 'vanara');
    const keys = new Set(vanaras.map((c) => bodyKeyOf(c.look.body, lookDocument(c.look).shape)));
    expect(keys.size).toBe(1);
    for (const c of vanaras) {
      expect(c.look.worn, c.id).toEqual(expect.arrayContaining(['vanara-head', 'vanara-tail']));
      expect(c.look.shape?.armLength, c.id).toBe(1.3);
    }
  });

  it('Vali and Sugriva are one look, as Valmiki has it: only the garland tells them apart', () => {
    const look = (id: string) => CHARACTER_MAP.get(id)!.look;
    expect(look('vali')).toEqual(look('sugriva'));
    const garland = look('sugriva-garland');
    expect({ ...garland, worn: garland.worn!.filter((w) => w !== 'flower-garland') }).toEqual(look('vali'));
    expect(garland.worn).toContain('flower-garland');
    // In masks too.
    const masked = look('sugriva-masked');
    expect({ ...masked, worn: masked.worn!.filter((w) => w !== 'flower-garland') }).toEqual(look('vali-masked'));
  });

  it('Shurpanakha comes in three forms: the lovely one she takes, the rakshasi, and with her nose and ears cut off', () => {
    const look = (id: string) => CHARACTER_MAP.get(id)!.look;
    expect(look('shurpanakha-beautiful').worn).not.toContain('fangs');
    expect(look('shurpanakha-beautiful').skin).toMatchObject({ mode: 'natural' });
    expect(look('shurpanakha').shape).not.toHaveProperty('noseCut');
    const cut = look('shurpanakha-cut');
    expect(cut.shape).toMatchObject({ noseCut: 1, earsCut: 1 });
    expect(cut.worn).toContain('wounds-nose-ears');
    // The same rakshasi, before and after.
    expect(cut.skin).toEqual(look('shurpanakha').skin);
    expect(cut.garments).toEqual(look('shurpanakha').garments);
    expect(SCENE_TEMPLATE_MAP.get('study.shurpanakha')!.figures.map((f) => f.character)).toEqual(['shurpanakha-beautiful', 'shurpanakha', 'shurpanakha-cut']);
  });

  it('Hanuman stands taller than Vali and Sugriva, in every form', () => {
    for (const h of ['hanuman', 'hanuman-masked', 'hanuman-mendicant'])
      for (const b of ['vali', 'sugriva', 'sugriva-garland', 'vali-masked', 'sugriva-masked'])
        expect(CHARACTER_MAP.get(h)!.look.scale ?? 1, `${h} over ${b}`).toBeGreaterThan(CHARACTER_MAP.get(b)!.look.scale ?? 1);
  });

  it('the vanaras with monkey faces wear the fighter’s kacha; the masked ones the undyed dhoti', () => {
    for (const c of CHARACTERS.filter((x) => x.class === 'vanara')) expect(c.look.garments, c.id).toEqual(['kacha']);
    for (const c of CHARACTERS.filter((x) => x.class === 'vanara-masked' && x.id !== 'hanuman-mendicant'))
      expect(c.look.garments, c.id).toEqual([{ id: 'dhoti-kaccha', colours: { base: '#e2d8c3', border: '#a8916a', motif: '#7d6748' } }]);
  });

  it('the masked vanaras have a man’s face, a monkey mask and a jewelled tail; the mendicant has neither', () => {
    for (const c of CHARACTERS.filter((x) => x.class === 'vanara-masked' && x.id !== 'hanuman-mendicant')) {
      expect(c.look.worn, c.id).toEqual(expect.arrayContaining(['mask-vanara', 'tail-ornament']));
      expect(c.look.worn, c.id).not.toContain('vanara-head');
    }
    const mendicant = CHARACTER_MAP.get('hanuman-mendicant')!.look;
    expect(mendicant.worn).not.toContain('mask-vanara');
    expect(mendicant.worn).not.toContain('vanara-tail');
    expect(mendicant.shape?.armLength).toBe(1.3);
  });

  it('the devas stand on the daśatāla canon and larger than men', () => {
    for (const c of CHARACTERS.filter((x) => x.class === 'deva')) {
      expect(c.look.shape?.legLength, c.id).toBeGreaterThan(1);
      expect(c.look.scale, c.id).toBeGreaterThan(1);
    }
  });

  it('Ravana has ten heads and eighteen more arms, each with a weapon', () => {
    const ravana = CHARACTER_MAP.get('ravana')!;
    expect(ravana.look.heads).toEqual({ layout: 'row', count: 10 });
    expect(ravana.arms).toHaveLength(18);
    expect(ravana.arms!.every((a) => a.item && ASSET_MAP.has(a.item))).toBe(true);
  });

  it('no Hanuman holds a mace, in any scene, preset or character', () => {
    for (const t of SCENE_TEMPLATES)
      for (const f of t.figures.map(withCharacter)) {
        if (!/hanuman/i.test(f.name) && !/hanuman/.test(f.character ?? '')) continue;
        const held = [...Object.values(f.hands ?? {}), ...(f.arms ?? []).map((a) => a.item), ...(f.worn ?? [])];
        expect(held, `${t.id} ${f.name}`).not.toContain('gada');
        const holds = POSE_PRESETS.find((p) => p.id === f.pose)?.holds ?? [];
        if (!f.hands) expect(holds.map((h) => h.assetId), `${t.id} ${f.name}`).not.toContain('gada');
      }
    for (const p of POSE_PRESETS) if (/hanuman/i.test(p.name)) expect((p.holds ?? []).map((h) => h.assetId), p.id).not.toContain('gada');
    expect(ASSET_MAP.get('gada')!.description).not.toMatch(/hanuman/i);
  });

  it('a look names a face type and a vary seed: the body type, then the whole face, then its own values; varied last (Phase 13.7)', () => {
    const regal = FACE_TYPE_MAP.get('regal')!.values;
    const soft = lookDocument({ body: 'ubc-female', type: 'soft' }).shape!.values;
    const sita = lookDocument({ body: 'ubc-female', type: 'soft', faceType: 'regal' }).shape!;
    // The body is Soft's; the face is the type's, every face slider (Soft's lashes too).
    expect(sita.values.muscleArms).toBe(soft.muscleArms);
    expect(sita.values.noseBridge).toBe(regal.noseBridge);
    expect(sita.values.lashes).toBeUndefined();
    expect(sita.type).toBe('soft');
    const own = lookDocument({ body: 'ubc-male', faceType: 'noble', shape: { noseBridge: 0.1 } }).shape!.values;
    expect(own.noseBridge).toBe(0.1);
    const a = lookDocument({ body: 'ubc-male', faceType: 'noble', vary: 4 }).shape!.values;
    expect(lookDocument({ body: 'ubc-male', faceType: 'noble', vary: 4 }).shape!.values).toEqual(a);
    expect(lookDocument({ body: 'ubc-male', faceType: 'noble', vary: 5 }).shape!.values).not.toEqual(a);
    expect(() => lookDocument({ body: 'ubc-male', faceType: 'nobody' })).toThrow(/face type/);
  });

  it('the people of the Ramayana have faces of their own (Phase 13.7)', () => {
    const face = (id: string) => CHARACTER_MAP.get(id)!.look.faceType;
    expect([face('rama'), face('lakshmana'), face('sita'), face('vasishtha'), face('shurpanakha-beautiful')]).toEqual(['noble', 'noble', 'regal', 'sage', 'sultry']);
    // Brothers alike, not twins.
    expect(lookDocument(CHARACTER_MAP.get('rama')!.look).shape).not.toEqual(lookDocument(CHARACTER_MAP.get('lakshmana')!.look).shape);
    // Shurpanakha's misshapen eyes: round and slanting down.
    const s = lookDocument(CHARACTER_MAP.get('shurpanakha')!.look).shape!.values;
    expect(s.eyeShape).toBe(1);
    expect(s.eyeTilt).toBeLessThan(0);
    for (const c of CHARACTERS) if (c.look.faceType) expect(FACE_TYPE_MAP.has(c.look.faceType), c.id).toBe(true);
  });

  it('a scene figure naming a character takes its look, and its own fields win', () => {
    const f = withCharacter({ name: 'Hanuman', character: 'hanuman', body: 'ubc-male', pose: 'basic.relaxed-standing', at: [1, 0, 0] });
    expect(f.worn).toContain('vanara-head');
    expect(f.at).toEqual([1, 0, 0]);
    const own = withCharacter({ name: 'Hanuman', character: 'hanuman', body: 'ubc-male', pose: 'basic.relaxed-standing', worn: ['vanara-head'] });
    expect(own.worn).toEqual(['vanara-head']);
    const doc = sceneDocument({ id: 't', name: 't', description: '', kind: 'deity', figures: [{ name: 'Ravana', character: 'ravana', body: 'ubc-male', pose: 'basic.neutral-standing' }] });
    expect(doc.figures[0]!.limbs.filter((l) => l.template === 'head')).toHaveLength(9);
    expect(doc.figures[0]!.limbs.filter((l) => l.template === 'arm')).toHaveLength(18);
  });
});

describe('applying a character', () => {
  it('dresses the figure and keeps its pose, place and what its hands hold', () => {
    useFigureStore.getState().setJointRotation('forearm.L', { x: -40, y: 0, z: 0 });
    useFigureStore.getState().setTransform({ position: [0.5, 0, 0], rotation: [0, 30, 0] });
    addAttachment('trishul', { jointId: 'hand.R' });
    expect(applyCharacter('hanuman')).toBe(true);
    expect(fig().pose['forearm.L']).toEqual({ x: -40, y: 0, z: 0 });
    expect(fig().transform.position).toEqual([0.5, 0, 0]);
    expect(fig().transform.rotation).toEqual([0, 30, 0]);
    expect(worn()).toContain('trishul');
    expect(worn()).toEqual(expect.arrayContaining(['vanara-head', 'vanara-tail']));
    expect(fig().shape?.values.armLength).toBe(1.3);
    expect(fig().colours?.face).toBe('#a9473a');
    expect(matchingCharacter()).toBe('hanuman');
  });

  it('finds both characters that share a look', () => {
    applyCharacter('vali');
    expect(matchingCharacters()).toEqual(expect.arrayContaining(['vali', 'sugriva']));
    applyCharacter('sugriva-garland');
    expect(matchingCharacters()).toEqual(['sugriva-garland']);
  });

  it('switching characters replaces the last one’s items rather than piling them up', () => {
    applyCharacter('ravana');
    expect(fig().limbs.filter((l) => l.template === 'head')).toHaveLength(9);
    expect(fig().transform.scale).toBe(1.35);
    applyCharacter('sita');
    expect(fig().bodyModelId).toBe('ubc-female');
    expect(fig().limbs.filter((l) => l.template === 'head')).toHaveLength(0);
    expect(worn()).not.toContain('kirita-mukuta');
    expect(fig().transform.scale).toBeUndefined();
    expect(fig().garments.map((g) => g.garmentId)).toEqual(['kuchabandha', 'saree-nivi', 'saree-pallu']);
  });

  it('Ravana brings his arms; others keep the figure’s extra arms and dress them', () => {
    const arm = addArm('L')!;
    applyCharacter('angada');
    expect(fig().limbs.map((l) => l.id)).toContain(arm);
    // Angada's armlet is worn by the extra arm on its side too.
    expect(fig().attachments.some((a) => a.target.limbId === arm && a.assetId === 'keyura')).toBe(true);
    applyCharacter('ravana');
    expect(fig().limbs.filter((l) => l.template === 'arm')).toHaveLength(18);
    expect(fig().limbs.map((l) => l.id)).not.toContain(arm);
    // Leaving Ravana takes his arms and their weapons with him.
    applyCharacter('hanuman');
    expect(fig().limbs).toHaveLength(0);
    expect(fig().attachments.some((a) => a.target.limbId)).toBe(false);
  });

  it('is one undo step', () => {
    const before = structuredClone({ attachments: fig().attachments, shape: fig().shape, body: fig().bodyModelId });
    applyCharacter('shurpanakha');
    expect(fig().bodyModelId).toBe('ubc-female');
    undo();
    expect({ attachments: fig().attachments, shape: fig().shape, body: fig().bodyModelId }).toEqual(before);
  });

  it('an unknown character changes nothing', () => {
    const before = fig().attachments;
    expect(applyCharacter('nobody')).toBe(false);
    expect(fig().attachments).toBe(before);
  });
});
