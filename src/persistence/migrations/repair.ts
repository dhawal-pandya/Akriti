import { DEFAULT_BODY_MODEL_ID, isKnownBody } from '../../data/models/bodyModels';
import { isCreatureBody, jointSpecies } from '../../engine/creatures/creatureJoints';
import { isCanonicalJointId, limbChainIds } from '../../engine/rigging/canonicalRig';
import { hasJointFrame } from '../../engine/rigging/jointFrames';

/**
 * Repairs for imported project files (Phase 7), run on the raw document after
 * its version is upgraded and before it is validated. A file made by another
 * version of Akriti, or edited by hand, often has a few broken references; each
 * is fixed in the least destructive way and reported, instead of refusing the
 * whole file:
 *
 * - joint values for joints this version does not know are left out;
 * - an item on an arm that is not in the file, or on a joint that does not
 *   exist, is left out;
 * - duplicate ids (figures, arms, items) are given new ones;
 * - a contact naming a figure that is not in the file is left out;
 * - a body this version does not include is replaced by the default body.
 *
 * Anything else that is wrong (bad numbers, a damaged structure) still fails
 * validation with a message.
 */

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
/** The joints a limb owns, by its kind ('arm' or 'head') and side. */
const CHAIN = {
  arm: { L: new Set(limbChainIds('arm', 'L')), R: new Set(limbChainIds('arm', 'R')) },
  head: { L: new Set(limbChainIds('head', 'L')), R: new Set(limbChainIds('head', 'R')) },
};
const chainOf = (template: unknown, side: 'L' | 'R') => CHAIN[template === 'head' ? 'head' : 'arm'][side];
const knownJoint = (id: string) => isCanonicalJointId(id) && hasJointFrame(id);

let counter = 0;
const freshId = (taken: Set<string>) => {
  let id: string;
  do id = `r${Date.now().toString(36)}${(counter++).toString(36)}`;
  while (taken.has(id));
  taken.add(id);
  return id;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Drops keys of a pose record that `keep` rejects; returns how many went. */
function prunePose(pose: unknown, keep: (id: string) => boolean): number {
  if (!isObject(pose)) return 0;
  let n = 0;
  for (const key of Object.keys(pose))
    if (!keep(key)) {
      delete pose[key];
      n++;
    }
  return n;
}

/** Repairs `doc` in place (a structured clone of the parsed file) and lists what was changed, for the user. */
export function repairProject(doc: Raw): string[] {
  const notes: string[] = [];
  const figures = Array.isArray(doc.figures) ? doc.figures.filter(isObject) : [];
  let joints = 0;
  let lostItems = 0;
  let renamed = 0;
  let bodies = 0;

  const figureIds = new Set<string>();
  for (const f of figures) {
    if (typeof f.id === 'string') {
      if (figureIds.has(f.id)) {
        f.id = freshId(figureIds);
        renamed++;
      } else figureIds.add(f.id);
    }
    if (typeof f.bodyModelId === 'string' && !isKnownBody(f.bodyModelId)) {
      f.bodyModelId = DEFAULT_BODY_MODEL_ID;
      bodies++;
    }
    // A creature's pose keeps its own species' joints; a human's, the human rig's (Phase 14).
    const species = typeof f.bodyModelId === 'string' && isCreatureBody(f.bodyModelId) ? f.bodyModelId : null;
    if (isObject(f.pose)) joints += prunePose(f.pose.joints, (id) => (species ? jointSpecies(id) === species : knownJoint(id)));

    const limbIds = new Set<string>();
    const limbChain = new Map<string, Set<string>>();
    if (Array.isArray(f.limbs))
      f.limbs = f.limbs.filter((l) => {
        if (!isObject(l)) return true;
        if (typeof l.id === 'string' && limbIds.has(l.id)) {
          // A second arm with the same id: the items on it can't be told apart, so the copy goes.
          renamed++;
          return false;
        }
        if (typeof l.id === 'string') limbIds.add(l.id);
        const side = l.side === 'L' || l.side === 'R' ? l.side : null;
        if (side && typeof l.id === 'string') limbChain.set(l.id, chainOf(l.template, side));
        if (side) joints += prunePose(l.pose, (id) => chainOf(l.template, side).has(id) && knownJoint(id));
        return true;
      });

    if (Array.isArray(f.attachments)) {
      const itemIds = new Set<string>();
      f.attachments = f.attachments.filter((a) => {
        if (!isObject(a)) return true;
        const target = isObject(a.target) ? a.target : null;
        if (target) {
          const joint = typeof target.jointId === 'string' ? target.jointId : '';
          const limbId = typeof target.limbId === 'string' ? target.limbId : null;
          const chain = limbId ? limbChain.get(limbId) : undefined;
          if (!isCanonicalJointId(joint) || (limbId && (!chain || !chain.has(joint)))) {
            lostItems++;
            return false;
          }
        }
        if (typeof a.id === 'string') {
          if (itemIds.has(a.id)) {
            a.id = freshId(itemIds);
            renamed++;
          } else itemIds.add(a.id);
        }
        return true;
      });
    }
  }

  const scene = isObject(doc.scene) ? doc.scene : null;
  if (scene && Array.isArray(scene.objects)) {
    const objectIds = new Set<string>();
    for (const o of scene.objects)
      if (isObject(o) && typeof o.id === 'string') {
        if (objectIds.has(o.id)) {
          o.id = freshId(objectIds);
          renamed++;
        } else objectIds.add(o.id);
      }
  }
  let lostLinks = 0;
  if (scene && Array.isArray(scene.links)) {
    scene.links = scene.links.filter((l) => {
      if (!isObject(l)) return true;
      const ok = typeof l.from === 'string' && typeof l.to === 'string' && figureIds.has(l.from) && figureIds.has(l.to);
      if (!ok) lostLinks++;
      return ok;
    });
  }

  if (bodies) notes.push(`${plural(bodies, 'figure')} used a body this version doesn't include and now ${bodies === 1 ? 'uses' : 'use'} the default body`);
  if (joints) notes.push(`${plural(joints, 'joint value')} for joints this version doesn't have ${joints === 1 ? 'was' : 'were'} left out`);
  if (lostItems) notes.push(`${plural(lostItems, 'item')} attached to an arm or joint that isn't in the file ${lostItems === 1 ? 'was' : 'were'} left out`);
  if (lostLinks) notes.push(`${plural(lostLinks, 'contact')} between figures that aren't in the file ${lostLinks === 1 ? 'was' : 'were'} left out`);
  if (renamed) notes.push(`${plural(renamed, 'repeated id')} ${renamed === 1 ? 'was' : 'were'} fixed`);
  return notes;
}
