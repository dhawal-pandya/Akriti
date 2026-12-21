# ADR 0001 — Base human model: Quaternius Universal Base Characters (CC0)

- **Status:** Accepted (Phase 0)
- **Date:** 2026-12-21

## Context

Akriti needs a rigged, anatomically plausible, neutral human with a full
hand rig (mudras are a core goal), a licence that permits redistribution in a
public static web app, and at least two body types sharing one rig.

## Options considered

| Option | Licence | Rig | Fingers | Body types | Redistributable in a web app | Notes |
|---|---|---|---|---|---|---|
| **Quaternius Universal Base Characters** (free "Standard" tier) | **CC0 1.0** | UE-mannequin naming, 65 joints, 3-segment spine, clavicles | **Yes — 3 joints × 5 digits per hand** + tip bones | Masculine + feminine (same rig); Source tier adds Regular/Teen | **Yes** | ~7k verts per body, T-pose, glTF + FBX, separate hair/eyebrow assets |
| three.js example models (Xbot, Michelle, Soldier) | Mixamo terms | Mixamo rig | Yes | Single | **Unclear / no** — Mixamo characters are not licensed for standalone redistribution | Commonly copied; licence risk |
| MakeHuman / MPFB export | CC0 for exported meshes | "Default" or "game engine" rig | Yes | Fully parametric | Yes | Requires running MakeHuman/Blender locally to generate; pipeline cost; higher poly |
| Khronos glTF sample assets (RiggedFigure, CesiumMan) | CC-BY 4.0 | Very simple | No | Single | Yes (with attribution) | Too crude for reference work |
| Godot "Male Base Mesh" (BoQsc) | CC0 | Simple humanoid | Unverified | Single | Yes | Lower fidelity; no female |
| Procedural mannequin built in code | Ours | Whatever we design | Yes | Parametric | Yes | Weak anatomy; large effort before any value |

## Decision

Use **Quaternius Universal Base Characters — Superhero Male and Superhero
Female** from the free Standard pack as the initial body models.

Verified by inspection (not assumed):
- Licence file in the pack states CC0 1.0 Universal; quaternius.com lists CC0.
- Both glTFs have a single skin with **65 joints**, identical names and hierarchy.
- All 53 canonical Akriti joints map (including all 30 finger joints and toes);
  12 remaining bones are finger/toe tip "leaf" bones.
- Rest pose is a T-pose, Y-up, feet at y≈0, height ≈1.81 m (M) / 1.77 m (F).
- No animations, no glTF extensions, no morph targets.

## Consequences

- **Attribution:** not required by CC0; we credit Quaternius in the rig inspector and docs anyway.
- **Pipeline:** the source pack is ~129 MB; `scripts/prepare-assets.mjs` produces
  ~0.8 MB GLBs (WebP textures ≤1024px, unused UV sets/vertex colours stripped).
  The raw source is not committed (`asset-sources/` is git-ignored).
- **Known limitations of the asset:**
  - "Superhero" proportions are athletic/heroic, not average. The Source tier
    ($) adds Regular and Teen proportions with the same rig — a cheap upgrade path for Phase 6.
  - The male glTF references two texture files that are missing from the pack;
    the pipeline maps them to the equivalent files that do exist.
  - Bone-local axes are UE/Blender-style (bones point along +Y) and are not
    anatomically intuitive; Phase 1 must add per-joint axis normalisation.
  - No facial rig or blend shapes; face customisation is out of scope initially.
  - Hair is a separate asset in the pack (not yet integrated — Phase 3/5).
- Body models are referenced only through `data/models/bodyModels.ts` and the
  canonical rig, so replacing or adding models (e.g. MakeHuman exports) needs a
  rig mapping and a catalogue entry, not engine changes.
