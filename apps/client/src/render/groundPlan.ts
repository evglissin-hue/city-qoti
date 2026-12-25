// The ground plan: where in the valley something stands, and how tall it is there, drawn from straight above as
// a surveyor would, eight texels a tile. A house is its walls and not its eaves, a fence its rails and pickets, a
// tree its trunk and not its crown: what a lamp on its post sees when it looks along the street. The light map
// (lightMap.ts) walks each lamp's light over it, so light stops at a wall, comes round a corner and leaves a
// trunk's shadow on the grass; the ground (ground.ts, layers/meadow.ts) reads how near a wall's foot is.
//
// It is made from the pieces' own models. The layers that build them (buildings, decor) hand over each model
// once and post where it stands, as they post what grows in it (plantingBoard.ts); trees are read from the map.
// A pure function of the map and the models, never sim state.
import { MAP_SIZE, type Rect } from '@qoti/sim';
import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RedFormat,
  UnsignedByteType,
  type BufferGeometry,
  type Matrix4,
  type Texture,
} from 'three';
import { hash2 } from './coords';
import { standing, trunkAt } from './woods';

/** Texels a tile, and the plan's side. */
export const PLAN_TEXELS = 8;
export const PLAN_SIZE = MAP_SIZE * PLAN_TEXELS;
/** The height (tiles) of a full byte: over a lantern's flame, so what is as tall as this lets no light over. */
export const PLAN_TOP = 1;

/** Where a model is cut to see what stands (tiles over its foot): low enough for a bench, under every eave. */
const CUTS = [0.05, 0.2, 0.42] as const;
const HIGHEST = 0.42;
/** An outline this tall that closes on itself is a house, and solid. */
const WALL = 0.5;
/** A trunk's radius by the tree's growth stage (tiles). */
const TRUNK = [0.03, 0.05, 0.08, 0.1] as const;

const T = PLAN_TEXELS;
const S = PLAN_SIZE;
/**
 * What a byte says: 0 open ground; `FLOOR` a floor laid on it (a yard, a deck, a bed), where nothing stands and
 * no grass grows; from `STANDS` up something stands, up to `PLAN_TOP` tiles tall at 255. So half a byte is
 * the least anything standing weighs, and an average over the plan says how near things stand, a low fence
 * nearly as loud as a house.
 */
export const FLOOR = 3;
export const STANDS = 128;
const byteOf = (tiles: number): number =>
  STANDS + Math.min(255 - STANDS, Math.round((tiles / PLAN_TOP) * (255 - STANDS)));
/** A model's faces this low and lying flat are a floor (tiles). */
const FLAT = 0.07;

/** One model's plan: how tall it stands in each eighth of a tile of its own ground (0 where nothing does). */
export interface Footing {
  /** The first texel's place, in eighths of a tile from the model's origin. */
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly tops: Uint8Array;
}

const NOTHING: Footing = { x: 0, z: 0, w: 0, d: 0, tops: new Uint8Array(0) };

/** The cuts of the model being read: x0, z0, x1, z1 (texels) and the top (tiles) of each. Grown as needed. */
let cuts = new Float32Array(5 * 4096);

/** Where the triangles of a model cross the cuts, into `cuts`. Returns how many. */
function cutModel(g: BufferGeometry): number {
  const p = g.getAttribute('position');
  const index = g.index;
  const corners = index ? index.count : p.count;
  let n = 0;
  for (let i = 0; i < corners; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    const ya = p.getY(a);
    const yb = p.getY(b);
    const yc = p.getY(c);
    const top = Math.max(ya, yb, yc);
    const foot = Math.min(ya, yb, yc);
    if (top <= CUTS[0] || foot >= HIGHEST) continue;
    for (const y of CUTS) {
      if (foot >= y || top <= y) continue;
      // The corner that is alone on its side of the cut, and the two it is joined to.
      const [ua, ub, uc] = [ya > y, yb > y, yc > y];
      const [o, q, r] = ub === uc ? [a, b, c] : ua === uc ? [b, a, c] : [c, a, b];
      const yo = p.getY(o);
      const s = (y - yo) / (p.getY(q) - yo);
      const t = (y - yo) / (p.getY(r) - yo);
      if ((n + 1) * 5 > cuts.length) {
        const more = new Float32Array(cuts.length * 2);
        more.set(cuts);
        cuts = more;
      }
      const at = n++ * 5;
      const [xo, zo] = [p.getX(o), p.getZ(o)];
      cuts[at] = (xo + (p.getX(q) - xo) * s) * T;
      cuts[at + 1] = (zo + (p.getZ(q) - zo) * s) * T;
      cuts[at + 2] = (xo + (p.getX(r) - xo) * t) * T;
      cuts[at + 3] = (zo + (p.getZ(r) - zo) * t) * T;
      cuts[at + 4] = top;
    }
  }
  return n;
}

/** The model's floors: triangles that lie flat and low, three corners each (x, z in texels). */
function floorsOf(g: BufferGeometry): number[] {
  const p = g.getAttribute('position');
  const index = g.index;
  const corners = index ? index.count : p.count;
  const out: number[] = [];
  for (let i = 0; i < corners; i += 3) {
    const a = index ? index.getX(i) : i;
    const ya = p.getY(a);
    if (ya > FLAT) continue;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    const yb = p.getY(b);
    const yc = p.getY(c);
    const top = Math.max(ya, yb, yc);
    if (top > FLAT || top - Math.min(ya, yb, yc) > 0.03) continue;
    out.push(p.getX(a) * T, p.getZ(a) * T, p.getX(b) * T, p.getZ(b) * T, p.getX(c) * T, p.getZ(c) * T);
  }
  return out;
}

/** The plan of a model standing with its foot at height 0. */
export function footingOf(g: BufferGeometry): Footing {
  const n = cutModel(g);
  const floors = floorsOf(g);
  if (n === 0 && floors.length === 0) return NOTHING;
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < floors.length; i += 2) {
    x0 = Math.min(x0, floors[i]!);
    z0 = Math.min(z0, floors[i + 1]!);
    x1 = Math.max(x1, floors[i]!);
    z1 = Math.max(z1, floors[i + 1]!);
  }
  for (let i = 0; i < n * 5; i += 5) {
    x0 = Math.min(x0, cuts[i]!, cuts[i + 2]!);
    z0 = Math.min(z0, cuts[i + 1]!, cuts[i + 3]!);
    x1 = Math.max(x1, cuts[i]!, cuts[i + 2]!);
    z1 = Math.max(z1, cuts[i + 1]!, cuts[i + 3]!);
  }
  // A texel of open ground all round, for the outside to run round it in (`solid`).
  const x = Math.floor(x0) - 1;
  const z = Math.floor(z0) - 1;
  const w = Math.floor(x1) + 2 - x;
  const d = Math.floor(z1) + 2 - z;
  const tops = new Uint8Array(w * d);
  for (let i = 0; i < floors.length; i += 6) floor(tops, w, x, z, floors, i);
  for (let i = 0; i < n * 5; i += 5) {
    const dx = cuts[i + 2]! - cuts[i]!;
    const dz = cuts[i + 3]! - cuts[i + 1]!;
    const steps = Math.ceil(Math.hypot(dx, dz) * 3) + 1;
    const top = byteOf(cuts[i + 4]!);
    for (let k = 0; k <= steps; k++) {
      const at =
        (Math.floor(cuts[i + 1]! + (dz * k) / steps) - z) * w + Math.floor(cuts[i]! + (dx * k) / steps) - x;
      if (tops[at]! < top) tops[at] = top;
    }
  }
  solid(tops, w, d);
  return { x, z, w, d, tops };
}

/** Lays one triangle of a floor. */
function floor(tops: Uint8Array, w: number, x: number, z: number, t: readonly number[], i: number): void {
  const [ax, az, bx, bz, cx, cz] = [t[i]!, t[i + 1]!, t[i + 2]!, t[i + 3]!, t[i + 4]!, t[i + 5]!];
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area) < 1e-6) return;
  const [z0, z1] = [Math.floor(Math.min(az, bz, cz)), Math.floor(Math.max(az, bz, cz))];
  const [x0, x1] = [Math.floor(Math.min(ax, bx, cx)), Math.floor(Math.max(ax, bx, cx))];
  for (let tz = z0; tz <= z1; tz++)
    for (let tx = x0; tx <= x1; tx++) {
      const [px, pz] = [tx + 0.5, tz + 0.5];
      const u = ((bx - px) * (cz - pz) - (bz - pz) * (cx - px)) / area;
      const v = ((cx - px) * (az - pz) - (cz - pz) * (ax - px)) / area;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const at = (tz - z) * w + tx - x;
      if (!tops[at]) tops[at] = FLOOR;
    }
}

/** Fills what a wall closes in: the ground the outside cannot walk to is a house's floor. */
function solid(tops: Uint8Array, w: number, d: number): void {
  const wall = byteOf(WALL);
  const open = new Uint8Array(w * d);
  const walk = [0];
  open[0] = 1;
  while (walk.length > 0) {
    const i = walk.pop()!;
    const x = i % w;
    for (const [j, there] of [
      [i - 1, x > 0],
      [i + 1, x < w - 1],
      [i - w, i >= w],
      [i + w, i < w * (d - 1)],
    ] as const)
      if (there && !open[j] && tops[j]! < wall) {
        open[j] = 1;
        walk.push(j);
      }
  }
  for (let i = 0; i < tops.length; i++) if (!open[i] && tops[i]! < wall) tops[i] = 255;
}

/** A plain capsule's plan along x (a hedge, whose plants are other layers' to draw): half length, radius, height. */
export function rowFooting(half: number, radius: number, height: number): Footing {
  const w = Math.max(1, Math.round((half + radius * 0.5) * 2 * T));
  const d = Math.max(1, Math.round(radius * 2 * T));
  return { x: -w / 2, z: -d / 2, w, d, tops: new Uint8Array(w * d).fill(byteOf(height)) };
}

interface Piece {
  readonly footing: Footing;
  /** The plan's place of the model's origin (texels), and the turn of its ground: x' = x + a u + c v. */
  readonly x: number;
  readonly z: number;
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  /** The texels it can reach (inclusive). */
  readonly box: Rect;
}

function pieceOf(footing: Footing, m: Matrix4): Piece {
  const e = m.elements;
  const [a, b, c, d] = [e[0]!, e[2]!, e[8]!, e[10]!];
  const [x, z] = [e[12]! * T, e[14]! * T];
  let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const u of [footing.x, footing.x + footing.w])
    for (const v of [footing.z, footing.z + footing.d]) {
      const px = x + a * u + c * v;
      const pz = z + b * u + d * v;
      x0 = Math.min(x0, px);
      z0 = Math.min(z0, pz);
      x1 = Math.max(x1, px);
      z1 = Math.max(z1, pz);
    }
  return { footing, x, z, a, b, c, d, box: [Math.floor(x0), Math.floor(z0), Math.ceil(x1), Math.ceil(z1)] };
}

const samePiece = (p: Piece, q: Piece): boolean =>
  p.footing === q.footing && p.x === q.x && p.z === q.z && p.a === q.a && p.b === q.b;

/** The plan of a valley. */
export class GroundPlan {
  readonly texture: DataTexture;
  readonly tops = new Uint8Array(S * S);
  private readonly pieces = new Map<string, Piece>();
  /** What has to be drawn again (texels, inclusive), or null. */
  private dirty: Rect | null = [0, 0, S - 1, S - 1];
  private readonly readers = new Set<(tiles: Rect) => void>();

  /** `tree`: the map's tree layer. */
  constructor(private readonly tree: ArrayLike<number>) {
    const t = new DataTexture(this.tops, S, S, RedFormat, UnsignedByteType);
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.name = 'qoti.groundPlan';
    this.texture = t;
  }

  /** Stands the piece `id` where its matrix says (or moves it there). */
  set(id: string, footing: Footing, matrix: Matrix4): void {
    if (footing.w === 0) {
      this.delete(id);
      return;
    }
    const old = this.pieces.get(id);
    const piece = pieceOf(footing, matrix);
    if (old && samePiece(old, piece)) return;
    if (old) this.mark(old.box);
    this.pieces.set(id, piece);
    this.mark(piece.box);
  }

  delete(id: string): void {
    const old = this.pieces.get(id);
    if (!old) return;
    this.pieces.delete(id);
    this.mark(old.box);
  }

  /** Every piece whose id starts with `prefix` and is not in `keep` goes. */
  retain(prefix: string, keep: ReadonlySet<string>): void {
    for (const id of [...this.pieces.keys()]) if (id.startsWith(prefix) && !keep.has(id)) this.delete(id);
  }

  /** Trees came or went in these tiles (inclusive). */
  markTiles(rect: Rect): void {
    // (A tree at a wood's edge leans by its neighbors, up to three tiles off.)
    this.mark([(rect[0] - 3) * T, (rect[1] - 3) * T, (rect[2] + 4) * T, (rect[3] + 4) * T]);
  }

  private mark(box: Rect): void {
    const d = this.dirty;
    const b: Rect = [
      Math.max(0, box[0]),
      Math.max(0, box[1]),
      Math.min(S - 1, box[2]),
      Math.min(S - 1, box[3]),
    ];
    if (b[0] > b[2] || b[1] > b[3]) return;
    this.dirty = d
      ? [Math.min(d[0], b[0]), Math.min(d[1], b[1]), Math.max(d[2], b[2]), Math.max(d[3], b[3])]
      : b;
  }

  /** Calls `changed` with the tiles (inclusive) of every change from now on. */
  watch(changed: (tiles: Rect) => void): () => void {
    this.readers.add(changed);
    return () => this.readers.delete(changed);
  }

  /** Draws again what changed; true when anything did. Call it once a frame, after whoever stands things. */
  update(): boolean {
    const r = this.dirty;
    if (!r) return false;
    this.dirty = null;
    for (let z = r[1]; z <= r[3]; z++) this.tops.fill(0, z * S + r[0], z * S + r[2] + 1);
    for (const p of this.pieces.values()) if (meets(p.box, r)) this.stamp(p, r);
    this.trunks(r);
    this.texture.needsUpdate = true;
    const tiles: Rect = [
      Math.floor(r[0] / T),
      Math.floor(r[1] / T),
      Math.floor(r[2] / T),
      Math.floor(r[3] / T),
    ];
    for (const read of this.readers) read(tiles);
    return true;
  }

  private put(x: number, z: number, top: number, r: Rect): void {
    if (x < r[0] || z < r[1] || x > r[2] || z > r[3]) return;
    const i = z * S + x;
    if (this.tops[i]! < top) this.tops[i] = top;
  }

  /** Each eighth of the model's ground lands where the piece's turn takes it, whole (no gap at any angle). */
  private stamp(p: Piece, r: Rect): void {
    const f = p.footing;
    for (let v = 0; v < f.d; v++)
      for (let u = 0; u < f.w; u++) {
        const top = f.tops[v * f.w + u]!;
        if (!top) continue;
        for (const du of [0.25, 0.75])
          for (const dv of [0.25, 0.75]) {
            const lx = f.x + u + du;
            const lz = f.z + v + dv;
            this.put(Math.floor(p.x + p.a * lx + p.c * lz), Math.floor(p.z + p.b * lx + p.d * lz), top, r);
          }
      }
  }

  private trunks(r: Rect): void {
    const N = MAP_SIZE;
    const x1 = Math.min(N - 1, Math.floor(r[2] / T) + 1);
    const z1 = Math.min(N - 1, Math.floor(r[3] / T) + 1);
    for (let z = Math.max(0, Math.floor(r[1] / T) - 1); z <= z1; z++)
      for (let x = Math.max(0, Math.floor(r[0] / T) - 1); x <= x1; x++) {
        const v = this.tree[z * N + x]!;
        if (!v) continue;
        const [px, pz] = trunkAt(standing(this.tree, x, z), x, z);
        const radius = TRUNK[Math.min(3, v & 7)]! * (0.8 + 0.4 * hash2(x, z, 3)) * T;
        const [cx, cz] = [px * T, pz * T];
        this.put(Math.floor(cx), Math.floor(cz), 255, r);
        for (let tz = Math.floor(cz - radius); tz <= cz + radius; tz++)
          for (let tx = Math.floor(cx - radius); tx <= cx + radius; tx++)
            if (Math.hypot(tx + 0.5 - cx, tz + 0.5 - cz) <= radius) this.put(tx, tz, 255, r);
      }
  }

  /** What the plan says of a world point (0 open ground, `FLOOR`, or how tall it stands from `STANDS`). */
  at(x: number, z: number): number {
    const [tx, tz] = [Math.floor(x * T), Math.floor(z * T)];
    return tx < 0 || tz < 0 || tx >= S || tz >= S ? 0 : this.tops[tz * S + tx]!;
  }

  /** How tall whatever stands at a world point is (tiles; 0 on open ground and on a floor). */
  topAt(x: number, z: number): number {
    return (Math.max(0, this.at(x, z) - STANDS) / (255 - STANDS)) * PLAN_TOP;
  }
}

const meets = (a: Rect, b: Rect): boolean => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

const plans = new WeakMap<object, GroundPlan>();

/** The plan of a valley (its Mirror), one for everybody who stands things in it or reads it. */
export function groundPlan(valley: { layers: { tree: ArrayLike<number> } }): GroundPlan {
  let p = plans.get(valley);
  if (!p) plans.set(valley, (p = new GroundPlan(valley.layers.tree)));
  return p;
}

const uniforms = new WeakMap<object, { value: Texture }>();

/** The plan's texture as an env's shaders bind it: bare ground until the terrain layer brings the valley's. */
export function planFor(env: object): { value: Texture } {
  let u = uniforms.get(env);
  if (!u) {
    const bare = new DataTexture(new Uint8Array([0]), 1, 1, RedFormat, UnsignedByteType);
    bare.needsUpdate = true;
    uniforms.set(env, (u = { value: bare }));
  }
  return u;
}

/**
 * GLSL. `qPlanTop(xz)`: how tall whatever stands at a world point is (tiles). `qPlanNear(xz, lod)`: how near
 * things stand to it, 0 to 1, averaged over 2^lod eighths of a tile. `qPlanLaid(xz)`: 1 on a floor or
 * under whatever stands there.
 */
export const PLAN_GLSL = /* glsl */ `
uniform sampler2D uPlan;
float qPlanTop(vec2 xz) {
  float v = textureLod(uPlan, xz / ${MAP_SIZE.toFixed(1)}, 0.0).r * 255.0;
  return max(v - ${STANDS}.0, 0.0) * ${(PLAN_TOP / (255 - STANDS)).toFixed(6)};
}
float qPlanNear(vec2 xz, float lod) { return textureLod(uPlan, xz / ${MAP_SIZE.toFixed(1)}, lod).r; }
float qPlanLaid(vec2 xz) { return step(${(FLOOR * 0.5).toFixed(1)}, textureLod(uPlan, xz / ${MAP_SIZE.toFixed(1)}, 0.0).r * 255.0); }
`;
