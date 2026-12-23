import { describe, expect, it } from 'vitest';
import { blankProject } from '../../features/projects/projectDocument';
import { DocumentError, parseProjectDocument, readProjectFile } from './index';

/** A two-figure project with an extra arm holding an item, and a contact. */
const project = () => {
  const doc = blankProject('Repairs');
  const a = doc.figures[0]!;
  a.limbs = [{ id: 'arm1', template: 'arm', side: 'L', attach: { parentJoint: 'spine3', offset: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }, visible: true, pose: { 'forearm.L': { x: 0, y: 40, z: 0 } } }];
  a.attachments.push({ id: 'item1', assetId: 'damaru', target: { jointId: 'hand.L', limbId: 'arm1' }, transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }, visible: true });
  const b = structuredClone(a);
  b.id = 'second';
  b.name = 'Second';
  b.attachments = b.attachments.map((x, i) => ({ ...x, id: `b${i}` }));
  doc.figures.push(b);
  doc.scene.links = [{ id: 'link1', from: a.id, to: 'second', reach: { kind: 'palm', side: 'R' }, goal: { kind: 'skin', joint: 'head', dir: [0, 1, 0] } }];
  return JSON.parse(JSON.stringify(doc)) as Record<string, any>;
};

describe('importing a project repairs broken references', () => {
  it('a sound file is read as it is, with nothing to report', () => {
    const raw = project();
    const { doc, repairs } = readProjectFile(raw);
    expect(repairs).toEqual([]);
    expect(doc).toEqual(parseProjectDocument(raw));
  });

  it('leaves out an item on an arm that is not in the file, and says so', () => {
    const raw = project();
    raw.figures[0].limbs = [];
    expect(() => parseProjectDocument(raw)).toThrow(DocumentError);
    const { doc, repairs } = readProjectFile(raw);
    expect(doc.figures[0]!.attachments.some((a) => a.target.limbId)).toBe(false);
    expect(repairs.join(' ')).toMatch(/1 item attached to an arm or joint that isn't in the file was left out/);
  });

  it('leaves out joint values for joints it does not know, on the body and on arms', () => {
    const raw = project();
    raw.figures[0].pose.joints['tail.1'] = { x: 1, y: 2, z: 3 };
    raw.figures[0].limbs[0].pose['thigh.L'] = { x: 1, y: 0, z: 0 };
    const { doc, repairs } = readProjectFile(raw);
    expect(doc.figures[0]!.pose.joints['tail.1']).toBeUndefined();
    expect(doc.figures[0]!.limbs[0]!.pose['thigh.L']).toBeUndefined();
    expect(doc.figures[0]!.limbs[0]!.pose['forearm.L']).toEqual({ x: 0, y: 40, z: 0 });
    expect(repairs.join(' ')).toMatch(/2 joint values/);
  });

  it('drops a contact with a missing figure and renumbers repeated ids', () => {
    const raw = project();
    raw.figures[1].id = raw.figures[0].id; // two figures, one id
    raw.figures[0].attachments.push({ ...raw.figures[0].attachments[0], target: { jointId: 'head' } }); // repeated item id
    const { doc, repairs } = readProjectFile(raw);
    const ids = doc.figures.map((f) => f.id);
    expect(new Set(ids).size).toBe(2);
    // The contact named "second", which no longer exists.
    expect(doc.scene.links).toEqual([]);
    expect(new Set(doc.figures[0]!.attachments.map((a) => a.id)).size).toBe(doc.figures[0]!.attachments.length);
    expect(repairs.join(' ')).toMatch(/1 contact/);
    expect(repairs.join(' ')).toMatch(/2 repeated ids were fixed/);
  });

  it('gives a body it does not include the default body', () => {
    const raw = project();
    raw.figures[1].bodyModelId = 'someone-elses-body';
    expect(() => parseProjectDocument(raw)).toThrow(/body model/);
    const { doc, repairs } = readProjectFile(raw);
    expect(doc.figures[1]!.bodyModelId).toBe('ubc-male');
    expect(repairs[0]).toMatch(/default body/);
  });

  it('never changes the file it was given, and still refuses a damaged one', () => {
    const raw = project();
    raw.figures[0].limbs = [];
    const before = JSON.stringify(raw);
    readProjectFile(raw);
    expect(JSON.stringify(raw)).toBe(before);
    raw.figures[0].transform.scale = 'big';
    expect(() => readProjectFile(raw)).toThrow(/damaged or invalid/);
  });
});
