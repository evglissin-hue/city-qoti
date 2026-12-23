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

/** How far short of a wall a camera stops, and how much it rises for each tile it had to come in. */
const SHORT = 0.16;
const RISES = 0.42;

/** The height of whatever stands on a tile, null for open ground. */
type Roofs = (x: number, z: number) => number | null;

/**
 * The first of these shots that nothing stands in the way of, or the one with the least in its way, brought
 * in along its own line until its eye is neither in a house nor up a tree: from `over`, whoever's shoulder it
 * looks across, out toward where it would like to stand.
 */
export function clearShot(
  shots: readonly StageShot[],
  over: readonly [number, number, number],
  top: Roofs,
): StageShot {
  let best = shots[0]!;
  let most = -1;
  for (const shot of shots) {
    const [far, clear] = brought(shot, over, top);
    if (far <= most + 0.02) continue;
    most = far;
    best = clear;
    if (far >= 1) break;
  }
  return best;
}

/** How far out along its line a shot gets (1: all the way), and the shot from there. */
function brought(
  shot: StageShot,
  over: readonly [number, number, number],
  top: Roofs,
): [far: number, shot: StageShot] {
  const [ex, ey, ez] = shot.eye;
  const [dx, dy, dz] = [ex - over[0], ey - over[1], ez - over[2]];
  const far = Math.hypot(dx, dz);
  const steps = Math.ceil(far / 0.08);
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    // A little further on than the eye itself, for the walls it would be touching.
    const v = u + SHORT / Math.max(far, 0.01);
    const h = top(Math.floor(over[0] + dx * v), Math.floor(over[2] + dz * v));
    if (h === null || h < over[1] + dy * u) continue;
    const at = Math.max(0.12, (i - 1) / steps);
    return [
      at,
      {
        ...shot,
        eye: [over[0] + dx * at, over[1] + dy * at + (1 - at) * far * RISES, over[2] + dz * at],
      },
    ];
  }
  return [1, shot];
}

/** A value on its way to another, `tau` seconds a stride. */
export const toward = (v: number, to: number, tau: number, dt: number): number =>
  to + (v - to) * Math.exp(-dt / Math.max(0.001, tau));
