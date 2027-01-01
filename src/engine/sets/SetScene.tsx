import { useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { Color, type ShaderMaterial } from 'three';
import type { FigureTransform } from '../../types/figure';
import { GROUND_LOOKS } from '../../data/sets/grounds';
import { airHorizon, HOURS, sunDirection } from '../../data/sets/hours';
import type { SetDef } from '../../data/sets/sets';
import type { SceneSet } from '../../types/set';
import { SET_GROUP } from '../rendering/capture';
import { groundGeometry, groundMaterial } from './ground';
import { paintPanel, panelGeometry, panelMaterial, panelTexture } from './panels';
import { skyGeometry, skyMaterial, updateSky } from './sky';
import { scatterMeshes, scatterPlan } from './scatter';
import { groundHeight } from './ground';
import { groveMeshes, grovePlan } from './grove';
import { veilGeometry, veilMaterial } from './air';
import { hallMeshes, interiorMeshes } from './hall';
import { rampartMeshes } from './rampart';
import { waterGeometry, waterLifeMeshes, waterMaterial, waterPlan, type WaterUniforms } from './water';
import { useFigureStore } from '../../store/figureStore';
import { useCompositionStore } from '../../store/compositionStore';

/**
 * A set in the viewport (Phase 15): the sky, the ground and the painted
 * panels, drawn from the scene's set data. None of it can be picked: a tap on
 * the set falls through to the studio floor underneath (measure, deselect).
 * Hidden, with the fog, when a picture is taken with a see-through background.
 */


const noPick = () => null;
const DEG = Math.PI / 180;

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

export type Spots = readonly (readonly [number, number])[];

/** Where figures stand (x, z), to the half metre, riders left out (their animal stands for them): the scatter keeps clear of these. */
export function figureSpots(transforms: readonly FigureTransform[]): [number, number][] {
  return transforms.filter((t) => !t.rides).map((t) => [Math.round(t.position[0] * 2) / 2, Math.round(t.position[2] * 2) / 2]);
}

/** The studio's figures' spots, as a key that changes only when one moves half a metre. */
function useFigureSpots(): string {
  const live = useFigureStore((s) => s.transform);
  const parked = useCompositionStore((s) => s.parked);
  return figureSpots([live, ...Object.values(parked).map((d) => d.transform)])
    .map((p) => p.join(','))
    .join(';');
}

/** The dust at the backdrop's foot: the ground's own colour in the hour's haze. */
export function veilColour(horizon: string, stone: string): Color {
  return new Color(horizon).lerp(new Color(stone), 0.3);
}

/**
 * `avoid`: where figures stand, for the scatter to keep clear of; the studio's
 * own figures when not given (a published piece passes the spots it was staged with).
 */
export function SetScene({ set, def, light, avoid }: { set: SceneSet; def: SetDef; light: boolean; avoid?: Spots }) {
  const invalidate = useThree((s) => s.invalidate);
  const hour = HOURS[set.hour];
  // The air's colour at the horizon: the sky's foot, the fog and the far panels all take it.
  const horizon = useMemo(() => airHorizon(set.hour, def.dust, set.haze), [set.hour, def.dust, set.haze]);
  const horizonHex = `#${horizon.getHexString()}`;

  const sky = useMemo(() => ({ geometry: skyGeometry(), material: skyMaterial() }), []);
  useEffect(
    () => () => {
      sky.geometry.dispose();
      sky.material.dispose();
    },
    [sky],
  );
  useLayoutEffect(() => {
    updateSky(sky.material, set, horizon, def.dust);
    invalidate();
  }, [sky, set, horizon, def.dust, invalidate]);

  // The ground as the backdrop is turned: any water lies turned with it.
  const turn = set.turn ?? 0;
  const placed = useMemo(() => ({ ...def, turn }), [def, turn]);
  const ground = useMemo(() => groundGeometry(placed, set.seed, light ? 128 : 192), [placed, set.seed, light]);
  const groundLook = useMemo(() => groundMaterial(set.ground, set.seed, def.stage), [set.ground, set.seed, def.stage]);
  useEffect(() => () => ground.dispose(), [ground]);
  useEffect(() => () => groundLook.dispose(), [groundLook]);

  // Painting is the slow part: only the seed, the sun's side and the detail repaint; the hour and haze do not.
  // The panels stand turned by the set's turn (painted on the ground there, lit from where the sun is).
  const { seed, sunFrom } = set;
  const panels = useMemo(() => {
    const paintFor = { ...set, seed, sunFrom, turn };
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
  }, [def, seed, sunFrom, turn, light]);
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
      m.uniforms.uHaze!.value.copy(horizon);
      m.uniforms.uHazeAmt!.value = panelHaze(distance, set.haze);
      // In the world, as the panels stand (turned): the real sun.
      m.uniforms.uSun!.value.set(...sunDirection(set.hour, set.sunFrom));
    };
    for (const p of panels) {
      lay(p.material, p.distance);
      if (p.smoke) lay(p.smoke.material, p.distance * 0.8);
    }
    invalidate();
  }, [panels, hour, horizon, set.haze, set.hour, set.sunFrom, invalidate]);

  // What lies about: not in a lighter set.
  const studioSpots = useFigureSpots();
  const spots = avoid ? avoid.map((p) => p.join(',')).join(';') : studioSpots;
  const scatter = useMemo(() => {
    if (light) return null;
    const clear = spots ? spots.split(';').map((s) => s.split(',').map(Number) as [number, number]) : [];
    return scatterMeshes(scatterPlan(def, set.seed, clear, turn), set.ground);
  }, [def, set.seed, set.ground, spots, light, turn]);
  useEffect(() => () => scatter?.dispose(), [scatter]);

  // The forest round the clearing: turned with the backdrop, fewer trees in a lighter set.
  const sun = sunDirection(set.hour, set.sunFrom);
  const sunKey = sun.map((v) => v.toFixed(2)).join(',');
  const grove = useMemo(() => {
    if (!def.grove) return null;
    const clear = spots ? spots.split(';').map((s) => s.split(',').map(Number) as [number, number]) : [];
    return groveMeshes(grovePlan(def, set.seed, turn, light, clear), sunKey.split(',').map(Number) as [number, number, number], (x, z) => groundHeight(x, z, placed, set.seed), def.stage);
  }, [def, placed, set.seed, turn, light, spots, sunKey]);
  useEffect(() => () => grove?.dispose(), [grove]);

  // The water: its surface, and the lotuses and reeds in it, turned with the backdrop.
  const water = useMemo(() => {
    if (!def.water) return null;
    const place = { water: def.water, turn, seed: set.seed };
    const bedAt = (x: number, z: number) => groundHeight(x, z, placed, set.seed);
    const clear = spots ? spots.split(';').map((s) => s.split(',').map(Number) as [number, number]) : [];
    const life = waterLifeMeshes(waterPlan(place, def.stage, bedAt, light, clear));
    return { geometry: waterGeometry(place, def.stage, bedAt, light), material: waterMaterial(def.water), life };
  }, [def, placed, turn, set.seed, light, spots]);
  useEffect(
    () => () => {
      water?.geometry.dispose();
      water?.material.dispose();
      water?.life.dispose();
    },
    [water],
  );
  useLayoutEffect(() => {
    if (!water) return;
    const u = water.material.userData.uniforms as WaterUniforms;
    u.uZenith.value.set(hour.zenith);
    u.uHorizon.value.copy(horizon);
    invalidate();
  }, [water, hour, horizon, invalidate]);

  // A court's pillared hall, a hall indoors, or a fortress's rampart, built in the backdrop's frame.
  const hall = useMemo(
    () => (def.hall ? hallMeshes(def.hall, light) : def.interior ? interiorMeshes(def.interior, light) : def.rampart ? rampartMeshes(def.rampart, light, def.seed) : null),
    [def, light],
  );
  useEffect(() => () => hall?.dispose(), [hall]);

  const veil = useMemo(() => ({ geometry: veilGeometry(), material: veilMaterial() }), []);
  useEffect(
    () => () => {
      veil.geometry.dispose();
      veil.material.dispose();
    },
    [veil],
  );
  useLayoutEffect(() => {
    veil.material.uniforms.uColour!.value.copy(veilColour(horizonHex, GROUND_LOOKS[set.ground].stone)).multiply(new Color(hour.panel));
    veil.material.uniforms.uAmount!.value = Math.min(0.9, def.dust * (0.8 + set.haze));
    invalidate();
  }, [veil, hour, horizonHex, set.ground, set.haze, def.dust, invalidate]);

  return (
    <>
      <color attach="background" args={[horizonHex]} />
      <fog attach="fog" args={[horizonHex, 12, fogFar(set.haze)]} key={`${horizonHex}:${set.haze}`} />
      <group name={SET_GROUP} userData={{ setName: def.name }}>
        <mesh geometry={sky.geometry} material={sky.material} renderOrder={-100} frustumCulled={false} raycast={noPick} name="akriti-set-sky" />
        <mesh geometry={ground} material={groundLook} receiveShadow raycast={noPick} name="akriti-set-ground" userData={{ ground: set.ground, seed: set.seed }} />
        {scatter?.meshes.map((m) => <primitive key={m.name} object={m} />)}
        {grove?.meshes.map((m) => <primitive key={m.uuid} object={m} />)}
        {water && <mesh geometry={water.geometry} material={water.material} receiveShadow raycast={noPick} name="akriti-set-water" />}
        {water?.life.meshes.map((m) => <primitive key={m.uuid} object={m} />)}
        <mesh geometry={veil.geometry} material={veil.material} raycast={noPick} renderOrder={4} name="akriti-set-veil" />
        <group rotation-y={turn * DEG} name="akriti-set-backdrop">
          {hall?.meshes.map((m) => <primitive key={m.uuid} object={m} />)}
          {panels.map((p) => (
            <group key={p.key}>
              <mesh geometry={p.geometry} material={p.material} raycast={noPick} name="akriti-set-panel" />
              {p.smoke && <mesh geometry={p.smoke.geometry} material={p.smoke.material} raycast={noPick} renderOrder={5} name="akriti-set-smoke" />}
            </group>
          ))}
        </group>
      </group>
    </>
  );
}
