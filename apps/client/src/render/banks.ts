import { MAP_SIZE, Water } from '@qoti/sim';
import { hash2 } from './coords';
import { riverOfLayer } from './river';

/**
 * The character of a bank, from the map alone (the same on both seats, no state): where a
 * river bends, which side is the inside (slack water, where reeds gather in beds) and which the
 * outside (the current scours it to shingle and pebbles); and on a pond, the one side its reed bed
 * keeps to. Everything else on a bank is grass down to the water.
 */

const N = MAP_SIZE;

/** The share of water round a land tile on a straight bank (the 21 tiles within 2.5 tiles). */
const STRAIGHT = 8 / 21;
/** A bank this far below straight is a bend's outside (the land is gathered up past zero). */
export const OUTSIDE = -0.05;
/** The soft noise over which a bank is a reed bed (lowered on a bend's inside). */
const BED = 0.7;
/** Along a pond's bed side the bed stands in stretches: so many tiles of every cycle. */
const POND_BED = 4;
const POND_CYCLE = 6;
/** The soft noise over which a bend's outside is shingle (and its stretches of sand). */
const SHINGLE = 0.3;
/** A reed bed's clump: five to twelve reeds. */
export const CLUMP_MIN = 5;
export const CLUMP_MAX = 12;

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Smooth value noise in tiles (0 to 1), as `ground.ts`'s patch, kept here so the two stay apart. */
function soft(x: number, z: number, scale: number, salt: number): number {
  const fx = x / scale;
  const fz = z / scale;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const ux = fx - ix;
  const uz = fz - iz;
  const sx = ux * ux * (3 - 2 * ux);
  const sz = uz * uz * (3 - 2 * uz);
  const a = hash2(ix, iz, salt);
  const b = hash2(ix + 1, iz, salt);
  const c = hash2(ix, iz + 1, salt);
  const d = hash2(ix + 1, iz + 1, salt);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function wet(water: ArrayLike<number>, x: number, z: number): number {
  if (x < 0 || z < 0 || x >= N || z >= N) return 0;
  return water[z * N + x]!;
}

export type BankKind = 'none' | 'river' | 'pond';

/** Whether a land tile is a bank (water among its eight neighbors), and of what. */
export function bankKind(water: ArrayLike<number>, x: number, z: number): BankKind {
  if (wet(water, x, z)) return 'none';
  let kind: BankKind = 'none';
  for (let dz = -1; dz <= 1; dz++)
    for (let dx = -1; dx <= 1; dx++) {
      const w = wet(water, x + dx, z + dz);
      if (w === Water.river || w === Water.riverDeep) return 'river';
      if (w) kind = 'pond';
    }
  return kind;
}

/** Whether the river lies square beside a tile (not only across a corner of it). */
function besideRiver(water: ArrayLike<number>, x: number, z: number): boolean {
  for (const [dx, dz] of SIDES) {
    const w = wet(water, x + dx, z + dz);
    if (w === Water.river || w === Water.riverDeep) return true;
  }
  return false;
}

/**
 * How a river bank curves at a land tile: the share of water within 2.5 tiles against a straight
 * bank's. Above zero the land juts into the water (the inside of a bend), below it the water cuts
 * into the land (the outside).
 */
export function bendAt(water: ArrayLike<number>, x: number, z: number): number {
  let n = 0;
  let of = 0;
  for (let dz = -2; dz <= 2; dz++)
    for (let dx = -2; dx <= 2; dx++) {
      // Off the map counts for nothing either way, so the map's edge is no bend.
      if (dx * dx + dz * dz > 6.25 || x + dx < 0 || z + dz < 0 || x + dx >= N || z + dz >= N) continue;
      of++;
      // The river's own water only: a pond dug beside it never turns a bank to shingle.
      const w = wet(water, x + dx, z + dz);
      if (w === Water.river || w === Water.riverDeep) n++;
    }
  return n / of - STRAIGHT;
}

const still = (w: number): boolean => w === Water.pond || w === Water.canal;

/**
 * A pond's own corner, found from any of its water tiles: slide west and north while the water goes
 * on. The same tile for every tile of a plain pond, so the whole pond agrees on its bed's side.
 */
function pondAnchor(water: ArrayLike<number>, x: number, z: number): number {
  for (let step = 0; step < 32; step++) {
    let moved = false;
    while (still(wet(water, x - 1, z))) {
      x--;
      moved = true;
    }
    while (still(wet(water, x, z - 1))) {
      z--;
      moved = true;
    }
    if (!moved) break;
  }
  return z * N + x;
}

/**
 * Whether a bank tile stands in a reed bed: on a river, in soft stretches gathered on the insides
 * of bends (never on an outside); on a pond, along the one side its bed keeps to.
 */
export function reedBed(water: ArrayLike<number>, x: number, z: number): boolean {
  const kind = bankKind(water, x, z);
  if (kind === 'none') return false;
  if (kind === 'pond') {
    for (let side = 0; side < 4; side++) {
      const [dx, dz] = SIDES[side]!;
      // A bank tile with the pond on that side of it, on the shore the pond keeps its bed on.
      if (!still(wet(water, x + dx, z + dz))) continue;
      const a = pondAnchor(water, x + dx, z + dz);
      if (Math.min(3, Math.floor(hash2(a % N, Math.floor(a / N), 175) * 4)) !== side) continue;
      // In stretches along that side: four tiles of every six, from an offset of the pond's own.
      const along = dx !== 0 ? z : x;
      const offset = Math.floor(hash2(a % N, Math.floor(a / N), 177) * POND_CYCLE);
      return (along + offset) % POND_CYCLE < POND_BED;
    }
    return false;
  }
  const bend = bendAt(water, x, z);
  if (bend < OUTSIDE) return false;
  return soft(x, z, 4.5, 171) + Math.max(0, bend) * 9 > BED;
}

/** A pond's reach (its tiles' box) and the end its duckweed drifts to (the box's own side, picked by the pond). */
export interface PondBox {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  end: 0 | 1 | 2 | 3;
}

/** The pond (or canal) a still tile is part of, by walking its water. */
export function pondBox(water: ArrayLike<number>, x: number, z: number): PondBox | null {
  if (!still(wet(water, x, z))) return null;
  const seen = new Set([z * N + x]);
  const list = [z * N + x];
  const box = { x0: x, z0: z, x1: x, z1: z };
  // (A pond has at most a couple of dozen tiles; a canal is looked at for as long as this.)
  for (let k = 0; k < list.length && list.length < 200; k++) {
    const px = list[k]! % N;
    const pz = Math.floor(list[k]! / N);
    box.x0 = Math.min(box.x0, px);
    box.x1 = Math.max(box.x1, px);
    box.z0 = Math.min(box.z0, pz);
    box.z1 = Math.max(box.z1, pz);
    for (const [dx, dz] of SIDES) {
      const i = (pz + dz) * N + px + dx;
      if (seen.has(i) || !still(wet(water, px + dx, pz + dz))) continue;
      seen.add(i);
      list.push(i);
    }
  }
  const h = hash2(box.x0 + box.x1, box.z0 + box.z1, 178);
  // Along its longer side, so there is open water at the other end.
  const wide = box.x1 - box.x0 >= box.z1 - box.z0;
  return { ...box, end: wide ? (h < 0.5 ? 0 : 1) : h < 0.5 ? 2 : 3 };
}

/** How thick the duckweed lies at a point of a pond, 0 to 1: closed at its one end, open water at the other. */
export function duckweedAt(p: PondBox, x: number, z: number): number {
  const u = (x - p.x0) / (p.x1 + 1 - p.x0);
  const v = (z - p.z0) / (p.z1 + 1 - p.z0);
  const t = p.end === 0 ? 1 - u : p.end === 1 ? u : p.end === 2 ? 1 - v : v;
  const e = (t + (soft(x, z, 1.1, 179) - 0.5) * 0.3 - 0.62) / 0.3;
  return e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e);
}

/** The reeds in a bed tile's clump (five to twelve), or none off a bed. */
export function reedClump(water: ArrayLike<number>, x: number, z: number): number {
  if (!reedBed(water, x, z)) return 0;
  return CLUMP_MIN + Math.floor(hash2(x, z, 172) * (CLUMP_MAX - CLUMP_MIN + 1));
}

/** Whether a river bank tile is shingle: on a bend's outside, in stretches. */
function shingleBank(water: ArrayLike<number>, x: number, z: number): boolean {
  if (bankKind(water, x, z) !== 'river' || !besideRiver(water, x, z)) return false;
  return bendAt(water, x, z) < OUTSIDE && soft(x, z, 3, 181) > SHINGLE;
}

/**
 * Whether a tile shows shingle at its waterline: a shingle bank, or river water beside one (so the
 * ground's paint, sampled between tile middles, runs the strip across the waterline). Ponds never, and
 * never a river on its course: that has shoals of its own shape (`river.ts`).
 */
export function shingleAt(water: ArrayLike<number> & object, x: number, z: number): boolean {
  if (riverOfLayer(water)) return false;
  const own = wet(water, x, z);
  if (!own) return shingleBank(water, x, z);
  if (own !== Water.river && own !== Water.riverDeep) return false;
  for (const [dx, dz] of SIDES)
    if (!wet(water, x + dx, z + dz) && shingleBank(water, x + dx, z + dz)) return true;
  return false;
}
