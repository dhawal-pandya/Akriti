import { beforeEach, describe, expect, it } from 'vitest';
import { Mesh, Vector3, type Material } from 'three';
import { ASSET_MAP, ASSETS, mountOfJoint } from '../../data/assets/catalogue';
import { SCENE_TEMPLATES } from '../../data/scenes/sceneTemplates';
import { ASSET_MATERIALS, instantiateAsset, setItemMetal as paintMetal } from '../../engine/attachments/proceduralAssets';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, undo } from '../../store/historyStore';
import { useProjectStore } from '../../store/projectStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addArm, addHead } from '../figures/limbActions';
import { captureProject } from '../projects/projectDocument';
import { sceneDocument } from '../scenes/sceneDocument';
import type { SceneFigure } from '../../data/scenes/sceneTemplates';
import { addAttachment, attachToJoint, detachToScene, dressEveryArm, dressEveryHead, findItem, mountTargets, setItemMetal } from './attachmentActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();
const JEWELLERY = ASSETS.filter((a) => a.category === 'jewellery');

describe('jewellery (Phase 11)', () => {
  it('the catalogue has the armlet, bangles, anklets, belly band, choker, snake bracelet, earrings, haar and the kirita', () => {
    for (const id of ['keyura', 'kankana', 'nupura', 'udarabandha', 'kantha', 'sarpa-valaya', 'makara-kundala', 'haar-layered', 'kirita-mukuta']) expect(ASSET_MAP.has(id), id).toBe(true);
    expect(JEWELLERY.length).toBeGreaterThanOrEqual(8);
    // Each builds on both bodies, without the placeholder.
    for (const a of [...JEWELLERY, ASSET_MAP.get('kirita-mukuta')!])
      for (const body of ['ubc-male', 'ubc-female']) expect(instantiateAsset(a.source, body).missing, `${a.id} on ${body}`).toBe(false);
  });

  it('rings hang from the bone they close round: upper arm, forearm (wrist), shin (ankle), spine1 (waist), neck', () => {
    expect(mountOfJoint('upperArm.L')).toBe('upperArm');
    expect(mountOfJoint('forearm.R')).toBe('wrist');
    expect(mountOfJoint('shin.L')).toBe('ankle');
    expect(mountOfJoint('spine1')).toBe('waist');
    expect(mountOfJoint('neck')).toBe('neck');
  });

  it('a pair goes on both arms in one undo step; on a selected extra arm, only on that arm', () => {
    addAttachment('keyura');
    expect(fig().attachments.filter((a) => a.assetId === 'keyura').map((a) => a.target.jointId).sort()).toEqual(['upperArm.L', 'upperArm.R']);
    undo();
    expect(fig().attachments.some((a) => a.assetId === 'keyura')).toBe(false);
    const arm = addArm('L')!;
    useWorkspaceStore.getState().select({ kind: 'joint', jointId: 'forearm.L', limbId: arm });
    addAttachment('kankana');
    const on = fig().attachments.filter((a) => a.assetId === 'kankana');
    expect(on).toHaveLength(1);
    expect(on[0]!.target).toEqual({ jointId: 'forearm.L', limbId: arm });
  });

  it('extra arms and heads offer the new mounts; dressing copies the jewellery to each', () => {
    const arm = addArm('R')!;
    const head = addHead('L')!;
    expect(mountTargets('upperArm')).toContainEqual({ jointId: 'upperArm.R', limbId: arm });
    expect(mountTargets('wrist')).toContainEqual({ jointId: 'forearm.R', limbId: arm });
    expect(mountTargets('neck')).toContainEqual({ jointId: 'neck', limbId: head });
    expect(mountTargets('ankle')).toEqual([{ jointId: 'shin.R' }, { jointId: 'shin.L' }]);
    addAttachment('keyura', undefined, { select: false });
    addAttachment('kantha', { jointId: 'neck' }, { select: false });
    addAttachment('makara-kundala', { jointId: 'head' }, { select: false });
    expect(dressEveryArm()).toBe(1);
    expect(fig().attachments.find((a) => a.target.limbId === arm)).toMatchObject({ assetId: 'keyura', target: { jointId: 'upperArm.R', limbId: arm } });
    expect(dressEveryHead()).toBeGreaterThanOrEqual(2);
    expect(fig().attachments.filter((a) => a.target.limbId === head).map((a) => a.assetId)).toEqual(expect.arrayContaining(['kantha', 'makara-kundala']));
  });

  it('a piece can be worn in silver: saved, undoable, kept when detached and attached again', () => {
    const id = addAttachment('kantha', { jointId: 'neck' })!;
    setItemMetal(id, 'silver');
    expect(findItem(id)!.item.metal).toBe('silver');
    undo();
    expect(findItem(id)!.item.metal).toBeUndefined();
    setItemMetal(id, 'silver');
    detachToScene(id);
    expect(findItem(id)).toMatchObject({ kind: 'scene', item: { metal: 'silver' } });
    attachToJoint(id, { jointId: 'neck' });
    expect(findItem(id)).toMatchObject({ kind: 'attached', item: { metal: 'silver' } });
    const t = '2026-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Silver', createdAt: t, updatedAt: t });
    const doc = parseProjectDocument(parseJsonText(JSON.stringify(captureProject())));
    expect(doc.figures[0]!.attachments.find((a) => a.id === id)!.metal).toBe('silver');
    expect(() => parseProjectDocument({ ...doc, figures: [{ ...doc.figures[0]!, attachments: [{ ...doc.figures[0]!.attachments[0]!, metal: 'bronze' }] }] })).toThrow();
  });

  it('silver takes the place of gold in one instance only; the shared pieces stay gold', () => {
    const names = (o: ReturnType<typeof instantiateAsset>['object']) => {
      const out = new Set<string>();
      o.traverse((m) => m instanceof Mesh && out.add((m.material as Material).name));
      return out;
    };
    const silver = instantiateAsset('procedural:keyura', 'ubc-male').object;
    paintMetal(silver, 'silver');
    expect(names(silver).has('gold')).toBe(false);
    expect(names(silver).has('silver')).toBe(true);
    expect(names(instantiateAsset('procedural:keyura', 'ubc-male').object).has('gold')).toBe(true);
    expect(ASSET_MATERIALS.silver.metalness).toBe(1);
  });

  it('a scene wears pairs on both sides, a piece on a named joint, and dresses extra arms and heads', () => {
    const study = SCENE_TEMPLATES.find((s) => s.id === 'study.ten-heads')!;
    const one = (f: SceneFigure) => sceneDocument({ ...study, figures: [f] }).figures[0]!;
    const data = one(study.figures[0]!);
    const count = (asset: string) => data.attachments.filter((a) => a.assetId === asset).length;
    expect(count('kirita-mukuta')).toBe(10);
    expect(count('kantha')).toBe(10);
    expect(count('makara-kundala')).toBe(10);
    expect(count('keyura')).toBe(2);
    expect(count('nupura')).toBe(2);
    expect(data.attachments.filter((a) => a.assetId === 'nupura').map((a) => a.target.jointId).sort()).toEqual(['shin.L', 'shin.R']);
    const snake = one({ ...study.figures[0]!, heads: undefined, worn: ['sarpa-valaya@forearm.L', 'keyura'], arms: [{ side: 'L', pose: {} }] });
    expect(snake.attachments.find((a) => a.assetId === 'sarpa-valaya')!.target).toEqual({ jointId: 'forearm.L' });
    // The extra arm wears the natural left arm's armlet.
    expect(snake.attachments.filter((a) => a.assetId === 'keyura' && a.target.limbId)).toHaveLength(1);
    expect(() => one({ ...study.figures[0]!, worn: ['keyura@shin.L'] })).toThrow(/not worn on/);
  });

  it('Ravana’s weapons and Rama’s kit: in the catalogue, built on both bodies', () => {
    for (const id of ['chandrahas', 'mudgara', 'parigha', 'tomara', 'shakti-bells', 'pasha', 'ankusha', 'kodanda', 'kodanda-drawn', 'tunira', 'arrow', 'yajnopavita'])
      for (const body of ['ubc-male', 'ubc-female']) expect(instantiateAsset(ASSET_MAP.get(id)?.source, body).missing, `${id} on ${body}`).toBe(false);
  });

  it('the quiver hangs behind the right shoulder; the sacred thread crosses the left', () => {
    const top = (id: string) => {
      const o = instantiateAsset(ASSET_MAP.get(id)!.source, 'ubc-male').object;
      o.updateMatrixWorld(true);
      let best = new Vector3(0, -Infinity, 0);
      o.traverse((m) => {
        if (!(m instanceof Mesh)) return;
        const p = m.geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const v = new Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
          if (v.y > best.y) best = v;
        }
      });
      return best;
    };
    const quiver = top('tunira');
    expect(quiver.x, 'over the right shoulder').toBeLessThan(-0.05);
    expect(quiver.z, 'behind').toBeLessThan(-0.03);
    expect(top('yajnopavita').x, 'over the left shoulder').toBeGreaterThan(0.05);
  });
});
