import type { FaceExpression } from '../../types/figure';

/** The face expressions offered (Roadmap 2, Phase 9), with what each is for. */
export const FACE_EXPRESSION_INFO: readonly { id: FaceExpression['expression']; name: string; note: string }[] = [
  { id: 'serene', name: 'Serene', note: 'Eyes half closed and lowered, a faint smile: the calm of many murtis (saumya).' },
  { id: 'smile', name: 'Smile', note: 'The corners of the mouth up and back, the cheeks lifted.' },
  { id: 'fierce', name: 'Fierce', note: 'Brows drawn down and together, eyes wide, nostrils flared: the fierce (raudra, ugra) forms.' },
];

/** A face expression made valid: a known expression, strength 0–1 (two decimals); none at strength 0. */
export function normaliseFace(face: FaceExpression | null | undefined): FaceExpression | null {
  if (!face || !FACE_EXPRESSION_INFO.some((e) => e.id === face.expression)) return null;
  const amount = Math.round(Math.min(1, Math.max(0, Number.isFinite(face.amount) ? face.amount : 0)) * 100) / 100;
  return amount > 0 ? { expression: face.expression, amount } : null;
}
