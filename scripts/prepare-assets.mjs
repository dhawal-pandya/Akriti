#!/usr/bin/env node
/**
 * Akriti asset pipeline — converts source glTF figures into optimised,
 * self-contained GLB files under public/models/.
 *
 * Source files are NOT committed (see docs/ASSET_PIPELINE.md for where to
 * download them). Output files ARE committed so the app builds without them.
 *
 * Steps per model:
 *  1. Read the .gltf, repairing image URIs that point at files missing from
 *     the source pack (a known issue in the Quaternius UBC male file).
 *  2. Drop vertex attributes the renderer never uses (extra UV sets and
 *     vertex colours; the latter would otherwise tint the material).
 *  3. Resize textures (max 1024px) and re-encode as WebP.
 *  4. Prune and dedupe, then write a single binary .glb.
 *
 * Usage: node scripts/prepare-assets.mjs
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = join(root, 'asset-sources/quaternius-ubc');
const OUT_DIR = join(root, 'public/models');

const MODELS = [
  { src: 'Superhero_Male_FullBody.gltf', out: 'ubc-male.glb' },
  { src: 'Superhero_Female_FullBody.gltf', out: 'ubc-female.glb' },
];

const UNUSED_ATTRIBUTES = ['TEXCOORD_1', 'TEXCOORD_2', 'TEXCOORD_3', 'COLOR_0', 'COLOR_1'];

function resolveImageUri(uri) {
  if (existsSync(join(SOURCE_DIR, uri))) return uri;
  const fallback = uri.replace(/_png\.png$/, '.png');
  if (existsSync(join(SOURCE_DIR, fallback))) {
    console.warn(`  ! missing image ${uri}, using ${fallback}`);
    return fallback;
  }
  throw new Error(`Image not found and no fallback: ${uri}`);
}

async function readRepaired(io, file) {
  const json = JSON.parse(readFileSync(join(SOURCE_DIR, file), 'utf8'));
  const resources = {};
  for (const buffer of json.buffers ?? []) {
    resources[buffer.uri] = new Uint8Array(readFileSync(join(SOURCE_DIR, buffer.uri)));
  }
  for (const image of json.images ?? []) {
    if (!image.uri) continue;
    image.uri = resolveImageUri(image.uri);
    resources[image.uri] = new Uint8Array(readFileSync(join(SOURCE_DIR, image.uri)));
  }
  return io.readJSON({ json, resources });
}

async function main() {
  if (!existsSync(SOURCE_DIR)) {
    console.error(`Source directory not found: ${SOURCE_DIR}\nSee docs/ASSET_PIPELINE.md.`);
    process.exit(1);
  }
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

  for (const model of MODELS) {
    console.log(`→ ${model.src}`);
    const doc = await readRepaired(io, model.src);

    for (const mesh of doc.getRoot().listMeshes()) {
      for (const prim of mesh.listPrimitives()) {
        for (const name of UNUSED_ATTRIBUTES) {
          const attr = prim.getAttribute(name);
          if (attr) prim.setAttribute(name, null);
        }
      }
    }

    await doc.transform(
      dedup(),
      textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }),
      prune(),
    );

    const outPath = join(OUT_DIR, model.out);
    await io.write(outPath, doc);
    console.log(`  ✓ ${model.out} (${(statSync(outPath).size / 1024).toFixed(0)} KiB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
