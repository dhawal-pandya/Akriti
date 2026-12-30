import { useEffect, useState } from 'react';
import { createCreature, HORSE_COATS, type CreatureModel } from '../creatures/creatureModel';
import type { P3 } from '../creatures/creatureRig';
import { HORSE_BONES } from '../creatures/horse';
import type { CreatureData } from '../creatures/horseBuild';
import { CREATURE_POSES } from '../../data/presets/creaturePoses';
import { lowestSkinnedPoint } from '../rigging/grounding';
import { useWorkspaceStore } from '../../store/workspaceStore';

/**
 * The horse spike's study view (Phase 14, task 1), on the dev server only:
 * `?study=horse` stands a horse beside the figure, built in a worker.
 *
 * - `coat`: white, grey, bay, chestnut or black (default bay);
 * - `pose`: stand, graze, walk or rear; `joints`: any pose as JSON (short ids);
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
        // `joints`: a pose as JSON, short ids (`{"neck1":{"x":60}}`), for trying poses out.
        const raw = params.get('joints');
        const pose = raw
          ? Object.fromEntries(Object.entries(JSON.parse(raw) as Record<string, Partial<{ x: number; y: number; z: number }>>).map(([k, r]) => [`horse.${k}`, { x: r.x ?? 0, y: r.y ?? 0, z: r.z ?? 0 }]))
          : (CREATURE_POSES.find((p) => p.id === `horse-${poses[Math.min(i, poses.length - 1)]}`)?.pose.joints ?? {});
        const m = createCreature(e.data.data, HORSE_BONES, coat);
        m.setPose(pose, undefined, false);
        // Stood on the ground: the lowest point on the floor.
        m.setPose(pose, [0, -lowestSkinnedPoint(m.group, m.skinned), 0]);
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
