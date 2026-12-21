# Akriti — Testing

| Command | What |
|---|---|
| `npm test` | Vitest unit + component tests (jsdom; asset tests in node) |
| `npm run test:e2e` | Playwright: builds with `BASE_PATH=/akriti/`, serves via `vite preview`, runs desktop (Chrome) and mobile (Pixel 7) projects |
| `npm run typecheck` | `tsc -b` across app, tests and node configs |

First-time setup for e2e: `npx playwright install chromium`.

Headless Chromium uses SwiftShader (`--use-angle=swiftshader`) for WebGL.

## Phase 1 coverage

**Unit / component (Vitest — 94 tests total)**
- `jointFrames.test.ts` — frame defs for all joints, selectability, display order, clamping, quaternion round-trip, L/R mirror relation; **anatomy on both real rigs**: raise/lower, swing forward, elbow flexion direction, hip flexion, knee flexion direction, abduction, spine bend, head turn, child bend preserved under parent motion, exact mirror symmetry.
- `rigBinding.test.ts` — world result independent of bone-local axis conventions; bone→joint lookup.
- `jointPicking.test.ts` — heaviest skin weight wins; walks up to a selectable joint; no skin data.
- `views.test.ts` — required views, unit directions, pole nudge, follows figure rotation.
- `stores.test.ts` — sparse poses, transform separate from pose, limits clamp / off / re-clamp, single-axis edits, non-finite input ignored, reset limb scope, selection opens inspector, view tokens, views/modes never alter pose.
- `App.test.tsx` — joint list → anatomical labels; slider and number field write the same state; limit-dependent ranges; reset joint/limb; posed markers; Esc deselect; whole-figure move/rotate leaves pose intact.

**E2E (`e2e/phase1.spec.ts`, real figure, `?e2e` projection hooks)**
- Desktop happy path: click the left upper arm on the mesh → "Left shoulder"; Edit mode gizmo drag changes the pose and the render; sliders lower the arm, bend elbow and torso; Left view moves the camera to +X with the pose unchanged; no console errors.
- All named views move the camera (top above, bottom below, back behind) and keep the pose.
- Reset joint / reset limb; limits clamp and can be disabled.
- Whole-figure move/rotate keeps joint rotations; "Front" follows the figure's rotation.
- Clicking empty space deselects.
- Touch: tap selects the knee; in Edit mode a one-finger drag on empty space leaves the camera untouched, in Camera mode it orbits; mobile sliders pose the figure.

## Phase 0 coverage

**Unit / component (Vitest, 47 tests)**
- `canonicalRig.test.ts`: unique IDs, expected joints, single rooted tree, side consistency, labels, mirroring.
- `bundledModels.test.ts`: reads the **real GLB files**: exist, < 2 MiB, CC0 metadata, every canonical joint mapped, **hierarchy matches the canonical rig**, material names present, no vertex colours.
- `rigBinding.test.ts`: mapping/report, rest-pose capture, offset application, idempotence, reset-to-rest, unmapped bones untouched.
- `framing.test.ts`: fits height and width at landscape/square/portrait, degenerate aspects.
- `stores.test.ts`: model switching, pose copy semantics, reset, errors, theme persistence, camera reset token.
- `bodyModels.test.ts`: URL resolution at `/` and `/akriti/`.
- `webgl.test.ts`: WebGL2/1/none/throwing detection.
- `App.test.tsx`: shell renders and stays usable with no WebGL; theme, inspector, model select, disabled test-pose button while loading.

**E2E (Playwright, 11 specs × 2 projects; mouse tests desktop-only, touch tests mobile-only)**
- Loads under `/akriti/` with no console/page errors; every request stays under the subpath.
- No requests to any other origin (no backend/runtime API).
- Rig inspector reports 65 bones / 53 mapped / none missing.
- (Phase 0's state-driven test-pose spec was replaced by the Phase 1 posing specs.)
- Model switching; theme toggle persists across reload.
- **Mouse:** orbit keeps distance/target; wheel zoom reduces distance; right-drag pans target; reset restores the framed view.
- **Touch (real CDP touch events):** one-finger orbit; two-finger pinch zoom.
- Portrait framing / bottom-sheet inspector on mobile.
- WebGL unavailable → fallback, shell still usable.
- Model 404 → readable error → switching model recovers.

## Manual happy path (Phase 1)

1. Tap/click the left upper arm → inspector shows "Left shoulder" with Raise / Swing / Twist.
2. Switch to **Edit** → drag the gizmo rings; the arm follows within limits.
3. Pick **Elbow** in the joint list → drag "Bend / straighten"; pick **Mid spine** → "Bend forward".
4. Views menu → **Left**, **Top**, **Front-right**: the pose stays identical.
5. Reset joint, Reset limb; toggle Anatomical limits and push a knee past 150°.
6. Whole figure → move and rotate; joint values unchanged.
7. On a phone: Edit mode one-finger drag only moves the gizmo; two fingers zoom/rotate.

## Manual happy path (Phase 0)

1. `npm run dev` → open http://localhost:5173/
2. Figure appears in clay material, framed, on a grid with a soft shadow.
3. Drag to orbit, right-drag to pan, scroll to zoom; reset camera button.
4. Toggle skeleton, grid, material, theme.
5. Open inspector → "Model & rig" → 65 bones / 53 mapped / none missing. (The Phase 0 rig-test pose was retired in Phase 1; posing is covered above.)
6. Switch to Feminine.
7. Repeat on a phone (or DevTools device mode): one-finger orbit, pinch zoom.
