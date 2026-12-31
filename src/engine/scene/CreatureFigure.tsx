import { useThree, type ThreeEvent } from '@react-three/fiber';
import { use, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { MathUtils, Quaternion, SkeletonHelper, Vector3, type Bone, type Group, type Object3D, type SkinnedMesh } from 'three';
import { activateFigure, toggleInGroup } from '../../features/figures/compositionActions';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { JointRef } from '../../types/figure';
import type { CreatureBody } from '../creatures/creatureJoints';
import { createCreature, CREATURE_COATS } from '../creatures/creatureModel';
import type { CreatureData } from '../creatures/creatureBuild';
import { pickJointFromFace } from '../picking/jointPicking';
import { nearestBone, type PickBone } from '../picking/nearPick';
import { lowestSkinnedPoint } from '../rigging/grounding';
import { isSelectableJoint } from '../rigging/jointFrames';
import type { JointHandle } from '../rigging/limbRig';
import { isInside, isShown, readFigureData, useFigureData } from './figureData';
import { registerFigureRuntime } from './figureRuntime';
import { SelectionRing } from './Guides';
import { FigureManipulator, JointManipulator } from './Manipulators';

/**
 * A figure whose body is a creature's (Roadmap 2, Phase 14): a horse, a lion,
 * a bull or an elephant. Its
 * body is built once per species in a worker and shared by every figure of
 * that species; each figure has its own skeleton, coat and pose.
 *
 * Posed like the human figures: the pose is the figure's (`horse.*`, `lion.*`… joints),
 * a tap picks the joint under it, and the same gizmo and sliders turn it.
 * What a creature has no use for (items, garments, contacts, hair that
 * drapes) is never built for it.
 */

const builds = new Map<string, Promise<CreatureData>>();

/** A species' body, built once in a worker (a few seconds) and kept for every figure of it. */
function creatureData(species: string): Promise<CreatureData> {
  let build = builds.get(species);
  if (!build) {
    build = new Promise<CreatureData>((resolve, reject) => {
      const worker = new Worker(new URL('../creatures/creature.worker.ts', import.meta.url), { type: 'module', name: 'akriti-creature' });
      worker.onmessage = (e: MessageEvent<{ data?: CreatureData; error?: string }>) => {
        worker.terminate();
        if (e.data.data) resolve(e.data.data);
        else reject(new Error(e.data.error ?? 'The creature could not be built'));
      };
      worker.onerror = (e) => {
        worker.terminate();
        reject(new Error(e.message || 'The creature could not be built'));
      };
      worker.postMessage({ species });
    });
    // A failed build is tried again next time.
    build.catch(() => builds.delete(species));
    builds.set(species, build);
  }
  return build;
}

const REST = new Quaternion();

interface CreatureFigureProps {
  figureId: string;
  active: boolean;
  reduced: boolean;
  body: CreatureBody;
  showSkeleton: boolean;
}

export function CreatureFigure({ figureId, active, reduced, body, showSkeleton }: CreatureFigureProps) {
  const data = use(creatureData(body.id));
  const invalidate = useThree((s) => s.invalidate);
  const getThree = useThree((s) => s.get);
  const capturing = useWorkspaceStore((s) => s.capturing);
  const select = useWorkspaceStore((s) => s.pick);
  const reportModelReady = useFigureStore((s) => s.reportModelReady);
  const figure = useFigureData(figureId, active)!;
  const { pose, hips, transform, skin } = figure;
  const groupRef = useRef<Group>(null);
  const activeRef = useRef(active);
  activeRef.current = active;
  const figureRef = useRef(figure);
  figureRef.current = figure;
  const read = useMemo(() => () => readFigureData(figureId, activeRef.current, figureRef.current), [figureId]);

  const coats = CREATURE_COATS[body.id] ?? CREATURE_COATS.horse!;
  const coatId = skin?.mode === 'coat' && coats.coats[skin.coat] ? skin.coat : coats.default;
  const model = useMemo(() => createCreature(data, body.bones, coats.coats[coats.default]!), [data, body, coats]);
  useEffect(() => () => model.dispose(), [model]);
  useLayoutEffect(() => {
    model.setCoat(coats.coats[coatId]!);
    invalidate();
  }, [model, coats, coatId, invalidate]);
  useLayoutEffect(() => {
    for (const m of model.skinned) m.castShadow = !reduced;
    invalidate();
  }, [model, reduced, invalidate]);

  // Its joints, by id (`horse.cannon.L`), and the bones they turn.
  const joints = useMemo(() => {
    const jointOfBone = new Map<Bone, string>();
    const bones = new Map<string, Bone>();
    for (const [id, bone] of model.bones) {
      if (id === 'root') continue;
      jointOfBone.set(bone, `${body.id}.${id}`);
      bones.set(`${body.id}.${id}`, bone);
    }
    return { jointOfBone, bones };
  }, [model, body.id]);
  // The gizmo's view of a joint: a creature's bones rest unrotated, so its frame is its parent's.
  const resolver = useMemo(
    () => ({
      resolve: (ref: JointRef): JointHandle | null => {
        const bone = ref.limbId ? undefined : joints.bones.get(ref.jointId);
        return bone ? { bone, P: REST, anchor: REST } : null;
      },
    }),
    [joints],
  );

  useLayoutEffect(() => {
    model.setPose(pose, hips);
    // Taps raycast the skinned bounds: recomputed when next needed.
    for (const mesh of model.skinned) {
      const m = mesh as unknown as { boundingSphere: unknown; boundingBox: unknown };
      m.boundingSphere = null;
      m.boundingBox = null;
    }
    invalidate();
  }, [model, pose, hips, invalidate]);

  useEffect(() => {
    if (!active) return;
    return registerFigureRuntime({
      bodyModelId: body.id,
      bodyKey: body.id,
      groundedHipsY: (candidate, candidateHips) => {
        model.setPose(candidate, [candidateHips[0], 0, candidateHips[2]], false);
        const lowest = lowestSkinnedPoint(model.group, model.skinned);
        const s = read();
        model.setPose(s.pose, s.hips, false);
        return -lowest;
      },
      jointWorld: (jointId) => {
        const bone = joints.bones.get(jointId);
        if (!bone) return null;
        const p = bone.getWorldPosition(new Vector3());
        return [p.x, p.y, p.z];
      },
      nearestJoint: (clientX, clientY, maxPx) => {
        const { camera, gl } = getThree();
        const rect = gl.domElement.getBoundingClientRect();
        model.group.updateMatrixWorld(true);
        const candidates: PickBone[] = [];
        for (const [jointId, bone] of joints.bones) {
          if (!isSelectableJoint(jointId)) continue;
          const ends = bone.children.filter((c): c is Bone => (c as Bone).isBone === true && joints.jointOfBone.has(c as Bone));
          candidates.push({ jointId, bone, ends });
        }
        const near = nearestBone(candidates, clientX - rect.left, clientY - rect.top, camera, rect.width, rect.height, maxPx);
        if (!near) return null;
        const p = near.bone.getWorldPosition(new Vector3());
        return { jointId: near.jointId, world: [p.x, p.y, p.z] };
      },
    });
  }, [active, body.id, model, joints, getThree, read]);

  useEffect(() => {
    if (active)
      reportModelReady({ mappingId: `creature:${body.id}`, totalBones: model.bones.size, mapped: [], missingRequired: [], missingOptional: [], unmappedSourceBones: [], supported: true });
  }, [active, body.id, model, reportModelReady]);

  const skeletonHelper = useMemo(() => {
    const helper = new SkeletonHelper(model.group);
    helper.name = 'akriti-skeleton-helper';
    return helper;
  }, [model]);
  useEffect(() => () => skeletonHelper.dispose(), [skeletonHelper]);

  const focusOn = (obj: Object3D | undefined) => {
    if (!obj) return;
    const p = obj.getWorldPosition(new Vector3());
    useWorkspaceStore.getState().requestFocus([p.x, p.y, p.z]);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    const hit = e.intersections.find((i) => isShown(i.object));
    if (!hit || !isInside(hit.object, groupRef.current)) return;
    e.stopPropagation();
    const w = useWorkspaceStore.getState();
    if (w.guides.measure) {
      const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
      w.addMeasurePoint([r4(hit.point.x), r4(hit.point.y), r4(hit.point.z)]);
      return;
    }
    if (!activeRef.current) {
      if (e.nativeEvent.shiftKey && w.selection?.kind === 'figure') {
        toggleInGroup(figureId);
        return;
      }
      activateFigure(figureId);
    }
    const mesh = hit.object as SkinnedMesh;
    const boneId = hit.object.userData.boneId as string | undefined;
    const id = boneId ? `${body.id}.${boneId}` : mesh.isSkinnedMesh && hit.face ? pickJointFromFace(mesh.geometry, mesh.skeleton, hit.face, joints.jointOfBone, isSelectableJoint) : null;
    if (id) {
      select({ kind: 'joint', jointId: id });
      focusOn(joints.bones.get(id));
    }
  };

  const [rx, ry, rz] = transform.rotation;
  const scale = transform.scale ?? 1;
  return (
    <>
      <group
        ref={groupRef}
        name={`figure:${figureId}`}
        userData={{ figureId, bodyModelId: body.id }}
        position={transform.position}
        rotation={[MathUtils.degToRad(rx), MathUtils.degToRad(ry), MathUtils.degToRad(rz)]}
        scale={scale}
        onClick={handleClick}
      >
        <primitive object={model.group} />
      </group>
      {/* A ring round a creature's longer body. */}
      {!capturing && <SelectionRing figureId={figureId} active={active} position={transform.position} scale={scale * 2.8} />}
      {active && showSkeleton && !capturing && <primitive object={skeletonHelper} />}
      {active && !capturing && (
        <>
          <JointManipulator parts={resolver} version={0} />
          <FigureManipulator figure={groupRef} />
        </>
      )}
    </>
  );
}
