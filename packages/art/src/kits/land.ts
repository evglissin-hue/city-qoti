// What stands on the open land that is not a plant: the hill's rock where it breaks the turf, boulders sunk
// to their shoulders, the scree under a step, anthills in old turf, haycocks and the swathes they are raked
// from. The renderer sets them out from the map (render/land.ts), never players and never sim state.
//
// They carry shape, a tone and what they are made of (`tkind`, `LAND`); their paint, the lichen, the turf on
// their backs and the snow, is their material's (render/landMaterial.ts), which lays the ground's own colors
// where the turf runs on over them. The lowest point is at y = 0 like every kit's, and the ground's line lies
// `LAND_LINE` over it: a boulder is set that deep. A ledge lies along x with its face to -z.
import { BufferAttribute, BufferGeometry } from 'three';
import { mixHex, seeded, vary, type V3 } from '../geometry';
import { SURFACE } from '../surface';
import type { Kit } from './types';

/** How high over a piece's lowest point the ground meets it. */
export const LAND_LINE = 0.05;

/** What a face is made of, for the material. */
export const LAND = { rock: 1, turf: 2, hay: 3, swath: 3.4 } as const;

const PALE = 0xcfc4b1;
const WARM = 0xb8a892;
const COOL = 0x9d9b99;
const DARK = 0x77706c;
const TURF = 0xffffff;
const HAY = 0xdcc27a;
const HAY_SHADE = 0xb08f52;
/** Hay the morning it is cut, still half green. */
const FRESH = 0xdcd99a;
const FRESH_SHADE = 0xa9ad66;

type Rnd = () => number;

/** A plane a stone is cut by: which way it faces and how far off the stone's middle it lies. */
interface Cut {
  n: V3;
  d: number;
}

const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Collects smooth-shaded triangles with a color and a stuff to each corner. */
class Carver {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly kind: number[] = [];

  corner(p: V3, n: V3, hex: number, stuff: number, light = 1): void {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    const c = (v: number): number => Math.pow(v / 255, 2.2) * light;
    this.col.push(c((hex >> 16) & 255), c((hex >> 8) & 255), c(hex & 255));
    this.kind.push(stuff);
  }

  get triangles(): number {
    return this.pos.length / 9;
  }

  build(): BufferGeometry {
    const g = new BufferGeometry();
    // (Shapes are carved with the ground at 0; whatever goes deeper than the line is cut off flat there.)
    for (let i = 1; i < this.pos.length; i += 3) this.pos[i] = Math.max(0, this.pos[i]! + LAND_LINE);
    const n = this.kind.length;
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('tkind', new BufferAttribute(new Float32Array(this.kind), 1));
    const surface = this.kind.map((k) => (k === LAND.rock ? SURFACE.stone : SURFACE.grass));
    g.setAttribute('surface', new BufferAttribute(new Float32Array(surface), 1));
    g.setAttribute('glow', new BufferAttribute(new Float32Array(n), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/**
 * How a stone's corners lie on the faces of a cube round it: close to the edges, so its planes stay plane;
 * from afar a side is cut across once and not up at all.
 */
const NEAR = [-1, -0.62, 0.62, 1] as const;
const FAR = [-1, 0, 1] as const;
const FAR_UP = [-1, 1] as const;

/**
 * A stone cut by planes, its edges rounded over (`round`: 6 a cobble, 20 fresh broken). Every point of it is
 * found along a ray from its middle, so it is whole from any side, and its normal is the mean of the planes
 * that meet there: flat on a face, turning only over an edge.
 */
function stone(
  s: Carver,
  at: V3,
  size: V3,
  cuts: readonly Cut[],
  round: number,
  hex: (p: V3, n: V3) => number,
  o: { far: boolean; turn?: number; tilt?: number; shade?: (y: number) => number },
): void {
  const [ct, st] = [Math.cos(o.turn ?? 0), Math.sin(o.turn ?? 0)];
  const [ck, sk] = [Math.cos(o.tilt ?? 0), Math.sin(o.tilt ?? 0)];
  // Tilted about its length (its beds dip along +z), then turned about the upright.
  const place = (v: V3): V3 => {
    const y = v[1] * ck - v[2] * sk;
    const z = v[1] * sk + v[2] * ck;
    return [v[0] * ct + z * st, y, z * ct - v[0] * st];
  };
  const surface = (u: V3): { p: V3; n: V3 } => {
    let sum = 0;
    const n: V3 = [0, 0, 0];
    for (const c of cuts) {
      const k = (c.n[0] * u[0] + c.n[1] * u[1] + c.n[2] * u[2]) / c.d;
      if (k <= 0) continue;
      const w = Math.pow(k, round - 1);
      sum += w * k;
      for (let i = 0; i < 3; i++) n[i] = n[i]! + (w * c.n[i]!) / c.d;
    }
    const r = Math.pow(sum, -1 / round);
    const p: V3 = [u[0] * r * size[0], u[1] * r * size[1], u[2] * r * size[2]];
    return { p, n: unit([n[0] / size[0], n[1] / size[1], n[2] / size[2]]) };
  };
  for (let face = 0; face < 6; face++) {
    const axis = face >> 1;
    const sign = face & 1 ? 1 : -1;
    // (Its under side lies on the ground or on the bed below it.)
    if (axis === 1 && sign < 0) continue;
    const steps = (along: number): readonly number[] => (!o.far ? NEAR : along === 1 ? FAR_UP : FAR);
    const [us, vs] = [steps((axis + 1) % 3), steps((axis + 2) % 3)];
    const grid = vs.map((b) =>
      us.map((a) => {
        const v: V3 = [0, 0, 0];
        v[axis] = sign;
        v[(axis + 1) % 3] = a * sign;
        v[(axis + 2) % 3] = b;
        const { p, n } = surface(unit([v[0] * 1, v[1] * 1, v[2] * 1]));
        const q = place(p);
        const m = place(n);
        const w: V3 = [q[0] + at[0], q[1] + at[1], q[2] + at[2]];
        return { p: w, n: m, hex: hex(w, m), light: o.shade ? o.shade(w[1]) : 1 };
      }),
    );
    for (let j = 0; j + 1 < vs.length; j++)
      for (let i = 0; i + 1 < us.length; i++) {
        const [a, b, c, d] = [grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!];
        // Each quad split along its shorter diagonal, so a face bends where the stone does.
        const far2 = (p: V3, q: V3): number => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
        const tris = far2(a.p, c.p) <= far2(b.p, d.p) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
        // What lies wholly under the ground is not drawn.
        for (let k = 0; k < 6; k += 3) {
          const t = tris.slice(k, k + 3);
          if (t.every((q) => q.p[1] < -0.05)) continue;
          for (const q of t) s.corner(q.p, q.n, q.hex, LAND.rock, q.light);
        }
      }
  }
}

/** A slab of a bed: flat above and below, its ends and sides broken off square with a corner or two gone. */
function slabCuts(r: Rnd): Cut[] {
  const cuts: Cut[] = [
    { n: [0, 1, 0], d: 1 },
    { n: [0, -1, 0], d: 1 },
  ];
  for (const [x, z] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const skew = (r() - 0.5) * 0.5;
    cuts.push({
      n: unit([x + (z ? skew : 0), (r() - 0.35) * 0.3, z + (x ? skew : 0)]),
      d: 0.86 + r() * 0.12,
    });
  }
  for (let k = 0; k < 3; k++) {
    const a = Math.PI / 4 + (Math.floor(r() * 4) * Math.PI) / 2 + (r() - 0.5) * 0.5;
    cuts.push({ n: unit([Math.cos(a), (r() - 0.4) * 0.5, Math.sin(a)]), d: 0.98 + r() * 0.2 });
  }
  return cuts;
}

/** A field stone: cut every way, flatter on top. */
function boulderCuts(r: Rnd, n: number): Cut[] {
  const cuts: Cut[] = [
    { n: unit([(r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5]), d: 0.8 },
    { n: [0, -1, 0], d: 0.9 },
  ];
  const turn = r() * Math.PI * 2;
  for (let k = 0; k < n; k++) {
    const a = turn + ((k + (r() - 0.5) * 0.6) / n) * Math.PI * 2;
    cuts.push({ n: unit([Math.cos(a), 0.08 + r() * 0.4, Math.sin(a)]), d: 0.82 + r() * 0.2 });
  }
  for (let k = 0; k < 4; k++) {
    const a = turn + 0.4 + ((k + (r() - 0.5) * 0.7) / 4) * Math.PI * 2;
    cuts.push({ n: unit([Math.cos(a), 0.9 + r() * 0.5, Math.sin(a)]), d: 0.84 + r() * 0.14 });
  }
  return cuts;
}

type Draw = (s: Carver, r: Rnd, far: boolean, v: number) => void;
function kit(id: string, seed: number, draw: Draw): Kit {
  return {
    id,
    kind: 'nature',
    build: (opts) => {
      const at = opts?.seed ?? seed;
      const s = new Carver();
      draw(s, seeded(at * 7 + 3), opts?.lod === 'low', at);
      return s.build();
    },
  };
}

/** Darker toward the ground, where the light does not get in under it. */
const sunk =
  (height: number, floor = 0.62) =>
  (y: number): number =>
    floor + (1 - floor) * Math.min(1, Math.max(0, y / height + 0.15));

/** Half the length of a ledge, for who lays several end to end (render/ledges.ts). */
export const LEDGE_HALF = 1.2;
/** The kind of a corner of rock the turf has run over (the whole kind is bare rock, `LAND.rock`). */
const GROWN_OVER = 0.45;

/**
 * A plane of rock with three corners or four, drawn to be seen from the side `toward` points. `light` is its
 * first two corners' and the others'.
 */
function plane(s: Carver, p: readonly V3[], toward: V3, hex: number, light: readonly [number, number]): void {
  const [o, q] = [p[1]!, p[p.length - 1]!];
  const u: V3 = [p[2]![0] - p[0]![0], p[2]![1] - p[0]![1], p[2]![2] - p[0]![2]];
  const v: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
  const n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const seen = n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] >= 0;
  const out = unit(seen ? n : [-n[0], -n[1], -n[2]]);
  for (let k = 1; k + 1 < p.length; k++)
    for (const c of seen ? [0, k, k + 1] : [0, k + 1, k])
      s.corner(p[c]!, out, hex, LAND.rock, light[c < 2 ? 0 : 1]);
}

/** One block of a ledge: from where to where along it, its front (left, middle, right), and its courses' tops. */
interface Block {
  x: readonly [number, number, number];
  z: readonly [number, number, number];
  tops: number[];
  /** How far its upper course stands back from the lower (or out over it), and how deep it is before the turf. */
  back: number;
  deep: number;
  hue: number;
}

/**
 * A step of the hill's own rock: a low broken face along x, looking out down the hill (-z), a bed or two of it,
 * parted by its joints into a handful of blocks that have each settled their own way; and the turf, which runs
 * on over it from the hill behind to within a hand of the lip. Its ends go down into the turf, so several laid
 * end to end are one long step with a few stones gone.
 */
export const ledge: Kit = kit('ledge', 71, (s, r, far) => {
  const base = mixHex(mixHex(WARM, COOL, 0.25 + 0.6 * r()), PALE, 0.4);
  // Its two beds run through every block.
  const joint = 0.15 + r() * 0.07;
  const tall = 0.35 + r() * 0.12;
  const peak = (r() - 0.5) * 1.2;
  const sway = r() * 6;
  const DEEP = 0.045;
  const end = LEDGE_HALF - 0.12;
  const blocks: Block[] = [];
  let x = -end;
  while (x < end - 0.05) {
    const x1 = end - x < 0.75 ? end : x + 0.34 + r() * 0.44;
    const mid = (x + x1) / 2;
    const stands = 1.25 - Math.pow(Math.abs(mid - peak) / LEDGE_HALF, 1.5) * 1.1 + (r() - 0.5) * 0.5;
    const last = blocks[blocks.length - 1];
    let front = -0.15 + 0.08 * Math.sin(mid * 2.3 + sway) + (r() - 0.5) * 0.14;
    // No two neighbors stand quite level, so the joint between them shows.
    if (last && Math.abs(front - last.z[2]) < 0.05) front = last.z[2] + (r() < 0.5 ? -0.07 : 0.07);
    const w = x1 - x;
    blocks.push({
      x: [x, x + w * (0.35 + 0.3 * r()), x1],
      z: [front + w * 0.12 * r(), front - w * 0.1 * r(), front + w * 0.12 * r()],
      tops: stands > 0.55 ? [joint, tall * (0.84 + 0.26 * r())] : [joint * (0.75 + 0.6 * r())],
      back: r() < 0.22 ? -0.03 : 0.03 + 0.1 * r(),
      deep: 0.08 + 0.12 * r(),
      hue: r(),
    });
    x = x1;
  }
  const top = (b: Block): number => b.tops[b.tops.length - 1]!;
  // Over it the turf, in one skin: it comes to the lip of every block, whatever its height, and goes down
  // behind to the level of the hill, so gently that nobody sees where it ends.
  const rows = far ? [0, 2] : [0, 1, 2];
  const skinZ = [0.36, 0.85, 1.45];
  const skinY = [1, 0.5, 0];
  const shown = blocks.map((b, k) => (k ? (top(b) + top(blocks[k - 1]!)) / 2 : top(b) * 0.8));
  shown.push(top(blocks[blocks.length - 1]!) * 0.8);
  const columns = [...blocks.map((b) => b.x[0]), end];
  const grid: V3[][] = columns.map((cx, i) =>
    rows.map((j): V3 => [
      cx,
      shown[i]! * skinY[j]! - (j === 2 ? DEEP : 0),
      skinZ[j]! + 0.08 * Math.sin(cx * 3.1 + sway + j),
    ]),
  );
  const tip = LEDGE_HALF + 0.22;
  grid.unshift(rows.map((j): V3 => [-tip, -DEEP, skinZ[j]! * 0.8]));
  grid.push(rows.map((j): V3 => [tip, -DEEP, skinZ[j]! * 0.8]));
  const lips = blocks.map((b, i) => {
    let [y0, z] = [-DEEP, b.z];
    for (const [j, y1] of b.tops.entries()) {
      const hex = vary(
        mixHex(mixHex(base, j ? PALE : DARK, 0.1 + 0.16 * b.hue), b.hue < 0.5 ? WARM : COOL, 0.3 * b.hue),
        r,
        1,
      );
      if (j) z = [b.z[0] + b.back, b.z[1] + b.back + 0.02 * r(), b.z[2] + b.back];
      const lean = 0.05 * (y1 - y0);
      const light = [j ? 0.8 : 0.56, 1] as const;
      // (Its face is broken across the middle; from afar that is one plane.)
      for (const [k, m] of far
        ? ([[0, 2]] as const)
        : ([
            [0, 1],
            [1, 2],
          ] as const))
        plane(
          s,
          [
            [b.x[k], y0, z[k]!],
            [b.x[m], y0, z[m]!],
            [b.x[m], y1, z[m]! + lean],
            [b.x[k], y1, z[k]! + lean],
          ],
          [0, 0, -1],
          hex,
          light,
        );
      z = [z[0]! + lean, z[1]! + lean, z[2]! + lean];
      if (!far) {
        // Its two sides, which show where a neighbor stands lower or farther back; and the seat of the bed below.
        const last = j + 1 === b.tops.length;
        const back = last ? Math.max(...z) + b.deep : 0.3;
        for (const [k, side] of [
          [0, -1],
          [2, 1],
        ] as const) {
          const [bx, bz] = [b.x[k], z[k]!];
          plane(
            s,
            [
              [bx, y0, bz],
              [bx, y0, back],
              [bx, y1, back],
              [bx, y1, bz],
            ],
            [side, 0, 0],
            hex,
            light,
          );
          // (And on from there to where the turf comes up to it.)
          if (last)
            plane(
              s,
              [[bx, y0, back], grid[i + (side < 0 ? 1 : 2)]![0]!, [bx, y1, back]],
              [side, 0, 0],
              hex,
              light,
            );
        }
        if (j + 1 < b.tops.length)
          for (const k of [0, 1] as const)
            plane(
              s,
              [
                [b.x[k], y1, z[k]!],
                [b.x[k + 1]!, y1, z[k + 1]!],
                [b.x[k + 1]!, y1, z[k + 1]! + b.back + 0.05],
                [b.x[k], y1, z[k]! + b.back + 0.05],
              ],
              [0, 1, 0],
              mixHex(hex, PALE, 0.4),
              [1, 0.7],
            );
      }
      y0 = y1;
    }
    // Its own flat top, a seat of bare rock along the lip.
    if (far) return z;
    const back = Math.max(...z) + b.deep;
    const [lip, behind] = [
      ([0, 1, 2] as const).map((k): V3 => [b.x[k], y0, z[k]!]),
      ([0, 2] as const).map((k): V3 => [b.x[k], y0, back]),
    ];
    const hex = mixHex(base, PALE, 0.5 + 0.3 * b.hue);
    plane(s, [lip[0]!, lip[1]!, behind[0]!], [0, 1, 0], hex, [1, 0.86]);
    plane(s, [lip[1]!, lip[2]!, behind[1]!, behind[0]!], [0, 1, 0], hex, [1, 0.86]);
    return [back, back, back];
  });
  const normal = (i: number, j: number): V3 => {
    const [a, b] = [grid[Math.max(0, i - 1)]![j]!, grid[Math.min(grid.length - 1, i + 1)]![j]!];
    const [c, d] = [grid[i]![Math.max(0, j - 1)]!, grid[i]![Math.min(rows.length - 1, j + 1)]!];
    return unit([-(b[1] - a[1]) / (b[0] - a[0]), 1, -(d[1] - c[1]) / (d[2] - c[2])]);
  };
  const up: V3 = [0, 1, 0];
  const turf = (p: V3, n: V3, over: number): void => s.corner(p, n, base, LAND.rock + GROWN_OVER * over);
  for (let i = 0; i + 1 < grid.length; i++)
    for (let j = 0; j + 1 < rows.length; j++)
      for (const [a, b] of [
        [i, j],
        [i, j + 1],
        [i + 1, j + 1],
        [i, j],
        [i + 1, j + 1],
        [i + 1, j],
      ] as const)
        turf(grid[a]![b]!, normal(a, b), 1);
  blocks.forEach((b, k) => {
    const z = lips[k]!;
    const [p, q] = [grid[k + 1]![0]!, grid[k + 2]![0]!];
    const [m, n] = [normal(k + 1, 0), normal(k + 2, 0)];
    const lip = ([0, 1, 2] as const).map((i): V3 => [b.x[i], top(b), z[i]!]);
    for (const [w, nw, over] of [
      [lip[0]!, up, 0.55],
      [p, m, 1],
      [lip[1]!, up, 0.55],
      [lip[1]!, up, 0.55],
      [p, m, 1],
      [q, n, 1],
      [lip[1]!, up, 0.55],
      [q, n, 1],
      [lip[2]!, up, 0.55],
    ] as [V3, V3, number][])
      turf(w, nw, over);
  });
  // Where it goes under at either end, the turf comes round to the front.
  for (const [k, i, side] of [
    [0, 0, -1],
    [blocks.length - 1, grid.length - 1, 1],
  ] as const) {
    const [b, z] = [blocks[k]!, lips[k]!];
    const lip: V3 = [side < 0 ? b.x[0] : b.x[2], top(b), side < 0 ? z[0]! : z[2]!];
    const [near, out] = [grid[i - side]![0]!, grid[i]![0]!];
    const foot: V3 = [side * tip * 0.97, -DEEP, lip[2] + 0.06];
    const n = unit([side * 0.55, 0.8, -0.2]);
    for (const p of side < 0 ? [lip, foot, out, lip, out, near] : [lip, out, foot, lip, near, out])
      turf(p, p === near ? normal(i - side, 0) : n, p === lip ? 0.4 : 1);
  }
  if (far) return;
  // A block or two that has come off it and lies at its foot.
  const gone = Math.floor(r() * 2.7);
  for (let k = 0; k < gone; k++) {
    const q = 0.07 + r() * 0.07;
    stone(
      s,
      [(r() - 0.5) * 1.7, q * 0.25, -0.36 - r() * 0.24],
      [q * (1.1 + r() * 0.6), q * 0.6, q],
      slabCuts(r),
      14,
      () => vary(base, r, 0.8),
      { far: true, turn: r() * 3, tilt: (r() - 0.5) * 0.7, shade: sunk(0.1) },
    );
  }
});

/** A boulder nobody has moved, up to its shoulders in the turf, now and then split in two by frost. */
export const fieldStone: Kit = kit('field-stone', 81, (s, r, far, seed) => {
  const hex = vary(mixHex(mixHex(WARM, COOL, r()), PALE, r() * 0.4), r, 1.2);
  const wide = 0.24 + r() * 0.12;
  const tall = 0.17 + r() * 0.1;
  const split = seed % 3 === 2;
  const turn = r() * Math.PI;
  const one = (x: number, z: number, w: number, h: number, d: number, lean: number): void =>
    stone(s, [x, h * 0.42, z], [w, h, d], boulderCuts(r, 6), far ? 7 : 11, () => vary(hex, r, 0.3), {
      far,
      turn,
      tilt: lean,
      shade: sunk(0.24),
    });
  if (split) {
    one(
      -wide * 0.55 * Math.cos(turn),
      wide * 0.55 * Math.sin(turn),
      wide * 0.55,
      tall * 1.1,
      wide * 0.8,
      0.12,
    );
    one(
      wide * 0.62 * Math.cos(turn),
      -wide * 0.62 * Math.sin(turn),
      wide * 0.5,
      tall * 0.86,
      wide * 0.74,
      -0.1,
    );
  } else one(0, 0, wide, tall, wide * (0.72 + r() * 0.2), (r() - 0.5) * 0.3);
  if (far) return;
  const n = 1 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const a = r() * Math.PI * 2;
    const q = 0.045 + r() * 0.045;
    stone(
      s,
      [Math.cos(a) * (wide + q), q * 0.3, Math.sin(a) * (wide + q)],
      [q, q * 0.72, q * 0.8],
      boulderCuts(r, 5),
      8,
      () => vary(hex, r, 1),
      { far: true, turn: a, shade: sunk(0.1) },
    );
  }
});

/** One set on end long before the village came, a head taller than a grown villager. */
export const standingStone: Kit = kit('standing-stone', 91, (s, r, far) => {
  const hex = vary(mixHex(COOL, PALE, 0.35), r, 1);
  const cuts = slabCuts(r);
  cuts[0] = { n: unit([0.34, 1, 0.1]), d: 0.96 };
  cuts.push({ n: unit([-0.8, 0.9, 0]), d: 1.02 });
  stone(s, [0, 0.26, 0], [0.13, 0.4, 0.085], cuts, far ? 8 : 12, () => vary(hex, r, 0.4), {
    far,
    tilt: 0.06 + r() * 0.08,
    turn: (r() - 0.5) * 0.4,
    shade: sunk(0.3),
  });
});

/** Broken stone that has come down off a step and lies where it stopped, the big pieces farthest. */
export const scree: Kit = kit('scree', 101, (s, r, far) => {
  const n = far ? 3 : 13;
  const hex = mixHex(WARM, COOL, r());
  for (let k = 0; k < n; k++) {
    const t = (k + r()) / n;
    const x = (r() - 0.5) * 1.05;
    const q = 0.028 + 0.05 * t * (0.5 + r()) + (far ? 0.03 : 0);
    stone(
      s,
      [x, q * 0.28, -0.4 + 0.85 * t],
      [q * (1 + r() * 0.5), q * 0.62, q],
      boulderCuts(r, 5),
      13,
      () => vary(mixHex(hex, PALE, r() * 0.5), r, 0.8),
      { far: true, turn: r() * 3, tilt: (r() - 0.5) * 0.6, shade: sunk(0.09) },
    );
  }
});

/** A low dome of turf or hay: rings of corners up a rounded side, wandering a little. */
function dome(
  s: Carver,
  r: Rnd,
  o: {
    x?: number;
    z?: number;
    wide: number;
    deep?: number;
    tall: number;
    sides: number;
    rings: number;
    bulge: number;
    stuff: number;
    foot: number;
    top: number;
  },
): void {
  const { sides, rings } = o;
  const wander = Array.from({ length: sides }, () => 0.9 + r() * 0.2);
  const at = (k: number, t: number): V3 => {
    const a = ((k % sides) / sides) * Math.PI * 2;
    // Steep at the foot and round over the top (`bulge`: 1 a cone, 2 a dome).
    const w =
      Math.pow(1 - Math.pow(t, o.bulge), 1 / o.bulge) *
      (1 + 0.04 * Math.sin(k * 2.4 + t * 5)) *
      (t < 1 ? wander[k % sides]! : 1);
    return [
      (o.x ?? 0) + Math.cos(a) * w * o.wide,
      t > 0 ? t * o.tall : -LAND_LINE,
      (o.z ?? 0) + Math.sin(a) * w * (o.deep ?? o.wide),
    ];
  };
  const normal = (k: number, t: number): V3 => {
    const a = ((k % sides) / sides) * Math.PI * 2;
    const up = 0.35 + 1.5 * Math.pow(t, 1.4);
    return unit([Math.cos(a) / o.wide, (up * 0.55) / o.tall, Math.sin(a) / (o.deep ?? o.wide)]);
  };
  for (let j = 0; j < rings; j++) {
    const [t0, t1] = [j / rings, (j + 1) / rings];
    for (let k = 0; k < sides; k++) {
      const quad = [
        [k, t0],
        [k + 1, t0],
        [k + 1, t1],
        [k, t1],
      ] as const;
      const order = t1 >= 1 ? [0, 2, 1] : [0, 2, 1, 0, 3, 2];
      for (const q of order) {
        const [kk, t] = quad[q]!;
        s.corner(at(kk, t), t >= 1 ? [0, 1, 0] : normal(kk, t), mixHex(o.foot, o.top, t), o.stuff);
      }
    }
  }
}

/** An anthill in old turf: a grown-over dome, as many as there are years the plow has not been by. */
export const anthill: Kit = kit('anthill', 111, (s, r, far) => {
  const hills = far ? 1 : 1 + Math.floor(r() * 2.5);
  for (let k = 0; k < hills; k++) {
    const a = r() * Math.PI * 2;
    const w = (k ? 0.09 : 0.15) + r() * 0.05;
    dome(s, r, {
      x: k ? Math.cos(a) * 0.3 : 0,
      z: k ? Math.sin(a) * 0.3 : 0,
      wide: w,
      tall: w * (0.72 + r() * 0.2),
      sides: far ? 6 : 9,
      rings: far ? 2 : 3,
      bulge: 1.9,
      stuff: LAND.turf,
      foot: TURF,
      top: TURF,
    });
  }
});

/** A haycock: a man's fork loads heaped and combed down to shed the rain, a wisp out at the top. */
export const haycock: Kit = kit('haycock', 121, (s, r, far) => {
  const tall = 0.4 + r() * 0.1;
  const wide = 0.24 + r() * 0.04;
  dome(s, r, {
    wide,
    deep: wide * (0.9 + r() * 0.15),
    tall,
    sides: far ? 6 : 11,
    rings: far ? 3 : 5,
    bulge: 1.45,
    stuff: LAND.hay,
    foot: HAY_SHADE,
    top: HAY,
  });
  if (far) return;
  // Loose hay about its foot.
  for (let k = 0; k < 4; k++) {
    const a = r() * Math.PI * 2;
    dome(s, r, {
      x: Math.cos(a) * wide * 1.05,
      z: Math.sin(a) * wide * 1.05,
      wide: 0.07 + r() * 0.05,
      tall: 0.035 + r() * 0.02,
      sides: 5,
      rings: 1,
      bulge: 1.4,
      stuff: LAND.hay,
      foot: HAY_SHADE,
      top: HAY,
    });
  }
});

/** A swath: the cut grass as the scythe laid it, a low ragged bank a tile long that runs on into the next. */
export const swath: Kit = kit('swath', 131, (s, r, far) => {
  const n = far ? 2 : 6;
  const rows = 5;
  const shape = Array.from({ length: n + 1 }, () => ({
    z: (r() - 0.5) * 0.05,
    w: 0.15 + r() * 0.06,
    h: 0.03 + r() * 0.018,
  }));
  shape[n] = shape[0]!;
  const at = (i: number, k: number): { p: V3; n: V3; hex: number } => {
    const q = shape[i]!;
    const u = (k / (rows - 1)) * 2 - 1;
    return {
      p: [(i / n - 0.5) * 1.02, Math.abs(u) < 1 ? q.h * (1 - u * u) : -LAND_LINE, q.z + u * q.w],
      n: unit([0, 0.7, u * 1.1]),
      hex: mixHex(FRESH_SHADE, FRESH, 1 - u * u * 0.8),
    };
  };
  for (let i = 0; i < n; i++)
    for (let k = 0; k + 1 < rows; k++) {
      const [a, b, c, d] = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)];
      for (const q of [a, b, c, a, c, d]) s.corner(q.p, q.n, q.hex, LAND.swath);
    }
});
