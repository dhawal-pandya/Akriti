import { useEffect, useState } from 'react';
import { Vector3 } from 'three';
import { createCreature, HORSE_COATS, type CreatureModel } from '../creatures/creatureModel';
import type { P3 } from '../creatures/creatureRig';
import { HORSE_BONES } from '../creatures/horse';
import type { CreatureData } from '../creatures/horseBuild';
import { HORSE_STUDY_POSES } from '../creatures/horsePoses';
import { useWorkspaceStore } from '../../store/workspaceStore';

/**
 * The horse spike's study view (Phase 14, task 1), on the dev server only:
 * `?study=horse` stands a horse beside the figure, built in a worker.
 *
 * - `coat`: white, grey, bay, chestnut or black (default bay);
 * - `pose`: stand, graze, walk or rear;
 * - `at`: where it stands, `x,z` (default 1.7,0);
 * - `turn`: which way it faces, degrees round the vertical (default 0, facing the front);
 * - `cam`: the camera, `px,py,pz,tx,ty,tz`.
 *
 * Several horses: comma lists of coats and poses (`coat=white,bay`), each
 * one `gap` (`x,z`, default 1.2,0) on from the last.
 */
export default function CreatureStudy() {
  const params = new URLSearchParams(location.search);
  const species = params.get('study');
  const [models, setModels] = useState<CreatureModel[]>([]);

  useEffect(() => {
    if (species !== 'horse') return;
    const worker = new Worker(new URL('../creatures/creature.worker.ts', import.meta.url), { type: 'module', name: 'akriti-creature' });
    const made: CreatureModel[] = [];
    worker.onmessage = (e: MessageEvent<{ data?: CreatureData; error?: string }>) => {
      worker.terminate();
      if (!e.data.data) {
        console.error('Creature study:', e.data.error);
        return;
      }
      const coats = (params.get('coat') ?? 'bay').split(',');
      const poses = (params.get('pose') ?? 'stand').split(',');
      const [ax, az] = (params.get('at') ?? '1.7,0').split(',').map(Number);
      const [gx, gz] = (params.get('gap') ?? '1.2,0').split(',').map(Number);
      const turn = Number(params.get('turn') ?? 0) * (Math.PI / 180);
      for (let i = 0; i < Math.max(coats.length, poses.length); i++) {
        const coat = HORSE_COATS[coats[Math.min(i, coats.length - 1)]!] ?? HORSE_COATS.bay!;
        const pose = HORSE_STUDY_POSES[poses[Math.min(i, poses.length - 1)]!] ?? {};
        const m = createCreature(e.data.data, HORSE_BONES, coat);
        m.setPose(pose);
        // Stood on the ground: the lowest toe or sole on the floor.
        const toe = new Vector3();
        let low = Infinity;
        for (const def of HORSE_BONES) {
          if (!/^(hind)?[hH]oof\./.test(def.id) || !def.tail) continue;
          const bone = m.bones.get(def.id)!;
          toe.set(def.tail[0] - def.head[0], def.tail[1] - def.head[1], def.tail[2] - def.head[2]);
          low = Math.min(low, bone.localToWorld(toe).y, bone.getWorldPosition(new Vector3()).y - 0.072);
        }
        m.setPose(pose, [0, -low, 0]);
        m.group.position.set((ax ?? 1.7) + i * (gx ?? 1.2), 0, (az ?? 0) + i * (gz ?? 0));
        m.group.rotation.y = turn;
        m.group.name = 'creature-study';
        made.push(m);
      }
      setModels(made);
      const cam = params.get('cam')?.split(',').map(Number);
      if (cam?.length === 6) useWorkspaceStore.getState().requestCamera({ position: cam.slice(0, 3) as P3, target: cam.slice(3) as P3 });
    };
    worker.postMessage({ species, cell: params.has('cell') ? Number(params.get('cell')) : undefined });
    return () => {
      worker.terminate();
      for (const m of made) m.dispose();
    };
    // The study reads the address once.
  }, [species]);

  return (
    <>
      {models.map((m, i) => (
        <primitive key={i} object={m.group} />
      ))}
    </>
  );
}
