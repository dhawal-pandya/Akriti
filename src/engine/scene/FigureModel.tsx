import { useGLTF } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Euler, MathUtils, Matrix4, Quaternion, SkeletonHelper, Vector3, type Bone, type BufferAttribute, type Group, type Material, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { nearestBone, type PickBone } from '../picking/nearPick';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bodyModelUrl, type BodyModelDef } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import { pickFigureData, useCompositionStore } from '../../store/compositionStore';
import { useShallow } from 'zustand/react/shallow';
import type { FigureData } from '../../types/figure';
import { activateFigure, toggleInGroup } from '../../features/figures/compositionActions';
import { AngleGuide, FigureGuides, SelectionRing } from './Guides';
import { useWorkspaceStore, type MaterialMode } from '../../store/workspaceStore';
import { clayFor, clayMaterial, SkinMaterials, texturedMaterial } from '../materials/figureMaterials';
import { naturalMaterial } from '../materials/finishes';
import { addFaceMorphs, setFaceMorphs } from '../rigging/faceExpressions';
import { addHideWeights, addRegionWeights } from '../rigging/bodyRegions';
import { skinHex } from '../../data/defaults/skinTones';
import { pickJointFromFace } from '../picking/jointPicking';
import { isSelectableJoint } from '../rigging/jointFrames';
import { lowestSkinnedPoint } from '../rigging/grounding';
import { applyPose, bindRig } from '../rigging/rigBinding';
import { createBodyProbe } from '../rigging/bodyProbe';
import { softInfluence, applyBodyShape, cumulativeSize, prepareShapeRig } from '../rigging/bodyShape';
import { bodyKeyOf, shapeKey, shapeValue } from '../../data/bodies/shapeParams';
import { bodySoftness } from '../../data/bodies/bodyTypes';
import { FUR_COLOUR } from '../attachments/apeHead';
import { furOnSkin, headFormMeshes, skinHeadForm } from '../attachments/apeHeadSkin';
import { growBodyFur } from '../attachments/bodyFur';
import { assetBuilt, onAssetBuilt } from '../attachments/proceduralAssets';
import { ASSET_MAP } from '../../data/assets/catalogue';
import { measuredFits, setMeasuredFits } from '../../data/assets/measuredFits';
import { hasStoredFits } from '../../data/assets/storedFits';
import { extractFitInput } from '../fitting/fitInput';
import { fitInWorker } from '../fitting/fitClient';
import { onMeasuredFits } from '../../data/assets/measuredFits';
import { holdingHand } from '../../data/presets/handShapes';
import { fitCollisionModel, limitRotation, overlaps, placeCapsules, segmentClosest } from '../posing/bodyCollision';
import { registerFigureRuntime } from './figureRuntime';
import { registerFigureProbe } from './figureProbes';
import { RIG_MAPPINGS } from '../rigging/rigMappings';
import { AttachmentManipulator, FigureManipulator, JointManipulator } from './Manipulators';
import { FigureParts, findBodyMesh } from './figureParts';
import { TestHooks } from './TestHooks';
import { extractColliders, skinMatrices } from '../drape/bodyColliders';
import { drapeAvailable, sendGarmentShape } from '../drape/drapeClient';
import { anchorMatrix, capsuleData, PIN_JOINTS } from '../drape/drapeFrames';
import { DrapeScheduler } from '../drape/drapeScheduler';
import type { SoftInstance } from './figureParts';
import { FigureGarments } from '../garments/figureGarments';

interface FigureModelProps {
  figureId: string;
  /** The figure being edited (its data is in the figure store; it has the gizmos and the runtime). */
  active: boolean;
  /** Lower cost (a phone showing several figures): fewer strands, no shadow. */
  reduced: boolean;
  model: BodyModelDef;
  materialMode: MaterialMode;
  showSkeleton: boolean;
}

const EMPTY = null;
const NO_GARMENTS: never[] = [];

/** A figure's data: live from the figure store when active, else its parked record. */
function useFigureData(figureId: string, active: boolean): FigureData | null {
  const live = useFigureStore(useShallow((s) => (active ? pickFigureData(s) : EMPTY)));
  const parked = useCompositionStore((s) => (active ? EMPTY : (s.parked[figureId] ?? EMPTY)));
  return live ?? parked;
}

/**
 * Renders one figure instance from store state. Reads pose and transform;
 * user edits flow back only through store actions. The loaded glTF is cloned
 * (SkeletonUtils) so several figures can share one cached download while
 * owning independent skeletons.
 */
export function FigureModel({ figureId, active, reduced, model, materialMode, showSkeleton }: FigureModelProps) {
  const gltf = useGLTF(bodyModelUrl(model));
  const invalidate = useThree((s) => s.invalidate);
  const getThree = useThree((s) => s.get);
  const capturing = useWorkspaceStore((s) => s.capturing);
  const data = useFigureData(figureId, active)!;
  const { pose, hips, transform, limbs, attachments, shape } = data;
  const garmentList = data.garments ?? NO_GARMENTS;
  const skinColour = skinHex(data.skin);
  const colours = data.colours ?? null;
  const wind = useFigureStore((s) => s.wind);
  const preferredQuality = useWorkspaceStore((s) => s.hairQuality);
  const hairQuality = reduced && preferredQuality !== 'solid' ? 'low' : preferredQuality;
  // Reads the figure's current data outside render (callbacks, effects): fresh from the stores.
  const activeRef = useRef(active);
  activeRef.current = active;
  const dataRef = useRef(data);
  dataRef.current = data;
  const read = useMemo(
    () => (): FigureData => (activeRef.current ? pickFigureData(useFigureStore.getState()) : (useCompositionStore.getState().parked[figureId] ?? dataRef.current)),
    [figureId],
  );
  const reportModelReady = useFigureStore((s) => s.reportModelReady);
  const select = useWorkspaceStore((s) => s.pick);
  const groupRef = useRef<Group>(null);

  const mapping = RIG_MAPPINGS[model.rigMappingId];
  if (!mapping) throw new Error(`No rig mapping "${model.rigMappingId}" for model ${model.id}`);

  const { root, meshes, originals } = useMemo(() => {
    const root = cloneSkinned(gltf.scene) as Object3D;
    const meshes: Mesh[] = [];
    const originals = new Map<Mesh, Material>();
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      // Posed limbs can leave the rest-pose bounds; skip culling rather than
      // recomputing bounds on every pose change (only ~3 meshes per figure).
      mesh.frustumCulled = false;
      mesh.castShadow = !reduced;
      mesh.receiveShadow = true;
      meshes.push(mesh);
      originals.set(mesh, mesh.material as Material);
    });
    return { root, meshes, originals };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shadows are updated below
  }, [gltf.scene]);
  useEffect(() => {
    for (const mesh of meshes) mesh.castShadow = !reduced;
    invalidate();
  }, [meshes, reduced, invalidate]);

  const binding = useMemo(() => bindRig(root, mapping), [root, mapping]);
  const skinnedMeshes = useMemo(() => meshes.filter((m): m is SkinnedMesh => (m as SkinnedMesh).isSkinnedMesh), [meshes]);
  const bodyMesh = useMemo(() => findBodyMesh(skinnedMeshes, binding), [skinnedMeshes, binding]);
  // The shape engine: records the loaded skeleton and adds the generated mass morphs (before the arm templates copy them).
  // The feminine body starts soft (Phase 13.7): her sculpt's muscle lines smoothed at Definition 0.
  const shapeRig = useMemo(() => prepareShapeRig(root, binding, skinnedMeshes, bodyMesh, bodySoftness(model.id)), [root, binding, skinnedMeshes, bodyMesh, model.id]);
  // Face expressions (Phase 9): morphs on the body and brows, measured at rest; then where the face and
  // body colours go (Phase 9.5). Both before the arm templates copy the body's vertices.
  const faceMeshes = useMemo(() => {
    void shapeRig; // measured at the rest pose the shape rig has just set
    const byRole = (role: string) => skinnedMeshes.find((m) => model.materialRoles[originals.get(m)?.name ?? ''] === role) ?? null;
    const brows = byRole('brows');
    if (!bodyMesh) return [];
    const toFigure = new Matrix4();
    if (root.parent) toFigure.copy(root.parent.matrixWorld).invert();
    const face = addFaceMorphs(bodyMesh, brows, byRole('eyes'), binding, toFigure);
    addRegionWeights(bodyMesh, binding, face, toFigure);
    addHideWeights(bodyMesh, binding);
    return face ? [bodyMesh, ...(brows ? [brows] : [])] : [];
  }, [shapeRig, skinnedMeshes, bodyMesh, binding, root, originals, model.materialRoles]);
  useLayoutEffect(() => {
    for (const m of faceMeshes) setFaceMorphs(m, data.face?.expression ?? null, data.face?.amount ?? 0);
    invalidate();
  }, [faceMeshes, data.face, invalidate]);
  // Additional arms and heads, and attachments: built against this figure's rest rig. A head carries
  // the eyes and brows with it.
  const parts = useMemo(() => {
    void shapeRig;
    void faceMeshes;
    const headPieces = skinnedMeshes.filter((m) => m !== bodyMesh && ['eyes', 'brows'].includes(model.materialRoles[originals.get(m)?.name ?? ''] ?? ''));
    return new FigureParts(binding, bodyMesh, model.id, headPieces);
  }, [binding, bodyMesh, model.id, shapeRig, faceMeshes, skinnedMeshes, originals, model.materialRoles]);
  useEffect(() => () => parts.dispose(), [parts]);
  const [partsVersion, bumpParts] = useReducer((n: number) => n + 1, 0);
  // Garments (Roadmap 2, Phase 10): fitted parts on the body's skeleton, hanging parts draped.
  // Built in a worker: when they arrive the figure re-drapes (hair and malas lie on them) and redraws.
  const [garmentsVersion, bumpGarments] = useReducer((n: number) => n + 1, 0);
  const garmentsBuilt = useRef(() => {});
  garmentsBuilt.current = () => {
    bumpGarments();
    invalidate();
  };
  const garments = useMemo(
    () => (bodyMesh ? new FigureGarments(bodyMesh, binding, (jointId) => parts.resolve({ jointId }), root, model.id, () => garmentsBuilt.current()) : null),
    [bodyMesh, binding, parts, root, model.id],
  );
  useEffect(() => () => garments?.dispose(), [garments]);
  useLayoutEffect(() => {
    if (garments?.sync(garmentList)) bumpGarments();
    invalidate();
  }, [garments, garmentList, invalidate]);

  // This figure's own skin materials (each figure can have its own colour).
  const skinMaterials = useMemo(() => new SkinMaterials(), []);
  useEffect(() => () => skinMaterials.dispose(), [skinMaterials]);

  // Items built off the main thread (Phase 13.7: the ape head, the mask) arrive later: the figure is drawn again then.
  const [builtVersion, setBuiltVersion] = useState(0);
  const itemsBodyKey = bodyKeyOf(model.id, shape);
  const itemsBodyKeyNow = useRef(itemsBodyKey);
  itemsBodyKeyNow.current = itemsBodyKey;
  useEffect(() => onAssetBuilt((key) => key === itemsBodyKeyNow.current && setBuiltVersion((v) => v + 1)), []);
  // Worn, and built (or one built before still drawn while it is built again).
  const wearing = (assetId: string) => {
    void builtVersion;
    return attachments.some((a) => a.visible && a.assetId === assetId && !a.target.limbId) && (assetBuilt(ASSET_MAP.get(assetId)?.source, itemsBodyKey) || parts.wears(assetId));
  };
  // A vanara's head worn in place of the body's (Phase 13.5): the body's head and brows hidden (shown until it arrives).
  const headForm = wearing('vanara-head');
  // A monkey mask covers the brows: hidden too, so they don't show in its eye holes.
  const masked = wearing('mask-vanara');
  // A vanara's fur over the body (Phase 13.7): the skin under it in the fur's colour.
  const bodyFur = attachments.find((a) => a.visible && a.assetId === 'vanara-fur' && !a.target.limbId);
  const bodyFurColour = bodyFur ? (bodyFur.hair?.colour ?? FUR_COLOUR) : null;
  // How soft the body is (Phase 13.7): its skin's drawn muscle lines fade with the soft morph.
  const softness = softInfluence(shapeValue(shape?.values, 'definition'), bodySoftness(model.id));
  useLayoutEffect(() => {
    skinMaterials.setColour(skinColour);
    skinMaterials.setBodyColours(colours);
    skinMaterials.setHideHead(headForm);
    skinMaterials.setBodyFur(bodyFurColour);
    skinMaterials.setSoftness(softness);
    for (const mesh of meshes) {
      const original = originals.get(mesh);
      if (!original) continue;
      const role = model.materialRoles[original.name];
      if (role === 'brows') mesh.visible = !headForm && !masked;
      const own = role === 'skin' ? skinMaterials.materialFor(materialMode, original, mesh.geometry.getAttribute('uv')) : role === 'eyes' ? skinMaterials.eyesFor(original) : null;
      mesh.material = own ?? (materialMode === 'clay' && role ? clayFor(role, original) : texturedMaterial(role, original));
    }
    invalidate();
  }, [meshes, originals, materialMode, model.materialRoles, skinMaterials, skinColour, colours, headForm, masked, bodyFurColour, softness, invalidate]);

  // Apply the body shape during render, so the probe below measures the reshaped body (at rest).
  const shapeStamp = shapeKey(shape?.values);
  const appliedShape = useMemo(() => {
    applyBodyShape(shapeRig, shape?.values ?? {});
    return shapeStamp;
  }, [shapeRig, shapeStamp]);
  const bodyKey = bodyKeyOf(model.id, shape);
  // Fitted garments follow the body's sculpt and face morphs.
  useLayoutEffect(() => {
    garments?.syncMorphs();
    invalidate();
  }, [garments, garmentsVersion, appliedShape, data.face, invalidate]);

  useLayoutEffect(() => {
    void appliedShape;
    applyPose(binding, pose, hips);
    // Picking raycasts use the skinned bounds; let them recompute lazily (on tap only).
    // (three's runtime recomputes when these are null; its typings omit null.)
    for (const mesh of meshes) {
      const m = mesh as unknown as { boundingSphere: unknown; boundingBox: unknown };
      m.boundingSphere = null;
      m.boundingBox = null;
    }
    parts.markBoundsDirty();
    invalidate();
  }, [binding, pose, hips, meshes, parts, invalidate, appliedShape]);

  // Runs after the material effect above, so extra arms get the body's current material.
  useLayoutEffect(() => {
    // The body's own material, even while a finish shows in its place (the finish covers the arms by itself).
    const material = (bodyMesh ? (naturalMaterial(bodyMesh) as Material) : undefined) ?? clayMaterial('skin');
    if (parts.syncLimbs(limbs, material)) bumpParts();
    // Extra arms and heads follow the sculpt (each keeps its own size).
    const values = read().shape?.values ?? {};
    const sizes = { armLength: shapeValue(values, 'armLength'), handSize: shapeValue(values, 'handSize'), headSize: shapeValue(values, 'headSize'), neckLength: shapeValue(values, 'neckLength') };
    for (const rig of parts.rigs.values()) rig.setShape(sizes, { ...shapeRig.influences, lenShoulder: 0, lenNeck: 0, lenLeg: 0, hipSpread: 0 });
    invalidate();
  }, [parts, limbs, bodyMesh, materialMode, skinColour, colours, invalidate, shapeRig, appliedShape, read]);
  // Every extra head takes the figure's expression.
  useLayoutEffect(() => {
    parts.setFace(data.face?.expression ?? null, data.face?.amount ?? 0);
    invalidate();
  }, [parts, partsVersion, limbs, data.face, invalidate]);

  // Items are built for this body key; a held item keeps its real size in a resized hand.
  useLayoutEffect(() => {
    parts.itemSize = (target) => {
      if (!/^hand\.(L|R)$/.test(target.jointId)) return 1;
      if (!target.limbId) return cumulativeSize(shapeRig, target.jointId);
      const limb = read().limbs.find((l) => l.id === target.limbId);
      return (limb ? cumulativeSize(shapeRig, limb.attach.parentJoint) : 1) * shapeValue(read().shape?.values, 'handSize');
    };
    if (parts.setBodyKey(bodyKey)) setFitsVersion((v) => v + 1);
  }, [parts, bodyKey, shapeRig, appliedShape, read]);

  // Fits measured in the browser for this body (a reshaped body): its items are built again on them.
  const [fitsVersion, setFitsVersion] = useState(0);
  const bodyKeyRef = useRef(bodyKey);
  bodyKeyRef.current = bodyKey;
  useEffect(
    () =>
      onMeasuredFits((key) => {
        if (key !== bodyKeyRef.current) return;
        // Each item kept until it is built again on them.
        parts.rebuildItems(true);
        setFitsVersion((v) => v + 1);
      }),
    [parts],
  );

  useLayoutEffect(() => {
    parts.setHairQuality(hairQuality);
    parts.syncAttachments(attachments, limbs);
    // A vanara's head bends with the body's neck where it meets it, and takes this figure's skin (its colour,
    // and its face, lip and lid colours).
    const original = bodyMesh ? originals.get(bodyMesh) : undefined;
    const head = binding.bones.get('head');
    const headRest = binding.rest.get('head');
    if (bodyMesh && original && head && headRest)
      for (const item of parts.items.values()) {
        if (item.assetId !== 'vanara-head') continue;
        skinHeadForm(item.object, bodyMesh, head, headRest);
        furOnSkin(item.object);
        const skin = skinMaterials.headFor(materialMode, original, bodyMesh.geometry.getAttribute('uv') as BufferAttribute | undefined);
        // The skin under the fur in the fur's colour (Phase 13.7).
        skinMaterials.setHeadFur(attachments.find((a) => a.assetId === 'vanara-head' && !a.target.limbId)?.hair?.colour ?? FUR_COLOUR, bodyFurColour !== null);
        for (const m of headFormMeshes(item.object)) m.material = skin;
      }
    // A vanara's fur over the body (Phase 13.7): grown on this body as shaped, at this detail, skinned to its skeleton.
    if (bodyMesh)
      for (const [id, item] of parts.items) {
        if (item.assetId !== 'vanara-fur') continue;
        const worn = attachments.find((a) => a.id === id);
        growBodyFur(item.object, bodyMesh, binding, hairQuality, worn?.hair?.colour ?? FUR_COLOUR, bodyKeyRef.current);
      }
    invalidate();
  }, [parts, partsVersion, fitsVersion, builtVersion, attachments, limbs, hairQuality, invalidate, bodyMesh, originals, skinMaterials, materialMode, skinColour, colours, binding, bodyFurColour]);

  // Measurements on the real mesh (contacts, collision). Built at rest; the pose effect re-poses afterwards.
  const probe = useMemo(() => {
    void appliedShape;
    return createBodyProbe(root, binding, skinnedMeshes);
  }, [root, binding, skinnedMeshes, appliedShape]);
  // Collision capsules, fitted while the probe still has the skeleton at rest.
  const collision = useMemo(() => fitCollisionModel(probe), [probe]);

  // Geometry queries for pose actions (e.g. "drop to floor", grounded presets).
  const tools = useMemo(() => {
    const restoreLimbs = () => {
      for (const l of read().limbs) parts.rigs.get(l.id)?.applyPose(l.pose);
    };
    const restore = () => {
      const current = read();
      applyPose(binding, current.pose, current.hips);
      root.updateMatrixWorld(true);
      invalidate();
    };
    const limbRigs = () =>
      read()
        .limbs.filter((l) => l.visible && parts.rigs.has(l.id))
        .map((l) => ({ id: l.id, side: l.side, kind: l.template }));
    const capsules = () => {
      root.updateMatrixWorld(true);
      return placeCapsules(
        collision,
        (group, id) => {
          if (group === 'body') return binding.bones.has(id) ? probe.boneMatrix(id) : null;
          const bone = parts.rigs.get(group)?.byId.get(id);
          return bone ? probe.figureMatrixOf(bone) : null;
        },
        limbRigs(),
      );
    };
    const measureFits = () => {
      // Read on the main thread (the live mesh, at rest), then fit off it.
      let input: ReturnType<typeof extractFitInput> | null = null;
      try {
        input = extractFitInput(probe, holdingHand('L', model.id));
      } finally {
        restoreLimbs();
        restore();
      }
      return fitInWorker(input);
    };
    return { restore, restoreLimbs, capsules, measureFits };
  }, [binding, root, parts, probe, collision, model.id, invalidate, read]);

  // Every figure's probe, for contacts between figures (Phase 6.5).
  useEffect(
    () =>
      registerFigureProbe(figureId, {
        bodyKey,
        withProbe: (fn) => {
          try {
            return fn(probe);
          } finally {
            tools.restoreLimbs();
            tools.restore();
          }
        },
      }),
    [figureId, bodyKey, probe, tools],
  );

  useEffect(() => {
    if (!active) return;
    const skinned = skinnedMeshes;
    const { restore, restoreLimbs, capsules, measureFits } = tools;
    return registerFigureRuntime({
      bodyModelId: model.id,
      bodyKey,
      measureFits,
      limitJoint: (jointId, from, to, limbId) => {
        const s = read();
        try {
          return limitRotation(from, to, (r) => {
            if (limbId) {
              const limb = s.limbs.find((l) => l.id === limbId);
              parts.rigs.get(limbId)?.applyPose({ ...(limb?.pose ?? {}), [jointId]: r });
              applyPose(binding, s.pose, s.hips);
            } else {
              applyPose(binding, { ...s.pose, [jointId]: r }, s.hips);
            }
            return overlaps(capsules());
          });
        } finally {
          restoreLimbs();
          restore();
        }
      },
      keepOutside: (point, margin) => {
        const toWorld = probe.figureToWorld();
        const local = point.clone().applyMatrix4(toWorld.clone().invert());
        let moved = false;
        for (let pass = 0; pass < 3; pass++) {
          for (const c of capsules()) {
            const near = segmentClosest(c.a, c.b, local, local);
            const r = c.r + (c.rb - c.r) * near.s + margin;
            if (near.d >= r) continue;
            const onAxis = c.a.clone().lerp(c.b, near.s);
            const out = local.clone().sub(onAxis);
            if (out.lengthSq() < 1e-10) out.set(0, 0, 1);
            local.copy(onAxis.add(out.normalize().multiplyScalar(r)));
            moved = true;
          }
        }
        return moved ? local.applyMatrix4(toWorld) : null;
      },
      withProbe: (fn) => {
        try {
          return fn(probe);
        } finally {
          restore();
        }
      },
      groundedHipsY: (candidate, candidateHips) => {
        applyPose(binding, candidate, [candidateHips[0], 0, candidateHips[2]]);
        const lowest = lowestSkinnedPoint(root, skinned);
        // Put the rendered skeleton back to the stored pose.
        const current = read();
        applyPose(binding, current.pose, current.hips);
        root.updateMatrixWorld(true);
        return -lowest;
      },
      attachmentWorld: (id) => {
        const item = parts.items.get(id);
        if (!item?.anchor.parent) return null;
        item.object.updateWorldMatrix(true, false);
        const p = new Vector3();
        const q = new Quaternion();
        const sc = new Vector3();
        item.object.matrixWorld.decompose(p, q, sc);
        const e = new Euler().setFromQuaternion(q, 'XYZ');
        const r4 = (n: number) => Math.round(n * 1e4) / 1e4 + 0;
        const r1 = (n: number) => Math.round(n * 10) / 10 + 0;
        return {
          position: [r4(p.x), r4(p.y), r4(p.z)],
          rotation: [r1(MathUtils.radToDeg(e.x)), r1(MathUtils.radToDeg(e.y)), r1(MathUtils.radToDeg(e.z))],
          scale: r4(sc.x),
        };
      },
      nearestJoint: (clientX, clientY, maxPx) => {
        const { camera, gl } = getThree();
        const rect = gl.domElement.getBoundingClientRect();
        const bones: PickBone[] = [];
        const add = (map: ReadonlyMap<string, Bone>, jointOf: ReadonlyMap<Bone, string>, limbId?: string) => {
          for (const [jointId, bone] of map) {
            if (!isSelectableJoint(jointId)) continue;
            const ends = bone.children.filter((c): c is Bone => (c as Bone).isBone === true && jointOf.has(c as Bone));
            bones.push({ jointId, limbId, bone, ends });
          }
        };
        root.updateMatrixWorld(true);
        add(binding.bones, binding.jointOfBone);
        for (const [limbId, rig] of parts.rigs) add(rig.byId, rig.jointOfBone, limbId);
        const near = nearestBone(bones, clientX - rect.left, clientY - rect.top, camera, rect.width, rect.height, maxPx);
        if (!near) return null;
        const p = near.bone.getWorldPosition(new Vector3());
        return { jointId: near.jointId, ...(near.limbId ? { limbId: near.limbId } : {}), world: [p.x, p.y, p.z] };
      },
      jointWorld: (jointId, limbId) => {
        const bone = limbId ? parts.rigs.get(limbId)?.byId.get(jointId) : binding.bones.get(jointId);
        if (!bone) return null;
        const p = bone.getWorldPosition(new Vector3());
        return [p.x, p.y, p.z];
      },
    });
  }, [active, tools, binding, skinnedMeshes, root, parts, probe, model.id, bodyKey, read]);

  // Hair and flowing items drape on the posed body (Phase 5.8), in the drape worker.
  const drapeRef = useRef<DrapeScheduler | null>(null);
  useEffect(() => {
    if (!drapeAvailable()) return;
    const restore = () => {
      const s = read();
      for (const l of s.limbs) parts.rigs.get(l.id)?.applyPose(l.pose);
      applyPose(binding, s.pose, s.hips);
      root.updateMatrixWorld(true);
    };
    const scheduler = new DrapeScheduler(
      () => {
        const items = parts.softItems();
        const sheets = garments?.sheets() ?? [];
        const fitted = garments?.yields() ?? [];
        if (!items.length && !sheets.length && !fitted.length) return null;
        // The worker keeps each fitted garment's shape; sent before the request that needs it.
        for (const f of fitted) sendGarmentShape(f.shape);
        root.updateMatrixWorld(true);
        const figInv = root.parent ? root.parent.matrixWorld.clone().invert() : new Matrix4();
        const s = { ...read(), wind: useFigureStore.getState().wind };
        const limbRigs = s.limbs.filter((l) => l.visible && parts.rigs.has(l.id)).map((l) => ({ id: l.id, side: l.side, kind: l.template }));
        const capsules = placeCapsules(
          collision,
          (group, id) => {
            if (group === 'body') return binding.bones.has(id) ? probe.boneMatrix(id) : null;
            const bone = parts.rigs.get(group)?.byId.get(id);
            return bone ? probe.figureMatrixOf(bone) : null;
          },
          limbRigs,
        );
        const frames: Record<string, number[]> = {};
        for (const id of PIN_JOINTS) {
          const rest = binding.restInRoot.get(id);
          if (rest) frames[id] = anchorMatrix(probe.boneMatrix(id), rest).elements.slice();
        }
        const down = new Vector3(0, -1, 0).transformDirection(figInv);
        const a = MathUtils.degToRad(s.wind.direction);
        const blow = new Vector3(Math.sin(a), 0, Math.cos(a)).transformDirection(figInv).multiplyScalar(s.wind.strength * 0.9);
        // In the air (a leap, a flying kick), hair and malas float up (Phase 6.5): an
        // upward pull growing with the height above the floor, 60% of gravity at 30 cm.
        const floorY = new Vector3(0, probe.lowestApprox(), 0).applyMatrix4(root.parent ? root.parent.matrixWorld : new Matrix4()).y;
        const air = MathUtils.clamp((floorY - 0.03) / 0.27, 0, 1) * 0.6;
        if (air > 0) blow.addScaledVector(down, -air);
        const instances = new Map<string, SoftInstance | object | string>();
        const reqItems = items.map(({ id, object, soft }) => {
          instances.set(id, soft);
          return { id, toFigure: new Matrix4().multiplyMatrices(figInv, object.matrixWorld).elements.slice(), plan: soft.plan };
        });
        const cloths = sheets.map((sheet) => {
          instances.set(sheet.id, sheet.stamp);
          return { id: sheet.id, toFigure: new Matrix4().multiplyMatrices(figInv, sheet.mesh.matrixWorld).elements.slice(), bone: sheet.bone, spec: sheet.spec, pinned: garments!.pinsNow(sheet) };
        });
        const floor = new Vector3(0, 0, 0).applyMatrix4(figInv);
        // Colliders are read per body and what it wears (garments keep things out past the cloth).
        const worn = garments?.signature() ?? '';
        const colliderKey = worn ? `${bodyKey}#${worn}` : bodyKey;
        return {
          request: {
            bodyKey: colliderKey,
            skin: skinMatrices(probe),
            capsules: capsuleData(capsules),
            frames,
            gravity: [down.x, down.y, down.z],
            wind: [blow.x, blow.y, blow.z],
            items: reqItems,
            cloths,
            floor: [floor.x, floor.y, floor.z] as [number, number, number],
            fitted: fitted.map((f) => {
              instances.set(f.request.id, f.request.key);
              return f.request;
            }),
          },
          instances,
          colliders: () => {
            try {
              return extractColliders(probe, colliderKey, garments?.cover());
            } finally {
              restore();
            }
          },
        };
      },
      (results, instances) => {
        for (const r of results) {
          if ('push' in r) {
            const key = instances.get(r.id);
            if (typeof key === 'string') garments?.applyPush(r.id, key, r.push ?? null);
            continue;
          }
          if (r.cloth) {
            const stamp = instances.get(r.id);
            if (stamp && typeof stamp === 'object') garments?.apply(r.id, stamp, r.cloth);
            continue;
          }
          const item = parts.items.get(r.id);
          if (!item?.soft || item.soft !== instances.get(r.id)) continue;

          item.soft.render.update(r.chains, r.strands);
        }
        invalidate();
      },
    );
    drapeRef.current = scheduler;
    return () => {
      scheduler.dispose();
      if (drapeRef.current === scheduler) drapeRef.current = null;
    };
  }, [parts, garments, root, binding, probe, collision, bodyKey, invalidate, read]);
  useEffect(() => {
    drapeRef.current?.request();
  }, [pose, hips, limbs, attachments, appliedShape, wind, hairQuality, transform, partsVersion, fitsVersion, bodyKey, probe, garmentsVersion]);

  // A reshaped body without fits gets them measured in the browser (debounced: a slider drag fits once, at the end).
  useEffect(() => {
    if (hasStoredFits(bodyKey) || measuredFits(bodyKey)) return;
    const timer = setTimeout(() => {
      if (hasStoredFits(bodyKey) || measuredFits(bodyKey)) return;
      tools
        .measureFits()
        .then((fits) => setMeasuredFits(bodyKey, { skull: fits.skull, garlands: fits.garlands, hairFall: fits.hairFall, hand: fits.hand, rings: fits.rings, ears: fits.ears, face: fits.face, torso: fits.torso }))
        .catch(() => {
          /* fits stay those of the base body; items still show */
        });
    }, 400);
    return () => clearTimeout(timer);
  }, [bodyKey, probe, tools]);

  useEffect(() => {
    if (active) reportModelReady(binding.report);
  }, [active, binding, reportModelReady]);

  const skeletonHelper = useMemo(() => {
    const helper = new SkeletonHelper(root);
    helper.name = 'akriti-skeleton-helper';
    return helper;
  }, [root]);
  useEffect(() => () => skeletonHelper.dispose(), [skeletonHelper]);

  /** A tapped body part (or item) becomes the centre of the view. */
  const focusOn = (obj: Object3D | undefined) => {
    if (!obj) return;
    const p = obj.getWorldPosition(new Vector3());
    useWorkspaceStore.getState().requestFocus([p.x, p.y, p.z]);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    // Raycasts ignore visibility: take the nearest hit on something actually shown.
    const hit = e.intersections.find((i) => isShown(i.object));
    if (!hit) return;
    // Only the nearest figure answers a tap (the event reaches every figure under the pointer).
    if (!isInside(hit.object, groupRef.current)) return;
    e.stopPropagation();
    const w = useWorkspaceStore.getState();
    // Measuring: the tap places a point on the body instead of selecting.
    if (w.guides.measure) {
      w.addMeasurePoint([round4(hit.point.x), round4(hit.point.y), round4(hit.point.z)]);
      return;
    }
    if (!activeRef.current) {
      // Shift-click with figures selected: add this one to the selection.
      if (e.nativeEvent.shiftKey && w.selection?.kind === 'figure') {
        toggleInGroup(figureId);
        return;
      }
      // Any other tap on another figure: it becomes the figure being edited.
      activateFigure(figureId);
    }
    for (let o: Object3D | null = hit.object; o; o = o.parent) {
      const attachmentId = o.userData.attachmentId as string | undefined;
      if (attachmentId) {
        select({ kind: 'attachment', id: attachmentId });
        focusOn(parts.items.get(attachmentId)?.object);
        return;
      }
    }
    const limbId = hit.object.userData.limbId as string | undefined;
    const mesh = hit.object as SkinnedMesh;
    if (limbId) {
      const rig = parts.rigs.get(limbId);
      if (!rig) return;
      const id = mesh.isSkinnedMesh && hit.face
        ? pickJointFromFace(mesh.geometry, mesh.skeleton, hit.face, rig.jointOfBone, isSelectableJoint)
        : (hit.object.userData.jointId as string | undefined);
      if (id) {
        select({ kind: 'joint', jointId: id, limbId });
        focusOn(parts.resolve({ jointId: id, limbId })?.bone);
      }
      return;
    }
    if (!mesh.isSkinnedMesh || !hit.face) return;
    const id = pickJointFromFace(mesh.geometry, mesh.skeleton, hit.face, binding.jointOfBone, isSelectableJoint);
    if (id) {
      select({ kind: 'joint', jointId: id });
      focusOn(binding.bones.get(id));
    }
  };

  const [rx, ry, rz] = transform.rotation;
  const scale = transform.scale ?? 1;
  return (
    <>
      <group
        ref={groupRef}
        name={`figure:${figureId}`}
        userData={{ figureId, bodyModelId: model.id }}
        position={transform.position}
        rotation={[MathUtils.degToRad(rx), MathUtils.degToRad(ry), MathUtils.degToRad(rz)]}
        scale={scale}
        onClick={handleClick}
      >
        <primitive object={root} />
      </group>
      {!capturing && <SelectionRing figureId={figureId} active={active} position={transform.position} scale={scale} />}
      {!capturing && <FigureGuides figureId={figureId} root={root} meshes={skinnedMeshes} pose={pose} hips={hips} transform={transform} shapeStamp={appliedShape} />}
      {active && showSkeleton && !capturing && <primitive object={skeletonHelper} />}
      {active && !capturing && (
        <>
          <JointManipulator parts={parts} version={partsVersion} />
          <AngleGuide parts={parts} binding={binding} />
          <AttachmentManipulator parts={parts} />
          <FigureManipulator figure={groupRef} />
          <TestHooks parts={parts} bodyMesh={bodyMesh} />
        </>
      )}
    </>
  );
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

function isInside(o: Object3D | null, ancestor: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

function isShown(o: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
