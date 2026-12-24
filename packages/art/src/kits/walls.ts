// Dry stone, laid as dry stone is: two faces of stones that lean in toward each other, in courses that
// wander, no joint standing over the joint below, a long stone here and there that goes right through and
// shows its end, and on top a row of slabs set on edge that holds the rest down. Moss on the slabs' north
// side. A run that stops in the open either has a proper end (big stones, laid end and side by turns) or
// has begun to come down; at a corner stands a pillar; where a path crosses there are steps to go over by.
//
// A wall is a tile long, x -0.5 to 0.5, and 0.19 high in the middle, where folk sit on it.
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox } from './decorFar';
import { block, cobble, tone, unit } from './handwork';
import { readRunLook, RunEnd, type RunLook } from './runLook';
import type { Kit } from './types';

/** The stone a run is built of: the valley's buff, the hill's gray, the river's honey. */
const STONES = [palette.stone, 0xb9b8b0, 0xd9c6a2] as const;
export const WALL_STONES = STONES.length;

const MOSS = 0x86a05a;
/** The dark between stones: earth and shade, never black. */
const heart = (stone: number): number => tone(stone, -0.46);

/** The body's height, and half its thickness at the foot and under the slabs. */
const BODY = 0.142;
const FOOT = 0.088;
const TOP = 0.062;
const COURSES = [0, 0.054, 0.102, BODY] as const;
/** How far a course's stones reach past the joint into the next piece (its neighbor's start as far in). */
const LAP = 0.036;

const half = (y: number): number => FOOT + (TOP - FOOT) * (y / BODY);

/** Where a course ends at an end of the piece, measured out from the middle. */
function reach(end: RunEnd, course: number): number {
  const lap = course % 2 ? -LAP : LAP;
  if (end === RunEnd.lead) return 0.5 + lap;
  if (end === RunEnd.follow) return 0.5 - lap;
  if (end === RunEnd.gate) return 0.49;
  return end === RunEnd.stop ? 0.492 : 0.5;
}

/** A tumbled end loses its courses from the top: how far in from the end each still stands. */
const TUMBLE = [0.03, 0.15, 0.27, 0.36] as const;

interface Course {
  x0: number;
  x1: number;
}

/** The line between two courses at x: it wanders, but comes back to true at both ends of the piece. */
function wander(rnd: () => number): (x: number) => number {
  const [a, b, p] = [0.006 + rnd() * 0.006, (rnd() - 0.5) * 0.012, rnd() * 6];
  return (x) => {
    const k = 1 - (2 * Math.abs(x)) ** 6;
    return k <= 0 ? 0 : k * (a * Math.sin(x * 8 + p) + b * Math.sin(x * 21 + p * 2));
  };
}

/**
 * One face of the wall, `z` +1 or -1: stones with a gap round each, their faces a little rounded, none
 * the same length as the one before.
 */
function wallFace(
  s: ShapeBuilder,
  z: 1 | -1,
  spans: readonly Course[],
  lines: readonly ((x: number) => number)[],
  stone: number,
  rnd: () => number,
  through: readonly number[],
): void {
  // Now and then a stone is two courses high: the course above goes round it.
  let taken: Course[] = [];
  for (let c = 0; c < 3; c++) {
    const { x0, x1 } = spans[c]!;
    if (x1 - x0 < 0.05) continue;
    // Cut the course into stones, some long and some all but square, round what stands up into it from
    // below.
    const stones: { a: number; b: number; high: boolean }[] = [];
    const next: Course[] = [];
    let x = x0;
    while (x < x1 - 0.012) {
      const hole = taken.find((h) => x > h.x0 - 0.002 && x < h.x1 - 0.002);
      if (hole) {
        x = hole.x1;
        continue;
      }
      const wall = Math.min(x1, ...taken.filter((h) => h.x0 > x).map((h) => h.x0));
      let b = x + 0.052 + rnd() ** 1.6 * 0.115;
      if (x === x0) b = x + 0.05 + rnd() * 0.07 + (c % 2) * 0.03;
      if (wall - b < 0.046) b = wall;
      const high = c < 2 && b - x < 0.105 && b - x > 0.055 && x > x0 + 0.05 && b < x1 - 0.1 && rnd() < 0.3;
      if (high && spans[c + 1]!.x0 < x - 0.02 && spans[c + 1]!.x1 > b + 0.02) next.push({ x0: x, x1: b });
      stones.push({ a: x, b, high: high && next.at(-1)?.x0 === x });
      x = b;
    }
    taken = next;
    const at = (px: number, level: number, out: number): V3 => {
      const y = COURSES[level]! + (level === 0 || level === 3 ? 0 : lines[level - 1]!(px));
      return [px, Math.max(0, y), z * (half(y) + out)];
    };
    for (const { a, b, high } of stones) {
      const up = c + (high ? 2 : 1);
      const long = through.some((t) => t > a && t < b) && c === 1;
      const c0 = vary(stone, rnd, 1.7);
      const hex = rnd() < 0.16 ? tone(c0, -0.12) : c0;
      const proud = long ? 0.017 : 0.002 + rnd() * 0.006;
      const g = 0.0034;
      const soft = Math.min(0.011, (b - a) * 0.2);
      const h = COURSES[up]! - COURSES[c]!;
      const v = soft / h;
      // A corner of the stone: on its outline, in the joint, or on its face.
      const p = (u: number, w: number, out: number): V3 => {
        const px = a + (b - a) * u;
        const [lo, hi] = [at(px, c, out), at(px, up, out)];
        const k = Math.min(1, Math.max(0, w));
        return [px, lo[1] + (hi[1] - lo[1]) * k, lo[2] + (hi[2] - lo[2]) * k];
      };
      const [gu, gv] = [g / (b - a), g / h];
      const su = soft / (b - a);
      const wob = (): number => (rnd() - 0.5) * 0.5;
      const rim = [
        p(gu, gv, -0.007),
        p(1 - gu, gv, -0.007),
        p(1 - gu, 1 - gv, -0.007),
        p(gu, 1 - gv, -0.007),
      ] as const;
      const face = [
        p(gu + su * (1 + wob()), gv + v * (0.8 + wob()), proud),
        p(1 - gu - su * (1 + wob()), gv + v * (0.8 + wob()), proud),
        p(1 - gu - su * (1 + wob()), 1 - gv - v * (0.9 + wob()), proud),
        p(gu + su * (1 + wob()), 1 - gv - v * (0.9 + wob()), proud),
      ] as const;
      const n: V3 = unit([0, 0.18, z]);
      s.quad(face[0], face[1], face[2], face[3], hex, n);
      for (const [j, k, dir, lit] of [
        [0, 1, [0, -1, z] as V3, -0.22],
        [1, 2, [1, 0, z] as V3, -0.04],
        [2, 3, [0, 1, z] as V3, 0.2],
        [3, 0, [-1, 0, z] as V3, -0.04],
      ] as const)
        s.quad(rim[j], rim[k], face[k], face[j], tone(hex, lit), dir);
    }
  }
}

/** The slabs on edge along the top, from x0 to x1, leaning on each other like books. */
function coping(
  s: ShapeBuilder,
  x0: number,
  x1: number,
  stone: number,
  rnd: () => number,
  lean: number,
): void {
  let x = x0;
  while (x < x1 - 0.012) {
    const w = Math.min(x1 - x, 0.034 + rnd() * 0.034);
    const rest = x1 - x - w;
    const thick = rest < 0.03 ? x1 - x : w;
    const top = 0.183 + rnd() * 0.012;
    const deep = 0.072 + rnd() * 0.016;
    const tip = (lean + (rnd() - 0.5) * 0.9) * 0.013;
    const green = rnd();
    const c = vary(stone, rnd, 1.5);
    const g = 0.0022;
    const [a, b] = [x + g, x + thick - g];
    const y0 = BODY - 0.004;
    const slope = (rnd() - 0.5) * 0.012;
    // Its two broad sides lean, its top edge is rounded over and dips a little to one side.
    const p = (u: number, y: number, z: number): V3 => [(u ? b : a) + tip * ((y - y0) / 0.045), y, z];
    const r = 0.009;
    const mossy = green > 0.55 ? 0.3 + green * 0.35 : 0;
    const crown = mossy ? mixMoss(c, mossy) : tone(c, 0.18);
    const shoulder = mossy ? mixMoss(c, mossy * 0.55) : tone(c, 0.1);
    const t = (z: number): number => top + slope * (z / deep) - (Math.abs(z) > deep * 0.8 ? 0.006 : 0);
    for (const [u, d] of [
      [0, -1],
      [1, 1],
    ] as const)
      s.quad(p(u, y0, -deep), p(u, y0, deep), p(u, t(deep) - r, deep), p(u, t(-deep) - r, -deep), c, [
        d,
        0,
        0,
      ]);
    for (const z of [-1, 1]) {
      s.quad(
        p(0, y0, z * deep),
        p(1, y0, z * deep),
        p(1, t(z * deep) - r, z * deep),
        p(0, t(z * deep) - r, z * deep),
        c,
        [0, 0, z],
      );
      s.quad(
        p(0, t(z * deep) - r, z * deep),
        p(1, t(z * deep) - r, z * deep),
        p(1, t(0), z * (deep - r * 1.4)),
        p(0, t(0), z * (deep - r * 1.4)),
        z < 0 ? crown : shoulder,
        [0, 1, z],
      );
    }
    s.quad(
      p(0, t(0), -deep + r * 1.4),
      p(1, t(0), -deep + r * 1.4),
      p(1, t(0), deep - r * 1.4),
      p(0, t(0), deep - r * 1.4),
      crown,
      [0, 1, 0],
    );
    x += thick;
  }
}

const mixMoss = (hex: number, k: number): number => {
  const part = (sh: number): number =>
    Math.round(((hex >> sh) & 255) + (((MOSS >> sh) & 255) - ((hex >> sh) & 255)) * k) << sh;
  return part(16) | part(8) | part(0);
};

/** A proper end: big stones laid end and side by turns, the wall's full thickness. `d` the way it faces. */
function cheek(s: ShapeBuilder, d: 1 | -1, stone: number, rnd: () => number): void {
  for (let c = 0; c < 3; c++) {
    const [y0, y1] = [COURSES[c]!, COURSES[c + 1]!];
    const long = c % 2 ? 0.036 : 0.062;
    const mid = (y0 + y1) / 2;
    block(
      s,
      [d * (0.496 - long), mid, 0],
      [long, (y1 - y0) / 2 - 0.0016, half(mid) + 0.007],
      vary(stone, rnd, 1.4),
      rnd,
      {
        soft: 0.01,
        rough: 0.0028,
        wear: 0.16,
      },
    );
  }
  block(s, [d * 0.452, 0.166, 0], [0.05, 0.026, 0.084], vary(stone, rnd, 1.2), rnd, {
    soft: 0.012,
    rough: 0.002,
    wear: 0.24,
    tip: [0, 0.004],
  });
}

/** What came down where a run has been left to it: stones lying as they fell. */
function fallen(s: ShapeBuilder, d: 1 | -1, stone: number, rnd: () => number): void {
  for (const [x, z, r, h] of [
    [0.455, 0.02, 0.052, 0.05],
    [0.47, -0.066, 0.036, 0.034],
    [0.4, 0.118, 0.04, 0.034],
    [0.33, -0.124, 0.032, 0.026],
    [0.468, 0.108, 0.025, 0.02],
  ] as const)
    cobble(
      s,
      d * (x + rnd() * 0.012),
      z + (rnd() - 0.5) * 0.02,
      r * (0.9 + rnd() * 0.2),
      h,
      vary(stone, rnd, 1.6),
      rnd,
    );
}

/** The pillar a corner turns about: four courses of square stone and a cap, wider than the wall. */
function pillar(s: ShapeBuilder, x: number, stone: number, rnd: () => number): void {
  const w = 0.102;
  let y = 0;
  for (let c = 0; c < 4; c++) {
    const h = [0.056, 0.05, 0.05, 0.042][c]!;
    const c0 = vary(stone, rnd, 1.3);
    // Two stones a course, laid across the two below.
    const k = 0.42 + rnd() * 0.2;
    for (const [a, b] of [
      [-1, -1 + 2 * k],
      [-1 + 2 * k, 1],
    ] as const) {
      const [m, l] = [((a + b) / 2) * w, ((b - a) / 2) * w - 0.0015];
      const c1 = vary(c0, rnd, 0.9);
      const o = { soft: 0.009, rough: 0.0024, wear: 0.16 };
      if (c % 2) block(s, [x + m, y + h / 2, 0], [l, h / 2 - 0.001, w], c1, rnd, o);
      else block(s, [x, y + h / 2, m], [w, h / 2 - 0.001, l], c1, rnd, o);
    }
    y += h;
  }
  block(s, [x, y + 0.017, 0], [w + 0.014, 0.017, w + 0.014], mixMoss(vary(stone, rnd, 0.8), 0.22), rnd, {
    soft: 0.012,
    batter: 0.86,
    wear: 0.22,
  });
}

/** Three long stones through the wall, one above the next, to go over by. */
function steps(s: ShapeBuilder, stone: number, rnd: () => number): void {
  for (let i = 0; i < 3; i++)
    for (const z of [-1, 1]) {
      const x = z * (-0.09 + i * 0.075);
      const y = 0.044 + i * 0.047;
      const out = [0.082, 0.066, 0.05][i]!;
      block(
        s,
        [x, y, z * (half(y) + out / 2 - 0.012)],
        [0.046, 0.0105, out / 2 + 0.012],
        tone(vary(stone, rnd, 0.8), 0.06),
        rnd,
        {
          soft: 0.007,
          rough: 0.0015,
          wear: 0.36,
          noBase: false,
        },
      );
    }
}

/** The spans of the three courses and of the slabs on top, given what the ends do. */
function spansOf(look: RunLook, tumbled: readonly [boolean, boolean]): readonly Course[] {
  return [0, 1, 2, 3].map((c): Course => {
    const side = (end: RunEnd, down: boolean): number =>
      down
        ? 0.5 - TUMBLE[c]!
        : c === 3
          ? end === RunEnd.stop || end === RunEnd.gate
            ? 0.4
            : 0.5
          : reach(end, c);
    return { x0: -side(look.left, tumbled[0]), x1: side(look.right, tumbled[1]) };
  });
}

export const lowWall: Kit = {
  id: 'low-wall',
  kind: 'decor',
  build: (opts) => {
    const look = readRunLook(opts);
    const rnd = seeded((opts?.seed ?? 12) + look.hand * 41 + look.left * 7 + look.right * 13);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const stone = STONES[look.kind % STONES.length]!;
    // Of a run's open ends one in two has been let go; a piece on its own has one of each.
    const alone = look.left === RunEnd.stop && look.right === RunEnd.stop;
    const tumbled = [
      look.left === RunEnd.stop && !alone && look.hand % 2 === 1,
      look.right === RunEnd.stop && (alone || look.hand % 2 === 1),
    ] as const;
    const spans = spansOf(look, tumbled);
    const top = spans[3]!;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        const lines = [wander(rnd), wander(rnd)];
        // The heart of it, dark: what shows between the stones.
        const core = heart(stone);
        for (let c = 0; c < 3; c++) {
          const { x0, x1 } = spans[c]!;
          const [y0, y1] = [COURSES[c]!, COURSES[c + 1]!];
          const [h0, h1] = [half(y0) - 0.006, half(y1) - 0.006];
          for (const z of [-1, 1])
            s.quad([x0, y0, z * h0], [x1, y0, z * h0], [x1, y1, z * h1], [x0, y1, z * h1], core, [0, 0, z]);
          // Where a tumbled course steps back, the packing inside shows.
          const next = spans[c + 1] ?? top;
          for (const [a, b, d] of [
            [next.x0, x0, -1],
            [next.x1, x1, 1],
          ] as const) {
            if (Math.abs(a - b) > 0.02)
              s.quad([a, y1, -h1], [b, y1, -h1], [b, y1, h1], [a, y1, h1], tone(stone, -0.3), [0, 1, 0]);
            s.quad([b, y0, -h0], [b, y0, h0], [b, y1, h1], [b, y1, -h1], tone(stone, -0.36), [d, 0, 0]);
          }
        }
        const through = [-0.24 + rnd() * 0.1, 0.2 + rnd() * 0.12];
        for (const z of [1, -1] as const) wallFace(s, z, spans, lines, stone, rnd, through);
        const ends = [
          [look.left, -1, tumbled[0]],
          [look.right, 1, tumbled[1]],
        ] as const;
        for (const [end, d, down] of ends) {
          if (down) {
            fallen(s, d, stone, rnd);
            // The last slab still up there has slid.
            block(
              s,
              [d * (0.5 - TUMBLE[3] + 0.02), 0.156, 0.012],
              [0.02, 0.05, 0.07],
              vary(stone, rnd, 1.2),
              rnd,
              {
                soft: 0.008,
                turn: 0.3 * d,
                tip: [0.02 * d, 0],
                rough: 0.004,
              },
            );
          } else if (end === RunEnd.stop || end === RunEnd.gate) cheek(s, d, stone, rnd);
          else if (end === RunEnd.corner) pillar(s, d * 0.5, stone, rnd);
        }
        const lean = look.hand % 2 ? 1 : -1;
        if (look.crossed) {
          steps(s, stone, rnd);
          coping(s, top.x0, -0.13, stone, rnd, lean);
          coping(s, 0.13, top.x1, stone, rnd, lean);
          block(s, [0, 0.153, 0], [0.128, 0.012, 0.086], tone(stone, 0.08), rnd, { soft: 0.008, wear: 0.4 });
        } else coping(s, top.x0, top.x1, stone, rnd, lean);
        // Moss in cushions where the slabs sit on the wall, on the side the sun does not reach.
        s.surface(SURFACE.leaf);
        for (let i = 0; i < 3; i++) {
          const x = top.x0 + 0.06 + rnd() * (top.x1 - top.x0 - 0.12);
          const y = 0.13 + rnd() * 0.012;
          s.blob(
            x,
            y,
            -(half(y) + 0.002),
            0.03 + rnd() * 0.022,
            0.012,
            0.011,
            tone(MOSS, (rnd() - 0.6) * 0.3),
            0,
            rnd,
            0.1,
          );
        }
        s.surface(SURFACE.stone);
      },
      () => {
        for (let c = 0; c < 3; c++) {
          const { x0, x1 } = spans[c]!;
          const [y0, y1] = [COURSES[c]!, COURSES[c + 1]!];
          const hex = tone(stone, [-0.2, 0, -0.08][c]!);
          for (const z of [-1, 1])
            s.quad(
              [x0, y0, z * half(y0)],
              [x1, y0, z * half(y0)],
              [x1, y1, z * half(y1)],
              [x0, y1, z * half(y1)],
              hex,
              [0, 0, z],
            );
          const next = spans[c + 1] ?? top;
          for (const [a, b, d] of [
            [next.x0, x0, -1],
            [next.x1, x1, 1],
          ] as const) {
            const end = d < 0 ? look.left : look.right;
            if (end !== RunEnd.stop && end !== RunEnd.gate) continue;
            s.quad([b, y0, -half(y0)], [b, y0, half(y0)], [b, y1, half(y1)], [b, y1, -half(y1)], hex, [
              d,
              0,
              0,
            ]);
            if (Math.abs(a - b) > 0.02)
              s.quad(
                [a, y1, -half(y1)],
                [b, y1, -half(y1)],
                [b, y1, half(y1)],
                [a, y1, half(y1)],
                tone(stone, -0.2),
                [0, 1, 0],
              );
          }
        }
        // The slabs as five lumps with a notch between, so its top is never a ruled line.
        const n = 5;
        const step = (top.x1 - top.x0) / n;
        for (let i = 0; i < n; i++) {
          const [a, b] = [top.x0 + step * i, top.x0 + step * (i + 1)];
          const hex = i % 2 ? mixMoss(stone, 0.3) : tone(stone, 0.12);
          farBox(s, a + 0.008, BODY, -0.08, b - 0.008, 0.18 + (i % 3) * 0.006, 0.08, hex, 'b');
        }
        for (const [end, d, down] of [
          [look.left, -1, tumbled[0]],
          [look.right, 1, tumbled[1]],
        ] as const)
          if (end === RunEnd.corner)
            farBox(s, d * 0.5 - 0.108, 0, -0.108, d * 0.5 + 0.108, 0.23, 0.108, tone(stone, 0.05));
          else if (down) {
            farBox(s, d > 0 ? 0.29 : -0.37, 0, -0.152, d > 0 ? 0.37 : -0.29, 0.024, -0.09, tone(stone, 0.02));
            farBox(s, d > 0 ? 0.36 : -0.44, 0, 0.09, d > 0 ? 0.44 : -0.36, 0.032, 0.152, tone(stone, -0.05));
            farBox(s, d > 0 ? 0.4 : -0.5, 0, -0.05, d > 0 ? 0.5 : -0.4, 0.045, 0.06, tone(stone, -0.05));
          }
      },
    );
    s.surface(SURFACE.plain);
    return s.stand().build();
  },
};
