// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRESET_SCENES, SCENE_TEMPLATES, SCENE_TEMPLATE_MAP } from '../scenes/sceneTemplates';
import { GALLERY_PIECES, PIECE_FILES, pieceCredit, pieceForScene, type PieceView } from './pieces';

describe('gallery pieces (Roadmap 2, Phase 8)', () => {
  it('have unique, address-safe ids and say what they are', () => {
    expect(new Set(GALLERY_PIECES.map((p) => p.id)).size).toBe(GALLERY_PIECES.length);
    for (const p of GALLERY_PIECES) {
      expect(p.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(p.title.length, p.id).toBeGreaterThan(3);
      expect(p.summary.length, p.id).toBeGreaterThan(20);
      expect(p.story.length, p.id).toBeGreaterThan(0);
      expect(p.note, p.id).toMatch(/inspired by/i);
      expect(p.sources.length, p.id).toBeGreaterThan(0);
    }
  });

  it('are each staged from a scene template that names them, and those leave the presets', () => {
    for (const p of GALLERY_PIECES) {
      const t = SCENE_TEMPLATE_MAP.get(p.scene);
      expect(t, p.id).toBeDefined();
      expect(t!.gallery).toBe(p.id);
      expect(pieceForScene(p.scene)).toBe(p);
      // The studio shows the same credit as the gallery page.
      expect(t!.inspiredBy).toEqual(pieceCredit(p.id));
      expect(PRESET_SCENES).not.toContain(t);
    }
    for (const t of SCENE_TEMPLATES.filter((s) => s.gallery)) expect(GALLERY_PIECES.some((p) => p.id === t.gallery), t.id).toBe(true);
    expect(PRESET_SCENES.length + GALLERY_PIECES.length).toBe(SCENE_TEMPLATES.length);
  });

  it('are published: model, images and view are in public/gallery/<id>/', () => {
    for (const p of GALLERY_PIECES) {
      for (const file of Object.values(PIECE_FILES)) expect(existsSync(`public/gallery/${p.id}/${file}`), `${p.id}/${file}`).toBe(true);
      const view = JSON.parse(readFileSync(`public/gallery/${p.id}/${PIECE_FILES.view}`, 'utf8')) as PieceView;
      expect(view.camera.position).toHaveLength(3);
      expect(view.camera.target).toHaveLength(3);
      expect(view.fov).toBeGreaterThan(10);
      expect(view.aspect).toBeGreaterThan(0.3);
      expect(['shadow', 'solid', 'none']).toContain(view.floor);
      // A compressed model within budget: it loads only when the 3D view is asked for (the page opens on the
      // image). 10 MB holds four figures with two maned and furred animals (Mahishasuramardini, 8.8 MB).
      const glb = readFileSync(`public/gallery/${p.id}/${PIECE_FILES.model}`);
      expect(glb.subarray(0, 4).toString('ascii')).toBe('glTF');
      expect(glb.length).toBeLessThan(10e6);
      const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')) as { extensionsUsed?: string[] };
      expect(json.extensionsUsed).toContain('EXT_meshopt_compression');
    }
  });
});
