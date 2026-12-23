// A sketch map of a piece of the valley, worked out from the Mirror: what the ground is, where the water
// lies and what stands about, for the page to draw the way a naturalist would. It can be asked for the ground
// as it lay before a move, tile for tile, which is how the morning after has a before and an after. Pure
// functions of the map, so they can be tested without a screen.
import { MAP_SIZE, Terrain, type TileWas, type WildMove } from '@qoti/sim';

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

/** How finely an edge is drawn (steps a tile), and how far past the sheet it is drawn before it turns back. */
const FINE = 3;
const PAST = 2;

/**
 * The outline of every tile that is `inside`, as one SVG path in tiles, its corners rounded off the way a
 * pen goes round them: the tiles are softened into a slope and the line drawn where it crosses the middle.
 * What runs off the sheet is carried on past it and closed there, out of sight.
 */
export function outline(sheet: Sheet, inside: (t: SheetTile) => boolean, level = 0.5): string {
  const on = sheet.tiles.map((t) => (inside(t) ? 1 : 0));
  const at = (x: number, z: number): number => {
    if (x < -PAST || z < -PAST || x >= SHEET_W + PAST || z >= SHEET_H + PAST) return 0;
    return on[Math.max(0, Math.min(SHEET_H - 1, z)) * SHEET_W + Math.max(0, Math.min(SHEET_W - 1, x))]!;
  };
  const from = -(PAST + 1);
  const W = (SHEET_W - from * 2) * FINE + 1;
  const H = (SHEET_H - from * 2) * FINE + 1;
  // Each corner of the fine grid: the tiles about it, weighed by how near their middles are.
  const v = new Float32Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const px = from + i / FINE - 0.5;
      const pz = from + j / FINE - 0.5;
      const ix = Math.floor(px);
      const iz = Math.floor(pz);
      const u = px - ix;
      const w = pz - iz;
      v[j * W + i] =
        at(ix, iz) * (1 - u) * (1 - w) +
        at(ix + 1, iz) * u * (1 - w) +
        at(ix, iz + 1) * (1 - u) * w +
        at(ix + 1, iz + 1) * u * w;
    }
  // The line's pieces, cell by cell, each from the edge it comes in by to the one it leaves by. (An edge has
  // a number of its own, so that two pieces that meet on it meet exactly.)
  const next = new Map<number, number>();
  const where = new Map<number, readonly [number, number]>();
  const cut = (i: number, j: number, down: 0 | 1): number => {
    const id = (j * W + i) * 2 + down;
    if (!where.has(id)) {
      const a = v[j * W + i]!;
      const b = v[(j + down) * W + i + 1 - down]!;
      const f = (level - a) / (b - a);
      where.set(id, [from + (i + (down ? 0 : f)) / FINE, from + (j + (down ? f : 0)) / FINE]);
    }
    return id;
  };
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const c =
        (v[j * W + i]! > level ? 1 : 0) |
        (v[j * W + i + 1]! > level ? 2 : 0) |
        (v[(j + 1) * W + i + 1]! > level ? 4 : 0) |
        (v[(j + 1) * W + i]! > level ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const side = [
        () => cut(i, j, 0),
        () => cut(i + 1, j, 1),
        () => cut(i, j + 1, 0),
        () => cut(i, j, 1),
      ] as const;
      for (const [a, b] of PIECES[c]!) next.set(side[a](), side[b]());
    }
  let out = '';
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    let mark = 'M';
    for (let k = start; next.has(k);) {
      const [x, z] = where.get(k)!;
      out += `${mark}${x.toFixed(2)} ${z.toFixed(2)}`;
      mark = 'L';
      const to = next.get(k)!;
      next.delete(k);
      k = to;
    }
    out += 'Z';
  }
  return out;
}

/**
 * How the line crosses a cell, by which of its corners are inside (1 top left, 2 top right, 4 bottom right, 8
 * bottom left): from one side to another (0 top, 1 right, 2 bottom, 3 left), the inside always on the same hand.
 */
const PIECES: Record<number, readonly (readonly [0 | 1 | 2 | 3, 0 | 1 | 2 | 3])[]> = {
  1: [[0, 3]],
  2: [[1, 0]],
  3: [[1, 3]],
  4: [[2, 1]],
  5: [
    [0, 3],
    [2, 1],
  ],
  6: [[2, 0]],
  7: [[2, 3]],
  8: [[3, 2]],
  9: [[0, 2]],
  10: [
    [1, 0],
    [3, 2],
  ],
  11: [[1, 2]],
  12: [[3, 1]],
  13: [[0, 1]],
  14: [[3, 0]],
};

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
