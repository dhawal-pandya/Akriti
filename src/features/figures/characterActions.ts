import { CHARACTER_MAP } from '../../data/characters/characters';
import { mountOfJoint } from '../../data/assets/catalogue';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import type { Attachment } from '../../types/figure';
import { switchBodyModel } from '../accessories/attachmentActions';
import { carryContactsToShape } from '../posing/contactActions';
import { armJewelsFor, armsDocument, lookDocument } from '../scenes/sceneDocument';
import { clearStaleSelection } from './limbActions';

/**
 * Dresses the figure being edited as a character (Phase 13.5), as one undo
 * step. The figure keeps its pose, its place and turn, what its hands hold and
 * its extra arms; it takes the character's body, shape, hair, skin, colours,
 * worn items, garments, extra heads and size. A character with arms of its own
 * (Ravana) brings them in place of the figure's extra arms, and takes them
 * away again when another character is picked. The expression is
 * the character's when it has one, else the figure's own.
 *
 * Contacts the pose makes (palms together, feet on the floor) are carried to
 * the new body as for a change of body or shape.
 */
export function applyCharacter(id: string): boolean {
  const c = CHARACTER_MAP.get(id);
  if (!c) return false;
  const look = lookDocument(c.look);
  // Leaving a character with arms of its own (Ravana) takes those arms with it.
  const leaving = CHARACTER_MAP.get(matchingCharacter() ?? '');
  const dropArms = !!leaving?.arms && !c.arms;
  asHistoryStep(() => {
    switchBodyModel(look.bodyModelId);
    carryContactsToShape(look.shape);
    const s = useFigureStore.getState();
    const held = (a: Attachment) => mountOfJoint(a.target.jointId) === 'hand';
    const arms = dropArms ? [] : s.limbs.filter((l) => l.template === 'arm');
    let limbs = arms;
    let kept: Attachment[];
    if (c.arms) {
      const built = armsDocument(c.arms, look.bodyModelId, look.attachments);
      limbs = built.limbs;
      kept = [...s.attachments.filter((a) => !a.target.limbId && held(a)), ...built.attachments];
    } else {
      // The figure's own arms keep what they hold and wear the character's armlets and bracelets.
      const armIds = new Set(arms.map((l) => l.id));
      kept = [
        ...s.attachments.filter((a) => held(a) && (!a.target.limbId || armIds.has(a.target.limbId))),
        ...arms.flatMap((l) => armJewelsFor(look.attachments, l.id, l.side)),
      ];
    }
    s.setShape(look.shape);
    s.setSkin(look.skin);
    s.setColours(look.colours);
    s.setGarments(look.garments);
    if (look.face) s.setFace(look.face);
    s.setLimbs([...limbs, ...look.heads]);
    s.setAttachments([...look.attachments, ...kept]);
    const { scale: _scale, ...transform } = useFigureStore.getState().transform;
    useFigureStore.setState({ transform: look.scale !== 1 ? { ...transform, scale: look.scale } : transform });
  });
  clearStaleSelection();
  return true;
}

/** The character whose look the figure has, if any (body, shape, worn items, heads and garments all match). */
export function matchingCharacter(): string | null {
  return matchingCharacters()[0] ?? null;
}

/** Every character whose look the figure has: more than one where two share a look (Vali and Sugriva). */
export function matchingCharacters(): string[] {
  const s = useFigureStore.getState();
  const worn = (list: readonly { assetId: string; target: { jointId: string; limbId?: string } }[]) =>
    list
      .filter((a) => !a.target.limbId && mountOfJoint(a.target.jointId as never) !== 'hand')
      .map((a) => `${a.assetId}@${a.target.jointId}`)
      .sort()
      .join(',');
  const mine = worn(s.attachments);
  const heads = s.limbs.filter((l) => l.template === 'head').length;
  const garments = s.garments.map((g) => g.garmentId).join(',');
  const found: string[] = [];
  for (const [id, c] of CHARACTER_MAP) {
    if (c.look.body !== s.bodyModelId) continue;
    const look = lookDocument(c.look);
    if (worn(look.attachments) !== mine || look.heads.length !== heads || look.garments.map((g) => g.garmentId).join(',') !== garments) continue;
    if (JSON.stringify(look.shape) !== JSON.stringify(s.shape)) continue;
    found.push(id);
  }
  return found;
}
