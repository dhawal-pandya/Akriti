import { describe, expect, it } from 'vitest';
import { blankProject } from '../features/projects/projectDocument';
import { DocumentError, parseJsonText, parsePoseDocument, parseProjectDocument } from './migrations';
import { CANONICAL_RIG_ID, MAX_FIGURES_IN_FILE, POSE_FORMAT, PROJECT_FORMAT } from './schemas';

const project = () => {
  const doc = blankProject('Test');
  doc.figures[0]!.pose = { joints: { 'upperArm.L': { x: 0, y: 10, z: -60 } }, hips: [0, -0.2, 0] };
  return doc;
};
const pose = () => ({ format: POSE_FORMAT, version: 1, rig: CANONICAL_RIG_ID, pose: { joints: { head: { x: 5, y: 0, z: 0 } }, hips: [0, 0, 0] } });

const kindOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(DocumentError);
    return { kind: (e as DocumentError).kind, message: (e as Error).message };
  }
  throw new Error('expected a DocumentError');
};

describe('project documents', () => {
  it('round-trip through JSON unchanged', () => {
    const doc = project();
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc)))).toEqual(doc);
  });

  it('reject non-JSON and oversized input with readable messages', () => {
    expect(kindOf(() => parseJsonText('{ not json')).kind).toBe('not-json');
    expect(kindOf(() => parseJsonText('x'.repeat(6 * 1024 * 1024))).kind).toBe('too-large');
  });

  it('reject other files and pose files given as projects', () => {
    expect(kindOf(() => parseProjectDocument({ hello: 1 })).kind).toBe('wrong-format');
    expect(kindOf(() => parseProjectDocument([1, 2])).kind).toBe('wrong-format');
    const r = kindOf(() => parseProjectDocument(pose()));
    expect(r.kind).toBe('wrong-format');
    expect(r.message).toMatch(/pose/);
  });

  it('reject files from a newer version instead of guessing', () => {
    const r = kindOf(() => parseProjectDocument({ ...project(), version: 99 }));
    expect(r.kind).toBe('newer-version');
    expect(r.message).toMatch(/newer version/);
  });

  it('reject invalid transforms, unknown joints and unexpected fields, naming the path', () => {
    const bad = project();
    (bad.figures[0]!.pose.joints as Record<string, unknown>)['tail.L'] = { x: 0, y: 0, z: 0 };
    const r = kindOf(() => parseProjectDocument(bad));
    expect(r.kind).toBe('invalid');
    expect(r.message).toMatch(/tail\.L/);

    const huge = project();
    huge.figures[0]!.transform.position = [1e9, 0, 0];
    expect(kindOf(() => parseProjectDocument(huge)).message).toMatch(/figures\.0\.transform\.position\.0/);

    const str = JSON.parse(JSON.stringify(project()));
    str.figures[0].pose.joints['upperArm.L'].x = 'NaN';
    expect(kindOf(() => parseProjectDocument(str)).kind).toBe('invalid');

    expect(kindOf(() => parseProjectDocument({ ...project(), extra: true })).kind).toBe('invalid');
  });

  it('reject references to body models that are not available', () => {
    const doc = project();
    doc.figures[0]!.bodyModelId = 'missing-model';
    const r = kindOf(() => parseProjectDocument(doc));
    expect(r.kind).toBe('missing-asset');
    expect(r.message).toMatch(/missing-model/);
  });

  it('accept up to five figures (a gallery piece) and reject a sixth, duplicate figure ids and shared item ids', () => {
    const second = (id: string) => {
      const f = structuredClone(project().figures[0]!);
      f.id = id;
      f.name = `Figure ${id}`;
      f.attachments = f.attachments.map((a, i) => ({ ...a, id: `${id}-item-${i}` }));
      return f;
    };
    const doc = project();
    doc.figures.push(second('b'), second('c'));
    expect(parseProjectDocument(doc).figures.map((f) => f.id)).toEqual([doc.figures[0]!.id, 'b', 'c']);

    const full = structuredClone(doc);
    for (let i = full.figures.length; i < MAX_FIGURES_IN_FILE; i++) full.figures.push(second(`x${i}`));
    expect(parseProjectDocument(full).figures).toHaveLength(MAX_FIGURES_IN_FILE);
    const over = structuredClone(full);
    over.figures.push(second('over'));
    expect(kindOf(() => parseProjectDocument(over)).message).toMatch(new RegExp(`up to ${MAX_FIGURES_IN_FILE} figures`));

    const dupFigure = structuredClone(doc);
    dupFigure.figures[2]!.id = 'b';
    expect(kindOf(() => parseProjectDocument(dupFigure)).message).toMatch(/Duplicate figure id/);

    const shared = structuredClone(doc);
    shared.figures[1]!.attachments = structuredClone(doc.figures[0]!.attachments);
    if (shared.figures[1]!.attachments.length) expect(kindOf(() => parseProjectDocument(shared)).message).toMatch(/Duplicate item id/);
  });
});

describe('pose documents', () => {
  it('accept a valid pose and reject one written for another rig', () => {
    expect(parsePoseDocument(pose()).pose.joints.head).toEqual({ x: 5, y: 0, z: 0 });
    expect(kindOf(() => parsePoseDocument({ ...pose(), rig: 'mixamo' })).message).toMatch(/different rig/);
  });

  it('reject a project file given as a pose', () => {
    expect(kindOf(() => parsePoseDocument(project())).message).toMatch(/project/);
  });

  it('carries the format markers', () => {
    expect(project().format).toBe(PROJECT_FORMAT);
  });
});

describe('creature figures (Phase 14)', () => {
  const horseProject = () => {
    const doc = blankProject('Horse');
    const f = doc.figures[0]!;
    f.bodyModelId = 'horse';
    f.attachments = [];
    f.skin = { mode: 'coat', coat: 'grey' };
    f.pose = { joints: { 'horse.neck1': { x: 98, y: 0, z: 0 }, 'horse.cannon.L': { x: 62, y: 0, z: 0 } }, hips: [0, -0.1, 0] };
    return doc;
  };

  it('a horse figure, its pose and its coat round-trip through JSON', () => {
    const doc = horseProject();
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc)))).toEqual(doc);
  });

  it("refuse a pose with another body's joints", () => {
    const horse = horseProject();
    horse.figures[0]!.pose.joints['upperArm.L'] = { x: 0, y: 10, z: -60 };
    expect(kindOf(() => parseProjectDocument(horse)).message).toMatch(/not a joint of this body/);
    const human = project();
    human.figures[0]!.pose.joints['horse.neck1'] = { x: 10, y: 0, z: 0 };
    expect(kindOf(() => parseProjectDocument(human)).message).toMatch(/not a joint of this body/);
  });

  it('its trappings round-trip with their colour and metal; a trapping on a joint of another body is refused', () => {
    const doc = horseProject();
    const at = { position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], scale: 1 };
    doc.figures[0]!.attachments = [
      { id: 'b1', assetId: 'horse-bridle', target: { jointId: 'horse.head' }, transform: at, visible: true, colour: '#1d1612' },
      { id: 's1', assetId: 'horse-saddle', target: { jointId: 'horse.spine2' }, transform: at, visible: false, colour: '#8e1b1b', metal: 'silver' },
    ];
    expect(parseProjectDocument(parseJsonText(JSON.stringify(doc)))).toEqual(doc);
    const dyed = structuredClone(doc);
    dyed.figures[0]!.attachments[0]!.colour = 'red';
    expect(() => parseProjectDocument(dyed)).toThrow();
    const wrong = structuredClone(doc);
    wrong.figures[0]!.attachments[0]!.target = { jointId: 'bull.head' };
    expect(kindOf(() => parseProjectDocument(wrong)).message).toMatch(/not a joint of this body/);
    const human = project();
    human.figures[0]!.attachments = [{ id: 'x', assetId: 'horse-bridle', target: { jointId: 'horse.head' }, transform: at, visible: true }];
    expect(kindOf(() => parseProjectDocument(human)).message).toMatch(/not a joint of this body/);
  });

  it('pose files name the horse rig, and hold only its joints', () => {
    const doc = { ...pose(), rig: 'akriti.horse.v1', pose: { joints: { 'horse.head': { x: 5, y: 0, z: 0 } }, hips: [0, 0, 0] } };
    expect(parsePoseDocument(doc).rig).toBe('akriti.horse.v1');
    expect(kindOf(() => parsePoseDocument({ ...doc, pose: { joints: { head: { x: 5, y: 0, z: 0 } }, hips: [0, 0, 0] } })).message).toMatch(/not a joint of this pose's rig/);
    expect(kindOf(() => parsePoseDocument({ ...doc, rig: 'akriti.dragon.v1' })).message).toMatch(/different rig/);
  });
});
