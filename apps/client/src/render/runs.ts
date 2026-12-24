// Fences, walls and railings as runs. The sim keeps each as a piece a tile long and knows nothing of its
// neighbors; what a run looks like is worked out here from where the pieces stand. Pieces of one def whose
// ends meet are one run: the whole run is of one kind (picked where its first piece stands, and by a hash
// of that place), and every piece knows what each of its ends does, so a wall tumbles where it stops, a
// fence has a stout post at its corner and nothing sticks out past a gate. A pure function of the map's
// pieces, so both players see one fence.
import { artKitId, RunEnd } from '@qoti/art';
import { content } from '@qoti/content';
import { DECOR_ROTATIONS, type DecorView, type EntityId } from '@qoti/sim';
import { placeHash } from '../state/placeHash';
import { fpToWorld } from './coords';

/** The kits that stand in runs, a tile along x with their ends at a half either way. */
export const RUN_KITS: ReadonlySet<string> = new Set(['fence', 'iron-railing', 'low-wall']);
/** What a run may end at without looking unfinished: a gate's posts, half a tile either way. */
const GATE_KITS: ReadonlySet<string> = new Set(['garden-gate']);

/** How near two ends must be to be one place, in tiles. */
const NEAR = 0.16;
/** How straight two pieces must lie to be one line (the cosine of the angle between them). */
const STRAIGHT = 0.94;
const CELL = 0.5;

export interface RunPiece {
  /** A hash of where the run's first piece (its oldest) stands: the same for the whole run. */
  run: number;
  /** Where that first piece stands, in tiles. */
  first: readonly [number, number];
  /** Its end at -x and its end at +x, in its own space. */
  left: RunEnd;
  right: RunEnd;
  /** For a gate: the kit of the run it opens in (the older of two), or none. */
  opens?: string;
}

interface End {
  piece: DecorView;
  /** The piece's index among those in runs, or -1 for a gate. */
  of: number;
  side: 0 | 1;
  x: number;
  z: number;
  /** The way the piece runs from this end toward its middle. */
  dx: number;
  dz: number;
}

/** The kit a def draws with, once a def. */
const kitOf = new Map<string, string>();
export function runKit(defId: string): string {
  let k = kitOf.get(defId);
  if (k === undefined) {
    const def = content.decorById.get(defId);
    kitOf.set(defId, (k = def ? artKitId(def.art) : ''));
  }
  return k;
}

/** Every piece that stands in a run, by its id. */
export function runsOf(decor: Iterable<DecorView>): Map<EntityId, RunPiece> {
  const pieces: DecorView[] = [];
  const cells = new Map<number, End[]>();
  const cellOf = (x: number, z: number): number => Math.floor(z / CELL) * 4096 + Math.floor(x / CELL);
  const ends: [End, End][] = [];
  const gates: [End, End][] = [];
  for (const piece of decor) {
    const kit = runKit(piece.def);
    const gate = GATE_KITS.has(kit);
    if (!gate && !RUN_KITS.has(kit)) continue;
    const of = gate ? -1 : pieces.push(piece) - 1;
    const a = (piece.rot * 2 * Math.PI) / DECOR_ROTATIONS;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const [x, z] = [fpToWorld(piece.fx), fpToWorld(piece.fz)];
    const pair = ([-1, 1] as const).map((k, side): End => ({
      piece,
      of,
      side: side as 0 | 1,
      x: x + c * 0.5 * k,
      z: z + s * 0.5 * k,
      dx: -c * k,
      dz: -s * k,
    })) as [End, End];
    (gate ? gates : ends).push(pair);
    for (const e of pair) {
      const key = cellOf(e.x, e.z);
      const list = cells.get(key);
      if (list) list.push(e);
      else cells.set(key, [e]);
    }
  }
  // Joined ends make one run of two.
  const root = pieces.map((_, i) => i);
  const find = (i: number): number => {
    while (root[i] !== i) i = root[i] = root[root[i]!]!;
    return i;
  };
  const does: [RunEnd, RunEnd][] = pieces.map(() => [RunEnd.stop, RunEnd.stop]);
  pieces.forEach((piece, i) => {
    for (const side of [0, 1] as const) {
      const e = ends[i]![side];
      let turns = false;
      let straight = false;
      let gate = false;
      // Of the ends that meet here the oldest piece's leads: it builds the post or the corner they share.
      let leads = true;
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const o of cells.get(cellOf(e.x + k * CELL, e.z + j * CELL)) ?? []) {
            if (o.piece === piece || Math.hypot(o.x - e.x, o.z - e.z) > NEAR) continue;
            if (o.of < 0) {
              gate = true;
              continue;
            }
            if (o.piece.def !== piece.def) continue;
            // Two pieces laid on top of each other are not a corner.
            const cos = -(o.dx * e.dx + o.dz * e.dz);
            if (cos < -STRAIGHT) continue;
            if (cos > STRAIGHT) straight = true;
            else turns = true;
            if (o.piece.id < piece.id) leads = false;
            const [a, b] = [find(i), find(o.of)];
            // The older piece leads: a run keeps its kind as it is drawn on, whichever way it grows.
            if (a !== b) {
              if (pieces[a]!.id < pieces[b]!.id) root[b] = a;
              else root[a] = b;
            }
          }
      does[i]![side] = turns
        ? leads
          ? RunEnd.corner
          : RunEnd.cornerFollow
        : straight
          ? leads
            ? RunEnd.lead
            : RunEnd.follow
          : gate
            ? RunEnd.gate
            : RunEnd.stop;
    }
  });
  const out = new Map<EntityId, RunPiece>();
  pieces.forEach((piece, i) => {
    const first = pieces[find(i)]!;
    out.set(piece.id, {
      run: placeHash(first.fx, first.fz),
      first: [fpToWorld(first.fx), fpToWorld(first.fz)],
      left: does[i]![0],
      right: does[i]![1],
    });
  });
  // A gate wears the run it opens in: the oldest piece at either of its ends says which.
  for (const pair of gates) {
    const beside = pair.map((e) => {
      let found: End | null = null;
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const o of cells.get(cellOf(e.x + k * CELL, e.z + j * CELL)) ?? [])
            if (
              o.of >= 0 &&
              Math.hypot(o.x - e.x, o.z - e.z) <= NEAR &&
              (!found || o.piece.id < found.piece.id)
            )
              found = o;
      return found as End | null;
    });
    const by = beside.filter((o): o is End => !!o).sort((a, b) => a.piece.id - b.piece.id)[0];
    if (!by) continue;
    const { run, first } = out.get(by.piece.id)!;
    out.set(pair[0].piece.id, {
      run,
      first,
      left: beside[0] ? RunEnd.gate : RunEnd.stop,
      right: beside[1] ? RunEnd.gate : RunEnd.stop,
      opens: runKit(by.piece.def),
    });
  }
  return out;
}
