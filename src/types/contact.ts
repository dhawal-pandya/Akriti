/**
 * A contact a pose makes: what must touch for it to read right (palms pressed
 * together, a sole on the inner thigh, a knee on the floor). Declared by
 * presets and mudras; measured and re-established on any body by
 * `engine/posing/contacts.ts`.
 */
type Side = 'L' | 'R';
type Digit = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

export type Contact =
  /** Both palms pressed flat together. */
  | { kind: 'palms' }
  /** A palm rests on the skin of these body parts. */
  | { kind: 'palm-on'; side: Side; on: string[] }
  /** A foot's sole rests on the skin of these body parts (e.g. the inner thigh in Tree). */
  | { kind: 'sole-on'; side: Side; on: string[] }
  /** Two fingertips of one hand meet (e.g. thumb and index in Chin mudra). */
  | { kind: 'tips'; side: Side; a: Digit; b: Digit }
  /** A foot stands flat: heel, toes and both edges level. */
  | { kind: 'foot-flat'; side: Side }
  /** A knee rests on the floor. */
  | { kind: 'knee-down'; side: Side }
  /** A forearm rests on the floor, at the elbow or the wrist (lying propped on the arms). */
  | { kind: 'forearm-down'; side: Side };

