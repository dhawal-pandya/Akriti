import type { Vector3 } from 'three';

/** The angle at joint `j` between the bone to its parent `p` and the bone to its child `c` (degrees; 180 = straight). */
export function jointAngleDeg(p: Vector3, j: Vector3, c: Vector3): number {
  const ax = p.x - j.x, ay = p.y - j.y, az = p.z - j.z;
  const bx = c.x - j.x, by = c.y - j.y, bz = c.z - j.z;
  const la = Math.hypot(ax, ay, az);
  const lb = Math.hypot(bx, by, bz);
  if (la < 1e-9 || lb < 1e-9) return 180;
  const cos = Math.min(1, Math.max(-1, (ax * bx + ay * by + az * bz) / (la * lb)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** "42.3 cm" under a metre, "1.76 m" above. */
export function measureLabel(metres: number): string {
  return metres < 1 ? `${(metres * 100).toFixed(1)} cm` : `${metres.toFixed(2)} m`;
}
