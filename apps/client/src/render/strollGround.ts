// What stands along an evening walk (docs/spec/23-two-at-the-table.md, 3): what people go round, and what
// is tall enough to stand between an eye and the street. Sizes are measured from the kits as they are
// drawn, once a kind, so a new piece or a new tree needs no line here.
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP, treeSpecies, treeStage } from '@qoti/sim';
import type { BufferGeometry } from 'three';
import type { Tall } from '../input/stroll';
import type { Mirror } from '../state/mirror';
import { decorGeometry, treeGeometry } from './kitGeometry';
import type { InTheWay } from './strollPath';

/** Under this height a thing is stepped over or walked on: a rug, fallen leaves, a stone in the path. */
const STEP_OVER = 0.07;
/** The heights an eye is at on a walk, a little under and over the camera's own (tiles). */
const EYE_FROM = 0.4;
const EYE_TO = 0.86;
/** How near the way a piece must be to matter to the feet, and to the eye (tiles). */
const BY_FEET = 0.95;
const BY_EYE = 3;
/** And round the seat at the end, where the camera looks about for a view of it. */
const BY_SEAT = 6;

interface Size {
  /** Half its width at the foot and at the height of an eye; 0 where there is nothing of it there. */
  foot: number;
  eye: number;
}

const sizes = new Map<string, Size>();

/** How wide a shape is at the foot and at an eye's height. */
export function sizeOf(g: BufferGeometry): Size {
  const p = g.getAttribute('position');
  let foot = 0;
  let eye = 0;
  let top = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const r = Math.hypot(p.getX(i), p.getZ(i));
    if (y > top) top = y;
    if (y < 0.3 && r > foot) foot = r;
    if (y > EYE_FROM && y < EYE_TO && r > eye) eye = r;
  }
  return { foot: top > STEP_OVER ? foot : 0, eye };
}

function sized(key: string, make: () => BufferGeometry): Size {
  let s = sizes.get(key);
  if (!s) sizes.set(key, (s = sizeOf(make())));
  return s;
}

const FLAT: ReadonlySet<string> = new Set(['floor', 'fence', 'hedge', 'wall', 'gate']);

/** What stands by a way: what the two of you go round, and what the camera looks past. */
export function standsBy(
  m: Pick<Mirror, 'decor' | 'layers'>,
  way: readonly number[],
): { round: InTheWay[]; talls: Tall[]; key: string } {
  const near = new Map<number, number>();
  for (const [i, t] of way.entries()) {
    const R = i === way.length - 1 ? BY_SEAT : BY_EYE;
    const x = t % MAP_SIZE;
    const z = (t - x) / MAP_SIZE;
    for (let dz = -R; dz <= R; dz++)
      for (let dx = -R; dx <= R; dx++) {
        const tx = x + dx;
        const tz = z + dz;
        if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) continue;
        const i = tz * MAP_SIZE + tx;
        const d = Math.max(Math.abs(dx), Math.abs(dz));
        if (d < (near.get(i) ?? 99)) near.set(i, d);
      }
  }
  const round: InTheWay[] = [];
  const talls: Tall[] = [];
  const key: string[] = [];
  for (const d of m.decor.values()) {
    const x = d.fx / TILE_FP;
    const z = d.fz / TILE_FP;
    const off = near.get(Math.floor(z) * MAP_SIZE + Math.floor(x));
    if (off === undefined) continue;
    const def = content.decorById.get(d.def);
    const flat = def?.tags.some((t) => FLAT.has(t)) ?? false;
    const s = sized(d.def, () => decorGeometry(d.def));
    if (off <= 1 && !flat && s.foot > 0 && nearWay(way, x, z) < BY_FEET)
      round.push({ x, z, r: Math.min(0.34, s.foot) });
    if (s.eye > 0) talls.push({ x, z, r: s.eye });
    key.push(`${d.id}`);
  }
  for (const [i] of near) {
    const v = m.layers.tree[i] ?? 0;
    if (!v) continue;
    const s = sized(`tree:${treeSpecies(v)}:${treeStage(v)}`, () =>
      treeGeometry(treeSpecies(v), treeStage(v)),
    );
    if (s.eye > 0) talls.push({ x: (i % MAP_SIZE) + 0.5, z: Math.floor(i / MAP_SIZE) + 0.5, r: s.eye });
    key.push(`t${i}.${v}`);
  }
  return { round, talls, key: key.join(',') };
}

/** How far a point is from the middle of the nearest tile of a way. */
function nearWay(way: readonly number[], x: number, z: number): number {
  let best = Infinity;
  for (const t of way) {
    const tx = (t % MAP_SIZE) + 0.5;
    const tz = Math.floor(t / MAP_SIZE) + 0.5;
    best = Math.min(best, Math.max(Math.abs(tx - x), Math.abs(tz - z)));
  }
  return best;
}
