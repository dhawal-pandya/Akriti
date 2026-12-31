import { beforeEach, describe, expect, it } from 'vitest';
import type { Mesh } from 'three';
import { ASSET_MAP, ASSETS } from '../../data/assets/catalogue';
import { skullFit, skullRadius } from '../../data/assets/skullFits';
import { torsoFit, torsoRadius } from '../../data/assets/torsoFits';
import { TORSO_FITS } from '../../data/assets/torsoFits.data';
import { BODY_MODELS } from '../../data/models/bodyModels';
import { instantiateAsset } from '../../engine/attachments/proceduralAssets';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, undo } from '../../store/historyStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addHead } from '../figures/limbActions';
import { addAttachment, dressEveryHead, removeSlot, toggleBodyItem } from './attachmentActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();
const worn = () => fig().attachments.filter((a) => ASSET_MAP.get(a.assetId)?.category === 'markings').map((a) => `${a.assetId}@${a.target.limbId ?? 'body'}`).sort();

/** Every vertex of a built item, in its own frame. */
function vertices(id: string, body: string): [number, number, number][] {
  const { object, missing } = instantiateAsset(`procedural:${id}`, body);
  expect(missing, id).toBe(false);
  const out: [number, number, number][] = [];
  object.updateMatrixWorld(true);
  object.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const p = mesh.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) out.push([p.getX(i), p.getY(i), p.getZ(i)]);
  });
  return out;
}

describe('marks on the face and skin (Phase 11)', () => {
  it('every body has a measured torso', () => {
    for (const { id } of BODY_MODELS) {
      const f = TORSO_FITS[id];
      expect(f, id).toBeDefined();
      expect(f!.rows).toBeGreaterThan(20);
      expect(f!.radii.every((r) => Number.isFinite(r) && r > 0 && r < 0.4), id).toBe(true);
      // The chest (from 12 cm below the spine3 joint up to it) is wide: the neck above it may be narrow.
      for (let y = -0.12; y <= 0; y += 0.02) for (let a = -180; a < 180; a += 15) expect(torsoRadius(f!, y, a), `${id} ${y} ${a}`).toBeGreaterThan(0.06);
      // Broader across than deep at the chest: the sides further from the axis than the front.
      expect(torsoRadius(f!, 0, 90)).toBeGreaterThan(torsoRadius(f!, 0, 0) * 0.9);
    }
  });

  it('the catalogue has forehead marks, fangs, paste, ash, scars and wounds; none of them in Items', () => {
    const ids = ASSETS.filter((a) => a.category === 'markings').map((a) => a.id);
    expect(ids).toEqual(['tripundra', 'urdhva-pundra', 'bindi', 'fangs', 'sandal-chest', 'vibhuti-chest', 'battle-scars', 'trinetra', 'trishul-wound', 'wounds-nose-ears']);
  });

  it('forehead marks lie on the forehead skin, above the brow ridge', () => {
    for (const body of ['ubc-male', 'ubc-female']) {
      const fit = skullFit(body);
      for (const id of ['tripundra', 'urdhva-pundra', 'bindi', 'trinetra']) {
        for (const [x, y, z] of vertices(id, body)) {
          const d = [x - fit.centre[0], y - fit.centre[1], z - fit.centre[2]];
          const r = Math.hypot(d[0]!, d[1]!, d[2]!);
          const theta = (Math.acos(d[1]! / r) * 180) / Math.PI;
          const phi = (Math.atan2(d[0]!, d[2]!) * 180) / Math.PI;
          const gap = r - skullRadius(fit, theta, phi);
          expect(gap, `${id} on ${body}`).toBeGreaterThan(-0.0012);
          expect(gap, `${id} on ${body}`).toBeLessThan(0.003);
          // On the front of the head.
          expect(z, `${id} on ${body}`).toBeGreaterThan(0.06);
        }
      }
    }
  });

  it('paste, ash and scars lie on the chest skin', () => {
    for (const body of ['ubc-male', 'ubc-female']) {
      const fit = torsoFit(body);
      for (const id of ['sandal-chest', 'vibhuti-chest', 'battle-scars']) {
        for (const [x, y, z] of vertices(id, body)) {
          const az = (Math.atan2(x, z - fit.axisZ) * 180) / Math.PI;
          const gap = Math.hypot(x, z - fit.axisZ) - torsoRadius(fit, y, az);
          // Scars are seams half sunk into the skin: within a tube's width of it.
          expect(gap, `${id} on ${body}`).toBeGreaterThan(id === 'battle-scars' ? -0.0075 : -0.004);
          expect(gap, `${id} on ${body}`).toBeLessThan(0.005);
        }
      }
    }
  });

  it('one forehead mark per head; fangs, scars and the chest paint are each on or off', () => {
    addAttachment('tripundra', { jointId: 'head' }, { select: false });
    addAttachment('bindi', { jointId: 'head' }, { select: false });
    expect(worn()).toEqual(['bindi@body']);
    toggleBodyItem('fangs');
    toggleBodyItem('battle-scars');
    toggleBodyItem('sandal-chest');
    // Ash takes the paste's place on the chest; the scars stay.
    toggleBodyItem('vibhuti-chest');
    expect(worn()).toEqual(['battle-scars@body', 'bindi@body', 'fangs@body', 'vibhuti-chest@body']);
    expect(fig().attachments.find((a) => a.assetId === 'vibhuti-chest')!.target.jointId).toBe('spine3');
    toggleBodyItem('fangs');
    removeSlot('forehead');
    expect(worn()).toEqual(['battle-scars@body', 'vibhuti-chest@body']);
    undo();
    expect(worn()).toContain('bindi@body');
  });

  it('extra heads take the forehead mark and fangs with Dress like the first', () => {
    const head = addHead('R')!;
    addAttachment('urdhva-pundra', { jointId: 'head' }, { select: false });
    toggleBodyItem('fangs');
    dressEveryHead();
    expect(worn()).toEqual(['fangs@body', `fangs@${head}`, 'urdhva-pundra@body', `urdhva-pundra@${head}`].sort());
  });
});
