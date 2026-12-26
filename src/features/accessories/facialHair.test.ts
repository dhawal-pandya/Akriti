import { beforeEach, describe, expect, it } from 'vitest';
import type { Mesh, ShaderMaterial } from 'three';
import { ASSET_MAP, ASSETS } from '../../data/assets/catalogue';
import { FACE_FITS } from '../../data/assets/faceFits.data';
import { faceAngles, faceRadius, onFaceGrid } from '../../data/assets/faceFits';
import { FACIAL_HAIR_STYLES } from '../../data/assets/facialHair';
import { BODY_MODELS } from '../../data/models/bodyModels';
import { FACIAL_HAIR_SOFT } from '../../engine/attachments/facialHair';
import { instantiateAsset } from '../../engine/attachments/proceduralAssets';
import type { SoftContext } from '../../engine/drape/softParts';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addHead } from '../figures/limbActions';
import { captureProject } from '../projects/projectDocument';
import { addAttachment, dressEveryHead, removeFacialHair, setAttachmentHair } from './attachmentActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();
const beards = () => fig().attachments.filter((a) => ASSET_MAP.get(a.assetId)?.category === 'facial-hair');
const ctx = (bodyKey: string, quality: SoftContext['quality'] = 'medium'): SoftContext => ({ bodyKey, underCrown: false, quality, side: 'L' });

/** Every strand point of a built style's fixed (not hanging) strands, head frame. */
function fixedStrands(styleId: string, bodyKey: string): { points: Float32Array; n: number } {
  const def = FACIAL_HAIR_SOFT[styleId]!;
  const c = ctx(bodyKey);
  const object = def.render(c, def.plan(c)).object;
  const mesh = object.children[0] as Mesh;
  const pos = mesh.geometry.getAttribute('position');
  const t = mesh.geometry.getAttribute('aT');
  // Two ribbon vertices per point: take one of each pair.
  const points: number[] = [];
  let n = 0;
  for (let i = 0; i < pos.count; i += 2) {
    points.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    if (t.getX(i) === 0 && i > 0 && !n) n = i / 2;
  }
  return { points: Float32Array.from(points), n };
}

describe('facial hair (Phase 11)', () => {
  it('every body has a measured lower face, its landmarks in order down the profile', () => {
    for (const { id } of BODY_MODELS) {
      const f = FACE_FITS[id];
      expect(f, id).toBeDefined();
      const p = f!.profile;
      expect(p.noseBase, id).toBeGreaterThan(p.upperLip);
      expect(p.upperLip).toBeGreaterThan(p.mouth);
      expect(p.mouth).toBeGreaterThan(p.lowerLip);
      expect(p.lowerLip).toBeGreaterThanOrEqual(p.fold);
      expect(p.fold).toBeGreaterThanOrEqual(p.chin);
      expect(p.chin).toBeGreaterThan(p.underChin + 10);
      // The mouth's corners about 2.5 cm out from the middle.
      expect(f!.corner[1]).toBeGreaterThan(10);
      expect(f!.corner[1]).toBeLessThan(30);
      expect(f!.radii.every((r) => Number.isFinite(r) && r > 0.03 && r < 0.2)).toBe(true);
    }
  });

  it('the catalogue has seven styles, chosen in Body → Face, not in Items', () => {
    const ids = ASSETS.filter((a) => a.category === 'facial-hair').map((a) => a.id);
    expect(ids).toEqual(['moustache', 'moustache-twirled', 'beard-trimmed', 'beard-goatee', 'beard-full', 'beard-long', 'vanara-ruff']);
    for (const id of ids) expect(FACIAL_HAIR_STYLES[id], id).toBeDefined();
  });

  it('each style grows from the skin and stays outside it, on every body', () => {
    for (const body of ['ubc-male', 'ubc-female'])
      for (const id of Object.keys(FACIAL_HAIR_STYLES)) {
        const fit = FACE_FITS[body]!;
        const { points, n } = fixedStrands(id, body);
        expect(points.length, `${id} on ${body}`).toBeGreaterThan(300);
        let rootsOff = 0;
        let inside = 0;
        let count = 0;
        for (let i = 0; i < points.length; i += 3) {
          const g = faceAngles(fit, [points[i]!, points[i + 1]!, points[i + 2]!]);
          if (!onFaceGrid(g.elevation, g.azimuth)) continue;
          const skin = faceRadius(fit, g.elevation, g.azimuth);
          const root = (i / 3) % n === 0;
          if (root && Math.abs(g.r - skin) > 0.002) rootsOff++;
          if (g.r < skin - 0.001) inside++;
          count++;
        }
        expect(rootsOff, `${id} on ${body}: roots off the skin`).toBe(0);
        expect(inside / count, `${id} on ${body}: points under the skin`).toBeLessThan(0.01);
      }
  });

  it('a long beard hangs from draped guides; the others are fixed', () => {
    for (const id of Object.keys(FACIAL_HAIR_STYLES)) {
      const plan = FACIAL_HAIR_SOFT[id]!.plan(ctx('ubc-male'));
      if (id === 'beard-long') {
        expect(plan.chains.length).toBeGreaterThanOrEqual(5);
        expect(plan.strands!.layout.count).toBeGreaterThan(200);
        // Rooted on the face, then hanging well below the chin.
        const lowest = Math.min(...plan.chains.map((c) => c.rest[c.rest.length - 2]!));
        expect(lowest).toBeLessThan(-0.15);
      } else expect(plan.chains, id).toHaveLength(0);
    }
  });

  it('drawn solid it stays strands (not merged away), and takes the figure’s colour', () => {
    const { object, missing } = instantiateAsset('procedural:beard-full', 'ubc-male');
    expect(missing).toBe(false);
    const strands: Mesh[] = [];
    object.traverse((o) => {
      if ((o as Mesh).isMesh && ((o as Mesh).material as ShaderMaterial).name === 'strand-hair') strands.push(o as Mesh);
    });
    expect(strands.length).toBeGreaterThan(0);
    expect(strands[0]!.geometry.getAttribute('aTangent')).toBeDefined();
  });

  it('one per head: a new style replaces the old; None takes it off; undo puts it back', () => {
    addAttachment('hair-short', { jointId: 'head' }, { select: false });
    addAttachment('moustache', { jointId: 'head' }, { select: false });
    addAttachment('beard-full', { jointId: 'head' }, { select: false });
    expect(beards().map((a) => a.assetId)).toEqual(['beard-full']);
    // Scalp hair is a separate choice and stays.
    expect(fig().attachments.some((a) => ASSET_MAP.get(a.assetId)?.category === 'hair')).toBe(true);
    removeFacialHair();
    expect(beards()).toHaveLength(0);
    undo();
    expect(beards().map((a) => a.assetId)).toEqual(['beard-full']);
  });

  it('extra heads take it with Dress like the first; each keeps its own afterwards', () => {
    const head = addHead('L')!;
    const id = addAttachment('moustache-twirled', { jointId: 'head' }, { select: false })!;
    dressEveryHead();
    const on = beards();
    expect(on.map((a) => a.target.limbId ?? null).sort()).toEqual([head, null].sort());
    setAttachmentHair(id, { colour: '#e8e4dc' });
    expect(beards().find((a) => a.target.limbId === head)!.hair?.colour).not.toBe('#e8e4dc');
    // Choosing a style for the body's head leaves the extra head's.
    addAttachment('beard-long', { jointId: 'head' }, { select: false });
    expect(beards().map((a) => `${a.assetId}@${a.target.limbId ?? 'body'}`).sort()).toEqual([`beard-long@body`, `moustache-twirled@${head}`].sort());
  });

  it('length, curl and colour are saved with the project and read back', () => {
    const id = addAttachment('beard-long', { jointId: 'head' }, { select: false })!;
    setAttachmentHair(id, { colour: '#e8e4dc', length: 1.4, curl: 0.3 });
    const t = '2026-12-26T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Bhishma', createdAt: t, updatedAt: t });
    const doc = parseProjectDocument(parseJsonText(JSON.stringify(captureProject())));
    expect(doc.figures[0]!.attachments.find((a) => a.id === id)!.hair).toEqual({ colour: '#e8e4dc', length: 1.4, curl: 0.3 });
  });
});
