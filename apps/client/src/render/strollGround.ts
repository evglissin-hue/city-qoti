// What stands along an evening walk (docs/spec/23-two-at-the-table.md, 3): what people go round, and what
// is tall enough to stand between an eye and the street. Sizes are measured from the kits as they are
// drawn, once a kind, so a new piece or a new tree needs no line here; a tree is the one that stands there,
// in the shape it has grown into and with its foot where it is (render/woods.ts).
import { kitById } from '@qoti/art';
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP, treeSpecies, treeStage } from '@qoti/sim';
import type { BufferGeometry } from 'three';
import type { Tall } from '../input/stroll';
import type { Mirror } from '../state/mirror';
import { decorGeometry } from './kitGeometry';
import type { InTheWay } from './strollPath';
import { treeDefOf } from './treeTable';
import { shapeAt, standing, trunkAt } from './woods';

/** Under this height a thing is stepped over or walked on: a rug, fallen leaves, a stone in the path. */
const STEP_OVER = 0.07;
/** The heights of somebody's head and shoulders: a bough there is walked round, as far as there is room. */
const HEAD_FROM = 0.2;
const HEAD_TO = 0.5;
const BOUGH = 0.45;
/** The heights an eye is at on a walk, a little under and over the camera's own (tiles). */
const EYE_FROM = 0.4;
const EYE_TO = 0.86;
/** How near the way a piece must be to matter to the feet, and to the eye (tiles). */
const BY_FEET = 0.95;
const BY_EYE = 3;
/** And round the seat at the end, where the camera looks about for a view of it. */
const BY_SEAT = 6;
/** Within this of the way a tree is measured as it is drawn close to, with every spray out on its boughs. */
const CLOSE_TO = 2;

interface Size {
  /** Half its width at the foot, at a head's height and at an eye's; 0 where there is nothing of it there. */
  foot: number;
  head: number;
  eye: number;
}

const sizes = new Map<string, Size>();

/** How far from its middle a shape comes between two heights: every edge that passes there, cut to them. */
function reach(g: BufferGeometry, from: number, to: number): number {
  const p = g.getAttribute('position');
  const ix = g.index;
  const n = ix ? ix.count : p.count;
  let most = 0;
  for (let i = 0; i + 2 < n; i += 3)
    for (let e = 0; e < 3; e++) {
      const a = ix ? ix.getX(i + e) : i + e;
      const b = ix ? ix.getX(i + ((e + 1) % 3)) : i + ((e + 1) % 3);
      const ay = p.getY(a);
      const by = p.getY(b);
      if ((ay < from && by < from) || (ay > to && by > to)) continue;
      const cut = (y: number, free: number): number =>
        y < from ? (from - ay) / (by - ay) : y > to ? (to - ay) / (by - ay) : free;
      for (const u of [cut(ay, 0), cut(by, 1)])
        most = Math.max(
          most,
          Math.hypot(p.getX(a) + (p.getX(b) - p.getX(a)) * u, p.getZ(a) + (p.getZ(b) - p.getZ(a)) * u),
        );
    }
  return most;
}

/** How wide a shape is at the foot, at the height of a head and at an eye's. */
export function sizeOf(g: BufferGeometry): Size {
  const p = g.getAttribute('position');
  let top = 0;
  for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i));
  return {
    foot: top > STEP_OVER ? reach(g, 0, 0.3) : 0,
    head: reach(g, HEAD_FROM, HEAD_TO),
    eye: reach(g, EYE_FROM, EYE_TO),
  };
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
  const tree = m.layers.tree;
  for (const [i, off] of near) {
    const v = tree[i] ?? 0;
    const def = v ? treeDefOf(treeSpecies(v)) : undefined;
    if (!def) continue;
    const tx = i % MAP_SIZE;
    const tz = (i - tx) / MAP_SIZE;
    const at = standing(tree, tx, tz);
    const stage = treeStage(v);
    const shape = stage === 3 ? shapeAt(at, tx, tz) : 0;
    const lod = off <= CLOSE_TO ? 'high' : 'low';
    const s = sized(`tree:${def.species}:${stage}:${shape}:${lod}`, () =>
      kitById
        .get(def.art.kit)!
        .build({ stage, seed: 17 + shape * 31 + def.species * 7, lod, params: { shape } }),
    );
    const [x, z] = trunkAt(at, tx, tz);
    if (off <= 1 && s.head > 0 && nearWay(way, x, z) < BY_FEET + s.head)
      round.push({ x, z, r: Math.min(BOUGH, s.head) });
    if (s.eye > 0) talls.push({ x, z, r: s.eye });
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
