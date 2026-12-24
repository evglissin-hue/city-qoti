// A sketch map of a piece of the valley, worked out from the Mirror: what the ground is, where the water
// lies and what stands about, for the page to draw the way a naturalist would. It can be asked for the ground
// as it lay before a move, tile for tile, which is how the morning after has a before and an after. Pure
// functions of the map, so they can be tested without a screen.
import { MAP_SIZE, Terrain, type TileWas, type WildMove } from '@qoti/sim';
import { contour } from '../../render/contour';

const S = MAP_SIZE;

/** Tiles across a sheet and down it. */
export const SHEET_W = 22;
export const SHEET_H = 15;

export interface SheetReader {
  terrain(x: number, z: number): number;
  water(x: number, z: number): number;
  tree(x: number, z: number): number;
  road(x: number, z: number): number;
  occupant(x: number, z: number): number;
}

/** What a tile shows on the sheet. */
export type Ground = 'grass' | 'meadow' | 'wood' | 'sand' | 'rock' | 'field' | 'water';

export interface SheetTile {
  /** Its place on the sheet, from the top left. */
  x: number;
  z: number;
  /** Its index on the map. */
  tile: number;
  ground: Ground;
  /** 0 none, else how grown (1 a sapling to 4). */
  tree: number;
  road: number;
  /** The building on it, 0 for none. */
  building: number;
}

export interface Sheet {
  /** The map tile at the sheet's top left. */
  x0: number;
  z0: number;
  tiles: SheetTile[];
}

const GROUNDS: Record<number, Ground> = {
  [Terrain.grass]: 'grass',
  [Terrain.meadow]: 'meadow',
  [Terrain.forestFloor]: 'wood',
  [Terrain.sand]: 'sand',
  [Terrain.rock]: 'rock',
  [Terrain.mountain]: 'rock',
  [Terrain.water]: 'water',
  [Terrain.field]: 'field',
};

/** The ground round a move: as it lies now, or as it lay before the night of it. */
export function sheetOf(m: SheetReader, move: Pick<WildMove, 'tiles' | 'was'>, before: boolean): Sheet {
  let x0 = S;
  let z0 = S;
  let x1 = 0;
  let z1 = 0;
  for (const t of move.tiles) {
    x0 = Math.min(x0, t % S);
    x1 = Math.max(x1, t % S);
    z0 = Math.min(z0, Math.floor(t / S));
    z1 = Math.max(z1, Math.floor(t / S));
  }
  const at = (mid: number, size: number): number =>
    Math.max(0, Math.min(S - size, Math.round(mid - size / 2)));
  x0 = at((x0 + x1 + 1) / 2, SHEET_W);
  z0 = at((z0 + z1 + 1) / 2, SHEET_H);
  const was = new Map<number, TileWas>();
  if (before) move.was?.forEach((w, k) => was.set(move.tiles[k]!, w));
  const tiles: SheetTile[] = [];
  for (let z = 0; z < SHEET_H; z++)
    for (let x = 0; x < SHEET_W; x++) {
      const mx = x0 + x;
      const mz = z0 + z;
      const tile = mz * S + mx;
      const w = was.get(tile);
      const water = w ? w[1] : m.water(mx, mz);
      const tree = w ? w[3] : m.tree(mx, mz);
      tiles.push({
        x,
        z,
        tile,
        ground: water ? 'water' : (GROUNDS[w ? w[0] : m.terrain(mx, mz)] ?? 'grass'),
        tree: tree ? (tree & 7) + 1 : 0,
        road: w ? w[4] : m.road(mx, mz),
        building: m.occupant(mx, mz),
      });
    }
  return { x0, z0, tiles };
}

/** How far past the sheet an edge is drawn before it turns back, in tiles. */
const PAST = 2;

/**
 * The outline of every tile that is `inside`, as one SVG path in tiles. What runs off the sheet is carried on
 * past it and closed there, out of sight.
 */
export function outline(sheet: Sheet, inside: (t: SheetTile) => boolean, level = 0.5): string {
  const on = sheet.tiles.map(inside);
  const hold = (v: number, size: number): number => Math.max(0, Math.min(size - 1, v));
  const loops = contour(
    (x, z) => on[hold(z, SHEET_H) * SHEET_W + hold(x, SHEET_W)]!,
    [-PAST, -PAST, SHEET_W + PAST - 1, SHEET_H + PAST - 1],
    3,
    level,
  );
  return loops
    .map((loop) => `M${loop.map(([x, z]) => `${x.toFixed(2)} ${z.toFixed(2)}`).join('L')}Z`)
    .join('');
}

/** The buildings on a sheet, as the rectangles they stand on (in tiles). */
export function roofs(sheet: Sheet): { id: number; x: number; z: number; w: number; d: number }[] {
  const by = new Map<number, { x0: number; z0: number; x1: number; z1: number }>();
  for (const t of sheet.tiles) {
    if (!t.building) continue;
    const r = by.get(t.building);
    if (!r) by.set(t.building, { x0: t.x, z0: t.z, x1: t.x, z1: t.z });
    else {
      r.x0 = Math.min(r.x0, t.x);
      r.x1 = Math.max(r.x1, t.x);
      r.z0 = Math.min(r.z0, t.z);
      r.z1 = Math.max(r.z1, t.z);
    }
  }
  return [...by].map(([id, r]) => ({ id, x: r.x0, z: r.z0, w: r.x1 - r.x0 + 1, d: r.z1 - r.z0 + 1 }));
}

/** The paths and lanes on a sheet, as strokes from each road tile to the ones east and south of it. */
export function ways(sheet: Sheet): { path: string; lane: string } {
  const out = { path: '', lane: '' };
  const road = (x: number, z: number): number =>
    x < 0 || z < 0 || x >= SHEET_W || z >= SHEET_H ? 0 : sheet.tiles[z * SHEET_W + x]!.road;
  for (const t of sheet.tiles) {
    if (!t.road) continue;
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const other = road(t.x + dx, t.z + dz);
      if (!other) continue;
      const kind = t.road >= 2 && other >= 2 ? 'lane' : 'path';
      out[kind] += `M${t.x + 0.5} ${t.z + 0.5}l${dx} ${dz}`;
    }
  }
  return out;
}
