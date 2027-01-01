import { NAUKA, RATHA } from '../../data/assets/props';
import { SET_MAP } from '../../data/sets/sets';
import { waterEdge, type WaterPlace } from '../../engine/sets/water';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { showNotice } from '../../store/projectStore';
import { activateFigure, addFigure, allFigures, placeFigure, setFigureTransform } from '../figures/compositionActions';
import { addAttachment } from './attachmentActions';

/**
 * Actions on built props that reach beyond the prop (Phase 15.7): yoking a
 * chariot's horses, floating a boat.
 */

const round = (v: number) => Math.round(v * 1e4) / 1e4;

/**
 * Stands four white horses at a placed chariot's yoke, in their chariot
 * harness, turned and moved with the chariot (the Gita's "great chariot yoked
 * with white horses", 1.14), as one undo step; the figure in hand stays the
 * one being edited. As many as the composition has room for; the ids of those
 * added.
 */
export function yokeHorses(objectId: string): string[] {
  const start = useFigureStore.getState();
  const chariot = start.sceneObjects.find((o) => o.id === objectId);
  if (!chariot || chariot.assetId !== 'ratha') return [];
  const keep = useCompositionStore.getState().activeId;
  const { position, rotation, scale } = chariot.transform;
  const turn = (rotation[1] * Math.PI) / 180;
  const added: string[] = [];
  asHistoryStep(() => {
    for (const [x, z] of RATHA.horses) {
      const id = addFigure('horse');
      if (!id) break;
      added.push(id);
      const lx = x * scale;
      const lz = z * scale;
      setFigureTransform({
        position: [round(position[0] + Math.cos(turn) * lx + Math.sin(turn) * lz), round(position[1]), round(position[2] - Math.sin(turn) * lx + Math.cos(turn) * lz)],
        rotation: [0, rotation[1], 0],
      });
      useFigureStore.getState().setSkin({ mode: 'coat', coat: 'white' });
      addAttachment('horse-harness');
    }
    activateFigure(keep);
  });
  if (added.length && added.length < RATHA.horses.length) showNotice('info', `Room for ${added.length} of the four horses: a composition's figures are limited.`);
  return added;
}

const DEG = Math.PI / 180;

/**
 * Sets a placed boat afloat on the scene set's water, as one undo step: out
 * from where it lies along the water's direction, to where the water is well
 * round its whole hull, at the water's level (its waterline on the surface),
 * its turn kept; whoever stands or sits in it goes with it. False, with a
 * notice, when the set has no water.
 */
export function floatOnWater(objectId: string): boolean {
  const state = useFigureStore.getState();
  const boat = state.sceneObjects.find((o) => o.id === objectId);
  if (!boat || boat.assetId !== 'nauka') return false;
  const water = state.set ? SET_MAP.get(state.set.id)?.water : undefined;
  if (!state.set || !water) {
    showNotice('info', 'This scene’s set has no water to float it on: choose a set with a river, a lake or the sea.');
    return false;
  }
  const place: WaterPlace = { water, turn: state.set.turn, seed: state.set.seed };
  const { position, rotation, scale } = boat.transform;
  const turn = rotation[1] * DEG;
  const hl = (NAUKA.length / 2) * scale;
  const hb = (NAUKA.beam / 2) * scale;
  // The hull's outline, turned as the boat is: its ends, its sides, its middle.
  const hull = [[0, 0], [0, hl], [0, -hl], [hb, 0], [-hb, 0], [hb, hl * 0.6], [-hb, hl * 0.6], [hb, -hl * 0.6], [-hb, -hl * 0.6]].map(
    ([lx, lz]) => [Math.cos(turn) * lx! + Math.sin(turn) * lz!, -Math.sin(turn) * lx! + Math.cos(turn) * lz!] as const,
  );
  const a = (water.at + state.set.turn) * DEG;
  const out = [Math.sin(a), Math.cos(a)] as const;
  let found: [number, number] | null = null;
  for (let t = 0; t <= 220 && !found; t += 0.25) {
    const x = position[0] + out[0] * t;
    const z = position[2] + out[1] * t;
    if (hull.every(([dx, dz]) => waterEdge(x + dx, z + dz, place) < -1)) found = [x, z];
  }
  if (!found) {
    showNotice('info', 'No water wide enough for the boat out that way.');
    return false;
  }
  const delta = [found[0] - position[0], water.level - NAUKA.waterline * scale - position[1], found[1] - position[2]] as const;
  // Aboard: figures over its hull, from its keel to above its gunwale.
  const aboard = allFigures().filter(({ data }) => {
    if (data.transform.rides) return false;
    const [fx, fy, fz] = data.transform.position;
    const dx = fx - position[0];
    const dz = fz - position[2];
    const lx = Math.cos(turn) * dx - Math.sin(turn) * dz;
    const lz = Math.sin(turn) * dx + Math.cos(turn) * dz;
    return Math.abs(lx) < hb && Math.abs(lz) < hl && fy >= position[1] - 0.01 && fy <= position[1] + NAUKA.depth * scale;
  });
  asHistoryStep(() => {
    state.updateSceneObject(objectId, { transform: { ...boat.transform, position: [round(position[0] + delta[0]), round(position[1] + delta[1]), round(position[2] + delta[2])] } });
    for (const { id, data } of aboard) {
      const p = data.transform.position;
      placeFigure(id, { ...data.transform, position: [round(p[0] + delta[0]), round(p[1] + delta[1]), round(p[2] + delta[2])] });
    }
  });
  return true;
}
