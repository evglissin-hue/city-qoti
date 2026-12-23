// The ground a thing that takes two is worked on (docs/spec/23-two-at-the-table.md, 8): a middle, a height and
// the way it faces, so an act is laid out once, in its own feet and inches, and put down wherever its moment
// is. x runs to the right as whoever works it faces it, z toward them.
import type { StageShot } from '../../input/camera';

export interface Ground {
  x: number;
  y: number;
  z: number;
  /** Radians about y: z lies along (sin, cos) of it. */
  heading: number;
}

/** A point of an act's own ground in the world. */
export function toWorld(g: Ground, x: number, z: number): [number, number] {
  const c = Math.cos(g.heading);
  const s = Math.sin(g.heading);
  return [g.x + x * c + z * s, g.z - x * s + z * c];
}

/** A shot in an act's own ground, as the camera's rig takes it. */
export function shotOn(
  g: Ground,
  eye: readonly [number, number, number],
  look: readonly [number, number, number],
  ease: number,
): StageShot {
  const [ex, ez] = toWorld(g, eye[0], eye[2]);
  const [lx, lz] = toWorld(g, look[0], look[2]);
  return { eye: [ex, g.y + eye[1], ez], look: [lx, g.y + look[1], lz], ease };
}

/** A value on its way to another, `tau` seconds a stride. */
export const toward = (v: number, to: number, tau: number, dt: number): number =>
  to + (v - to) * Math.exp(-dt / Math.max(0.001, tau));
