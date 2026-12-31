import { beforeEach, describe, expect, it } from 'vitest';
import { ASSET_MAP, ASSETS } from '../../data/assets/catalogue';
import { useFigureStore } from '../../store/figureStore';
import { clearHistory, redo, undo } from '../../store/historyStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { addAttachment, compatibleTargets, deleteAttachment, setItemColour, setItemMetal } from './attachmentActions';

const initialFigure = useFigureStore.getState();
const initialWorkspace = useWorkspaceStore.getState();
const fig = () => useFigureStore.getState();

beforeEach(() => {
  useFigureStore.setState({ ...initialFigure, bodyModelId: 'horse', pose: {}, attachments: [], limbs: [] }, true);
  useWorkspaceStore.setState(initialWorkspace, true);
  clearHistory();
});

describe('a creature’s trappings (Phase 14, task 5)', () => {
  it('go on the creature they are made for, at their bone; a person never wears them, nor a creature a person’s items', () => {
    expect(compatibleTargets(ASSET_MAP.get('horse-bridle')!)).toEqual([{ jointId: 'horse.head' }]);
    expect(compatibleTargets(ASSET_MAP.get('horse-saddle')!)).toEqual([{ jointId: 'horse.spine2' }]);
    expect(compatibleTargets(ASSET_MAP.get('elephant-caparison')!)).toEqual([]);
    expect(compatibleTargets(ASSET_MAP.get('trishul')!)).toEqual([]);
    useFigureStore.setState({ bodyModelId: 'elephant' });
    expect(compatibleTargets(ASSET_MAP.get('elephant-caparison')!)).toEqual([{ jointId: 'elephant.spine2' }]);
    expect(compatibleTargets(ASSET_MAP.get('neck-bells')!)).toEqual([{ jointId: 'elephant.spine3' }]);
    useFigureStore.setState({ bodyModelId: 'ubc-male' });
    for (const a of ASSETS.filter((x) => x.creature)) expect(compatibleTargets(a), a.id).toEqual([]);
  });

  it('are added as one undo step, selected, with no placement of their own; one of each kind at a time', () => {
    const id = addAttachment('horse-bridle')!;
    expect(fig().attachments).toEqual([expect.objectContaining({ id, assetId: 'horse-bridle', target: { jointId: 'horse.head' }, visible: true })]);
    expect(fig().attachments[0]!.transform).toEqual({ position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 });
    expect(useWorkspaceStore.getState().selection).toEqual({ kind: 'attachment', id });
    // A second bridle takes the first one's place; a saddle goes on beside it.
    const again = addAttachment('horse-bridle')!;
    addAttachment('horse-saddle');
    expect(fig().attachments.map((a) => a.assetId)).toEqual(['horse-bridle', 'horse-saddle']);
    expect(fig().attachments[0]!.id).toBe(again);
    undo();
    undo();
    expect(fig().attachments.map((a) => a.id)).toEqual([id]);
    undo();
    expect(fig().attachments).toEqual([]);
    expect(addAttachment('elephant-caparison')).toBeNull();
  });

  it('are dyed and made silver as undo steps; their own colour again with null', () => {
    const id = addAttachment('horse-saddle')!;
    setItemColour(id, '#1f5fa8');
    setItemMetal(id, 'silver');
    expect(fig().attachments[0]).toMatchObject({ colour: '#1f5fa8', metal: 'silver' });
    undo();
    expect(fig().attachments[0]).toMatchObject({ colour: '#1f5fa8' });
    expect(fig().attachments[0]!.metal ?? 'gold').toBe('gold');
    undo();
    expect(fig().attachments[0]!.colour).toBeUndefined();
    redo();
    setItemColour(id, null);
    expect(fig().attachments[0]!.colour).toBeUndefined();
    deleteAttachment(id);
    expect(fig().attachments).toEqual([]);
  });
});
