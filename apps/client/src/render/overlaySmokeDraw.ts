// The Smoke overlay (docs/build/i4-wave-notes.md, Rulings 21 and 22): where the works' smoke drifts
// today, as a gray-brown wash, and which way the wind is taking it, as arrows on the ground. Worked
// out from the Mirror's views alone (each building's `smoke`, 0 to 100, and the day's wind), with the
// plume's shape the sim's charm reads (systems/steam `smokeAt`): a plume runs downwind from the
// footprint's middle for a length set by the wind's strength, spreads as it goes, fades to nothing at
// its end, and lies nowhere upwind. Here the stack's value is a share, `smoke / 100`.
import { content } from '@qoti/content';
import { footprintSize, MAP_SIZE, type MapReader } from '@qoti/sim';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { drapeTiles, groundY, mergeDrapes, type Rgba } from './drape';

const S = MAP_SIZE;

/** The wash: a gray brown, as coal smoke lies on grass. */
export const SMOKE_WASH_COLOR = 0x6b5d52;
/** The wash's strongest alpha, at a stack of smoke 100. */
export const SMOKE_WASH_ALPHA = 0.55;
/** The wind's arrows: a paler, warmer brown, so they read over the wash and on bare ground. */
export const SMOKE_ARROW_COLOR = 0xe8dcc8;
export const SMOKE_ARROW_ALPHA = 0.9;
/** Tiles upwind of a stack the arrow's middle sits. */
export const SMOKE_ARROW_UPWIND = 3;
/** An arrow's length in tiles by the wind's strength (still to a gale). */
export const SMOKE_ARROW_LENGTH: readonly number[] = [1.6, 2.2, 2.8, 3.4];
/** The arrow's shaft half width and its head's half width, in tiles. */
const SHAFT_HALF = 0.1;
const HEAD_HALF = 0.4;
/** The head's share of the arrow's length. */
const HEAD_SHARE = 0.4;
/** The same cap on works the sim's charm reads (sorted by tile, so every seat counts the same). */
export const MAX_WORKS = 64;
/** A plume's length by the wind's strength (still to a gale), permille of content's `plumeLength`. */
export const PLUME_LENGTH_BY_STRENGTH: readonly number[] = [500, 750, 1000, 1250];
/** How far above the ground the arrows lie. */
const ARROW_LIFT = 0.08;

const DIAG = Math.SQRT1_2;
/** Unit steps for the eight directions the wind blows toward (0 north, i.e. -z, then clockwise). */
export const DIR_X: readonly number[] = [0, DIAG, 1, DIAG, 0, -DIAG, -1, -DIAG];
export const DIR_Z: readonly number[] = [-1, -DIAG, 0, DIAG, 1, DIAG, 0, -DIAG];

/** The day's wind, as the weather view carries it. */
export interface Wind {
  dir: number;
  strength: number;
}

/** What a works needs to throw a plume. */
export interface SmokeSource {
  id: number;
  def: string;
  x: number;
  z: number;
  rot: number;
  smoke?: number;
}

/** A works with smoke today: its stack and its share at the stack (0 to 1). */
export interface Works {
  id: number;
  sx: number;
  sz: number;
  share: number;
}

/** The plume's numbers read from content, falling back to the steam works' own if a field is missing. */
function plumeLengthTiles(): number {
  return (content.steam as { plumeLength?: number }).plumeLength ?? 10;
}
function plumeSpread(): number {
  return (content.steam as { plumeSpread?: number }).plumeSpread ?? 3;
}

function clampDir(dir: number): number {
  return ((Math.round(dir) % 8) + 8) % 8;
}

/** A plume's length in tiles on a day with this wind. */
export function plumeLength(wind: Wind): number {
  const k = PLUME_LENGTH_BY_STRENGTH[Math.max(0, Math.min(3, Math.round(wind.strength)))]!;
  return (plumeLengthTiles() * k) / 1000;
}

/** Half the plume's width this far downwind (it spreads as it goes). */
export function halfWidth(along: number, length: number): number {
  return 0.5 + (plumeSpread() * along) / length;
}

/** The middle of a building's footprint, in tiles. */
export function stack(b: SmokeSource): [number, number] {
  const def = content.buildingById.get(b.def);
  const [w, d] = def ? footprintSize(def, b.rot as 0 | 1 | 2 | 3) : [1, 1];
  return [b.x + w / 2, b.z + d / 2];
}

/** The works with smoke today, at most MAX_WORKS, in tile order (ties by id). */
export function smokingWorks(buildings: Iterable<SmokeSource>): Works[] {
  const list: { tile: number; w: Works }[] = [];
  for (const b of buildings) {
    if (!b.smoke || b.smoke <= 0) continue;
    const [sx, sz] = stack(b);
    list.push({
      tile: Math.floor(sz) * S + Math.floor(sx),
      w: { id: b.id, sx, sz, share: Math.min(100, b.smoke) / 100 },
    });
  }
  list.sort((a, b) => a.tile - b.tile || a.w.id - b.w.id);
  return list.slice(0, MAX_WORKS).map((e) => e.w);
}

/** The tiles a plume may touch, as [x0, z0, x1, z1] inclusive, clipped to the map. */
export function plumeRect(w: Works, wind: Wind): [number, number, number, number] {
  const dir = clampDir(wind.dir);
  const length = plumeLength(wind);
  const ex = w.sx + DIR_X[dir]! * length;
  const ez = w.sz + DIR_Z[dir]! * length;
  const pad = plumeSpread() + 1.5;
  return [
    Math.max(0, Math.floor(Math.min(w.sx, ex) - pad)),
    Math.max(0, Math.floor(Math.min(w.sz, ez) - pad)),
    Math.min(S - 1, Math.ceil(Math.max(w.sx, ex) + pad)),
    Math.min(S - 1, Math.ceil(Math.max(w.sz, ez) + pad)),
  ];
}

/** One works' share over a tile, 0 to its stack share (nothing upwind, nothing past the end). */
function plumeShare(w: Works, wind: Wind, x: number, z: number): number {
  const dir = clampDir(wind.dir);
  const length = plumeLength(wind);
  const vx = x + 0.5 - w.sx;
  const vz = z + 0.5 - w.sz;
  const ux = DIR_X[dir]!;
  const uz = DIR_Z[dir]!;
  const along = vx * ux + vz * uz;
  if (along < 0 || along >= length) return 0;
  const across = Math.abs(vx * uz - vz * ux);
  const side = 1 - across / (halfWidth(along, length) + 1);
  if (side <= 0) return 0;
  return (w.share * (length - along) * side) / length;
}

/** The smoke over a tile, 0 to 1: every plume added, clamped. */
export function smokeShare(works: readonly Works[], wind: Wind, x: number, z: number): number {
  let total = 0;
  for (const w of works) total += plumeShare(w, wind, x, z);
  return Math.min(1, total);
}

/**
 * Every tile with smoke, with its share. Only the plumes' own rects are scanned, so nothing
 * smoking costs nothing.
 */
export function smokeTiles(works: readonly Works[], wind: Wind): { x: number; z: number; share: number }[] {
  if (works.length === 0) return [];
  const sums = new Map<number, number>();
  for (const w of works) {
    const [x0, z0, x1, z1] = plumeRect(w, wind);
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const s = plumeShare(w, wind, x, z);
        if (s > 0) sums.set(z * S + x, (sums.get(z * S + x) ?? 0) + s);
      }
  }
  const out: { x: number; z: number; share: number }[] = [];
  for (const [t, s] of [...sums].sort((a, b) => a[0] - b[0]))
    out.push({ x: t % S, z: Math.floor(t / S), share: Math.min(1, s) });
  return out;
}

/** The ground arrow for one wind, as flat triangles: [x, z] corner triples, tail to head. */
export function windArrow(cx: number, cz: number, wind: Wind): [number, number][][] {
  const dir = clampDir(wind.dir);
  const len = SMOKE_ARROW_LENGTH[Math.max(0, Math.min(3, Math.round(wind.strength)))]!;
  const ux = DIR_X[dir]!;
  const uz = DIR_Z[dir]!;
  // Perpendicular, to the wind's right.
  const px = -uz;
  const pz = ux;
  const at = (along: number, side: number): [number, number] => [
    cx + ux * along + px * side,
    cz + uz * along + pz * side,
  ];
  const tail = -len / 2;
  const neck = len / 2 - len * HEAD_SHARE;
  const tip = len / 2;
  return [
    [at(tail, -SHAFT_HALF), at(neck, -SHAFT_HALF), at(tail, SHAFT_HALF)],
    [at(tail, SHAFT_HALF), at(neck, -SHAFT_HALF), at(neck, SHAFT_HALF)],
    [at(neck, -HEAD_HALF), at(tip, 0), at(neck, HEAD_HALF)],
  ];
}

/** Where the wind's arrows go: a few tiles upwind of each works, or one at `fallback` with none. */
export function arrowSpots(
  works: readonly Works[],
  wind: Wind,
  fallback: [number, number],
): [number, number][] {
  if (works.length === 0) return [fallback];
  const dir = clampDir(wind.dir);
  return works.map((w) => [w.sx - DIR_X[dir]! * SMOKE_ARROW_UPWIND, w.sz - DIR_Z[dir]! * SMOKE_ARROW_UPWIND]);
}

/** The wash as one geometry, or null with no smoke. */
export function smokeWash(reader: MapReader, works: readonly Works[], wind: Wind): BufferGeometry | null {
  const tiles = smokeTiles(works, wind);
  if (tiles.length === 0) return null;
  const c = new Color(SMOKE_WASH_COLOR);
  return drapeTiles(
    reader,
    tiles.map((t): { x: number; z: number; rgba: Rgba } => ({
      x: t.x,
      z: t.z,
      rgba: [c.r, c.g, c.b, SMOKE_WASH_ALPHA * t.share],
    })),
    0.02,
  );
}

/** Every arrow as one geometry draped on the ground. */
export function smokeArrows(
  reader: MapReader,
  works: readonly Works[],
  wind: Wind,
  fallback: [number, number],
): BufferGeometry {
  const c = new Color(SMOKE_ARROW_COLOR);
  const sheets: BufferGeometry[] = [];
  for (const [ax, az] of arrowSpots(works, wind, fallback)) {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    for (const tri of windArrow(ax, az, wind)) {
      const base = pos.length / 3;
      for (const [x, z] of tri) {
        pos.push(x, groundY(reader, x, z) + ARROW_LIFT, z);
        col.push(c.r, c.g, c.b, SMOKE_ARROW_ALPHA);
      }
      idx.push(base, base + 1, base + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(col, 4));
    g.setIndex(idx);
    sheets.push(g);
  }
  return mergeDrapes(sheets);
}
