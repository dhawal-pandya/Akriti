import { beforeEach, describe, expect, it } from 'vitest';
import { parseJsonText, parseProjectDocument } from '../../persistence/migrations';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { useProjectStore } from '../../store/projectStore';
import { clearHistory, undo } from '../../store/historyStore';
import '../../store/selectionGuard';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { POSE_PRESET_MAP } from '../../data/presets/poses';
import { applyPoseData, dropToFloor } from '../posing/poseActions';
import { captureProject, loadIntoStores } from '../projects/projectDocument';
import { activateFigure, addFigure, duplicateFigure, figureData, removeFigure, setFigureTransform, toggleInGroup } from './compositionActions';
import { dismount, mountableCreatures, rideCreature, ridingPose, ridingStyleOf } from './riderActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const initialComposition = useCompositionStore.getState();

beforeEach(() => {
  useFigureStore.setState(initialFigure, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  useCompositionStore.setState(initialComposition, true);
  clearHistory();
});

const fig = () => useFigureStore.getState();
const comp = () => useCompositionStore.getState();

/** A person (active) and a horse turned a quarter, a few metres off. */
function personAndHorse() {
  const person = comp().activeId;
  const horse = addFigure('horse')!;
  activateFigure(horse);
  setFigureTransform({ position: [2, 0, 1], rotation: [0, 90, 0] });
  activateFigure(person);
  clearHistory();
  return { person, horse };
}

describe('riders (Phase 14, task 9)', () => {
  it('a person mounts a creature astride as one undo step: placed square on its seat, in the riding pose', () => {
    const { horse } = personAndHorse();
    const before = structuredClone(fig().transform);
    expect(mountableCreatures().map((c) => c.id)).toEqual([horse]);
    expect(rideCreature(horse)).toBe(true);
    expect(fig().transform).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0], rides: horse });
    expect(fig().pose).toEqual(ridingPose('astride', 'horse', fig().bodyModelId));
    expect(fig().hips).toEqual([0, 0, 0]);
    expect(ridingStyleOf(fig().transform)).toBe('astride');
    undo();
    expect(fig().transform).toEqual(before);
  });

  it('side-saddle faces the creature’s left, its legs down that side; a broad back spreads the thighs astride', () => {
    const { horse } = personAndHorse();
    rideCreature(horse, 'side');
    expect(fig().transform).toMatchObject({ position: [0.1, 0, 0], rotation: [0, 90, 0], rides: horse });
    expect(ridingStyleOf(fig().transform)).toBe('side');
    expect(ridingPose('astride', 'bull', 'ubc-male')['thigh.L']!.z).toBeGreaterThan(ridingPose('astride', 'horse', 'ubc-male')['thigh.L']!.z);
    expect(ridingPose('astride', 'buffalo', 'ubc-male')['thigh.L']!.z).toBeGreaterThan(ridingPose('astride', 'bull', 'ubc-male')['thigh.L']!.z);
    expect(POSE_PRESET_MAP.get('riding.neck')).toBeTruthy();
  });

  it('a rider is never grounded: a pose applied keeps its pelvis on the seat, and Drop to floor does nothing', () => {
    const { horse } = personAndHorse();
    rideCreature(horse);
    applyPoseData({ joints: {}, hips: [0.1, -0.3, 0.05] }, { ground: true });
    expect(fig().hips).toEqual([0, 0, 0]);
    dropToFloor();
    expect(fig().hips).toEqual([0, 0, 0]);
  });

  it('only a person rides, and only a creature that is not itself riding', () => {
    const { person, horse } = personAndHorse();
    const other = addFigure('ubc-female')!;
    activateFigure(person);
    expect(rideCreature(other)).toBe(false);
    activateFigure(horse);
    expect(rideCreature(horse)).toBe(false);
    expect(mountableCreatures()).toEqual([]);
  });

  it('gets down beside the creature (a pace to its left, facing its way), and is put back by undo', () => {
    const { horse } = personAndHorse();
    rideCreature(horse);
    clearHistory();
    dismount();
    // The horse faces +X (turned 90°): its left is −Z.
    expect(fig().transform).toEqual({ position: [2, 0, 0.1], rotation: [0, 90, 0] });
    undo();
    expect(fig().transform.rides).toBe(horse);
  });

  it('removing the creature sets its rider down beside it first, in the same undo step', () => {
    const { person, horse } = personAndHorse();
    rideCreature(horse);
    clearHistory();
    expect(removeFigure(horse)).toBe(true);
    expect(comp().activeId).toBe(person);
    expect(fig().transform.rides).toBeUndefined();
    expect(fig().transform.position).toEqual([2, 0, 0.1]);
    undo();
    expect(fig().transform.rides).toBe(horse);
    expect(figureData(horse)).toBeTruthy();
  });

  it('a rider’s copy stands beside the creature instead of sharing its seat; moving the creature with its rider leaves the rider on the seat', () => {
    const { person, horse } = personAndHorse();
    rideCreature(horse);
    const copy = duplicateFigure(person)!;
    expect(figureData(copy)!.transform.rides).toBeUndefined();
    expect(Math.hypot(figureData(copy)!.transform.position[0] - 2, figureData(copy)!.transform.position[2] - 1)).toBeLessThan(3);
    activateFigure(horse);
    toggleInGroup(person);
    setFigureTransform({ position: [4, 0, 1] });
    expect(figureData(person)!.transform).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0], rides: horse });
  });

  it('is saved and restored; a file whose rider rides nothing, or a person, is refused', () => {
    const { person, horse } = personAndHorse();
    rideCreature(horse, 'side');
    const t = '2027-01-01T00:00:00.000Z';
    useProjectStore.setState({ id: 'p1', name: 'Riders', createdAt: t, updatedAt: t });
    const doc = captureProject();
    const back = parseProjectDocument(parseJsonText(JSON.stringify(doc)));
    expect(back).toEqual(doc);
    loadIntoStores(back, { persisted: true, restoreCamera: false });
    activateFigure(person);
    expect(fig().transform.rides).toBe(horse);
    const missing = structuredClone(doc);
    missing.figures.find((f) => f.id === person)!.transform.rides = 'nobody';
    expect(() => parseProjectDocument(missing)).toThrow(/not in the project/);
    const onPerson = structuredClone(doc);
    const h = onPerson.figures.find((f) => f.id === horse)!;
    h.bodyModelId = 'ubc-male';
    h.pose = { joints: {}, hips: [0, 0, 0] };
    h.skin = null;
    expect(() => parseProjectDocument(onPerson)).toThrow(/not a creature/);
  });
});
