import { ASSET_MAP } from '../../data/assets/catalogue';
import { MUDRAS } from '../../data/mudras/mudras';
import { POSE_PRESETS } from '../../data/presets/poses';
import { useFigureStore } from '../../store/figureStore';
import { isNarrow, useWorkspaceStore } from '../../store/workspaceStore';
import { addAttachment, chooseTarget, holdInHand, placeInScene, standsAlone } from '../accessories/attachmentActions';
import { characterOnAnyBody } from '../figures/baseBodyActions';
import { CREATURE_POSES } from '../../data/presets/creaturePoses';
import { applyPoseData } from '../posing/poseActions';
import { applyPreset } from '../posing/contactActions';
import { allHands, applyHandShape, applyMudra, handOfJoint } from '../posing/handActions';
import { loadScene } from '../projects/projectService';
import type { LibraryResult } from './librarySearch';

/**
 * Does what tapping the result in its own tab does (post-roadmap review #10).
 * A hand gesture goes on the selected hand, else the right hand, arm placement
 * and all; a held item goes in the hand its tab suggests (the selected arm's,
 * or the first free one). Returns whether anything was applied.
 */
export function applyLibraryResult(r: LibraryResult): boolean {
  switch (r.kind) {
    case 'pose': {
      const creaturePose = CREATURE_POSES.find((x) => x.id === r.id);
      if (creaturePose) {
        if (creaturePose.body !== useFigureStore.getState().bodyModelId) return false;
        applyPoseData(creaturePose.pose, { ground: true });
        return true;
      }
      const p = POSE_PRESETS.find((x) => x.id === r.id);
      if (!p) return false;
      applyPreset(p);
      return true;
    }
    case 'gesture': {
      const m = MUDRAS.find((x) => x.id === r.id);
      if (!m) return false;
      const sel = useWorkspaceStore.getState().selection;
      const hand = (sel?.kind === 'joint' ? handOfJoint(sel) : null) ?? allHands(useFigureStore.getState().limbs)[1]!;
      if (m.group === 'basic' && !m.arm) applyHandShape(hand, m.shape);
      else applyMudra(hand, m, { placeArm: true });
      return true;
    }
    case 'item':
    case 'body': {
      const asset = ASSET_MAP.get(r.id);
      if (!asset) return false;
      if (standsAlone(asset)) return placeInScene(asset.id) !== null;
      if (r.kind === 'body') return addAttachment(asset.id, undefined, { select: false }) !== null;
      if (asset.mounts[0] === 'hand') {
        const hand = chooseTarget(asset);
        if (hand) return holdInHand(asset.id, hand) !== null;
      }
      return addAttachment(asset.id) !== null;
    }
    case 'character':
      return characterOnAnyBody(r.id);
    case 'scene': {
      if (!loadScene(r.id)) return false;
      const w = useWorkspaceStore.getState();
      w.setSceneSection('new');
      if (isNarrow()) w.setLibraryOpen(false);
      return true;
    }
  }
}
