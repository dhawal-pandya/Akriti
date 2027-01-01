import { ICONOGRAPHIC_MAP } from '../../data/bodies/iconographic';
import { CHARACTER_MAP } from '../../data/characters/characters';
import { normaliseShapeValues } from '../../data/bodies/shapeParams';
import { mountOfJoint } from '../../data/assets/catalogue';
import { DEFAULT_SKIN } from '../../data/defaults/skinTones';
import { startingPose } from '../../data/presets/startingPose';
import { creatureStartPose } from '../../data/presets/creaturePoses';
import { getCreatureBody, isCreatureBody } from '../../engine/creatures/creatureJoints';
import { CREATURE_COATS } from '../../engine/creatures/creatureModel';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { asHistoryStep } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { Attachment, FigureData } from '../../types/figure';
import { switchBodyModel } from '../accessories/attachmentActions';
import { defaultHair } from '../projects/projectDocument';
import { applyCharacter } from './characterActions';
import { addFigure } from './compositionActions';

/**
 * The figure's base body (Phase 14, your way): the Body section's first row,
 * *Man, Woman, Vanara, Deva, Devi*, then the animals (*Horse, Lion…*).
 * Each is one undo step.
 *
 * - **Man / Woman**: the masculine or feminine body. From a man to a woman
 *   the look carries over (as the body switch always has); from a vanara,
 *   deva or devi, the figure becomes a plain man or woman, keeping its pose,
 *   its extra arms and what its hands hold.
 * - **Vanara, Deva, Devi**: the generic characters' looks (Body → Type →
 *   Characters has the named ones).
 * - **An animal** (a horse, a lion…): a creature's body. It has no use for a human figure's
 *   shape, face, hair, arms, items or clothes: they are left behind (Undo
 *   brings them back), and it stands at rest in its default coat.
 */

/** The human bodies, and the creatures' (their body ids). */
export type BaseBody = 'man' | 'woman' | 'vanara' | 'deva' | 'devi' | 'horse' | 'lion' | 'bull' | 'elephant' | 'buffalo' | 'cobra';

/** The row's groups, in order: people, then the animals on legs, then the serpents (Phase 16). */
export type BaseBodyGroup = 'People' | 'Animals' | 'Serpents';

export const BASE_BODIES: { id: BaseBody; label: string; hint: string; group: BaseBodyGroup }[] = [
  { id: 'man', label: 'Man', hint: 'The masculine body', group: 'People' },
  { id: 'woman', label: 'Woman', hint: 'The feminine body', group: 'People' },
  { id: 'vanara', label: 'Vanara', hint: 'A monkey face, fur and a tail, the Mighty build', group: 'People' },
  { id: 'deva', label: 'Deva', hint: 'A god on the daśatāla canon: a larger frame than men’s', group: 'People' },
  { id: 'devi', label: 'Devi', hint: 'A goddess on the daśatāla canon: a larger frame than women’s', group: 'People' },
  { id: 'horse', label: 'Horse', hint: 'A horse: posed, moved and saved like a figure', group: 'Animals' },
  { id: 'lion', label: 'Lion', hint: 'A lion, Durga’s mount: posed, moved and saved like a figure', group: 'Animals' },
  { id: 'bull', label: 'Bull', hint: 'A bull, Nandi, Shiva’s mount: posed, moved and saved like a figure', group: 'Animals' },
  { id: 'elephant', label: 'Elephant', hint: 'An elephant, a tusker, Airavata: posed, moved and saved like a figure', group: 'Animals' },
  { id: 'buffalo', label: 'Buffalo', hint: 'A water buffalo, Mahisha’s form: posed, moved and saved like a figure', group: 'Animals' },
  { id: 'cobra', label: 'Cobra', hint: 'An Indian cobra, its hood and spectacles: posed from curves, or joint by joint', group: 'Serpents' },
];

/** The row in its groups, in order. */
export const BASE_BODY_GROUPS: { label: BaseBodyGroup; bodies: typeof BASE_BODIES }[] = (['People', 'Animals', 'Serpents'] as const).map((label) => ({ label, bodies: BASE_BODIES.filter((b) => b.group === label) }));

const HUMAN_BODY = { man: 'ubc-male', woman: 'ubc-female' } as const;

/** The gods' canon (Characters: the devas are on the daśatāla). */
const DEVA_CANON = normaliseShapeValues(ICONOGRAPHIC_MAP.get('dashatala')!.values);

type Look = Pick<FigureData, 'bodyModelId' | 'attachments' | 'shape'>;

/** Which of the row the figure is: its body, then what makes it a vanara (a monkey's face) or a god (the canon). */
export function baseBodyOf(look: Look): BaseBody {
  if (isCreatureBody(look.bodyModelId)) return look.bodyModelId as BaseBody;
  if (look.attachments.some((a) => a.assetId === 'vanara-head' && !a.target.limbId)) return 'vanara';
  const values = normaliseShapeValues(look.shape?.values);
  const god = Object.entries(DEVA_CANON).every(([k, v]) => values[k as keyof typeof values] === v);
  const woman = look.bodyModelId === HUMAN_BODY.woman;
  if (god) return woman ? 'devi' : 'deva';
  return woman ? 'woman' : 'man';
}

/** Makes the figure being edited one of the row. */
export function chooseBaseBody(next: BaseBody): void {
  const s = useFigureStore.getState();
  const now = baseBodyOf(s);
  if (now === next) return;
  asHistoryStep(() => {
    if (isCreatureBody(next)) becomeCreature(next);
    else {
      // From a creature, first a man or woman standing at rest, as a new figure starts.
      if (isCreatureBody(now)) becomeHuman(next === 'woman' || next === 'devi' ? HUMAN_BODY.woman : HUMAN_BODY.man);
      if (next === 'vanara' || next === 'deva' || next === 'devi') applyCharacter(next);
      else {
        // From a vanara or a god: plain again (their look goes; the pose, extra arms and held items stay).
        if (now !== 'man' && now !== 'woman' && !isCreatureBody(now)) plainLook();
        // What is left of the row is the man or the woman.
        switchBodyModel(HUMAN_BODY[next as 'man' | 'woman']);
      }
    }
    afterBodyChange();
  });
  // To or from an animal the figure's size changes (an elephant is three metres high): frame it afresh.
  if (isCreatureBody(next) || isCreatureBody(now)) useWorkspaceStore.getState().requestCameraReset();
}

/** Adds a figure of any of the row beside the others, as one undo step; it becomes the one being edited. Null when the composition is full. */
export function addFigureOf(base: BaseBody = 'man'): string | null {
  if (isCreatureBody(base)) return addFigure(base);
  if (base === 'man' || base === 'woman') return addFigure(HUMAN_BODY[base]);
  let id: string | null = null;
  asHistoryStep(() => {
    id = addFigure(base === 'devi' ? HUMAN_BODY.woman : HUMAN_BODY.man);
    if (id) applyCharacter(base);
  });
  return id;
}

/** A character's look on the figure being edited, whatever its body: a creature becomes a man or woman first (one undo step). */
export function characterOnAnyBody(id: string): boolean {
  const body = CHARACTER_MAP.get(id)?.look.body;
  if (!body) return false;
  let done = false;
  asHistoryStep(() => {
    if (isCreatureBody(useFigureStore.getState().bodyModelId)) becomeHuman(body);
    done = applyCharacter(id);
    afterBodyChange();
  });
  return done;
}

/** A creature's body, at rest (or in its species' starting pose) in its default coat, where the figure stood. */
function becomeCreature(id: string): void {
  if (!getCreatureBody(id)) return;
  const s = useFigureStore.getState();
  const { scale: _scale, ...transform } = s.transform;
  s.setBodyModel(id);
  const start = creatureStartPose(id);
  useFigureStore.setState({
    pose: start.joints,
    hips: start.hips,
    limbs: [],
    attachments: [],
    garments: [],
    shape: null,
    face: null,
    colours: null,
    skin: { mode: 'coat', coat: CREATURE_COATS[id]?.default ?? 'bay' },
    transform,
  });
}

/** A man or woman as a new figure starts: the starting pose, default hair and skin. */
function becomeHuman(bodyModelId: string): void {
  const s = useFigureStore.getState();
  const start = startingPose(bodyModelId);
  s.setBodyModel(bodyModelId);
  useFigureStore.setState({ pose: start.joints, hips: start.hips, attachments: [defaultHair(bodyModelId)], skin: { ...DEFAULT_SKIN } });
}

/** The figure's look back to plain: its shape, face, colours, worn items, extra heads and clothes go; held items and extra arms stay. */
function plainLook(): void {
  const s = useFigureStore.getState();
  const held = (a: Attachment) => mountOfJoint(a.target.jointId) === 'hand';
  const arms = s.limbs.filter((l) => l.template === 'arm');
  const armIds = new Set(arms.map((l) => l.id));
  const { scale: _scale, ...transform } = s.transform;
  useFigureStore.setState({
    shape: null,
    face: null,
    colours: null,
    garments: [],
    skin: { ...DEFAULT_SKIN },
    limbs: arms,
    attachments: [defaultHair(s.bodyModelId), ...s.attachments.filter((a) => held(a) && (!a.target.limbId || armIds.has(a.target.limbId)))],
    transform,
  });
}

/** A selected joint or item the new body doesn't have is let go; contacts between figures that were on this one go too. */
function afterBodyChange(): void {
  const w = useWorkspaceStore.getState();
  const s = useFigureStore.getState();
  const sel = w.selection;
  const creature = isCreatureBody(s.bodyModelId);
  if (sel?.kind === 'joint' && (sel.limbId ? !s.limbs.some((l) => l.id === sel.limbId) : sel.jointId.startsWith(`${s.bodyModelId}.`) !== creature)) w.select(null);
  if (sel?.kind === 'attachment' && !s.attachments.some((a) => a.id === sel.id)) w.select(null);
  if (creature) {
    const c = useCompositionStore.getState();
    const id = c.activeId;
    if (c.links.some((l) => l.from === id || l.to === id)) useCompositionStore.setState({ links: c.links.filter((l) => l.from !== id && l.to !== id) });
  }
}
