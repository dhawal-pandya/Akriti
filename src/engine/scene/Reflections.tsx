import { useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import type { Material, Texture } from 'three';
import type { LightingPreset } from '../../data/defaults/lighting';
import { reflectionMap, reflectOn } from '../rendering/reflections';

/**
 * Gives the metal materials in `materials` reflections of the light preset's
 * surroundings (see `reflections.ts`); rebuilt when the preset changes and
 * taken away on unmount.
 */
export function Reflections({ preset, intensity, materials }: { preset: LightingPreset; intensity: number; materials: readonly Material[] }) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const [map, setMap] = useState<Texture | null>(null);

  useEffect(() => {
    const m = reflectionMap(gl, preset);
    setMap(m);
    return () => {
      setMap(null);
      m.dispose();
    };
  }, [gl, preset]);

  useEffect(() => {
    if (!map) return;
    reflectOn(materials, map, intensity);
    invalidate();
    return () => reflectOn(materials, null);
  }, [map, materials, intensity, invalidate]);

  return null;
}
