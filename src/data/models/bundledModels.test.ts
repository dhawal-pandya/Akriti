// @vitest-environment node
/**
 * Validates the bundled GLB files themselves (not mocks): every model in the
 * catalogue must exist, carry a licence, and expose a skeleton whose bones map
 * onto the canonical rig with a matching parent hierarchy.
 */
import { existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { NodeIO, type Node } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { describe, expect, it } from 'vitest';
import { CANONICAL_JOINTS, CANONICAL_JOINT_MAP, isCanonicalJointId } from '../../engine/rigging/canonicalRig';
import { RIG_MAPPINGS, normaliseBoneName } from '../../engine/rigging/rigMappings';
import { BODY_MODELS, DEFAULT_BODY_MODEL_ID, getBodyModel } from './bodyModels';

const PUBLIC_DIR = resolve(import.meta.dirname, '../../../public');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

describe('rig mappings', () => {
  it('only target valid canonical joint IDs, each at most once', () => {
    for (const mapping of Object.values(RIG_MAPPINGS)) {
      const targets = Object.values(mapping.bones);
      for (const t of targets) expect(isCanonicalJointId(t), `${mapping.id}: ${t}`).toBe(true);
      expect(new Set(targets).size).toBe(targets.length);
    }
  });
});

describe('body model catalogue', () => {
  it('has a valid default model', () => {
    expect(getBodyModel(DEFAULT_BODY_MODEL_ID)).toBeDefined();
  });

  it.each(BODY_MODELS.map((m) => [m.id, m] as const))('%s has licence metadata and a known rig mapping', (_id, model) => {
    expect(model.licence.name).toMatch(/CC0/);
    expect(model.licence.source).toMatch(/^https:\/\//);
    expect(RIG_MAPPINGS[model.rigMappingId]).toBeDefined();
    expect(model.path.startsWith('/')).toBe(false); // must stay relative to BASE_URL
  });
});

describe.each(BODY_MODELS.map((m) => [m.id, m] as const))('bundled model %s', (_id, model) => {
  const file = join(PUBLIC_DIR, model.path);

  it('exists and is mobile-friendly in size (< 2 MiB)', () => {
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(2 * 1024 * 1024);
  });

  it('exposes every required canonical joint through its skin, with matching hierarchy', async () => {
    const doc = await io.read(file);
    const skins = doc.getRoot().listSkins();
    expect(skins.length).toBeGreaterThan(0);
    const joints = skins[0]!.listJoints();
    const mapping = RIG_MAPPINGS[model.rigMappingId]!;
    const lookup = new Map(Object.entries(mapping.bones).map(([k, v]) => [normaliseBoneName(k), v]));

    const nodeToCanonical = new Map<Node, string>();
    for (const j of joints) {
      const id = lookup.get(normaliseBoneName(j.getName()));
      if (id) nodeToCanonical.set(j, id);
    }
    const mappedIds = new Set(nodeToCanonical.values());
    const missingRequired = CANONICAL_JOINTS.filter((j) => j.required && !mappedIds.has(j.id)).map((j) => j.id);
    expect(missingRequired).toEqual([]);
    // This rig also supplies all optional finger and toe joints.
    expect(mappedIds.size).toBe(CANONICAL_JOINTS.length);

    // The nearest mapped ancestor of each bone must be its canonical parent.
    for (const [node, id] of nodeToCanonical) {
      const expectedParent = CANONICAL_JOINT_MAP.get(id)!.parent;
      let p = node.getParentNode();
      while (p && !nodeToCanonical.has(p)) p = p.getParentNode();
      expect(p ? nodeToCanonical.get(p) : null, `parent of ${id}`).toBe(expectedParent);
    }
  });

  it('has the material names the renderer restyles', async () => {
    const doc = await io.read(file);
    const names = doc.getRoot().listMaterials().map((m) => m.getName());
    for (const name of Object.keys(model.materialRoles)) expect(names).toContain(name);
  });

  it('has no vertex colour attributes (they would tint materials)', async () => {
    const doc = await io.read(file);
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) expect(prim.getAttribute('COLOR_0')).toBeNull();
    }
  });
});
