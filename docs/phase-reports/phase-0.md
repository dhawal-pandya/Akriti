# Phase 0 report — Foundation and technical validation

```text
PHASE: 0 — Foundation and technical validation
STATUS: COMPLETE — live at https://dhawal-pandya.github.io/Akriti/
```

## Implemented

- React 19 + Vite 8 + TypeScript 7 (strict) project; Tailwind CSS 4 theme tokens (light + dark, persisted, follows OS until chosen).
- Three.js r188 / React Three Fiber 9 / Drei 10 viewport: studio lighting, soft ground shadow, optional grid, `frameloop="demand"`, DPR ≤ 2.
- **Base human model selected after research and inspection:** Quaternius Universal Base Characters (CC0), masculine + feminine, shared 65-joint rig with full fingers (ADR 0001).
- Reproducible asset pipeline: `npm run assets:prepare` turns ~20 MB of source glTF into ~0.8 MB GLBs.
- **Canonical rig** (53 joints, user-facing labels, hierarchy) + UE-mannequin bone mapping + `bindRig`/`applyPose` (ADR 0002).
- Skeleton is **loaded, rendered, exposed, inspected** (rig inspector: 65 bones / 53 mapped / 0 missing) and **controlled programmatically** (state-driven rig test pose).
- Zustand stores as source of truth; renderer is a projection (ADR 0003).
- Camera: orbit / pan / zoom (mouse + touch), aspect-aware framing that fits height and arm span (portrait phones), reset; settled camera state recorded in the store.
- Clay / textured material toggle, skeleton overlay toggle.
- Failure handling: no-WebGL fallback, renderer error boundary, context-loss overlay, model-load error overlay with recovery.
- Code splitting: shell ~76 KB gzip; 3D stack lazy-loaded (~271 KB gzip).
- Subpath-ready build (`BASE_PATH`), exercised by every e2e run.
- GitHub Actions workflow publishing only `dist/` to `gh-pages` as a single orphan commit per deploy; sourcemaps excluded.
- Docs: PRODUCT, ARCHITECTURE, DATA_MODEL, ASSET_PIPELINE, MOBILE_UX, PHASES, TESTING, DEPLOYMENT; ADRs 0001–0004 (0004 = proposed multi-arm design).

## Tests

- `npm run typecheck`: clean.
- `npm test`: **47 / 47 passed** (8 files), including validation of the real bundled GLBs against the canonical hierarchy.
- `npm run test:e2e`: **19 passed, 3 skipped by design** (mouse specs run on desktop only, touch specs on mobile only), desktop Chrome + Pixel 7 emulation, under `/akriti/`. Camera specs repeated 8× without failure after fixing a settle-timing race.

## Happy path

Open app → clay human figure framed in viewport → drag to orbit, right-drag to pan, scroll/pinch to zoom → reset camera.
Verified manually (screenshots at 1280×800 dark/light and Pixel 7 light/dark) and automatically (e2e).

## Win condition

| Criterion | Result |
|---|---|
| Production build succeeds | **PASS** |
| GitHub Pages deployment works under a repository subpath | **PASS**: workflow run succeeded; `gh-pages` holds one commit of build files only; https://dhawal-pandya.github.io/Akriti/ loads the figure with zero console errors (desktop + Pixel 7, verified in a real headless browser) |
| Human model loads | **PASS** |
| Camera can orbit, pan and zoom | **PASS** (mouse + emulated touch) |
| No backend or runtime API dependency | **PASS** (e2e asserts zero foreign-origin requests) |
| Basic mobile rendering works | **PASS** on Pixel 7 emulation; **not yet tested on a physical phone** |

## Known limitations

- Not yet tested on physical iOS/Android devices or in WebKit/Firefox (only Chromium installed for Playwright).
- Joint rotation axes are the source bones' local axes (unintuitive); Phase 1 must add anatomical joint frames and limits. Observed: forearm/shin +X = flexion; thigh −X = hip flexion; upperArm.L −Z lowers arm.
- Body models have heroic "Superhero" proportions; average/teen proportions require the paid Source tier or another source.
- No hair on the figures yet (pack includes CC0 hair assets; deferred to Phase 3/5).
- Rig test pose is a validation aid, not an artistic preset; it will be removed or folded into presets in Phase 1/2.
- `THREE.Clock` deprecation warning comes from inside R3F 9.8 (harmless; resolves with an R3F update).
- Zod is installed but not yet used (Phase 2 schemas). shadcn/ui not yet adopted.

## Architectural decisions

- ADR 0001 Base human model: Quaternius UBC (CC0).
- ADR 0002 Canonical rig + per-model mappings; poses are offsets from rest keyed by canonical IDs.
- ADR 0003 State is the source of truth; scene is a projection; demand rendering.
- ADR 0004 (proposed) Additional arms as limb instances cloned from an arm template extracted from the base mesh, parented to torso bones.

## Files / modules

`src/engine/{rigging,camera,scene,materials,rendering}`, `src/store/*`, `src/data/{models,presets}`, `src/components/{common,layout,panels}`, `src/app/App.tsx`, `scripts/prepare-assets.mjs`, `public/models/*.glb`, `e2e/*`, `docs/*`, configs (`vite.config.ts`, `tsconfig*.json`, `playwright.config.ts`, `.gitignore`).

## Next phase

Phase 1 — Core posing engine: joint frames and constraints per canonical joint; joint selection (tap/click on mesh → nearest joint, plus a joint list); rotation gizmo; inspector sliders bound to the same pose state; reset joint; whole-body position/rotation; camera view presets (front/back/left/right/top/bottom/¾); explicit Camera / Edit mode.

## Resume instructions

1. `npm install`; `npx playwright install chromium`.
2. `npm run typecheck && npm test && npm run test:e2e` must pass.
3. `npm run dev` → http://localhost:5173/; follow the manual happy path in docs/TESTING.md.
4. Read ADR 0002 (joint axes) before starting Phase 1 joint frames.
