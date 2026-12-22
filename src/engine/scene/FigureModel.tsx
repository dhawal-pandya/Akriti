import { useGLTF } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Euler, MathUtils, Matrix4, Quaternion, SkeletonHelper, Vector3, type Group, type Material, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bodyModelUrl, type BodyModelDef } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore, type MaterialMode } from '../../store/workspaceStore';
import { clayMaterial, SkinMaterials, texturedMaterial } from '../materials/figureMaterials';
import { skinHex } from '../../data/defaults/skinTones';
import { pickJointFromFace } from '../picking/jointPicking';
import { isSelectableJoint } from '../rigging/jointFrames';
import { lowestSkinnedPoint } from '../rigging/grounding';
import { applyPose, bindRig } from '../rigging/rigBinding';
import { createBodyProbe } from '../rigging/bodyProbe';
import { applyBodyShape, cumulativeSize, prepareShapeRig } from '../rigging/bodyShape';
import { bodyKeyOf, shapeKey, shapeValue } from '../../data/bodies/shapeParams';
import { measuredFits, setMeasuredFits } from '../../data/assets/measuredFits';
import { hasStoredFits } from '../../data/assets/storedFits';
import { extractFitInput } from '../fitting/fitInput';
import { fitInWorker } from '../fitting/fitClient';
import { onMeasuredFits } from '../../data/assets/measuredFits';
import { holdingHand } from '../../data/presets/handShapes';
import { fitCollisionModel, limitRotation, overlaps, placeCapsules, segmentClosest } from '../posing/bodyCollision';
import { getFigureRuntime, registerFigureRuntime } from './figureRuntime';
import { RIG_MAPPINGS } from '../rigging/rigMappings';
import { AttachmentManipulator, FigureManipulator, JointManipulator } from './Manipulators';
import { FigureParts, findBodyMesh } from './figureParts';
import { TestHooks } from './TestHooks';
import { extractColliders, skinMatrices } from '../drape/bodyColliders';
import { drapeAvailable } from '../drape/drapeClient';
import { anchorMatrix, capsuleData, PIN_JOINTS } from '../drape/drapeFrames';
import { DrapeScheduler } from '../drape/drapeScheduler';
import type { SoftInstance } from './figureParts';

interface FigureModelProps {
  model: BodyModelDef;
  materialMode: MaterialMode;
  showSkeleton: boolean;
}

/**
 * Renders one figure instance from store state. Reads pose and transform;
 * user edits flow back only through store actions. The loaded glTF is cloned
 * (SkeletonUtils) so several figures can share one cached download while
 * owning independent skeletons.
 */
export function FigureModel({ model, materialMode, showSkeleton }: FigureModelProps) {
  const gltf = useGLTF(bodyModelUrl(model));
  const invalidate = useThree((s) => s.invalidate);
  const pose = useFigureStore((s) => s.pose);
  const hips = useFigureStore((s) => s.hips);
  const transform = useFigureStore((s) => s.transform);
  const limbs = useFigureStore((s) => s.limbs);
  const attachments = useFigureStore((s) => s.attachments);
  const skinColour = useFigureStore((s) => skinHex(s.skin));
  const shape = useFigureStore((s) => s.shape);
  const wind = useFigureStore((s) => s.wind);
  const hairQuality = useWorkspaceStore((s) => s.hairQuality);
  const reportModelReady = useFigureStore((s) => s.reportModelReady);
  const select = useWorkspaceStore((s) => s.select);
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
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
      originals.set(mesh, mesh.material as Material);
    });
    return { root, meshes, originals };
  }, [gltf.scene]);

  const binding = useMemo(() => bindRig(root, mapping), [root, mapping]);
  const skinnedMeshes = useMemo(() => meshes.filter((m): m is SkinnedMesh => (m as SkinnedMesh).isSkinnedMesh), [meshes]);
  const bodyMesh = useMemo(() => findBodyMesh(skinnedMeshes, binding), [skinnedMeshes, binding]);
  // The shape engine: records the loaded skeleton and adds the generated mass morphs (before the arm templates copy them).
  const shapeRig = useMemo(() => prepareShapeRig(root, binding, skinnedMeshes, bodyMesh), [root, binding, skinnedMeshes, bodyMesh]);
  // Additional arms and attachments: built against this figure's rest rig.
  const parts = useMemo(() => {
    void shapeRig;
    return new FigureParts(binding, bodyMesh, model.id);
  }, [binding, bodyMesh, model.id, shapeRig]);
  useEffect(() => () => parts.dispose(), [parts]);
  const [partsVersion, bumpParts] = useReducer((n: number) => n + 1, 0);

  // This figure's own skin materials (each figure can have its own colour).
  const skinMaterials = useMemo(() => new SkinMaterials(), []);
  useEffect(() => () => skinMaterials.dispose(), [skinMaterials]);

  useLayoutEffect(() => {
    skinMaterials.setColour(skinColour);
    for (const mesh of meshes) {
      const original = originals.get(mesh);
      if (!original) continue;
      const role = model.materialRoles[original.name];
      const tinted = role === 'skin' ? skinMaterials.materialFor(materialMode, original, mesh.geometry.getAttribute('uv')) : null;
      mesh.material = tinted ?? (materialMode === 'clay' && role ? clayMaterial(role) : texturedMaterial(role, original));
    }
    invalidate();
  }, [meshes, originals, materialMode, model.materialRoles, skinMaterials, skinColour, invalidate]);

  // Apply the body shape during render, so the probe below measures the reshaped body (at rest).
  const shapeStamp = shapeKey(shape?.values);
  const appliedShape = useMemo(() => {
    applyBodyShape(shapeRig, shape?.values ?? {});
    return shapeStamp;
  }, [shapeRig, shapeStamp]);
  const bodyKey = bodyKeyOf(model.id, shape);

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
    const material = (bodyMesh?.material as Material | undefined) ?? clayMaterial('skin');
    if (parts.syncLimbs(limbs, material)) bumpParts();
    // Extra arms follow the arm sculpt (each keeps its own length scale).
    const values = useFigureStore.getState().shape?.values ?? {};
    for (const rig of parts.rigs.values()) rig.setShape(shapeValue(values, 'armLength'), shapeValue(values, 'handSize'), { ...shapeRig.influences, lenShoulder: 0, lenNeck: 0, lenLeg: 0, hipSpread: 0 });
    invalidate();
  }, [parts, limbs, bodyMesh, materialMode, skinColour, invalidate, shapeRig, appliedShape]);

  // Items are built for this body key; a held item keeps its real size in a resized hand.
  useLayoutEffect(() => {
    parts.itemSize = (target) => {
      if (!/^hand\.(L|R)$/.test(target.jointId)) return 1;
      if (!target.limbId) return cumulativeSize(shapeRig, target.jointId);
      const limb = useFigureStore.getState().limbs.find((l) => l.id === target.limbId);
      return (limb ? cumulativeSize(shapeRig, limb.attach.parentJoint) : 1) * shapeValue(useFigureStore.getState().shape?.values, 'handSize');
    };
    if (parts.setBodyKey(bodyKey)) setFitsVersion((v) => v + 1);
  }, [parts, bodyKey, shapeRig, appliedShape]);

  // Fits measured in the browser for this body (a reshaped body): its items are built again on them.
  const [fitsVersion, setFitsVersion] = useState(0);
  const bodyKeyRef = useRef(bodyKey);
  bodyKeyRef.current = bodyKey;
  useEffect(
    () =>
      onMeasuredFits((key) => {
        if (key !== bodyKeyRef.current) return;
        parts.rebuildItems();
        setFitsVersion((v) => v + 1);
      }),
    [parts],
  );

  useLayoutEffect(() => {
    parts.setHairQuality(hairQuality);
    parts.syncAttachments(attachments, limbs);
    invalidate();
  }, [parts, partsVersion, fitsVersion, attachments, limbs, hairQuality, invalidate]);

  // Measurements on the real mesh (contacts, collision). Built at rest; the pose effect re-poses afterwards.
  const probe = useMemo(() => {
    void appliedShape;
    return createBodyProbe(root, binding, skinnedMeshes);
  }, [root, binding, skinnedMeshes, appliedShape]);
  // Collision capsules, fitted while the probe still has the skeleton at rest.
  const collision = useMemo(() => fitCollisionModel(probe), [probe]);

  // Geometry queries for pose actions (e.g. "drop to floor", grounded presets).
  useEffect(() => {
    const skinned = skinnedMeshes;
    const restore = () => {
      const current = useFigureStore.getState();
      applyPose(binding, current.pose, current.hips);
      root.updateMatrixWorld(true);
      invalidate();
    };
    const limbRigs = () =>
      useFigureStore
        .getState()
        .limbs.filter((l) => l.visible && parts.rigs.has(l.id))
        .map((l) => ({ id: l.id, side: l.side }));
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
    const restoreLimbs = () => {
      for (const l of useFigureStore.getState().limbs) parts.rigs.get(l.id)?.applyPose(l.pose);
    };
    return registerFigureRuntime({
      bodyModelId: model.id,
      bodyKey,
      measureFits: () => {
        // Read on the main thread (the live mesh, at rest), then fit off it.
        let input: ReturnType<typeof extractFitInput> | null = null;
        try {
          input = extractFitInput(probe, holdingHand('L', model.id));
        } finally {
          restoreLimbs();
          restore();
        }
        return fitInWorker(input);
      },
      limitJoint: (jointId, from, to, limbId) => {
        const s = useFigureStore.getState();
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
        const current = useFigureStore.getState();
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
    });
  }, [binding, skinnedMeshes, root, parts, probe, collision, model.id, bodyKey, invalidate]);

  // Hair and flowing items drape on the posed body (Phase 5.8), in the drape worker.
  const drapeRef = useRef<DrapeScheduler | null>(null);
  useEffect(() => {
    if (!drapeAvailable()) return;
    const restore = () => {
      const s = useFigureStore.getState();
      for (const l of s.limbs) parts.rigs.get(l.id)?.applyPose(l.pose);
      applyPose(binding, s.pose, s.hips);
      root.updateMatrixWorld(true);
    };
    const scheduler = new DrapeScheduler(
      () => {
        const items = parts.softItems();
        if (!items.length) return null;
        root.updateMatrixWorld(true);
        const figInv = root.parent ? root.parent.matrixWorld.clone().invert() : new Matrix4();
        const s = useFigureStore.getState();
        const limbRigs = s.limbs.filter((l) => l.visible && parts.rigs.has(l.id)).map((l) => ({ id: l.id, side: l.side }));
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
        const instances = new Map<string, SoftInstance>();
        const reqItems = items.map(({ id, object, soft }) => {
          instances.set(id, soft);
          return { id, toFigure: new Matrix4().multiplyMatrices(figInv, object.matrixWorld).elements.slice(), plan: soft.plan };
        });
        return {
          request: {
            bodyKey,
            skin: skinMatrices(probe),
            capsules: capsuleData(capsules),
            frames,
            gravity: [down.x, down.y, down.z],
            wind: [blow.x, blow.y, blow.z],
            items: reqItems,
          },
          instances,
          colliders: () => {
            try {
              return extractColliders(probe, bodyKey);
            } finally {
              restore();
            }
          },
        };
      },
      (results, instances) => {
        for (const r of results) {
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
  }, [parts, root, binding, probe, collision, bodyKey, invalidate]);
  useEffect(() => {
    drapeRef.current?.request();
  }, [pose, hips, limbs, attachments, appliedShape, wind, hairQuality, transform, partsVersion, fitsVersion, bodyKey, probe]);

  // A reshaped body without fits gets them measured in the browser (debounced: a slider drag fits once, at the end).
  useEffect(() => {
    if (hasStoredFits(bodyKey) || measuredFits(bodyKey)) return;
    const timer = setTimeout(() => {
      const runtime = getFigureRuntime();
      if (!runtime?.measureFits || runtime.bodyKey !== bodyKey) return;
      runtime
        .measureFits()
        .then((fits) => setMeasuredFits(bodyKey, { skull: fits.skull, garlands: fits.garlands, hairFall: fits.hairFall, hand: fits.hand }))
        .catch(() => {
          /* fits stay those of the base body; items still show */
        });
    }, 400);
    return () => clearTimeout(timer);
  }, [bodyKey, probe]);

  useEffect(() => {
    reportModelReady(binding.report);
  }, [binding, reportModelReady]);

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
    e.stopPropagation();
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
  return (
    <>
      <group
        ref={groupRef}
        name={`figure:${model.id}`}
        position={transform.position}
        rotation={[MathUtils.degToRad(rx), MathUtils.degToRad(ry), MathUtils.degToRad(rz)]}
        onClick={handleClick}
      >
        <primitive object={root} />
      </group>
      {showSkeleton && <primitive object={skeletonHelper} />}
      <JointManipulator parts={parts} version={partsVersion} />
      <AttachmentManipulator parts={parts} />
      <FigureManipulator figure={groupRef} />
      <TestHooks parts={parts} bodyMesh={bodyMesh} />
    </>
  );
}

function isShown(o: Object3D | null): boolean {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}
