import { useGLTF } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { SkeletonHelper, type Material, type Mesh, type Object3D } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bodyModelUrl, type BodyModelDef } from '../../data/models/bodyModels';
import { useFigureStore } from '../../store/figureStore';
import type { MaterialMode } from '../../store/workspaceStore';
import { clayMaterial } from '../materials/figureMaterials';
import { applyPose, bindRig } from '../rigging/rigBinding';
import { RIG_MAPPINGS } from '../rigging/rigMappings';

interface FigureModelProps {
  model: BodyModelDef;
  materialMode: MaterialMode;
  showSkeleton: boolean;
}

/**
 * Renders one figure instance from store state. Reads pose data; never
 * writes it. The loaded glTF is cloned (SkeletonUtils) so several figures can
 * share one cached download while owning independent skeletons.
 */
export function FigureModel({ model, materialMode, showSkeleton }: FigureModelProps) {
  const gltf = useGLTF(bodyModelUrl(model));
  const invalidate = useThree((s) => s.invalidate);
  const pose = useFigureStore((s) => s.pose);
  const reportModelReady = useFigureStore((s) => s.reportModelReady);

  const mapping = RIG_MAPPINGS[model.rigMappingId];
  if (!mapping) throw new Error(`No rig mapping "${model.rigMappingId}" for model ${model.id}`);

  const { root, meshes, originals } = useMemo(() => {
    const root = cloneSkinned(gltf.scene) as Object3D;
    const meshes: Mesh[] = [];
    const originals = new Map<Mesh, Material>();
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      // Posed limbs can leave the rest-pose bounding sphere; skip culling
      // rather than recomputing bounds every pose change (only ~3 meshes).
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      meshes.push(mesh);
      originals.set(mesh, mesh.material as Material);
    });
    return { root, meshes, originals };
  }, [gltf.scene]);

  const binding = useMemo(() => bindRig(root, mapping), [root, mapping]);

  useLayoutEffect(() => {
    for (const mesh of meshes) {
      const original = originals.get(mesh);
      if (!original) continue;
      const role = model.materialRoles[original.name];
      mesh.material = materialMode === 'clay' && role ? clayMaterial(role) : original;
    }
    invalidate();
  }, [meshes, originals, materialMode, model.materialRoles, invalidate]);

  useLayoutEffect(() => {
    applyPose(binding, pose);
    invalidate();
  }, [binding, pose, invalidate]);

  useEffect(() => {
    reportModelReady(binding.report);
  }, [binding, reportModelReady]);

  const skeletonHelper = useMemo(() => {
    const helper = new SkeletonHelper(root);
    helper.name = 'akriti-skeleton-helper';
    return helper;
  }, [root]);
  useEffect(() => () => skeletonHelper.dispose(), [skeletonHelper]);

  return (
    <group name={`figure:${model.id}`}>
      <primitive object={root} />
      {showSkeleton && <primitive object={skeletonHelper} />}
    </group>
  );
}
