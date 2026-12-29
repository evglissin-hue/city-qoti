// Sitting for real (docs/build/cycle-p9-people-and-plenty.md, P9J, doing 11). The sim seats a
// resident at a place on their round (`AgentAnim.sit`) and its view puts the row on the seat piece
// it gave them (packages/sim/src/view/agents.ts); here they sit on it: on the exact place along the
// bench (sitters at one piece in id order), facing the way its seat faces, at its height. A porch's
// sitter sits on the home's doorstep; anyone else seated sits on the ground where they are. Pure:
// the sim's frame and the Mirror's decor only, so both seats seat them alike.
import { content } from '@qoti/content';
import { AgentAnim, DECOR_ROTATIONS, TILE_FP } from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import { fpToWorld } from './coords';
import { homeDoors } from './doingPoses';
import { GROUND_LIFT, seatLift, STEP_TOP, type FrameRow } from './leisure';

/** A place on a seat piece: kit space (x, z) and the way the sitter faces there (a kit-space direction). */
type Place = readonly [x: number, z: number, fx: number, fz: number];

const along = (xs: readonly number[], z: number, fz: number): Place[] =>
  xs.map((x) => [x, z, 0, fz] as const);
const arc = (r: number, cz: number, angles: readonly number[], out: 1 | -1): Place[] =>
  angles.map((a) => [Math.sin(a) * r, Math.cos(a) * r + cz, Math.sin(a) * out, Math.cos(a) * out] as const);

/**
 * The seat pieces: the seat's height and its places, read off their kits (`packages/art`). The
 * agents layer's `SEAT_KITS` has the idle seats; the rest are the round's other seats. A
 * seat piece not listed (a swing, the see-saw, the gazebo, the hammock) keeps its sitter standing.
 * The agents layer keeps an idle resident off a seat a staged sitter has (`stagedSitAt`).
 */
// prettier-ignore
export const SEAT_PIECES: ReadonlyMap<string, { top: number; places: readonly Place[] }> = new Map([
  ['arbor-seat', { top: 0.13, places: along([-0.09, 0.09], -0.04, 1) }],
  ['bench', { top: 0.12, places: along([-0.085, 0.085], -0.012, -1) }],
  ['cafe-table', { top: 0.2, places: [Math.PI * 0.15, Math.PI * 1.1].map((a) => [Math.cos(a) * 0.3, Math.sin(a) * 0.3, -Math.cos(a), -Math.sin(a)] as const) }],
  ['curved-bench', { top: 0.13, places: arc(0.32, -0.18, [-0.5, 0, 0.5], -1) }],
  ['deck-chairs', { top: 0.1, places: [0.14, -0.14].map((a) => [a < 0 ? 0.11 : -0.11, 0.01, Math.sin(a), -Math.cos(a)] as const) }],
  ['festival-table', { top: 0.12, places: [...along([-0.2, 0, 0.2], -0.17, 1), ...along([-0.2, 0, 0.2], 0.17, -1)] }],
  ['giant-trunk', { top: 0.32, places: along([-0.3, 0, 0.28], 0.07, 1) }],
  ['iron-bench', { top: 0.12, places: along([-0.085, 0.085], -0.012, -1) }],
  ['log-seat', { top: 0.15, places: along([-0.09, 0.09], 0, -1) }],
  ['lookout-bench', { top: 0.12, places: along([-0.085, 0.085], -0.012, -1) }],
  ['low-wall', { top: 0.19, places: along([0], 0, -1) }],
  ['millstone-bench', { top: 0.16, places: along([-0.1, 0.1], 0.03, -1) }],
  ['moon-bench', { top: 0.13, places: along([-0.09, 0.09], -0.01, -1) }],
  ['picnic-blanket', { top: 0.036, places: [[-0.13, 0.16, 0, -1], [0.16, -0.03, 0, -1], [0.03, -0.2, 0, -1]] }],
  ['reading-nook', { top: 0.19, places: along([-0.18, 0.02], 0.05, -1) }],
  ['ring-bench', { top: 0.13, places: arc(0.3, 0, [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2], 1) }],
  ['settle', { top: 0.12, places: along([-0.085, 0.085], -0.01, -1) }],
  ['swing-seat', { top: 0.24, places: along([-0.11, 0.11], 0, -1) }],
]);

/** Where a seated resident sits: the spot, its facing and how high the figure rides. */
export interface SitPlan {
  id: number;
  x: number;
  z: number;
  heading: number;
  lift: number;
  /** On a seat piece (its id), on a doorstep ('step'), or on the ground. */
  on: number | 'step' | 'ground';
}

/** How far (tiles) from a seat piece's middle a sitter's row may be and still be on it. */
const ON_PIECE = 0.4;
/** How far from a home's door a porch's sitter may be. */
const ON_STEP = 1.3;

/**
 * Where one more sits than a piece has places for (folk walk to it at their own pace, so whoever has had the seat may
 * still be on it as the next one comes): on the grass at the one end of it or the other, `n` counted from 0, never in
 * somebody's lap.
 */
function besideIt(places: readonly Place[], n: number): Place {
  const [, z, fx, fz] = places[0]!;
  const end = Math.max(...places.map(([x]) => Math.abs(x)));
  return [(n % 2 === 0 ? 1 : -1) * (end + 0.26 + 0.24 * Math.floor(n / 2)), z + fz * 0.1, fx, fz];
}

/** Every resident the sim has seated at `tick`, on their seat (into `out`, cleared first). */
export function planSitting(m: Mirror, rows: ReadonlyMap<number, FrameRow>, out: Map<number, SitPlan>): void {
  out.clear();
  const sitters = [...rows.values()].filter((r) => r.anim === AgentAnim.sit).sort((a, b) => a.id - b.id);
  if (sitters.length === 0) return;
  const atPiece = new Map<number, number>();
  const atStep = new Map<number, number>();
  for (const s of sitters) {
    // The seat piece the view put them on.
    let piece: { id: number; def: string; fx: number; fz: number; rot: number } | null = null;
    let bd = ON_PIECE * ON_PIECE;
    let unknown = false;
    for (const d of m.decorNear(s.x * TILE_FP, s.z * TILE_FP, ON_PIECE * TILE_FP)) {
      if (!SEAT_PIECES.has(d.def)) {
        if (content.decorById.get(d.def)?.seats) unknown = true;
        continue;
      }
      const dd = (fpToWorld(d.fx) - s.x) ** 2 + (fpToWorld(d.fz) - s.z) ** 2;
      if (dd < bd) {
        bd = dd;
        piece = d;
      }
    }
    if (piece) {
      const kit = SEAT_PIECES.get(piece.def)!;
      const k = atPiece.get(piece.id) ?? 0;
      atPiece.set(piece.id, k + 1);
      const more = k - kit.places.length;
      const [lx, lz, fx, fz] = more < 0 ? kit.places[k]! : besideIt(kit.places, more);
      const a = (-piece.rot * 2 * Math.PI) / DECOR_ROTATIONS;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const x = fpToWorld(piece.fx);
      const z = fpToWorld(piece.fz);
      out.set(s.id, {
        id: s.id,
        x: x + lx * c + lz * sn,
        z: z - lx * sn + lz * c,
        heading: Math.atan2(fx * c + fz * sn, -fx * sn + fz * c),
        lift: more < 0 ? seatLift(kit.top) : GROUND_LIFT,
        on: more < 0 ? piece.id : 'ground',
      });
      continue;
    }
    // A seat piece the table does not know: better standing beside it than sitting on air.
    if (unknown) continue;
    // A porch: the home's doorstep, side by side along the front.
    let door: ReturnType<typeof homeDoors>[number] | null = null;
    let dd2 = ON_STEP * ON_STEP;
    for (const h of homeDoors(m)) {
      const d = (h.x - s.x) ** 2 + (h.z - s.z) ** 2;
      if (d < dd2) {
        dd2 = d;
        door = h;
      }
    }
    if (door) {
      const k = atStep.get(door.building) ?? 0;
      atStep.set(door.building, k + 1);
      const side = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.2;
      out.set(s.id, {
        id: s.id,
        x: door.x + door.fx * 0.16 - door.fz * side,
        z: door.z + door.fz * 0.16 + door.fx * side,
        heading: Math.atan2(door.fx, door.fz),
        lift: seatLift(STEP_TOP),
        on: 'step',
      });
      continue;
    }
    out.set(s.id, { id: s.id, x: s.x, z: s.z, heading: s.heading, lift: GROUND_LIFT, on: 'ground' });
  }
}
