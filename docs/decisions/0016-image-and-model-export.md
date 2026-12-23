# ADR 0016: Image and 3D model export

**Status:** accepted (Phase 7)

## Context

Phase 7 asks for a high-quality PNG (larger than the screen, other
proportions, transparent where wanted) and a GLB of the composition. The
viewport renders on demand with one WebGL context (phones allow few
contexts). Figures are skinned meshes, shaped by morph targets. Extra arms
are separate skinned meshes that share the body's vertex buffer. Hair is
drawn as ribbons that a vertex shader turns to face the camera.

## Decision

**Images: render once more on the live renderer.**
- `engine/rendering/capture.ts` resizes the canvas to the export size (pixel
  ratio 1), renders, copies the frame to a 2D canvas, and restores the size.
  It all happens in one task, so the screen never shows the export frame and
  the drawing buffer is still there to copy.
- Lights, shadows, tone mapping and colour handling are those of the
  screen. Rendering into a render target would skip tone mapping and change
  the look.
- A shape different from the screen's widens the camera (perspective FOV or
  orthographic extent), so everything visible on screen stays in the
  picture.
- Transparent: no background, clear alpha 0; the floor is hidden, or becomes
  a shadow catcher when shadows are kept.
- Sizes are multiples of the viewport in drawing pixels, or HD / 4K by the
  long edge. They are capped at the GPU's largest renderbuffer, viewport and
  texture, and at about 33 MP.
- Grid, guides, gizmos, the skeleton and selection marks are hidden by a
  `capturing` flag in the workspace store, two frames before the capture.

**Models: bake, don't export the rig.** `export/modelExport.ts` turns every
visible mesh into static geometry in world space:
- positions from three.js's own CPU skinning (`getVertexPosition`: morphs and
  bones, the same sum as the GPU);
- normals through the blended skinning matrix;
- instanced meshes expanded;
- only the vertices the triangles use are kept, which matters for extra
  arms;
- hair ribbons widened toward the export camera, with root-to-tip shading
  as vertex colours;
- materials: standard and unlit materials kept (without shader hooks), any
  other kind converted to a standard material of its colour;
- figures grouped by name. `GLTFExporter` writes the GLB; it is loaded on
  demand, so it stays out of the main bundle.

Settings (size, shape, background, shadows) are a device preference
(`akriti.export`), not project data.

## Consequences

- Any glTF viewer shows exactly the posed composition, extra arms and hair
  included. A unit test checks the bake against three.js's skinning on both
  bodies' real meshes.
- The GLB has no skeleton, so it cannot be re-posed in Blender. A rigged
  export would need the extra arms' attached skeletons and the hair
  re-expressed in glTF terms. That is left for later.
- Exported hair faces the export camera. From other angles it is flat
  ribbons, which reads well from the front and three-quarter views.
- A 4K capture briefly needs a 4K drawing buffer. Phones cap the size.
