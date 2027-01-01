import { Group, Mesh, MeshStandardMaterial, type Group as GroupT } from 'three';
import { windSway } from '../materials/foliageWind';
import { TREE_MAP, type TreeId } from '../../data/sets/trees';
import { treeParts, type TreeParts } from '../sets/trees';
import { BARK } from './battleBuilders';
import { TREE_FOLIAGE } from './sceneryBuilders';

/**
 * Standing trees as scenery (Phase 15.5): a tree of each species at its own
 * size, to stand among the figures (Rama behind a sal, Sita under an ashoka).
 * The same builder draws the forests of the sets, lighter (engine/sets/trees.ts).
 */

/** The dark masses inside a crown: coloured per species in the geometry. */
export const CROWN_CORE = windSway(Object.assign(new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), { name: 'crown-core' }));

/** A tree's meshes: wood, the crown's cores and its leaves, all casting shadows. */
export function treeMeshes(parts: TreeParts): Mesh[] {
  return [
    [parts.wood, BARK],
    [parts.cores, CROWN_CORE],
    [parts.leaves, TREE_FOLIAGE],
  ]
    .filter(([geometry]) => (geometry as TreeParts['wood']).getAttribute('position'))
    .map(([geometry, material]) => {
    const m = new Mesh(geometry as TreeParts['wood'], material as MeshStandardMaterial);
    m.castShadow = true;
    m.receiveShadow = true;
    // Their shades are in their vertex colours: kept as built.
    m.userData.akritiKeepAttributes = true;
    return m;
  });
}

const tree = (id: TreeId, seed: number) => (): GroupT => {
  const g = new Group();
  g.add(...treeMeshes(treeParts(TREE_MAP.get(id)!, seed, 'full')));
  return g;
};

export const TREE_BUILDERS: Record<string, () => GroupT> = {
  'tree-sal': tree('sal', 3),
  'tree-palmyra': tree('palmyra', 5),
  'tree-kadamba': tree('kadamba', 2),
  'tree-banyan': tree('banyan', 4),
  'tree-ashoka': tree('ashoka', 6),
};
