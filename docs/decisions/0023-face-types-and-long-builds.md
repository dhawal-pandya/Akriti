# ADR 0023: Face types as slider presets; long item builds in a worker

- **Status:** Proposed (Roadmap 2, Phase 13.7)
- **Date:** 2026-12-28

## Context

Every woman and every man started from the same stock face and the same
defined body. An artist needs cute, motherly and sultry women, and men who
do not all look alike (boyish, rugged, noble, an elder). Crowds of
rakshasas or vanaras should not look cloned.

Separately, the ape head (about 1.7 s a body) and the monkey mask (about
0.9 s) were built on the main thread when a figure first wore them, and
again when its body's measured fits arrived. Loading a vanara froze the
studio for close to a second, twice.

## Decision

1. **A face is a set of slider values.** Each face slider is one morph,
   built once per body (`rigging/faceFeatures.ts`). There are 16 new ones,
   and Age is a mix of the others plus its own sculpt.
   - A **face type** (`data/bodies/faceTypes.ts`) is a preset of those
     values, as a body type is of the body's. It is applied in one step and
     then edited slider by slider. It sets only the face.
   - Body types keep the face, except for the face sliders they name.
   - **Vary** nudges every face slider by a seeded amount (`variedFace`),
     so scenes and characters can vary a crowd repeatably (`vary` on a
     look).
   - Characters and scene figures name a face type (`faceType`).
2. **No face meshes.** There is no second head model and no per-type
   geometry. A face type is data on the one body, so it saves, exports,
   mirrors and undoes as every slider does, and new types need no code.
3. **Long item builds run in a worker** (`attachments/itemBuild.ts`,
   `item.worker.ts`):
   - each builder is split into a data step (plain arrays, in the worker)
     and a quick assembly step (meshes, on the main thread);
   - the worker is sent the body's measured fits with each request, so it
     builds on the same fit the main thread would;
   - the results go into the same item cache as every other build.
     `assetReady` says whether an item can be made now, and `onAssetBuilt`
     whether it has arrived;
   - until it arrives, the figure keeps what the item replaces: the body's
     own head on a first build, the old ape head when only the fits changed;
   - without workers, or if the worker fails, the item is built on the main
     thread as before.

## Consequences

- Faces are limited to what the sliders can reach. A face that needs new
  geometry (a beak, a trunk) is an item, as the ape head is.
- A face type's values are tuned on the stock bodies. On a heavily sculpted
  body the same values can read a little differently.
- A vanara's head appears about a second after the figure, with the body's
  head shown until then, instead of the studio freezing. The longest
  main-thread stall while a vanara loads fell from 931 ms to about 200 ms.
- A new long builder must be split into data and assembly steps, and listed
  in `itemBuild.ts`, to run in the worker. Any other builder still runs on
  the main thread.
