// Where the marks stand that the river, the wood and the hill leave in autumn, on the very tiles they mean to
// have: worked out from the move and the map alone, so both laptops find the same stake in the same grass.
// Pure; `layers/wilds.ts` draws it.
import { WILD_PARTS } from '@qoti/content';
import { MAP_SIZE, type WildMove } from '@qoti/sim';
import { along, contour, type Loop } from './contour';
import { hash2 } from './coords';

const S = MAP_SIZE;

export interface SignReader {
  water(x: number, z: number): number;
}

/** One mark, stood on the ground. */
export interface Sign {
  kind: 'stake';
  x: number;
  z: number;
  /** Which of its shapes, and how big. */
  seed: number;
  scale: number;
}

export interface Signs {
  marks: Sign[];
  /** Lines of light lying on the ground: along the water's new edge. */
  lines: Loop[];
  /** The tiles inside them, for the faint light over the ground that is to go. */
  tiles: number[];
}

/** Steps between two stakes along a line. */
const STAKES = 0.46;

type Moved = Pick<WildMove, 'power' | 'turn' | 'tiles' | 'parts' | 'tile' | 'standing'>;

/** The tiles of a move that become one of these. */
export function tilesOf(move: Pick<WildMove, 'tiles' | 'parts'>, ...parts: number[]): number[] {
  return move.tiles.filter((_, k) => parts.includes(move.parts[k]!));
}

function boxOf(tiles: readonly number[]): [number, number, number, number] {
  let x0 = S;
  let z0 = S;
  let x1 = 0;
  let z1 = 0;
  for (const t of tiles) {
    x0 = Math.min(x0, t % S);
    x1 = Math.max(x1, t % S);
    z0 = Math.min(z0, Math.floor(t / S));
    z1 = Math.max(z1, Math.floor(t / S));
  }
  return [x0, z0, x1, z1];
}

/** The river's: stakes of ice-pale light along the line its water will come to, and a breath of it inside. */
function stakes(m: SignReader, tiles: readonly number[]): Signs {
  const out: Signs = { marks: [], lines: [], tiles: [...tiles] };
  if (tiles.length === 0) return out;
  const mine = new Set(tiles);
  const has = (x: number, z: number): boolean => mine.has(z * S + x);
  for (const loop of contour(has, boxOf(tiles), 3, 0.42)) {
    // Only where it will come up against land: on the river's side there is nothing to mark.
    let run: Loop = [];
    for (const p of along(loop, STAKES)) {
      // (Outward is whichever side of the line is not marked.)
      const side = has(Math.floor(p.x + p.dz * 0.3), Math.floor(p.z - p.dx * 0.3)) ? -1 : 1;
      const ox = Math.floor(p.x + p.dz * 0.55 * side);
      const oz = Math.floor(p.z - p.dx * 0.55 * side);
      if (m.water(ox, oz)) {
        if (run.length > 1) out.lines.push(run);
        run = [];
        continue;
      }
      run.push([p.x, p.z]);
      const k = out.marks.length;
      const h = hash2(Math.round(p.x * 16), Math.round(p.z * 16), 501);
      out.marks.push({
        kind: 'stake',
        x: p.x + (h - 0.5) * 0.12,
        z: p.z + (hash2(Math.round(p.x * 16), Math.round(p.z * 16), 502) - 0.5) * 0.12,
        seed: k % 5,
        scale: 0.7 + h * 0.75,
      });
    }
    if (run.length > 1) out.lines.push(run);
  }
  return out;
}

const NOTHING: Signs = { marks: [], lines: [], tiles: [] };

/** What stands on the ground for a move that is still to come. */
export function signsOf(m: SignReader, move: Moved): Signs {
  if (move.standing !== 'foretold') return NOTHING;
  if (move.power === 'river') return stakes(m, tilesOf(move, WILD_PARTS.river));
  return NOTHING;
}
