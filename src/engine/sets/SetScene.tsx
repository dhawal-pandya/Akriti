import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { Color, type ShaderMaterial } from 'three';
import { GROUND_LOOKS } from '../../data/sets/grounds';
import { HOURS } from '../../data/sets/hours';
import type { SetDef } from '../../data/sets/sets';
import type { SceneSet } from '../../types/set';
import { SET_GROUP } from '../rendering/capture';
import { groundGeometry, groundMaterial } from './ground';
import { paintPanel, panelGeometry, panelMaterial, panelTexture } from './panels';
import { skyGeometry, skyMaterial, updateSky } from './sky';
import { scatterMeshes, scatterPlan } from './scatter';
import { veilGeometry, veilMaterial } from './air';
import { useFigureStore } from '../../store/figureStore';
import { useCompositionStore } from '../../store/compositionStore';

/**
 * A set in the viewport (Phase 15): the sky, the ground and the painted
 * panels, drawn from the scene's set data. None of it can be picked: a tap on
 * the set falls through to the studio floor underneath (measure, deselect).
 * Hidden, with the fog, when a picture is taken with a see-through background.
 */


const noPick = () => null;

/** Which panels a lighter set keeps: the two farthest (the trees in front go first). */
export function panelsToDraw(def: SetDef, light: boolean): number[] {
  const all = def.panels.map((_, i) => i);
  if (!light) return all;
  return all
    .filter((i) => def.panels[i]!.kind !== 'trees')
    .sort((a, b) => def.panels[b]!.radius - def.panels[a]!.radius)
    .slice(0, 2);
}

/** The haze on a panel: its distance, thickened by the set's haze. */
export function panelHaze(distance: number, haze: number): number {
  return Math.min(0.9, distance * (0.3 + 0.9 * haze));
}

/** The fog's far distance (m) for a haze: clear air sees far. */
export function fogFar(haze: number): number {
  return 260 - 180 * haze;
}

/** Where the figures stand (x, z), to the half metre: the scatter keeps clear of them. */
function useFigureSpots(): string {
  const live = useFigureStore((s) => s.transform);
  const rides = useFigureStore((s) => s.transform.rides);
  const parked = useCompositionStore((s) => s.parked);
  const spots = [...(rides ? [] : [live]), ...Object.values(parked).filter((d) => !d.transform.rides).map((d) => d.transform)];
  return spots.map((t) => `${Math.round(t.position[0] * 2) / 2},${Math.round(t.position[2] * 2) / 2}`).join(';');
}

/** The dust at the backdrop's foot: the ground's own colour in the hour's haze. */
export function veilColour(horizon: string, stone: string): Color {
  return new Color(horizon).lerp(new Color(stone), 0.3);
}

export function SetScene({ set, def, light }: { set: SceneSet; def: SetDef; light: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  const hour = HOURS[set.hour];

  const sky = useMemo(() => ({ geometry: skyGeometry(), material: skyMaterial() }), []);
  useEffect(
    () => () => {
      sky.geometry.dispose();
      sky.material.dispose();
    },
    [sky],
  );
  useLayoutEffect(() => {
    updateSky(sky.material, set);
    invalidate();
  }, [sky, set, invalidate]);

  const ground = useMemo(() => groundGeometry(def, set.seed, light ? 128 : 192), [def, set.seed, light]);
  const groundLook = useMemo(() => groundMaterial(set.ground, set.seed, def.stage), [set.ground, set.seed, def.stage]);
  useEffect(() => () => ground.dispose(), [ground]);
  useEffect(() => () => groundLook.dispose(), [groundLook]);

  // Painting is the slow part: only the seed, the sun's side and the detail repaint; the hour and haze do not.
  const { seed, sunFrom } = set;
  const panels = useMemo(() => {
    const paintFor = { ...set, seed, sunFrom };
    return panelsToDraw(def, light).map((i) => {
      const panel = def.panels[i]!;
      const painted = paintPanel(panel, def, paintFor, light, i);
      const map = panelTexture(painted.canvas);
      const smokeMap = painted.smoke ? panelTexture(painted.smoke) : null;
      return {
        key: `${i}`,
        distance: panel.distance,
        geometry: panelGeometry(painted.layout),
        material: panelMaterial(map, false),
        smoke: smokeMap ? { geometry: panelGeometry(painted.layout, 0.6), material: panelMaterial(smokeMap, true) } : null,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the hour and the haze are laid on in the shader
  }, [def, seed, sunFrom, light]);
  useEffect(
    () => () => {
      for (const p of panels) {
        p.geometry.dispose();
        (p.material.uniforms.map!.value as { dispose(): void }).dispose();
        p.material.dispose();
        if (p.smoke) {
          p.smoke.geometry.dispose();
          (p.smoke.material.uniforms.map!.value as { dispose(): void }).dispose();
          p.smoke.material.dispose();
        }
      }
    },
    [panels],
  );
  useLayoutEffect(() => {
    const lay = (m: ShaderMaterial, distance: number) => {
      m.uniforms.uLight!.value.set(hour.panel);
      m.uniforms.uHaze!.value.set(hour.horizon);
      m.uniforms.uHazeAmt!.value = panelHaze(distance, set.haze);
    };
    for (const p of panels) {
      lay(p.material, p.distance);
      if (p.smoke) lay(p.smoke.material, p.distance * 0.8);
    }
    invalidate();
  }, [panels, hour, set.haze, invalidate]);

  // What lies about: not in a lighter set.
  const spots = useFigureSpots();
  const scatter = useMemo(() => {
    if (light) return null;
    const avoid = spots ? spots.split(';').map((s) => s.split(',').map(Number) as [number, number]) : [];
    return scatterMeshes(scatterPlan(def, set.seed, avoid), set.ground);
  }, [def, set.seed, set.ground, spots, light]);
  useEffect(() => () => scatter?.dispose(), [scatter]);

  const veil = useMemo(() => ({ geometry: veilGeometry(), material: veilMaterial() }), []);
  useEffect(
    () => () => {
      veil.geometry.dispose();
      veil.material.dispose();
    },
    [veil],
  );
  useLayoutEffect(() => {
    veil.material.uniforms.uColour!.value.copy(veilColour(hour.horizon, GROUND_LOOKS[set.ground].stone)).multiply(new Color(hour.panel));
    veil.material.uniforms.uAmount!.value = Math.min(0.9, def.dust * (0.8 + set.haze));
    invalidate();
  }, [veil, hour, set.ground, set.haze, def.dust, invalidate]);

  return (
    <>
      <color attach="background" args={[hour.horizon]} />
      <fog attach="fog" args={[hour.horizon, 12, fogFar(set.haze)]} key={`${hour.horizon}:${set.haze}`} />
      <group name={SET_GROUP} userData={{ setName: def.name }}>
        <mesh geometry={sky.geometry} material={sky.material} renderOrder={-100} frustumCulled={false} raycast={noPick} name="akriti-set-sky" />
        <mesh geometry={ground} material={groundLook} receiveShadow raycast={noPick} name="akriti-set-ground" userData={{ ground: set.ground, seed: set.seed }} />
        {scatter?.meshes.map((m) => <primitive key={m.name} object={m} />)}
        <mesh geometry={veil.geometry} material={veil.material} raycast={noPick} renderOrder={4} name="akriti-set-veil" />
        {panels.map((p) => (
          <group key={p.key}>
            <mesh geometry={p.geometry} material={p.material} raycast={noPick} name="akriti-set-panel" />
            {p.smoke && <mesh geometry={p.smoke.geometry} material={p.smoke.material} raycast={noPick} renderOrder={5} name="akriti-set-smoke" />}
          </group>
        ))}
      </group>
    </>
  );
}
