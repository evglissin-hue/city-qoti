// The ground a thing that takes two is worked on (docs/spec/23-two-at-the-table.md, 8): a middle, a height and
// the way it faces, so an act is laid out once, in its own feet and inches, and put down wherever its moment
// is. x runs to the right as whoever works it faces it, z toward them.
import { MAP_SIZE } from '@qoti/sim';
import type { StageShot } from '../../input/camera';

export interface Ground {
  x: number;
  y: number;
  z: number;
  /** Radians about y: z lies along (sin, cos) of it. */
  heading: number;
}

/** What the look for room asks of the valley (the Mirror fits). */
export interface RoomReads {
  readonly layers: { readonly occupant: ArrayLike<number>; readonly tree: ArrayLike<number> };
}

/** How far out from the middle, and to either side of it, whoever looks on wants nothing in the way (tiles). */
const ROOM = { from: 1, to: 4.4, side: 3 } as const;

/**
 * The way something on open ground had better face: of the four quarter turns the one with the least built and
 * the fewest trees before it, where the camera and the people in front stand, and of those the nearest to
 * `first`. Both screens work it out alike.
 */
export function openHeading(m: RoomReads, x: number, z: number, first: number): number {
  const { occupant, tree } = m.layers;
  let best = first;
  let least = Infinity;
  for (let k = 0; k < 4; k++) {
    const heading = ((Math.round(first / (Math.PI / 2)) + k) * Math.PI) / 2;
    const g = { x, y: 0, z, heading };
    // A quarter turn off what was asked for is worth a tree; right about, two of them.
    let cost = k === 0 ? 0 : k === 2 ? 2 : 1;
    for (let out = ROOM.from; out <= ROOM.to; out += 0.85)
      for (let side = -ROOM.side; side <= ROOM.side; side += 1) {
        const [wx, wz] = toWorld(g, side, out);
        const t = Math.floor(wz) * MAP_SIZE + Math.floor(wx);
        if (occupant[t]) cost += 2.5;
        else if (tree[t]) cost += 1;
      }
    if (cost < least - 1e-9) {
      least = cost;
      best = heading;
    }
  }
  return best;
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

/** What a camera has to mind: whether a point is in something (a house, a crown), and the posts about. */
export interface InTheWay {
  blocks(x: number, y: number, z: number): boolean;
  /** Lamps and the like: thin, but not with one's nose against them. */
  posts: readonly (readonly [x: number, z: number])[];
}

/**
 * The first of these shots that nothing stands in the way of, or the one with the least in its way, brought
 * in along its own line until its eye is neither in a house nor up a tree: from `over`, whoever's shoulder it
 * looks across, out toward where it would like to stand.
 */
export function clearShot(
  shots: readonly StageShot[],
  over: readonly [number, number, number],
  way: InTheWay,
): StageShot {
  let best = shots[0]!;
  let most = -Infinity;
  for (const shot of shots) {
    const [far, clear] = brought(shot, over, way);
    const worth = far - posted(clear, way);
    if (worth <= most + 0.02) continue;
    most = worth;
    best = clear;
    if (worth >= 1) break;
  }
  return best;
}

/** Half of what a lens sees, across, for each tile out from it. */
const LENS = 0.47;

/** How much of a shot has a post in it: one close to the eye, between it and what it looks at. */
function posted(shot: StageShot, { posts }: InTheWay): number {
  const [ex, , ez] = shot.eye;
  const dx = shot.look[0] - ex;
  const dz = shot.look[2] - ez;
  const far = Math.hypot(dx, dz) || 1;
  let worst = 0;
  for (const [px, pz] of posts) {
    const along = ((px - ex) * dx + (pz - ez) * dz) / far;
    if (along < -0.25 || along > Math.min(1.7, far - 0.35)) continue;
    const aside = Math.abs((px - ex) * dz - (pz - ez) * dx) / far;
    // The nearer it is, the more of the picture it fills; and right against the lens, wherever in it.
    if (aside < 0.16 + 0.24 * Math.max(0, 1 - along)) worst = Math.max(worst, 0.55 * (1 - along / 2.2));
    if (along < 1 && aside < Math.max(0, along) * LENS + 0.13)
      worst = Math.max(worst, 0.8 * (1 - along / 1.2));
  }
  return worst;
}

/** How far out along its line a shot gets (1: all the way), and the shot from there. */
function brought(
  shot: StageShot,
  over: readonly [number, number, number],
  { blocks }: InTheWay,
): [far: number, shot: StageShot] {
  const [ex, ey, ez] = shot.eye;
  const [dx, dy, dz] = [ex - over[0], ey - over[1], ez - over[2]];
  const far = Math.hypot(dx, dz);
  const steps = Math.ceil(far / 0.08);
  for (let i = 1; i <= steps; i++) {
    const u = i / steps;
    // A little further on than the eye itself, for the walls it would be touching.
    const v = u + SHORT / Math.max(far, 0.01);
    if (!blocks(over[0] + dx * v, over[1] + dy * u, over[2] + dz * v)) continue;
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
