// Where a cat has got to on a fine day: the top of a warm wall, or the ridge of somebody's roof. Pure but for the
// kits' own geometry (a wall's top and a ridge's end are read off what is drawn), and seeded by the day, so
// both seats see the same cat on the same wall. The pets layer draws them.
import { decorGeometry, decorMatrix } from './kitGeometry';
import { hash2 } from './coords';
import { gableOf } from './layers/birds';
import type { LayerContext } from './layers/types';
import { Vector3 } from 'three';

type Mirror = LayerContext['mirror'];

/** A cat, where it lies and which way it faces; its look by the seed (kits/cats.ts: pose and coat). */
export interface SunnyCat {
  x: number;
  y: number;
  z: number;
  heading: number;
  seed: number;
}

/** The walls a cat can lie along. */
export const CAT_WALLS: readonly string[] = ['low-wall', 'stone-wall', 'sitting-wall', 'sitting-wall-mead'];

/** The sun is out and warm enough: spring to the middle of autumn, late morning until the shadows are long. */
export function catWeather(season: number, day: number, hour: number, dry: boolean): boolean {
  return dry && hour >= 9.5 && hour < 17.5 && (season < 2 || (season === 2 && day <= 4));
}

const tops = new Map<string, number>();
/** How high a wall's top is over its foot, by its middle (tiles). */
export function wallTop(def: string): number {
  let t = tops.get(def);
  if (t === undefined) {
    const p = decorGeometry(def).getAttribute('position');
    t = 0;
    for (let i = 0; i < p.count; i++)
      if (Math.abs(p.getX(i)) < 0.22 && Math.abs(p.getZ(i)) < 0.22) t = Math.max(t, p.getY(i));
    tops.set(def, t);
  }
  return t;
}

/** The pose by the seed: cats loaf or curl up on a wall, and sit up on a roof (kits/cats.ts reads it from the seed's fourths). */
const catSeed = (u: number, poses: readonly number[]): number =>
  poses[Math.floor(u * 97) % poses.length]! * 4 + (Math.floor(u * 9973) % 4);

/** The cats about a focus, nearest first, at most `cap`: one wall in six has one on a fine day, one house in twelve. */
export function sunnyCats(m: Mirror, fx: number, fz: number, day: number, cap: number): SunnyCat[] {
  const out: (SunnyCat & { d: number })[] = [];
  const v = new Vector3();
  for (const [id, d] of m.decor) {
    if (!CAT_WALLS.includes(d.def) || hash2(Number(id), day, 1051) >= 1 / 6) continue;
    v.set(0, wallTop(d.def), 0).applyMatrix4(decorMatrix(m, d.fx, d.fz, d.rot));
    const far = Math.hypot(v.x - fx, v.z - fz);
    if (far > 26) continue;
    const u = hash2(Number(id), day, 1061);
    // Along the wall, which runs along its own x.
    const along = (-d.rot * 2 * Math.PI) / 64 + (u < 0.5 ? 1 : -1) * (Math.PI / 2);
    out.push({ x: v.x, y: v.y, z: v.z, heading: along, seed: catSeed(u, [1, 1, 2]), d: far });
  }
  out.sort((a, b) => a.d - b.d);
  if (out.length >= cap) return out.slice(0, cap);
  // Failing a wall, a roof: the nearest house whose turn it is.
  let near = 22;
  let house = -1;
  for (const b of m.buildings.values()) {
    const far = Math.hypot(b.x - fx, b.z - fz);
    if (far >= near || b.stage !== 'built' || hash2(b.id, day, 1063) >= 1 / 12) continue;
    near = far;
    house = b.id;
  }
  const ridge = house < 0 ? null : gableOf(m, house);
  if (ridge) {
    const u = hash2(house, day, 1069);
    out.push({ ...ridge, heading: u * 6.283, seed: catSeed(u, [0, 1]), d: near });
  }
  return out.slice(0, cap);
}
