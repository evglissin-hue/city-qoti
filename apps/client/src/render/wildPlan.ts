// Where the shyer ones are, and when: hares in the fields, a badger along the wood's edge at night, a
// hedgehog about the gardens after dark, squirrels at the foot of the trees, an otter in the river's open
// water. Pure, from the map, the calendar and a hash, as `planWildlife` is (layers/wildlife.ts, which draws
// them), so both seats find the same hedgehog under the same hedge.
import { MAP_SIZE } from '@qoti/sim';
import { hash2 } from './coords';

export type ShyKind = 'badger' | 'hare' | 'hedgehog' | 'otter' | 'squirrel';

/** What the planner reads of the map. */
export interface ShyReader {
  water(x: number, z: number): number;
  road(x: number, z: number): number;
  tree(x: number, z: number): number;
  occupant(x: number, z: number): number;
  field(x: number, z: number): boolean;
  terrain(x: number, z: number): number;
  /** Open water about a river tile: its middle and how far it reaches (waterside.ts `swimRoom`); absent in a test without a river. */
  room?(x: number, z: number): { x: number; z: number; rx: number; rz: number } | null;
}

export interface Shy {
  kind: ShyKind;
  seed: number;
  /** Where it keeps to, and the place it goes to and fro from (a trunk, the far end of a badger's round, a boxer's partner; the reach of an otter's water). */
  x: number;
  z: number;
  cx: number;
  cz: number;
  scale: number;
  /** One of a pair of hares boxing (0 or 1). */
  pair?: number;
}

export interface ShyInput {
  focusX: number;
  focusZ: number;
  hour: number;
  season: number;
  day: number;
  level: 'none' | 'some' | 'all';
  frozen?: boolean;
}

/** Most of each about the focus. */
export const SHY_CAP: Record<'none' | 'some' | 'all', Record<ShyKind, number>> = {
  none: { badger: 0, hare: 0, hedgehog: 0, otter: 0, squirrel: 0 },
  some: { badger: 1, hare: 2, hedgehog: 1, otter: 1, squirrel: 2 },
  all: { badger: 1, hare: 4, hedgehog: 2, otter: 1, squirrel: 4 },
};

/** Early spring, when hares box: the first three days of it. */
export const boxing = (season: number, day: number): boolean => season === 0 && day <= 3;

/** Who of them is about at an hour of a season. */
export function shyAbout(hour: number, season: number, day: number, frozen = false): Set<ShyKind> {
  const on = new Set<ShyKind>();
  const box = boxing(season, day);
  if ((hour >= 5 && hour < (box ? 11 : 8)) || (hour >= (box ? 15 : 17.5) && hour < 20.5)) on.add('hare');
  // Both sleep the winter away.
  if (season !== 3 && (hour >= 20.5 || hour < 4.5)) on.add('badger');
  if (season !== 3 && (hour >= 19 || hour < 5)) on.add('hedgehog');
  if (!frozen && ((hour >= 4.5 && hour < 9) || (hour >= 16.5 && hour < 21.5))) on.add('otter');
  if (hour >= 7 && hour < 18 && (season !== 3 || day % 2 === 0)) on.add('squirrel');
  return on;
}

const PLOT = 8;
const REACH = 20;
const T_GRASS = 0;
const T_MEADOW = 1;
const T_FOREST = 2;
const T_FIELD = 7;

function inMap(x: number, z: number): boolean {
  return x >= 2 && z >= 2 && x < MAP_SIZE - 2 && z < MAP_SIZE - 2;
}

function open(m: ShyReader, x: number, z: number): boolean {
  if (!inMap(x, z)) return false;
  const t = m.terrain(x, z);
  if (t !== T_GRASS && t !== T_MEADOW && t !== T_FOREST && t !== T_FIELD) return false;
  return !m.water(x, z) && !m.occupant(x, z) && !m.road(x, z) && !m.tree(x, z);
}

function near(x: number, z: number, r: number, f: (x: number, z: number) => boolean): number {
  let n = 0;
  for (let dz = -r; dz <= r; dz++)
    for (let dx = -r; dx <= r; dx++) if ((dx || dz) && inMap(x + dx, z + dz) && f(x + dx, z + dz)) n++;
  return n;
}

/** The shy ones about a focus: plots nearest first, each a seeded chance per kind. */
export function planShy(m: ShyReader, inp: ShyInput): Shy[] {
  const out: Shy[] = [];
  const cap = SHY_CAP[inp.level];
  const about = shyAbout(inp.hour, inp.season, inp.day, inp.frozen);
  if (inp.level === 'none' || !about.size) return out;
  const n: Record<ShyKind, number> = { badger: 0, hare: 0, hedgehog: 0, otter: 0, squirrel: 0 };
  const day = inp.day + inp.season * 40;
  // Each keeps its place for a part of the day.
  const watch = inp.hour < 4.5 ? 3 : inp.hour < 12 ? 0 : inp.hour < 18.5 ? 1 : 2;
  const plots: [number, number, number][] = [];
  for (let pz = Math.floor((inp.focusZ - REACH) / PLOT); pz <= Math.floor((inp.focusZ + REACH) / PLOT); pz++)
    for (
      let px = Math.floor((inp.focusX - REACH) / PLOT);
      px <= Math.floor((inp.focusX + REACH) / PLOT);
      px++
    ) {
      const dx = (px + 0.5) * PLOT - inp.focusX;
      const dz = (pz + 0.5) * PLOT - inp.focusZ;
      plots.push([px, pz, dx * dx + dz * dz]);
    }
  plots.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
  const built = (x: number, z: number): boolean => m.occupant(x, z) > 0;
  const lived = (x: number, z: number): boolean => built(x, z) || m.road(x, z) > 0;
  const tree = (x: number, z: number): boolean => m.tree(x, z) > 0;
  for (const [px, pz] of plots) {
    const h = (salt: number, i = 0): number => hash2(px * 53 + i * 7 + watch, pz * 37 + day * 5, salt);
    const tile = (salt: number, i: number): [number, number] => [
      px * PLOT + Math.floor(h(salt, i) * PLOT),
      pz * PLOT + Math.floor(h(salt + 1, i) * PLOT),
    ];
    const seed = (salt: number, i = 0): number => Math.floor(h(salt, i) * 1e6);
    if (about.has('hare') && n.hare < cap.hare && h(101) < (boxing(inp.season, inp.day) ? 0.4 : 0.2)) {
      for (let t = 0; t < 6; t++) {
        const [x, z] = tile(102, t);
        // Out in the open, well away from anybody.
        if (!open(m, x, z) || near(x, z, 1, (a, b) => !open(m, a, b)) || near(x, z, 3, lived)) continue;
        if (!m.field(x, z) && m.terrain(x, z) !== T_MEADOW && near(x, z, 4, tree) > 12) continue;
        const pair = boxing(inp.season, inp.day) && n.hare + 2 <= cap.hare;
        const [cx, cz] = [x + 0.5, z + 0.5];
        if (pair)
          for (const k of [0, 1])
            out.push({ kind: 'hare', seed: seed(104), x: cx, z: cz, cx, cz, scale: 1 + 0.08 * k, pair: k });
        else {
          const a = h(105) * Math.PI * 2;
          out.push({
            kind: 'hare',
            seed: seed(104),
            x: cx,
            z: cz,
            cx: cx + Math.sin(a) * 5,
            cz: cz + Math.cos(a) * 5,
            scale: 1,
          });
        }
        n.hare += pair ? 2 : 1;
        break;
      }
    }
    if (about.has('badger') && n.badger < cap.badger && h(111) < 0.22) {
      for (let t = 0; t < 10; t++) {
        const [x, z] = tile(112, t);
        if (!open(m, x, z) || near(x, z, 1, tree) || near(x, z, 3, tree) < 4 || near(x, z, 2, lived))
          continue;
        // A round of its own along the edge: the way that stays clearest.
        let best: [number, number] | null = null;
        for (let k = 0; k < 8 && !best; k++) {
          const a = (Math.floor(h(114, k) * 8) / 8) * Math.PI * 2;
          const len = 4 + Math.floor(h(115, k) * 3);
          let ok = true;
          for (let s = 1; s <= len && ok; s++)
            ok = open(m, Math.floor(x + 0.5 + Math.sin(a) * s), Math.floor(z + 0.5 + Math.cos(a) * s));
          if (ok) best = [x + 0.5 + Math.sin(a) * len, z + 0.5 + Math.cos(a) * len];
        }
        if (!best) continue;
        out.push({
          kind: 'badger',
          seed: seed(116),
          x: x + 0.5,
          z: z + 0.5,
          cx: best[0],
          cz: best[1],
          scale: 0.95 + h(117) * 0.12,
        });
        n.badger++;
        break;
      }
    }
    if (about.has('hedgehog') && n.hedgehog < cap.hedgehog && h(121) < (inp.season === 2 ? 0.45 : 0.3)) {
      for (let t = 0; t < 10; t++) {
        const [x, z] = tile(122, t);
        // On the grass by somebody's wall, never on the road.
        if (!open(m, x, z) || !near(x, z, 1, built) || near(x, z, 1, (a, b) => open(m, a, b)) < 2) continue;
        out.push({
          kind: 'hedgehog',
          seed: seed(124),
          x: x + 0.5,
          z: z + 0.5,
          cx: x + 0.5,
          cz: z + 0.5,
          scale: 0.9 + h(125) * 0.25,
        });
        n.hedgehog++;
        break;
      }
    }
    if (about.has('squirrel') && n.squirrel < cap.squirrel && h(131) < 0.35) {
      for (let t = 0; t < 8; t++) {
        const [x, z] = tile(132, t);
        if (!open(m, x, z)) continue;
        // One trunk beside it to go up, and not the deep of a wood, where nobody would see it.
        const trees = near(x, z, 1, tree);
        if (trees < 1 || trees > 4 || near(x, z, 1, (a, b) => m.water(a, b) > 0)) continue;
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          if (!inMap(x + dx, z + dz) || !tree(x + dx, z + dz)) continue;
          out.push({
            kind: 'squirrel',
            seed: seed(134),
            x: x + 0.5,
            z: z + 0.5,
            cx: x + dx,
            cz: z + dz,
            scale: 1,
          });
          n.squirrel++;
          break;
        }
        if (n.squirrel && out[out.length - 1]?.kind === 'squirrel') break;
      }
    }
    if (about.has('otter') && m.room && n.otter < cap.otter && h(141) < 0.3) {
      for (let t = 0; t < 10; t++) {
        const [x, z] = tile(142, t);
        if (!inMap(x, z) || m.water(x, z) !== 1) continue;
        const r = m.room(x, z);
        if (!r || Math.min(r.rx, r.rz) < 0.35) continue;
        out.push({
          kind: 'otter',
          seed: seed(144),
          x: r.x,
          z: r.z,
          cx: Math.min(1.6, r.rx),
          cz: Math.min(1.6, r.rz),
          scale: 1,
        });
        n.otter++;
        break;
      }
    }
  }
  return out;
}
