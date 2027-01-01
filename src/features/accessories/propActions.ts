import { RATHA } from '../../data/assets/props';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { showNotice } from '../../store/projectStore';
import { activateFigure, addFigure, setFigureTransform } from '../figures/compositionActions';
import { addAttachment } from './attachmentActions';

/**
 * Actions on built props that reach beyond the prop (Phase 15.7): yoking a
 * chariot's horses.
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
