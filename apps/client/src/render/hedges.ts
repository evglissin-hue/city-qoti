// Hedges join. A hedge is set down a tile at a time and grown as one: this works out, from the pieces of
// hedge now standing and nothing else, where they meet. Along a run the lengths are drawn out or in to touch;
// where two runs meet at an angle a post stands on the corner; an end that meets nothing is rounded off, and
// one that stops for a gate has a pier with a ball on it. Which hedge it is (box, rose or hawthorn) goes by
// the neighborhood and is one all along, so a street agrees. Look only, the same on both seats.
import { artKitId, HEDGE_LENGTHS, HEDGE_PART, type Planted, type Planting } from '@qoti/art';
import { content } from '@qoti/content';
import { DECOR_ROTATIONS, TILE_FP, type DecorView, type EntityId } from '@qoti/sim';
import { placeHash } from '../state/placeHash';
import { patch } from './sward';

const HEDGE_KIT = 'hedge';
const GATE_KIT = 'garden-gate';

/** Ends this near each other (tiles) meet; a gate this near an end is what it stops for. */
const MEETS = 0.38;
const GATE = 0.85;
/** Two lengths that meet turn less than this (the sine of it) are one line. */
const STRAIGHT = 0.24;

/** The tiles a neighborhood is across, and how much of the valley each hedge has. */
const NEIGHBORHOOD = 15;
const KINDS = [
  ['hedge-box', 0.45],
  ['hedge-rose', 0.6],
  ['hedge-thorn', 2],
] as const;

/** The hedge people keep round here. */
export function hedgeKindAt(x: number, z: number): (typeof KINDS)[number][0] {
  const v = patch(x, z, NEIGHBORHOOD, 93);
  return KINDS.find(([, below]) => v < below)![0];
}

interface Piece {
  id: EntityId;
  x: number;
  z: number;
  /** The way its local x runs. */
  dx: number;
  dz: number;
  seed: number;
}
/** One end of a piece: `side` -1 or 1 along it. */
interface End {
  piece: number;
  side: -1 | 1;
  x: number;
  z: number;
}

const kitOf = new Map<string, string>();
function artKit(def: string): string {
  let kit = kitOf.get(def);
  if (kit === undefined) {
    const d = content.decorById.get(def);
    kitOf.set(def, (kit = d ? artKitId(d.art) : ''));
  }
  return kit;
}

/** Plantings by what they are, so a run that has not changed is posted as the same one. */
const made = new Map<string, Planting>();
function planting(woody: Planted[]): Planting {
  const key = woody.map((p) => [p.id, p.shape, ...p.at, p.yaw, p.stretch ?? 1].join(' ')).join('|');
  let p = made.get(key);
  if (!p) {
    if (made.size > 4000) made.clear();
    made.set(key, (p = { woody, sown: [] }));
  }
  return p;
}

const round = (v: number): number => Math.round(v * 256) / 256;

/** What grows on each piece of hedge, by its id, joined to the others. */
export function hedgePlantings(decor: Iterable<DecorView>): Map<EntityId, Planting> {
  const pieces: Piece[] = [];
  const gates: { x: number; z: number }[] = [];
  for (const d of decor) {
    const kit = artKit(d.def);
    if (kit === GATE_KIT) gates.push({ x: d.fx / TILE_FP, z: d.fz / TILE_FP });
    if (kit !== HEDGE_KIT) continue;
    const a = (d.rot * 2 * Math.PI) / DECOR_ROTATIONS;
    pieces.push({
      id: d.id,
      x: d.fx / TILE_FP,
      z: d.fz / TILE_FP,
      dx: Math.cos(a),
      dz: Math.sin(a),
      seed: placeHash(d.fx, d.fz, 17),
    });
  }
  const out = new Map<EntityId, Planting>();
  if (!pieces.length) return out;
  pieces.sort((a, b) => a.id - b.id);
  const ends: End[] = pieces.flatMap((p, piece) =>
    ([-1, 1] as const).map((side) => ({
      piece,
      side,
      x: p.x + p.dx * 0.5 * side,
      z: p.z + p.dz * 0.5 * side,
    })),
  );
  // Ends by the tile they are in, and the joints they make.
  const byTile = new Map<number, number[]>();
  const tile = (x: number, z: number): number => Math.floor(z) * 4096 + Math.floor(x);
  ends.forEach((e, i) => {
    const t = tile(e.x, e.z);
    const list = byTile.get(t);
    if (list) list.push(i);
    else byTile.set(t, [i]);
  });
  const joint = new Array<number>(ends.length).fill(-1);
  const joints: number[][] = [];
  ends.forEach((e, i) => {
    if (joint[i]! >= 0) return;
    const at = [i];
    for (let tz = Math.floor(e.z - MEETS); tz <= Math.floor(e.z + MEETS); tz++)
      for (let tx = Math.floor(e.x - MEETS); tx <= Math.floor(e.x + MEETS); tx++)
        for (const j of byTile.get(tz * 4096 + tx) ?? []) {
          const o = ends[j]!;
          if (j === i || o.piece === e.piece || joint[j]! >= 0) continue;
          if (Math.hypot(o.x - e.x, o.z - e.z) <= MEETS) at.push(j);
        }
    if (at.length < 2) return;
    for (const j of at) joint[j] = joints.length;
    joints.push(at);
  });
  // The run each piece belongs to, by the oldest piece in it: a run is one kind of hedge.
  const root = pieces.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)));
  for (const at of joints)
    for (const j of at) {
      const [a, b] = [find(ends[at[0]!]!.piece), find(ends[j]!.piece)];
      root[Math.max(a, b)] = Math.min(a, b);
    }
  pieces.forEach((p, i) => {
    const oldest = pieces[find(i)]!;
    const id = hedgeKindAt(oldest.x, oldest.z);
    const woody: Planted[] = [];
    const reach: Record<-1 | 1, number> = { [-1]: 0.5, 1: 0.5 };
    for (const side of [-1, 1] as const) {
      const e = i * 2 + (side < 0 ? 0 : 1);
      const at = joint[e]! >= 0 ? joints[joint[e]!]! : null;
      const cap = (shape: number, x: number, z: number): void => {
        woody.push({
          id,
          at: [round(x), 0, round(z)],
          yaw: side < 0 ? Math.PI : 0,
          size: 1,
          seed: p.seed,
          shape,
        });
      };
      if (!at) {
        const gate = gates.some((g) => Math.hypot(g.x - ends[e]!.x, g.z - ends[e]!.z) < GATE);
        cap(gate ? HEDGE_PART.pier : HEDGE_PART.end, 0.5 * side, 0);
        continue;
      }
      // The joint is the middle of the ends that meet there; this length runs up to it.
      const mx = at.reduce((s, j) => s + ends[j]!.x, 0) / at.length - p.x;
      const mz = at.reduce((s, j) => s + ends[j]!.z, 0) / at.length - p.z;
      reach[side] = (mx * p.dx + mz * p.dz) * side;
      const [first, second] = [pieces[ends[at[0]!]!.piece]!, pieces[ends[at[1]!]!.piece]!];
      const straight = at.length === 2 && Math.abs(first.dx * second.dz - first.dz * second.dx) < STRAIGHT;
      // (One post a joint, the oldest piece's.)
      if (!straight && at[0] === e) cap(HEDGE_PART.post, reach[side] * side, -mx * p.dz + mz * p.dx);
    }
    woody.unshift({
      id,
      at: [round((reach[1] - reach[-1]) / 2), 0, 0],
      yaw: 0,
      size: 1,
      seed: p.seed,
      shape: HEDGE_PART.length + (p.seed % HEDGE_LENGTHS),
      stretch: round(reach[1] + reach[-1]),
    });
    out.set(p.id, planting(woody));
  });
  return out;
}
