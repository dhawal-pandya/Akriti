import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Box3, BufferGeometry, Float32BufferAttribute, Line, LineBasicMaterial, Vector3, type Group, type Object3D, type SkinnedMesh } from 'three';
import { CANONICAL_JOINTS } from '../rigging/canonicalRig';
import type { RigBinding } from '../rigging/rigBinding';
import { useCompositionStore } from '../../store/compositionStore';
import { useFigureStore } from '../../store/figureStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { FigureTransform } from '../../types/figure';
import type { Pose, Vec3 } from '../../types/pose';
import { jointRefLabel } from '../../features/figures/labels';
import { jointAngleDeg, measureLabel } from './guideMath';
import type { FigureParts } from './figureParts';

/**
 * Measurement and angle guides (Phase 6): view aids drawn over the scene,
 * never part of the work. Heights beside each figure, the angle at the
 * selected joint, and a two-point measuring tape.
 */

const GUIDE_COLOUR = '#e0a040';
const LABEL =
  'pointer-events-none select-none whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-medium text-white shadow';

function useLine(): Line {
  const line = useMemo(() => {
    const l = new Line(new BufferGeometry(), new LineBasicMaterial({ color: GUIDE_COLOUR, depthTest: false, transparent: true }));
    l.renderOrder = 999;
    l.frustumCulled = false;
    l.raycast = () => {};
    return l;
  }, []);
  useEffect(
    () => () => {
      line.geometry.dispose();
      (line.material as LineBasicMaterial).dispose();
    },
    [line],
  );
  return line;
}

function setPoints(line: Line, pts: readonly Vector3[]): void {
  const arr = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => p.toArray(arr, i * 3));
  line.geometry.setAttribute('position', new Float32BufferAttribute(arr, 3));
  line.geometry.computeBoundingSphere();
}

/** A ring on the floor under a selected figure (and figures selected with it). */
export function SelectionRing({ figureId, active, position, scale }: { figureId: string; active: boolean; position: Vec3; scale: number }) {
  const shown = useWorkspaceStore((s) => (active ? s.selection?.kind === 'figure' : s.figureGroup.includes(figureId)));
  const mode = useWorkspaceStore((s) => s.mode);
  if (!shown || mode !== 'edit') return null;
  return (
    <mesh position={[position[0], 0.004, position[2]]} rotation-x={-Math.PI / 2} raycast={() => {}} renderOrder={2}>
      <ringGeometry args={[0.42 * scale, 0.46 * scale, 64]} />
      <meshBasicMaterial color={GUIDE_COLOUR} transparent opacity={0.85} depthWrite={false} />
    </mesh>
  );
}

interface FigureGuidesProps {
  figureId: string;
  root: Object3D;
  meshes: readonly SkinnedMesh[];
  pose: Pose;
  hips: Vec3;
  transform: FigureTransform;
  shapeStamp: string;
}

/** A height ruler beside a figure: lowest to highest point of the posed body. */
export function FigureGuides(props: FigureGuidesProps) {
  const on = useWorkspaceStore((s) => s.guides.heights);
  return on ? <HeightRuler {...props} /> : null;
}

function HeightRuler({ figureId, root, meshes, pose, hips, transform, shapeStamp }: FigureGuidesProps) {
  const name = useCompositionStore((s) => s.figures.find((f) => f.id === figureId)?.name ?? '');
  const line = useLine();
  const label = useRef<Group>(null);
  const dirty = useRef(true);
  const [height, setHeight] = useState(0);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    dirty.current = true;
    invalidate();
  }, [pose, hips, transform, shapeStamp, invalidate]);

  // Measured after the pose is on the skeleton (a frame after the change), on the deformed skin.
  useFrame(() => {
    if (!dirty.current) return;
    dirty.current = false;
    root.updateMatrixWorld(true);
    const box = new Box3();
    const b = new Box3();
    for (const m of meshes) {
      if (!m.visible) continue;
      m.computeBoundingBox();
      if (m.boundingBox) box.union(b.copy(m.boundingBox).applyMatrix4(m.matrixWorld));
    }
    if (box.isEmpty()) return;
    // Beside the hip (not past the hands, which reach the next figure in a T-pose), in front of the body.
    const placed = root.parent ?? root;
    const origin = placed.getWorldPosition(new Vector3());
    const size = placed.getWorldScale(new Vector3()).x;
    const x = origin.x + 0.3 * size;
    const z = box.max.z + 0.04;
    const bottom = new Vector3(x, box.min.y, z);
    const top = new Vector3(x, box.max.y, z);
    const pts = [bottom, top];
    // Ticks every 10 cm.
    for (let y = Math.ceil(box.min.y * 10) / 10; y <= box.max.y; y += 0.1) {
      pts.push(new Vector3(x, y, z), new Vector3(x + 0.03, y, z), new Vector3(x, y, z));
    }
    pts.push(top, new Vector3(x - 0.06, box.max.y, z), new Vector3(x + 0.06, box.max.y, z), top, bottom, new Vector3(x - 0.06, box.min.y, z), new Vector3(x + 0.06, box.min.y, z));
    setPoints(line, pts);
    label.current?.position.set(origin.x, box.max.y + 0.09, origin.z);
    setHeight(box.max.y - box.min.y);
    invalidate();
  });

  return (
    <>
      <primitive object={line} />
      <group ref={label}>
        <Html center zIndexRange={[20, 0]}>
          <div className={LABEL} data-testid={`guide-height-${figureId}`} data-height={height.toFixed(3)}>
            {name ? `${name} · ` : ''}
            {measureLabel(height)}
          </div>
        </Html>
      </group>
    </>
  );
}

/** Preferred next joint along a chain (wrist → middle finger, chest → neck, hips → spine). */
const PREFERRED_CHILD = /^(middle1|neck|spine1|spine2|spine3|head)/;

function childJointOf(id: string): string | null {
  const children = CANONICAL_JOINTS.filter((j) => j.parent === id);
  if (!children.length) return null;
  return (children.find((c) => PREFERRED_CHILD.test(c.id)) ?? children[0]!).id;
}

/** The angle at the selected joint: between the bone coming in and the bone going out. */
export function AngleGuide({ parts, binding }: { parts: FigureParts; binding: RigBinding }) {
  const on = useWorkspaceStore((s) => s.guides.angles);
  const selection = useWorkspaceStore((s) => s.selection);
  if (!on || selection?.kind !== 'joint') return null;
  return <JointAngle key={`${selection.limbId ?? ''}:${selection.jointId}`} parts={parts} binding={binding} jointId={selection.jointId} limbId={selection.limbId} />;
}

function JointAngle({ parts, jointId, limbId }: { parts: FigureParts; binding: RigBinding; jointId: string; limbId?: string }) {
  const limbs = useFigureStore((s) => s.limbs);
  const line = useLine();
  const label = useRef<Group>(null);
  const [angle, setAngle] = useState<number | null>(null);
  const childId = childJointOf(jointId);

  useFrame(() => {
    const joint = parts.resolve({ jointId, limbId })?.bone;
    const child = childId ? parts.resolve({ jointId: childId, limbId })?.bone : undefined;
    const parent = joint?.parent;
    if (!joint || !child || !parent || !(parent as { isBone?: boolean }).isBone) {
      if (angle !== null) setAngle(null);
      return;
    }
    const j = joint.getWorldPosition(new Vector3());
    const p = parent.getWorldPosition(new Vector3());
    const c = child.getWorldPosition(new Vector3());
    const deg = jointAngleDeg(p, j, c);
    // An arc between the two bones, a few centimetres from the joint.
    const a = p.clone().sub(j);
    const b = c.clone().sub(j);
    const r = Math.min(0.08, 0.4 * Math.min(a.length(), b.length()));
    a.normalize();
    b.normalize();
    const pts = [j.clone().addScaledVector(a, r * 1.6), j.clone()];
    for (let k = 0; k <= 16; k++) pts.push(j.clone().addScaledVector(a.clone().lerp(b, k / 16).normalize(), r));
    pts.push(j.clone(), j.clone().addScaledVector(b, r * 1.6));
    setPoints(line, pts);
    const mid = a.clone().add(b);
    if (mid.lengthSq() < 1e-6) mid.set(0, 1, 0);
    label.current?.position.copy(j.clone().addScaledVector(mid.normalize(), r * 1.6));
    const rounded = Math.round(deg);
    if (rounded !== angle) setAngle(rounded);
  });

  if (angle === null) return null;
  return (
    <>
      <primitive object={line} />
      <group ref={label}>
        <Html center zIndexRange={[20, 0]}>
          <div className={LABEL} data-testid="guide-angle" data-angle={angle}>
            {jointRefLabel({ jointId, limbId }, limbs)} · {angle}°
          </div>
        </Html>
      </group>
    </>
  );
}

/** The measuring tape: two tapped points (on a body or the floor) and the distance between them. */
export function MeasureGuide() {
  const on = useWorkspaceStore((s) => s.guides.measure);
  const points = useWorkspaceStore((s) => s.measurePoints);
  const line = useLine();
  const invalidate = useThree((s) => s.invalidate);
  const vecs = useMemo(() => points.map((p) => new Vector3(...p)), [points]);
  useEffect(() => {
    if (vecs.length === 2) setPoints(line, vecs);
    invalidate();
  }, [vecs, line, invalidate]);
  if (!on) return null;
  const mid = vecs.length === 2 ? vecs[0]!.clone().lerp(vecs[1]!, 0.5) : null;
  const d = vecs.length === 2 ? vecs[0]!.distanceTo(vecs[1]!) : 0;
  return (
    <>
      {vecs.map((v, i) => (
        <mesh key={i} position={v} raycast={() => {}} renderOrder={999}>
          <sphereGeometry args={[0.012, 12, 8]} />
          <meshBasicMaterial color={GUIDE_COLOUR} depthTest={false} transparent />
        </mesh>
      ))}
      {vecs.length === 2 && <primitive object={line} />}
      {mid && (
        <group position={mid}>
          <Html center zIndexRange={[20, 0]}>
            <div className={LABEL} data-testid="guide-distance" data-distance={d.toFixed(4)}>
              {measureLabel(d)}
            </div>
          </Html>
        </group>
      )}
    </>
  );
}
