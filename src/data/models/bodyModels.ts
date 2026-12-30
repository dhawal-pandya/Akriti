import { getCreatureBody, isCreatureBody } from '../../engine/creatures/creatureJoints';

/**
 * Catalogue of bundled body models. Paths are relative to the app's base URL
 * so the app works when hosted under a subpath (GitHub Pages).
 */
export interface BodyModelLicence {
  name: string;
  url: string;
  attributionRequired: boolean;
  author: string;
  source: string;
}

export interface BodyModelDef {
  id: string;
  name: string;
  /** Path under /public, without a leading slash. */
  path: string;
  rigMappingId: string;
  /** Approximate standing height in metres, used to frame the camera. */
  heightM: number;
  licence: BodyModelLicence;
  /** Material names in the source file, so the renderer can restyle them. */
  materialRoles: Readonly<Record<string, 'skin' | 'eyes' | 'brows'>>;
}

const QUATERNIUS_UBC: BodyModelLicence = {
  name: 'CC0 1.0 Universal (Public Domain)',
  url: 'https://creativecommons.org/publicdomain/zero/1.0/',
  attributionRequired: false,
  author: 'Quaternius',
  source: 'https://quaternius.com/packs/universalbasecharacters.html',
};

export const BODY_MODELS: readonly BodyModelDef[] = [
  {
    id: 'ubc-male',
    name: 'Masculine',
    path: 'models/ubc-male.glb',
    rigMappingId: 'ue-mannequin',
    heightM: 1.81,
    licence: QUATERNIUS_UBC,
    materialRoles: { MI_Superhero_Male: 'skin', MI_Eyes: 'eyes', MI_Hair_1: 'brows' },
  },
  {
    id: 'ubc-female',
    name: 'Feminine',
    path: 'models/ubc-female.glb',
    rigMappingId: 'ue-mannequin',
    heightM: 1.77,
    licence: QUATERNIUS_UBC,
    materialRoles: { MI_Superhero_Female: 'skin', MI_Eyes: 'eyes', MI_Hair_2: 'brows' },
  },
];

export const DEFAULT_BODY_MODEL_ID = 'ubc-male';

export function getBodyModel(id: string): BodyModelDef | undefined {
  return BODY_MODELS.find((m) => m.id === id);
}

/** Resolves a model's URL against the deployed base path. */
export function bodyModelUrl(model: BodyModelDef, baseUrl: string = import.meta.env.BASE_URL): string {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${base}${model.path}`;
}

/** Any body a figure can have: a human model above, or a creature's (Phase 14: the horse). */
export function isKnownBody(id: string): boolean {
  return Boolean(getBodyModel(id)) || isCreatureBody(id);
}

/** A body's name, for the scene's list. */
export function bodyName(id: string): string {
  return getBodyModel(id)?.name ?? getCreatureBody(id)?.name ?? id;
}

/** A body's standing height in metres (to frame it). */
export function bodyHeightM(id: string): number {
  return getBodyModel(id)?.heightM ?? getCreatureBody(id)?.heightM ?? 1.8;
}
