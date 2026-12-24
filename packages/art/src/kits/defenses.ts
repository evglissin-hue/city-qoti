// The Watch's defenses (docs/spec/14-challenge.md, Defenses), storybook rather than grim: a
// palisade of pointed logs, a dry stone wall (with ivy or a flower box when fitted), a gate under a
// little shingle cap with a lantern on each post, a log watchtower, the Watch House, a bell tower,
// a net trap and a pit trap. Wall pieces join the wall pieces beside them (params `wx-`, `wx+`,
// `wz-`, `wz+`, kit-local); damage (`dmg` 1 chipped, 2 breached, 3 down) shows as broken logs or
// fallen stones, with fresh timber or stone stacked ready for the builders to mend it; a gate is
// shut with `open: false`; a sprung trap has `sprung`. Both levels from one code path.
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { shell, windowRow, windowStyle, type Built } from './buildings';
import { ivyLeaves } from './details';
import { bar, block, cobble, cut, globe, lathe, off, rod, sheet, tone as shade, unit } from './handwork';
import { doorSteps, flag, footFlowers, spire } from './landmark';
import { finial, turret } from './massing';
import {
  chimneyPart,
  doorPart,
  faceBox,
  facePoint,
  faceQuad,
  hangingSign,
  kitBuilder,
  type Face,
} from './parts';
import { bench, wallLantern, weathervane } from './props';
import { roofPart, type RoofMaterial } from './roofs';
import { paper } from './signs';
import { customOf, streams, FLOWERS } from './style';
import type { Kit, KitAnchors, KitBuildOptions } from './types';

const LOG = 0x8a6440;
const FRESH = 0xd9b98a;
const ROPE = 0xc9b07a;

/** Directions a wall piece runs from its middle, kit-local: [dx, dz]. */
const DIRS: readonly [string, number, number][] = [
  ['wx-', -1, 0],
  ['wx+', 1, 0],
  ['wz-', 0, -1],
  ['wz+', 0, 1],
];

/** The arms of a wall piece: the joined sides, or a straight run along x when it stands alone. */
function armsOf(opts: KitBuildOptions | undefined): [number, number][] {
  const p = opts?.params ?? {};
  const arms = DIRS.filter(([k]) => p[k] === true).map(([, dx, dz]) => [dx, dz] as [number, number]);
  if (arms.length === 0)
    return [
      [-1, 0],
      [1, 0],
    ];
  // A piece joined on one side only still reaches across its tile, so a run ends on a full piece.
  if (arms.length === 1) arms.push([-arms[0]![0], -arms[0]![1]]);
  return arms;
}

/** Whether a piece stands beside this one on that side, so their courses can run into each other. */
function joined(opts: KitBuildOptions | undefined, arm: [number, number]): boolean {
  const key = DIRS.find(([, dx, dz]) => dx === arm[0] && dz === arm[1])?.[0];
  return key !== undefined && opts?.params?.[key] === true;
}

function damageOf(opts: KitBuildOptions | undefined): number {
  const d = Number(opts?.params?.dmg ?? 0);
  return d >= 1 && d <= 3 ? Math.floor(d) : 0;
}

/** A point `t` (0 at the middle, 1 at the edge) along an arm, `side` across it. */
function along(arm: [number, number], t: number, side = 0): [number, number] {
  return [0.5 + arm[0] * 0.5 * t - arm[1] * side, 0.5 + arm[1] * 0.5 * t + arm[0] * side];
}

/** Fresh timber or dressed stone stacked by a damaged piece, ready for mending. */
function mendingPile(s: ShapeBuilder, stone: boolean, rnd: () => number): void {
  s.nearOnly(() => {
    const x = 0.2 + rnd() * 0.1;
    const z = 0.8 + rnd() * 0.08;
    if (stone) {
      s.surface(SURFACE.stone);
      for (let i = 0; i < 5; i++) {
        const y = Math.floor(i / 3) * 0.048;
        const at: V3 = [x + (i % 3) * 0.092 + (i > 2 ? 0.046 : 0) - 0.05, y + 0.024, z];
        block(s, at, [0.043, 0.0235, 0.036], vary(0xd8d0c0, rnd, 0.9), rnd, {
          soft: 0.008,
          rough: 0.002,
          turn: (rnd() - 0.5) * 0.24,
        });
      }
    } else {
      s.surface(SURFACE.timber);
      for (let i = 0; i < 3; i++) {
        const y = 0.025 + (i === 2 ? 0.045 : 0);
        const zz = z - 0.03 + (i === 2 ? 0.025 : i * 0.05);
        bar(s, [x - 0.12, y, zz], [x + 0.12, y, zz], vary(FRESH, rnd, 0.5), {
          w: 0.044,
          h: 0.044,
          wear: 0.3,
          end: shade(FRESH, 0.3),
        });
      }
      // The mallet, waiting.
      beam(s, [x + 0.16, 0.012, z + 0.02], [x + 0.26, 0.012, z - 0.04], 0.008, palette.wood);
      s.box(x + 0.14, 0, z - 0.0, x + 0.19, 0.04, z + 0.05, palette.darkWood);
    }
    s.surface(SURFACE.plain);
  });
}

// --- Palisade -----------------------------------------------------------------------------------

/**
 * One log of a palisade, set in the ground and hewn to a point by three strokes of an axe a side: bark, then
 * white wood. `top` cuts it off lower, splintered.
 */
function hewnLog(
  s: ShapeBuilder,
  x: number,
  z: number,
  r: number,
  h: number,
  wood: number,
  rnd: () => number,
  top = h,
): void {
  const lean: readonly [number, number] = [(rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05];
  const turn = rnd() * 6.283;
  const at = { x, z, lean, turn };
  s.surface(SURFACE.timber);
  const whole = top >= h;
  lathe(
    s,
    [
      [r * 1.05, 0, shade(wood, -0.34)],
      [r * 1.02, 0.07, wood],
      [r * 0.96, top * 0.6, shade(wood, 0.06)],
      [r * 0.94, top - 0.012, wood],
    ],
    8,
    at,
  );
  s.surface(SURFACE.woodGrain);
  const white = vary(FRESH, rnd, 0.8);
  if (whole)
    lathe(
      s,
      [
        [r * 0.94, top - 0.012, shade(white, -0.12)],
        [r * 0.34, top + 0.082, white],
        [0, top + 0.1, shade(white, 0.3)],
      ],
      5,
      { ...at, flat: true },
    );
  else {
    const n = 7;
    const c: V3 = [x + lean[0] * top, top, z + lean[1] * top];
    for (let j = 0; j < n; j++) {
      const p = (k: number): V3 => {
        const a = turn + ((k % n) / n) * 6.283;
        return [
          c[0] + Math.cos(a) * r * 0.93,
          top - 0.012 + ((k % n) % 2 ? 0.05 : 0) * (0.5 + 0.5 * Math.sin((k % n) * 2.7)),
          c[2] + Math.sin(a) * r * 0.93,
        ];
      };
      s.tri(p(j), p(j + 1), [c[0], top + 0.012, c[2]], j % 2 ? white : shade(white, -0.14), [0, 1, 0]);
    }
  }
}

function palisade(opts: KitBuildOptions | undefined): Built {
  const rnd = seeded(opts?.seed ?? 31);
  const s = kitBuilder(opts);
  const dmg = damageOf(opts);
  const arms = armsOf(opts);
  const H = 0.62;
  s.surface(SURFACE.timber);
  // The middle post, a little taller, with a rope lashing.
  const postH = H + 0.06;
  s.levels(
    () => {
      hewnLog(s, 0.5, 0.5, 0.066, postH, vary(LOG, rnd, 0.5), rnd);
      s.surface(SURFACE.plain);
      for (let i = 0; i < 4; i++)
        lathe(
          s,
          [
            [0.06, H - 0.168 + i * 0.014, shade(ROPE, -0.3)],
            [0.0725, H - 0.161 + i * 0.014, i % 2 ? ROPE : shade(ROPE, 0.14)],
            [0.06, H - 0.154 + i * 0.014, ROPE],
          ],
          9,
          { x: 0.5, z: 0.5 },
        );
      s.surface(SURFACE.timber);
    },
    () => {
      s.box(0.44, 0, 0.44, 0.56, postH, 0.56, LOG);
    },
  );
  for (const arm of arms) {
    const n = 4;
    // Which logs are broken, by damage: one snapped short, then a gap, then most of the arm down.
    const broken = dmg >= 1 ? 1 + Math.floor(rnd() * (n - 1)) : -1;
    s.levels(
      () => {
        for (let i = 0; i < n; i++) {
          const t = (i + 0.75) / n;
          const [x, z] = along(arm, t);
          const h = H - 0.04 + (rnd() - 0.5) * 0.08;
          const r = 0.056 + rnd() * 0.01;
          const wood = vary(LOG, rnd, 0.9);
          let top = h;
          if (dmg >= 3 && i > 0) top = 0.08 + rnd() * 0.06;
          else if (dmg >= 2 && (i === broken || i === broken - 1)) top = i === broken ? 0 : 0.18;
          else if (dmg >= 1 && i === broken) top = h * 0.55;
          if (top > 0) hewnLog(s, x, z, r, h, wood, rnd, top);
          if (top < h && (dmg >= 2 || i === broken)) {
            // The fallen piece lies beside its stump.
            const [fx, fz] = along(arm, t, 0.12 + rnd() * 0.06);
            const [tx, tz] = along(arm, t - 0.15, 0.12 + (h - top) * 0.8);
            s.surface(SURFACE.timber);
            rod(
              s,
              [
                [fx, r, fz],
                [tx, r * 0.8, tz],
              ],
              r * 0.85,
              wood,
              { sides: 7, caps: true, taper: 0.7, tip: FRESH },
            );
          }
        }
        // Two rails on the inner (z-) face, lashed at every other log, and the bank thrown up at its foot.
        if (dmg < 3)
          for (const y of [0.18, H - 0.14]) {
            const [ax, az] = along(arm, 0.02, -0.071);
            const end = dmg >= 2 ? 0.45 : 1.02;
            const [bx, bz] = along(arm, end, -0.071);
            s.surface(SURFACE.timber);
            rod(
              s,
              [
                [ax, y, az],
                [(ax + bx) / 2, y + 0.006, (az + bz) / 2],
                [bx, y, bz],
              ],
              0.0185,
              vary(palette.wood, rnd, 0.6),
              { sides: 6, caps: true },
            );
            s.surface(SURFACE.plain);
            for (const t of [0.44, 0.94]) {
              if (t > end) continue;
              const [cx, cz] = along(arm, t, -0.071);
              const f: V3 = [arm[0], 0, arm[1]];
              for (const k of [-0.009, 0.004])
                rod(
                  s,
                  [
                    [cx + f[0] * k, y, cz + f[2] * k],
                    [cx + f[0] * (k + 0.0085), y, cz + f[2] * (k + 0.0085)],
                  ],
                  0.0232,
                  k < 0 ? ROPE : shade(ROPE, 0.16),
                  { sides: 6 },
                );
            }
          }
        s.surface(SURFACE.dirt);
        const earth = vary(0xa98a62, rnd, 0.6);
        const m = 5;
        for (const side of [-1, 1]) {
          const p = (k: number, out: number, y: number): V3 => {
            const [x, z] = along(arm, 0.08 + (k / m) * 0.92, side * out);
            return [x, y, z];
          };
          const wide = Array.from({ length: m + 1 }, () => 0.1 + rnd() * 0.035);
          const high = Array.from({ length: m + 1 }, () => 0.03 + rnd() * 0.022);
          for (let k = 0; k < m; k++)
            s.quad(
              p(k, wide[k]!, 0),
              p(k + 1, wide[k + 1]!, 0),
              p(k + 1, 0.03, high[k + 1]!),
              p(k, 0.03, high[k]!),
              k % 2 ? earth : shade(earth, 0.07),
              [-arm[1] * side, 1, arm[0] * side],
            );
          s.surface(SURFACE.plain);
          for (let k = 0; k < 4; k++) {
            const [x, z] = along(arm, 0.14 + rnd() * 0.84, side * (0.1 + rnd() * 0.03));
            s.grassBlade(
              x,
              z,
              0.04 + rnd() * 0.05,
              0.011,
              0.02,
              Math.atan2(arm[0] * side, -arm[1] * side),
              0x5f8a48,
              0x9dc06a,
              1,
            );
          }
          s.surface(SURFACE.dirt);
        }
        s.surface(SURFACE.timber);
      },
      () => {
        const top = dmg >= 3 ? 0.14 : dmg >= 2 ? H * 0.6 : H;
        const [ax, az] = along(arm, 0.18, 0);
        const [bx, bz] = along(arm, 1, 0);
        s.box(
          Math.min(ax, bx) - Math.abs(arm[1]) * 0.055,
          0,
          Math.min(az, bz) - Math.abs(arm[0]) * 0.055,
          Math.max(ax, bx) + Math.abs(arm[1]) * 0.055,
          top,
          Math.max(az, bz) + Math.abs(arm[0]) * 0.055,
          LOG,
        );
        if (dmg < 3) {
          // A row of points along the top, as two long teeth.
          for (const t of [0.4, 0.8]) {
            const [x, z] = along(arm, t);
            s.cylinder(x, z, 0.08, 0, top, top + 0.1, FRESH, 4, Math.PI / 4);
          }
        }
      },
    );
  }
  s.surface(SURFACE.plain);
  if (dmg > 0) mendingPile(s, false, rnd);
  return { s, anchors: {} };
}

// --- Stone wall ---------------------------------------------------------------------------------

/** Modules fitted on a building, from its params (`mod:<slot>` is the module id). */
export function moduleIn(opts: KitBuildOptions | undefined, slot: string): string | undefined {
  const v = opts?.params?.[`mod:${slot}`];
  return typeof v === 'string' ? v : undefined;
}

function stoneWall(opts: KitBuildOptions | undefined): Built {
  const rnd = seeded(opts?.seed ?? 37);
  const s = kitBuilder(opts);
  const dmg = damageOf(opts);
  const arms = armsOf(opts);
  const H = 0.5;
  const T = 0.11;
  const tone = vary(0xc4bcab, rnd, 0.5);
  const mod = moduleIn(opts, 'wall');
  const mossy = (hex: number, k: number): number => mixHex(hex, palette.roofMoss, k);
  // The middle: a pier of squared stone, two to a course and turned at every course, under a cap with a ball.
  const P = T + 0.026;
  s.surface(SURFACE.stone);
  s.levels(
    () => {
      let y = 0;
      for (let c = 0; c < 5; c++) {
        const h = [0.12, 0.112, 0.108, 0.104, 0.096][c]!;
        const k = 0.36 + rnd() * 0.28;
        for (const [a, b] of [
          [-1, -1 + 2 * k],
          [-1 + 2 * k, 1],
        ] as const) {
          const [m, l] = [((a + b) / 2) * P, ((b - a) / 2) * P - 0.0022];
          const hex = c ? vary(tone, rnd, 1.3) : mossy(vary(shade(tone, -0.1), rnd, 1.2), 0.18);
          const [at, half]: [V3, V3] =
            c % 2
              ? [
                  [0.5 + m, y + h / 2, 0.5],
                  [l, h / 2 - 0.002, P],
                ]
              : [
                  [0.5, y + h / 2, 0.5 + m],
                  [P, h / 2 - 0.002, l],
                ];
          block(s, at, half, hex, rnd, { soft: 0.014, rough: 0.003, wear: 0.2 });
        }
        y += h;
      }
      if (dmg >= 3) return;
      const cap = vary(palette.foundation, rnd, 0.6);
      block(s, [0.5, y + 0.021, 0.5], [P + 0.024, 0.021, P + 0.024], mossy(cap, 0.14), rnd, {
        soft: 0.016,
        batter: 0.9,
        wear: 0.24,
      });
      globe(s, 0.5, y + 0.082, 0.5, 0.056, 0.94, vary(palette.stone, rnd, 0.6), mossy(palette.stone, 0.4), 9);
    },
    () => {
      s.box(0.5 - P, 0, 0.5 - P, 0.5 + P, H + 0.04, 0.5 + P, tone, 'b');
      s.box(
        0.5 - P - 0.02,
        H + 0.04,
        0.5 - P - 0.02,
        0.5 + P + 0.02,
        H + 0.08,
        0.5 + P + 0.02,
        palette.foundation,
      );
    },
  );
  for (const arm of arms) {
    const gap = dmg >= 2 ? 0.45 + rnd() * 0.25 : 2;
    const next = joined(opts, arm);
    /** A stone in the arm from t0 to t1, y0 to y1, `half` thick each way. */
    const lay = (
      [t0, t1]: readonly [number, number],
      [y0, y1]: readonly [number, number],
      half: number,
      hex: number,
      soft: number,
      tip = 0,
    ): void => {
      const [ax, az] = along(arm, t0);
      const [bx, bz] = along(arm, t1);
      const l = (t1 - t0) * 0.25 - 0.0026;
      block(
        s,
        [(ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2],
        arm[0] ? [l, (y1 - y0) / 2 - 0.0022, half] : [half, (y1 - y0) / 2 - 0.0022, l],
        hex,
        rnd,
        { soft, rough: 0.0036, wear: 0.2, tip: arm[0] ? [tip, 0] : [0, tip] },
      );
    };
    s.levels(
      () => {
        // Courses of squared stone, no joint over the joint below, thinner as they go up; where a piece
        // stands beside this one, every other course runs on into it.
        const lines = [0, 0.12, 0.232, 0.34, 0.434, H];
        const last = lines.length - 2;
        const stands = dmg < 2 ? 1 : dmg === 2 ? gap - 0.16 : 0;
        if (dmg < 3) {
          // The dark at the bottom of the joints.
          const [ax, az] = along(arm, 0.2);
          const [bx, bz] = along(arm, Math.min(1, stands));
          const k = T - 0.016;
          s.box(
            Math.min(ax, bx) - Math.abs(arm[1]) * k,
            0,
            Math.min(az, bz) - Math.abs(arm[0]) * k,
            Math.max(ax, bx) + Math.abs(arm[1]) * k,
            H - (dmg ? 0.12 : 0.01),
            Math.max(az, bz) + Math.abs(arm[0]) * k,
            shade(tone, -0.44),
            'b',
          );
        }
        for (let c = 0; c <= last; c++) {
          if (dmg >= 3 && c >= 1) break;
          const [y0, y1] = [lines[c]!, lines[c + 1]!];
          const half = T + 0.014 - (y0 + y1) * 0.024;
          const run = next ? ((arm[0] + arm[1] > 0 ? c : c + 1) % 2 ? 0.05 : -0.05) : 0;
          const end = 1 + run;
          let t = 0.22;
          for (let i = 0; t < end - 0.001; i++) {
            let len = 0.2 + rnd() * 0.16 + (i === 0 && c % 2 ? 0.1 : 0);
            if (end - t - len < 0.15) len = end - t;
            const hole =
              (dmg >= 2 && c >= 1 && t + len > gap - 0.15 && t < gap + 0.1) ||
              (dmg === 1 && c === last && rnd() < 0.35);
            let hex = vary(rnd() < 0.2 ? shade(tone, -0.1) : tone, rnd, 1.6);
            if (c === 0) hex = mossy(shade(hex, -0.08), rnd() * 0.3);
            if (!hole) lay([t, t + len], [y0, y1], half, hex, 0.013);
            t += len;
          }
        }
        // The coping: stones set on edge along the top, a tall one, a low one, as wallers do it.
        const end = dmg < 2 ? 1 : dmg === 2 ? gap - 0.2 : 0;
        const coping = vary(palette.foundation, rnd, 0.5);
        for (let t = 0.22, i = 0; t < end - 0.02; i++) {
          let len = 0.1 + 0.06 * rnd();
          if (end - t - len < 0.08) len = end - t;
          const tall = (i % 2 ? 0.088 : 0.052) + 0.018 * rnd();
          const green = rnd();
          const hex = vary(coping, rnd, 1.2);
          lay(
            [t, t + len],
            [H, H + tall],
            T + 0.01 + 0.014 * rnd(),
            green > 0.6 ? mossy(hex, green * 0.5) : hex,
            0.016,
            (rnd() - 0.5) * 0.016,
          );
          t += len;
        }
        if (dmg >= 2) {
          // Tumbled stones at its foot.
          for (let i = 0; i < 5; i++) {
            const [x, z] = along(
              arm,
              Math.min(0.95, gap - 0.1 + rnd() * 0.3),
              (rnd() < 0.5 ? -1 : 1) * (0.16 + rnd() * 0.1),
            );
            cobble(s, x, z, 0.044 + rnd() * 0.016, 0.044 + rnd() * 0.02, vary(tone, rnd, 1.4), rnd);
          }
        }
      },
      () => {
        const top = dmg >= 3 ? H / 4 : dmg >= 2 ? H * 0.7 : H + 0.05;
        const [ax, az] = along(arm, 0.2);
        const [bx, bz] = along(arm, 1);
        s.box(
          Math.min(ax, bx) - Math.abs(arm[1]) * T,
          0,
          Math.min(az, bz) - Math.abs(arm[0]) * T,
          Math.max(ax, bx) + Math.abs(arm[1]) * T,
          top,
          Math.max(az, bz) + Math.abs(arm[0]) * T,
          tone,
          'b',
        );
      },
    );
  }
  // Modules: ivy over the stones, or a box of flowers on the coping.
  if (mod === 'ivy' && dmg < 3) {
    // Ivy up both faces of the run, spilling over the coping.
    const alongX = arms.some((a) => a[0] !== 0);
    for (const sign of [1, -1]) {
      const f: Face = alongX
        ? { dir: sign > 0 ? 'z+' : 'z-', plane: 0.5 + sign * T }
        : { dir: sign > 0 ? 'x+' : 'x-', plane: 0.5 + sign * T };
      ivyLeaves(s, f, 0.05, 0.95, H + 0.04, rnd);
    }
    s.nearOnly(() => {
      s.surface(SURFACE.leaf);
      for (let i = 0; i < 5; i++) {
        const t = 0.1 + i * 0.2 + rnd() * 0.05;
        const [px, pz] = alongX ? [t, 0.5] : [0.5, t];
        s.blob(px, H + 0.07, pz, 0.08, 0.04, 0.08, vary(i % 2 ? 0x5f9350 : 0x84b35c, rnd, 0.6), 0, rnd, 0.2);
      }
      s.surface(SURFACE.plain);
    });
  } else if (mod === 'flower-boxes' && dmg < 2) {
    s.detail(() => {
      for (const arm of arms) {
        const [ax, az] = along(arm, 0.35);
        const [bx, bz] = along(arm, 0.9);
        const x0 = Math.min(ax, bx) - Math.abs(arm[1]) * 0.07;
        const x1 = Math.max(ax, bx) + Math.abs(arm[1]) * 0.07;
        const z0 = Math.min(az, bz) - Math.abs(arm[0]) * 0.07;
        const z1 = Math.max(az, bz) + Math.abs(arm[0]) * 0.07;
        s.surface(SURFACE.timber);
        s.box(x0, H + 0.05, z0, x1, H + 0.12, z1, vary(palette.wood, rnd, 0.5));
        s.surface(SURFACE.leaf);
        s.blob(
          (x0 + x1) / 2,
          H + 0.14,
          (z0 + z1) / 2,
          (x1 - x0) / 2,
          0.05,
          (z1 - z0) / 2,
          vary(palette.leaf, rnd),
          1,
          rnd,
          0.1,
        );
        s.surface(SURFACE.flowers);
        for (let i = 0; i < 4; i++) {
          const k = (i + 0.5) / 4;
          s.blob(
            x0 + (x1 - x0) * k,
            H + 0.18,
            z0 + (z1 - z0) * k,
            0.03,
            0.025,
            0.03,
            FLOWERS[Math.floor(rnd() * FLOWERS.length)]!,
            0,
          );
        }
      }
    });
  }
  s.surface(SURFACE.plain);
  if (dmg > 0) mendingPile(s, true, rnd);
  return { s, anchors: {} };
}

// --- Gate ---------------------------------------------------------------------------------------

function gateKit(opts: KitBuildOptions | undefined): Built {
  const rnd = seeded(opts?.seed ?? 41);
  const s = kitBuilder(opts);
  const dmg = damageOf(opts);
  const open = opts?.params?.open !== false;
  const lights: V3[] = [];
  const wood = vary(palette.wood, rnd, 0.6);
  const paint = vary([0x5f7a52, 0x8a4f43, 0x4e6f86][Math.floor(rnd() * 3)]!, rnd, 0.4);
  const P = 0.085;
  const H = 0.82;
  // Two stout posts, hewn square, each on two courses of stone.
  for (const x of [0.07, 0.93])
    s.levels(
      () => {
        s.surface(SURFACE.stone);
        const k = P + 0.022;
        for (const [i, y] of [0.034, 0.096].entries())
          for (const side of [-1, 1]) {
            const m = side * (k / 2);
            const [at, half]: [V3, V3] = i
              ? [
                  [x + m, y, 0.5],
                  [k / 2 - 0.002, 0.029, k - 0.006],
                ]
              : [
                  [x, y, 0.5 + m],
                  [k, 0.033, k / 2 - 0.002],
                ];
            block(s, at, half, vary(palette.stone, rnd, 1), rnd, { soft: 0.013, rough: 0.003, wear: 0.2 });
          }
        s.surface(SURFACE.timber);
        const log = vary(LOG, rnd, 0.5);
        bar(s, [x, 0.12, 0.5], [x, H, 0.5], log, {
          w: P * 2,
          h: P * 2,
          up: [0, 0, 1],
          edges: 'all',
          soft: 0.26,
          wear: 0.24,
          open: 'ab',
        });
      },
      () => {
        s.surface(SURFACE.stone);
        s.box(x - P - 0.02, 0, 0.5 - P - 0.02, x + P + 0.02, 0.12, 0.5 + P + 0.02, palette.stone, 'b');
        s.surface(SURFACE.timber);
        s.box(x - P, 0.12, 0.5 - P, x + P, H, 0.5 + P, LOG, 'bt');
      },
    );
  // A beam across and a steep little roof on brackets, swept at the eaves: a lychgate for the valley's
  // front door, roofed in whatever the builders had left over.
  const own = seeded((opts?.seed ?? 41) * 3761 + 5);
  const roll = own();
  const material: RoofMaterial = roll < 0.4 ? 'shingle' : roll < 0.75 ? 'tile' : 'thatch';
  const cover = { shingle: 0x8f7f70, tile: palette.roofTerracotta, thatch: palette.roofThatch, slate: 0 }[
    material
  ];
  const y0 = H + 0.05;
  const y1 = H + 0.52;
  s.surface(SURFACE.timber);
  s.levels(
    () => {
      const oak = {
        edges: 'all',
        soft: 0.3,
        wear: 0.2,
        end: mixHex(palette.timber, 0xe8c494, 0.35),
      } as const;
      bar(s, [-0.03, H + 0.04, 0.5], [1.03, H + 0.04, 0.5], palette.timber, { ...oak, w: 0.12, h: 0.08 });
      for (const x of [0.07, 0.93]) {
        bar(s, [x, H + 0.03, 0.235], [x, H + 0.03, 0.765], palette.timber, { ...oak, w: 0.09, h: 0.06 });
        // Knees that grew that way, let into the post, the beam and the brackets; an oak peg in each joint.
        for (const side of [-1, 1])
          bar(s, [x, H - 0.21, 0.5 + side * 0.075], [x, H + 0.012, 0.5 + side * 0.225], palette.timber, {
            w: 0.042,
            h: 0.036,
            bow: -0.022,
            open: 'ab',
          });
        const dir = x < 0.5 ? 1 : -1;
        bar(s, [x + dir * 0.075, H - 0.25, 0.5], [x + dir * 0.31, H + 0.012, 0.5], palette.timber, {
          w: 0.05,
          h: 0.046,
          bow: -0.034,
          open: 'ab',
        });
        for (const k of [-0.022, 0.022])
          rod(
            s,
            [
              [x + k, H + 0.04, 0.55],
              [x + k, H + 0.04, 0.57],
            ],
            0.008,
            0xc9a678,
            { sides: 5, caps: true },
          );
      }
    },
    () => {
      s.box(-0.02, H, 0.5 - 0.06, 1.02, H + 0.08, 0.5 + 0.06, palette.timber);
      for (const x of [0.07, 0.93])
        s.box(x - 0.045, H, 0.5 - 0.25, x + 0.045, H + 0.06, 0.5 + 0.25, palette.timber);
    },
  );
  for (const [x, n] of [
    [0, -1],
    [1, 1],
  ] as const)
    s.tri([x, y0, 0.5 - 0.24], [x, y0, 0.5 + 0.24], [x, y1 - 0.06, 0.5], vary(palette.wood, own, 0.6), [
      n,
      0,
      0,
    ]);
  s.surface(SURFACE.plain);
  roofPart(s, {
    shape: 'gable',
    material,
    x0: -0.09,
    z0: 0.5 - 0.33,
    x1: 1.09,
    z1: 0.5 + 0.33,
    y0,
    y1,
    color: vary(cover, own, 0.5),
    trim: palette.timber,
    ridgeAlongX: true,
    rnd: own,
    sag: 0.025,
  });
  if (material !== 'thatch') for (const x of [-0.07, 1.07]) finial(s, [x, y1, 0.5], palette.timber);
  s.surface(SURFACE.timber);
  // The leaves: planked, ledged and braced, painted, hung on long iron straps, with a ring to pull them to;
  // open they swing in to rest against the posts.
  const leaf = (hinge: number, dir: number): void => {
    const L = 0.4;
    const y0 = 0.08;
    const y1 = 0.6 - (dmg >= 2 ? 0.12 : 0);
    if (dmg >= 3 && dir > 0) return;
    /** On the leaf: `u` out from its hinge, at height `y`, `w` out from its face. */
    const at = (u: number, y: number, w: number): V3 =>
      open ? [hinge + dir * (0.04 + w), y, 0.48 - u] : [hinge + dir * (0.02 + u), y, 0.5 + w];
    const face: V3 = open ? [dir, 0, 0] : [0, 0, 1];
    s.levels(
      () => {
        s.surface(SURFACE.paintedWood);
        const n = 5;
        for (let i = 0; i < n; i++) {
          const u = ((i + 0.5) / n) * L;
          // A curve along the top, highest where the two meet; a board or two short where it was struck.
          const top = y1 - 0.02 + 0.055 * Math.sin((u / L) * 1.57) - (dmg && rnd() < 0.4 ? 0.09 * rnd() : 0);
          bar(s, at(u, y0 + (rnd() - 0.5) * 0.008, 0), at(u, top, 0), vary(paint, rnd, 0.7), {
            w: L / n - 0.004,
            h: 0.03,
            up: face,
            edges: 'all',
            soft: 0.24,
            wear: 0.34,
            open: 'a',
          });
        }
        s.surface(SURFACE.woodGrain);
        const ledge = { w: 0.017, h: 0.046, soft: 0.3, wear: 0.3 } as const;
        for (const y of [y0 + 0.09, y1 - 0.1])
          bar(s, at(0.012, y, 0.023), at(L - 0.012, y, 0.023), wood, ledge);
        bar(s, at(0.035, y0 + 0.115, 0.022), at(L - 0.04, y1 - 0.125, 0.022), wood, { ...ledge, h: 0.04 });
        s.surface(SURFACE.wroughtIron);
        const iron = 0x4c4e57;
        for (const y of [y0 + 0.09, y1 - 0.1]) {
          bar(s, at(-0.02, y, 0.034), at(0.24, y, 0.034), iron, { w: 0.006, h: 0.024, taper: 0.4, soft: 0 });
          for (const u of [0.04, 0.12, 0.19])
            rod(s, [at(u, y, 0.036), at(u, y, 0.041)], 0.005, shade(iron, 0.3), { sides: 5, caps: true });
        }
        const ring = Array.from({ length: 9 }, (_, i): V3 => {
          const a = (i / 8) * 6.283;
          return at(L - 0.075 + Math.sin(a) * 0.021, 0.345 - Math.cos(a) * 0.021, 0.024);
        });
        rod(s, ring, 0.0036, shade(iron, 0.2), { sides: 4 });
        s.surface(SURFACE.timber);
      },
      () => {
        const [a, b] = [at(0, y0, -0.02), at(L, y1, 0.02)];
        s.box(
          Math.min(a[0], b[0]),
          y0,
          Math.min(a[2], b[2]),
          Math.max(a[0], b[0]),
          y1,
          Math.max(a[2], b[2]),
          paint,
          'b',
        );
      },
    );
  };
  leaf(0.07 + P, 1);
  leaf(0.93 - P, -1);
  if (!open && dmg < 3) {
    // The bar across, dropped into its brackets.
    s.nearOnly(() => {
      bar(s, [0.12, 0.35, 0.462], [0.88, 0.35, 0.462], palette.darkWood, {
        w: 0.024,
        h: 0.042,
        edges: 'all',
      });
    });
  }
  // A lantern on each post, lit every night: the gate reads from afar after dark.
  for (const x of [0.07, 0.93]) lights.push(wallLantern(s, [x, 0.66, 0.5 + P], [0, 0, 1]));
  s.surface(SURFACE.plain);
  if (dmg > 0) mendingPile(s, false, rnd);
  return { s, anchors: { lights } };
}

// --- Watchtower ---------------------------------------------------------------------------------

function watchtower(opts: KitBuildOptions | undefined): Built {
  const rnd = seeded(opts?.seed ?? 43);
  const s = kitBuilder(opts);
  const lights: V3[] = [];
  const logs = vary(LOG, rnd, 0.5);
  const deck = 1.55;
  const a = 0.14;
  const b = 0.86;
  const ta = 0.24;
  const tb = 0.76;
  // Four splayed legs, cross braces on two levels.
  const legs: [V3, V3][] = [
    [
      [a, 0.08, a],
      [ta, deck, ta],
    ],
    [
      [b, 0.08, a],
      [tb, deck, ta],
    ],
    [
      [a, 0.08, b],
      [ta, deck, tb],
    ],
    [
      [b, 0.08, b],
      [tb, deck, tb],
    ],
  ];
  const at = (leg: number, t: number): V3 => {
    const [p, q] = legs[leg]!;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  };
  const SIDES = [
    [0, 1],
    [2, 3],
    [0, 2],
    [1, 3],
  ] as const;
  const d0 = 0.12;
  const d1 = 0.88;
  const rail = 0.24;
  const roofY = deck + 0.62;
  const corners = [
    [d0 + 0.03, d0 + 0.03],
    [d1 - 0.03, d0 + 0.03],
    [d0 + 0.03, d1 - 0.03],
    [d1 - 0.03, d1 - 0.03],
  ] as const;
  s.levels(
    () => {
      const own = seeded((opts?.seed ?? 43) * 3769 + 3);
      const foot = [a, b];
      s.surface(SURFACE.stone);
      for (const x of foot)
        for (const z of foot) {
          block(s, [x, 0.026, z], [0.094, 0.026, 0.088], vary(palette.stone, own, 1), own, {
            soft: 0.016,
            rough: 0.005,
            wear: 0.2,
          });
          block(s, [x, 0.068, z], [0.07, 0.022, 0.072], vary(palette.stone, own, 1), own, {
            soft: 0.014,
            rough: 0.003,
            turn: 0.2,
            wear: 0.22,
          });
        }
      // The legs are whole trunks with the bark on, let into the deck; the braces are poles lashed to them
      // and to each other where they cross.
      s.surface(SURFACE.timber);
      for (let i = 0; i < 4; i++)
        rod(s, [at(i, 0), at(i, 0.45), at(i, 1.02)], 0.052, vary(logs, own, 0.6), {
          sides: 8,
          taper: 0.8,
        });
      const pole = (p: V3, q: V3, r: number, hex: number): void =>
        rod(s, [p, q], r, hex, { sides: 6, caps: true, taper: 0.86, tip: shade(hex, 0.34) });
      const tie = (p: V3, q: V3, t: number, r: number): void => {
        s.surface(SURFACE.plain);
        const f = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
        const c = mid(p, q, t);
        for (let k = 0; k < 3; k++)
          rod(
            s,
            [off(c, f, (k - 1.5) * 0.0105), off(c, f, (k - 0.55) * 0.0105)],
            r,
            k % 2 ? shade(ROPE, 0.18) : ROPE,
            { sides: 6 },
          );
        s.surface(SURFACE.timber);
      };
      const mid = (p: V3, q: V3, t: number): V3 => [
        p[0] + (q[0] - p[0]) * t,
        p[1] + (q[1] - p[1]) * t,
        p[2] + (q[2] - p[2]) * t,
      ];
      for (const [i, j] of SIDES) {
        const [p0, p1, q0, q1] = [at(i, 0.1), at(j, 0.55), at(j, 0.1), at(i, 0.55)];
        const wide = (u: V3, v: V3): number => Math.abs(u[0] - v[0]) + Math.abs(u[2] - v[2]);
        const cross = wide(p0, q0) / (wide(p0, q0) + wide(p1, q1));
        pole(p0, p1, 0.0185, vary(palette.wood, own, 0.8));
        pole(q0, q1, 0.0185, vary(palette.wood, own, 0.8));
        tie(p0, p1, cross, 0.0265);
        const [g0, g1] = [at(i, 0.6), at(j, 0.6)];
        pole(mid(g0, g1, -0.08), mid(g0, g1, 1.08), 0.021, vary(palette.wood, own, 0.8));
        tie(g0, g1, 0.02, 0.027);
        tie(g0, g1, 0.98, 0.027);
      }
      // The struts that hold the deck out past the legs, and the joists it is laid on.
      for (const x of [d0 + 0.05, d1 - 0.05])
        for (const z of [d0 + 0.05, d1 - 0.05])
          bar(
            s,
            [x + (0.5 - x) * 0.32, deck - 0.26, z + (0.5 - z) * 0.32],
            [x, deck + 0.004, z],
            palette.timber,
            { w: 0.036, h: 0.036, open: 'b' },
          );
      const grain = mixHex(palette.wood, 0xf2d3a0, 0.4);
      for (const x of [ta - 0.01, 0.5, tb + 0.01])
        bar(s, [x, deck + 0.008, d0 - 0.03], [x, deck + 0.008, d1 + 0.03], palette.timber, {
          w: 0.044,
          h: 0.044,
          end: mixHex(palette.timber, 0xe8c494, 0.35),
        });
      s.surface(SURFACE.woodGrain);
      for (let i = 0; i < 8; i++) {
        const z = d0 + ((i + 0.5) / 8) * (d1 - d0);
        const [e, g] = [own() * 0.024, own() * 0.024];
        bar(s, [d0 - e, deck + 0.045, z], [d1 + g, deck + 0.045, z], vary(palette.wood, own, 1), {
          w: (d1 - d0) / 8 - 0.004,
          h: 0.03,
          wear: 0.3,
          end: grain,
        });
      }
      // The ladder up the front: ash poles, a rung let through every foot of it, not one quite level.
      const lz = 0.94;
      const lean = tb + 0.09 - lz;
      const tall = deck + 0.2;
      for (const x of [0.42, 0.58])
        rod(
          s,
          [
            [x, 0.004, lz],
            [x, tall, lz + lean * (tall / deck)],
          ],
          0.0135,
          palette.wood,
          { sides: 6, caps: true, tip: grain },
        );
      for (let i = 1; i <= 11; i++) {
        const y = (i / 11.4) * deck;
        const z = lz + (lean * y) / deck;
        rod(
          s,
          [
            [0.405, y + (own() - 0.5) * 0.012, z],
            [0.595, y + (own() - 0.5) * 0.012, z],
          ],
          0.0085,
          palette.darkWood,
          { sides: 5, caps: true },
        );
      }
      // Boards along the rail with a gap between, cut to a round, one missing where the ladder comes up.
      const n = 7;
      for (const [f, plane] of [
        ['z+', d1],
        ['z-', d0],
        ['x+', d1],
        ['x-', d0],
      ] as const) {
        const alongX = f[0] === 'z';
        const out = f[1] === '+' ? 1 : -1;
        const o = (u: number, y: number, w: number): V3 =>
          alongX ? [u, y, plane + out * w] : [plane + out * w, y, u];
        const [across, w]: [V3, number] = [alongX ? [1, 0, 0] : [0, 0, 1], (d1 - d0) / n / 2 - 0.007];
        for (let i = 0; i < n; i++) {
          if (f === 'z+' && i === 3) continue;
          const u = d0 + ((i + 0.5) / n) * (d1 - d0);
          const h = rail * (0.96 + 0.12 * own());
          cut(
            s,
            [
              [-w, 0],
              [w, 0],
              [w, h - w * 0.7],
              [w * 0.5, h],
              [-w * 0.5, h],
              [-w, h - w * 0.7],
            ],
            o(u, deck + 0.05, -0.012),
            across,
            [0, 1, 0],
            0.022,
            vary(palette.wood, own, 1.3),
            { edge: grain },
          );
        }
        for (const y of [0.075, rail - 0.065]) {
          const runs: readonly (readonly [number, number])[] =
            f === 'z+'
              ? [
                  [d0 - 0.02, 0.44],
                  [0.56, d1 + 0.02],
                ]
              : [[d0 - 0.02, d1 + 0.02]];
          for (const [u0, u1] of runs)
            bar(s, o(u0, deck + 0.05 + y, 0.012), o(u1, deck + 0.05 + y, 0.012), palette.timber, {
              w: 0.018,
              h: 0.036,
              wear: 0.26,
            });
        }
      }
      s.surface(SURFACE.timber);
      for (const [x, z] of corners)
        bar(s, [x, deck + 0.05, z], [x, roofY + 0.01, z], logs, {
          w: 0.046,
          h: 0.046,
          up: [0, 0, 1],
          edges: 'all',
          open: 'ab',
        });
      // Somebody's blanket over the rail, and a coil of rope on its peg.
      const [bx, bz] = own() < 0.5 ? [d0, -1] : [d1, 1];
      const mustard = vary(palette.mustard, own, 0.5);
      s.surface(SURFACE.cloth);
      sheet(
        s,
        5,
        7,
        (u, v) => {
          const drop = v < 0.45 ? (0.45 - v) * 0.3 : (v - 0.45) * 0.36;
          const side = v < 0.45 ? -1 : 1;
          const fold = Math.sin(u * 9) * 0.006 * Math.min(1, drop * 12);
          return [
            bx + bz * (side * Math.min(0.03, drop * 0.7 + 0.004) + 0.004 + fold * side),
            deck + 0.05 + rail + 0.028 - drop,
            0.3 + u * 0.24,
          ];
        },
        (_, v) => (Math.floor(v * 7) % 3 === 1 ? palette.navy : mustard),
      );
      s.surface(SURFACE.plain);
      const ring = (k: number): V3[] =>
        Array.from({ length: 11 }, (_, i): V3 => {
          const q = (i / 10) * 6.283;
          return [
            bx + bz * (0.028 + k * 0.006),
            deck + 0.17 + Math.cos(q) * (0.056 - k * 0.004),
            0.72 + Math.sin(q) * 0.04,
          ];
        });
      for (const k of [0, 1, 2]) rod(s, ring(k), 0.0056, k % 2 ? shade(ROPE, 0.14) : ROPE, { sides: 4 });
      s.surface(SURFACE.timber);
    },
    () => {
      s.surface(SURFACE.stone);
      for (const [x, z] of [
        [a, a],
        [b, a],
        [a, b],
        [b, b],
      ] as const)
        s.box(x - 0.07, 0, z - 0.07, x + 0.07, 0.08, z + 0.07, palette.stone, 'b');
      s.surface(SURFACE.timber);
      for (const [p, q] of legs) beam(s, p, q, 0.045, logs);
      for (const [i, j] of SIDES) beam(s, at(i, 0.55), at(j, 0.55), 0.02, logs);
      s.box(d0, deck, d0, d1, deck + 0.06, d1, palette.wood);
      s.box(d0, deck + 0.06, d0, d1, deck + 0.06 + rail, d1, palette.wood);
      for (const [x, z] of corners) beam(s, [x, deck + 0.06, z], [x, roofY, z], 0.022, logs);
    },
  );
  // The hat: thatch kicked out at the brim, tied off, with the Watch's pennant on it.
  const straw = vary(palette.roofThatch, rnd, 0.5);
  const tip = spire(
    s,
    0.5,
    0.5,
    roofY,
    0.49,
    0.66,
    8,
    straw,
    'thatch',
    seeded((opts?.seed ?? 43) * 3779),
    false,
  );
  s.surface(SURFACE.thatch);
  s.nearOnly(() =>
    s.cylinder(0.5, 0.5, 0.04, 0.055, tip[1] - 0.1, tip[1] - 0.02, mixHex(straw, 0x5a4326, 0.2), 6),
  );
  s.surface(SURFACE.timber);
  s.detail(() => {
    beam(s, [0.5, tip[1] - 0.06, 0.5], [0.5, tip[1] + 0.3, 0.5], 0.01, palette.darkWood);
    s.surface(SURFACE.plain);
    s.blob(0.5, tip[1] + 0.31, 0.5, 0.018, 0.018, 0.018, 0xd9b04a, 0);
    flag(s, 0.5, tip[1] + 0.28, 0.5, 0.32, 0.16, palette.mustard, palette.navy);
  });
  lights.push(wallLantern(s, [0.5, deck + 0.5, d1 - 0.03], [0, 0, 1]));
  s.surface(SURFACE.plain);
  return { s, anchors: { lights } };
}

// --- Bell tower ---------------------------------------------------------------------------------

function bellTower(opts: KitBuildOptions | undefined): Built {
  const rnd = seeded(opts?.seed ?? 47);
  const s = kitBuilder(opts);
  const lights: V3[] = [];
  const tone = vary(0xc9c0ae, rnd, 0.5);
  const own = seeded((opts?.seed ?? 47) * 3793 + 11);
  // A campanile in small: a battered foot, a slim shaft of coursed stone with cut corners and slits for
  // the stair, a belfry framed in oak and open to the four winds, and a spire that can be seen from any
  // field in the valley.
  const floor = 1.34;
  const top = 1.96;
  const [a0, a1] = [0.2, 0.8];
  s.surface(SURFACE.stone);
  s.jitter(0.03);
  s.box(a0, 0.3, a0, a1, floor, a1, tone, 'tb');
  s.jitter(0);
  for (const [nx, nz] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ] as const) {
    const at = (k: number, y: number, r: number): V3 =>
      nx === 0 ? [0.5 + k * r, y, 0.5 + nz * r] : [0.5 + nx * r, y, 0.5 + k * r];
    s.quad(at(-1, 0, 0.36), at(1, 0, 0.36), at(1, 0.34, 0.3), at(-1, 0.34, 0.3), tone, [nx, 0.2, nz]);
  }
  const front: Face = { dir: 'z+', plane: a1 };
  const cut = vary(palette.foundation, rnd, 0.5);
  s.nearOnly(() => {
    // Cut stones up the corners, long and short, and the slits that light the stair.
    for (let i = 0; i < 6; i++) {
      const y = 0.36 + i * 0.165;
      for (const cx of [a0, a1])
        for (const cz of [a0, a1]) {
          const long = (i + (cx === cz ? 1 : 0)) % 2 === 0;
          const [rx, rz] = long ? [0.1, 0.055] : [0.055, 0.1];
          const [ix, iz] = [cx === a0 ? 1 : -1, cz === a0 ? 1 : -1];
          s.box(
            Math.min(cx - ix * 0.014, cx + ix * rx),
            y,
            Math.min(cz - iz * 0.014, cz + iz * rz),
            Math.max(cx - ix * 0.014, cx + ix * rx),
            y + 0.13,
            Math.max(cz - iz * 0.014, cz + iz * rz),
            vary(cut, own, 1),
            'tb',
          );
        }
    }
    for (const [f, y] of [
      [front, 0.98],
      [{ dir: 'x+', plane: a1 }, 0.72],
      [{ dir: 'x-', plane: a0 }, 0.84],
      [{ dir: 'x+', plane: a1 }, 1.1],
    ] as [Face, number][]) {
      faceBox(s, f, 0.44, y - 0.03, 0, 0.56, y + 0.2, 0.016, cut, true);
      faceQuad(s, f, 0.47, y, 0.53, y + 0.17, 0.018, 0x2e2a30);
    }
  });
  s.box(a0 - 0.05, floor - 0.04, a0 - 0.05, a1 + 0.05, floor + 0.02, a1 + 0.05, cut);
  doorSteps(s, front, 0.5, 0.3, 2, 0.08, palette.stone, own, 0.04);
  doorPart(s, front, 0.5, 0.2, 0.44, vary(0x8a4f43, rnd, 0.4), palette.stone, 'arched', 0.05);
  s.surface(SURFACE.timber);
  const oak = palette.timber;
  for (const x of [a0 + 0.02, a1 - 0.02])
    for (const z of [a0 + 0.02, a1 - 0.02])
      s.box(x - 0.04, floor, z - 0.04, x + 0.04, top, z + 0.04, oak, 'tb');
  s.nearOnly(() => {
    // Arched braces under the plate, and a rail of cut boards.
    for (const f of [
      front,
      { dir: 'z-', plane: a0 },
      { dir: 'x+', plane: a1 },
      { dir: 'x-', plane: a0 },
    ] as Face[]) {
      for (const side of [-1, 1]) {
        const c = 0.5 + side * 0.25;
        beam(
          s,
          facePoint(f, c, top - 0.24, -0.02),
          facePoint(f, 0.5 + side * 0.17, top - 0.09, -0.02),
          0.018,
          oak,
        );
        beam(
          s,
          facePoint(f, 0.5 + side * 0.17, top - 0.09, -0.02),
          facePoint(f, 0.5, top - 0.02, -0.02),
          0.018,
          oak,
        );
      }
      faceBox(s, f, a0, floor + 0.14, -0.045, a1, floor + 0.175, 0.005, oak);
      for (let i = 0; i < 5; i++) {
        const u = a0 + 0.1 + i * 0.1;
        faceQuad(s, f, u - 0.03, floor + 0.02, u + 0.03, floor + 0.14, -0.02, vary(palette.wood, own, 1));
      }
    }
  });
  s.box(a0 - 0.03, top - 0.02, a0 - 0.03, a1 + 0.03, top + 0.05, a1 + 0.03, oak);
  // The bell, cast with a lip and three rings, strapped to its headstock; a wheel beside it for the rope.
  const [lip, crown] = [floor + 0.2, top - 0.1];
  const bronze = 0xc8963e;
  s.levels(
    () => {
      bar(s, [0.23, crown + 0.03, 0.5], [0.77, crown + 0.03, 0.5], palette.darkWood, {
        w: 0.064,
        h: 0.058,
        edges: 'all',
        wear: 0.26,
      });
      s.surface(SURFACE.zinc);
      lathe(
        s,
        [
          [0.138, lip, shade(bronze, -0.3)],
          [0.154, lip + 0.006, shade(bronze, 0.3)],
          [0.146, lip + 0.026, bronze],
          [0.122, lip + 0.062, shade(bronze, 0.1)],
          [0.106, lip + 0.12, shade(bronze, -0.06)],
          [0.098, lip + 0.17, bronze],
          [0.084, lip + 0.204, shade(bronze, 0.22)],
          [0.05, lip + 0.226, bronze],
          [0.016, lip + 0.232, shade(bronze, -0.1)],
          [0.016, crown + 0.006, shade(bronze, -0.2)],
        ],
        12,
        { x: 0.5, z: 0.5 },
      );
      // Its dark inside, seen from the street, and the clapper.
      s.surface(SURFACE.plain);
      for (let i = 0; i < 12; i++) {
        const q = (k: number): V3 => {
          const v = (k / 12) * 6.283;
          return [0.5 + Math.cos(v) * 0.138, lip + 0.003, 0.5 + Math.sin(v) * 0.138];
        };
        s.tri(q(i), q(i + 1), [0.5, lip + 0.05, 0.5], 0x4a3820, [0, -1, 0]);
      }
      rod(
        s,
        [
          [0.5, lip + 0.04, 0.5],
          [0.503, lip - 0.03, 0.502],
        ],
        0.008,
        0x4c4e57,
        { sides: 5 },
      );
      globe(s, 0.504, lip - 0.034, 0.503, 0.021, 1, 0x4c4e57, 0x7c7f88, 7);
      s.surface(SURFACE.wroughtIron);
      for (const x of [0.455, 0.545])
        bar(s, [x, crown - 0.004, 0.5], [x, crown + 0.064, 0.5], 0x55565e, {
          w: 0.07,
          h: 0.014,
          up: [1, 0, 0],
          soft: 0,
        });
      s.surface(SURFACE.woodGrain);
      const wheel = (k: number, r: number): V3 => {
        const v = (k / 12) * 6.283;
        return [0.295, crown - 0.01 + Math.cos(v) * r, 0.5 + Math.sin(v) * r];
      };
      rod(
        s,
        Array.from({ length: 13 }, (_, i) => wheel(i, 0.105)),
        0.0085,
        palette.wood,
        { sides: 4 },
      );
      for (const k of [0, 3, 6, 9])
        rod(s, [wheel(k, 0.006), wheel(k, 0.103)], 0.0064, palette.wood, { sides: 4 });
      s.surface(SURFACE.plain);
      // The rope goes over the wheel, out past the rail and down to where whoever is on duty can reach it.
      rod(
        s,
        [
          wheel(2, 0.112),
          wheel(4, 0.112),
          [0.295, floor + 0.16, 0.83],
          [0.292, floor - 0.2, 0.858],
          [0.29, 0.5, 0.872],
        ],
        0.0052,
        ROPE,
        { sides: 4 },
      );
      globe(s, 0.29, 0.485, 0.873, 0.016, 1.3, shade(ROPE, -0.1), shade(ROPE, 0.3), 6);
    },
    () => {
      s.box(0.24, crown, 0.47, 0.76, crown + 0.05, 0.53, palette.darkWood);
      s.surface(SURFACE.zinc);
      s.cylinder(0.5, 0.5, 0.15, 0.05, lip, crown, bronze, 7);
    },
  );
  s.surface(SURFACE.plain);
  // Copper gone green, slate or the town's own red tile, and four sides or eight, as the mason fancied.
  const hat = own();
  const [cover, material]: [number, RoofMaterial] =
    hat < 0.4
      ? [0x74a08f, 'slate']
      : hat < 0.7
        ? [palette.roofSlate, 'slate']
        : [palette.roofTerracotta, 'tile'];
  const tip = spire(
    s,
    0.5,
    0.5,
    top + 0.04,
    0.43,
    1.02,
    own() < 0.5 ? 4 : 8,
    vary(cover, own, 0.4),
    material,
    own,
  );
  s.detail(() => weathervane(s, 0.5, tip[1] + 0.02, 0.5));
  footFlowers(s, front, 0.16, 0.34, [0xe8a23c, 0xf4ecdd], own);
  lights.push(wallLantern(s, facePoint(front, 0.72, 0.62, 0), [0, 0, 1]));
  return { s, anchors: { lights } };
}

// --- Watch House --------------------------------------------------------------------------------

function watchHouse(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const { rnd, look } = streams(opts, 53);
  const c = customOf(opts);
  const s = kitBuilder(opts);
  const anchors: KitAnchors = { smoke: [], lights: [] };
  const x0 = 0.22;
  const x1 = w - 0.22;
  const z0 = 0.25;
  const z1 = d - 0.5;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base: 0.1,
    wallH: 1.05,
    wall: 'stone',
    wallColor: c.wall ?? vary(0xcfc6b2, rnd, 0.4),
    trim: palette.timber,
    upper: { at: 0.55, wall: 'timber', color: vary(palette.plasterCream, rnd, 0.4), jetty: 0.06 },
    roof: {
      shape: 'gable',
      material: c.roofMaterial ?? 'slate',
      color: vary(c.roof ?? palette.roofSlate, rnd, 0.5),
      rise: 0.86,
      overhang: 0.17,
      ridgeAlongX: true,
    },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const doorU = (opts?.entrance?.[0] ?? 0) + 0.5;
  const accent = c.accent ?? 0x45607a;
  // The round tower at the corner away from the door: the stair goes up it to a room with a window on
  // every side, where somebody is always awake with a lamp.
  const own = seeded((opts?.seed ?? 53) * 3797 + 7);
  const towerX = doorU < w / 2 ? x1 - 0.1 : x0 + 0.1;
  turret(s, {
    x: towerX,
    z: z1 - 0.06,
    r: 0.25,
    y1: sh.top + 0.62,
    peak: sh.ridge + 0.62,
    wall: 'stone',
    wallColor: c.wall ?? vary(0xcfc6b2, own, 0.4),
    stone: palette.stone,
    trim: palette.timber,
    frame: palette.white,
    roofMaterial: sh.roof.material,
    roofColor: sh.roof.color,
    windows: [
      { y: 0.72, dir: 'z+' },
      { y: sh.top + 0.36, dir: 'z+' },
      { y: sh.top + 0.36, dir: 'x+' },
      { y: sh.top + 0.36, dir: 'x-' },
    ],
    rnd: own,
    lights: anchors.lights!,
  });
  doorPart(s, front, doorU, 0.28, 0.48, accent, palette.timber, 'plank', 0.012);
  const style = windowStyle(c, accent, { box: false, shutters: true });
  windowRow(s, front, x0, x1, 0.92, style, rnd, anchors.lights!, [doorU, towerX], 0.55, [0.18, 0.2], 0.06);
  windowRow(
    s,
    { dir: 'x+', plane: x1 },
    z0,
    z1,
    0.92,
    style,
    rnd,
    anchors.lights!,
    [z1 - 0.1],
    0.6,
    [0.18, 0.2],
    0.06,
  );
  windowRow(
    s,
    { dir: 'x-', plane: x0 },
    z0,
    z1,
    0.92,
    style,
    rnd,
    anchors.lights!,
    [z1 - 0.1],
    0.6,
    [0.18, 0.2],
    0.06,
  );
  // A shield over the door: a blue field with a gold lantern on it.
  s.nearOnly(() => {
    const shield = (k: number, y: number): [number, number][] => [
      [-0.095 * k, 0.09 * k + y],
      [0, 0.112 * k + y],
      [0.095 * k, 0.09 * k + y],
      [0.092 * k, -0.01 * k + y],
      [0.056 * k, -0.082 * k + y],
      [0, -0.122 * k + y],
      [-0.056 * k, -0.082 * k + y],
      [-0.092 * k, -0.01 * k + y],
    ];
    // (On the storey above, which stands out over the door.)
    const on = (z: number): V3 => facePoint(front, doorU, 0.9, 0.06 + z);
    const [across, up]: [V3, V3] = [
      [1, 0, 0],
      [0, 1, 0],
    ];
    s.surface(SURFACE.paintedWood);
    cut(s, shield(1, 0), on(0.02), across, up, 0.018, palette.mustard, { edge: shade(palette.mustard, 0.3) });
    cut(s, shield(0.82, 0), on(0.031), across, up, 0.004, palette.navy, { noEdge: true });
    // The lantern on it: its cap, its glass and its foot, cut from brass.
    const brass = palette.mustard;
    for (const outline of [
      [
        [-0.032, 0.03],
        [0.032, 0.03],
        [0.012, 0.058],
        [-0.012, 0.058],
      ],
      [
        [-0.024, 0.024],
        [-0.028, -0.034],
        [0.028, -0.034],
        [0.024, 0.024],
      ],
      [
        [-0.034, -0.04],
        [-0.03, -0.054],
        [0.03, -0.054],
        [0.034, -0.04],
      ],
    ] as [number, number][][])
      cut(s, outline, on(0.037), across, up, 0.006, brass, { edge: shade(brass, 0.3) });
    // The notice board for duty rotas, with this week's papers on it, and a rack of staffs.
    const nu = doorU < w / 2 ? doorU + 0.42 : doorU - 0.42;
    const face = facePoint(front, nu, 0.33, 0.012);
    s.surface(SURFACE.woodGrain);
    for (const y of [-0.1, 0, 0.1])
      bar(
        s,
        [face[0] - 0.16, face[1] + y, face[2]],
        [face[0] + 0.16, face[1] + y, face[2]],
        palette.darkWood,
        {
          w: 0.018,
          h: 0.094,
        },
      );
    for (const y of [-0.158, 0.158])
      bar(
        s,
        [face[0] - 0.18, face[1] + y, face[2] + 0.004],
        [face[0] + 0.18, face[1] + y, face[2] + 0.004],
        palette.timber,
        { w: 0.03, h: 0.026 },
      );
    for (const [i, x, y, pw, ph] of [
      [0, -0.095, 0.05, 0.1, 0.13],
      [1, 0.03, 0.07, 0.088, 0.1],
      [2, 0.1, -0.03, 0.082, 0.11],
      [3, -0.02, -0.07, 0.1, 0.09],
    ] as const)
      paper(s, face[0] + x, face[1] + y, face[2] + 0.011, pw, ph, i, (rnd() - 0.5) * 0.16, 1, rnd);
    const ru = doorU < w / 2 ? doorU + 0.72 : doorU - 0.72;
    const rz = z1 + 0.08;
    s.surface(SURFACE.woodGrain);
    for (const y of [0.13, 0.35])
      bar(s, [ru - 0.15, y, rz + 0.004], [ru + 0.15, y, rz + 0.004], palette.timber, { w: 0.03, h: 0.028 });
    for (let i = 0; i < 4; i++) {
      const x = ru - 0.11 + i * 0.073;
      const long = 0.5 + rnd() * 0.05;
      const tilt = (rnd() - 0.5) * 0.02;
      rod(
        s,
        [
          [x, 0.004, rz + 0.05],
          [x + tilt, long, rz + 0.028],
        ],
        0.0095,
        vary(palette.wood, rnd, 0.8),
        { sides: 6, caps: true, tip: 0xe0c090 },
      );
      if (i % 2) continue;
      // Shod in brass, for tapping on cobbles at one in the morning.
      s.surface(SURFACE.zinc);
      rod(
        s,
        [
          [x, 0.002, rz + 0.05],
          [x, 0.04, rz + 0.0485],
        ],
        0.0112,
        0xc8a04a,
        { sides: 6 },
      );
      s.surface(SURFACE.woodGrain);
    }
    // A coil of rope on the end of the rack.
    s.surface(SURFACE.plain);
    for (const k of [0, 1, 2, 3])
      rod(
        s,
        Array.from({ length: 11 }, (_, i): V3 => {
          const v = (i / 10) * 6.283;
          const r = 0.052 - (k % 2) * 0.006;
          return [ru + 0.2 + Math.cos(v) * r, 0.012 + k * 0.011, rz + 0.07 + Math.sin(v) * r * 0.86];
        }),
        0.0064,
        k % 2 ? shade(ROPE, 0.14) : ROPE,
        { sides: 4 },
      );
    // A bench by the door for whoever is on duty.
    bench(s, doorU < w / 2 ? doorU + 0.36 : doorU - 0.36, z1 + 0.15, true, rnd);
  });
  anchors.lights!.push(wallLantern(s, facePoint(front, doorU - 0.26, 0.58, 0.02), [0, 0, 1]));
  anchors.lights!.push(wallLantern(s, facePoint(front, doorU + 0.26, 0.58, 0.02), [0, 0, 1]));
  if (c.chimney ?? true)
    anchors.smoke!.push(
      chimneyPart(s, x0 + 0.28, (z0 + z1) / 2, sh.top - 0.1, sh.ridge + 0.12, vary(palette.stone, rnd)),
    );
  if (look() < 0.7)
    hangingSign(s, front, doorU < w / 2 ? doorU + 0.3 : doorU - 0.3, 0.86, palette.paper, (ss, ctr) => {
      ss.blob(ctr[0], ctr[1], ctr[2], 0.025, 0.04, 0.012, palette.lantern, 0);
    });
  s.surface(SURFACE.plain);
  return { s, anchors };
}

// --- Traps --------------------------------------------------------------------------------------

function netTrap(opts: KitBuildOptions | undefined): Built {
  const rnd = seeded(opts?.seed ?? 59);
  const s = kitBuilder(opts);
  const sprung = opts?.params?.sprung === true;
  // A springy ash pole pegged down, a coil of rope and a net hidden under leaves; sprung, the pole
  // stands up and the net hangs in a bundle (empty: the Watch has already taken the catch away).
  s.surface(SURFACE.timber);
  s.cylinder(0.25, 0.3, 0.035, 0.03, 0, 0.12, palette.darkWood, 6);
  if (sprung) {
    beam(s, [0.25, 0.1, 0.3], [0.45, 0.9, 0.45], 0.025, vary(palette.wood, rnd, 0.4));
    beam(s, [0.45, 0.9, 0.45], [0.55, 0.55, 0.5], 0.005, ROPE);
    s.surface(SURFACE.plain);
    s.blob(0.55, 0.45, 0.5, 0.1, 0.13, 0.1, vary(ROPE, rnd, 0.4), 1, rnd, 0.2);
  } else {
    beam(s, [0.25, 0.1, 0.3], [0.85, 0.08, 0.6], 0.025, vary(palette.wood, rnd, 0.4));
    s.cylinder(0.85, 0.6, 0.02, 0.02, 0, 0.1, palette.darkWood, 5);
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 9; i++) {
        const x = 0.35 + rnd() * 0.35;
        const z = 0.35 + rnd() * 0.35;
        const leaf = [palette.autumnGold, 0xc9783a, 0xa0522d, palette.oakLeaf][Math.floor(rnd() * 4)]!;
        s.box(x - 0.035, 0, z - 0.025, x + 0.035, 0.012, z + 0.025, vary(leaf, rnd, 0.5));
      }
    });
    s.blob(0.52, 0.01, 0.52, 0.2, 0.025, 0.18, vary(0x9a8a5a, rnd, 0.3), 0);
  }
  s.nearOnly(() => s.blob(0.18, 0.04, 0.4, 0.05, 0.03, 0.05, ROPE, 0));
  return { s, anchors: {} };
}

function pitTrap(opts: KitBuildOptions | undefined): Built {
  const rnd = seeded(opts?.seed ?? 61);
  const s = kitBuilder(opts);
  const sprung = opts?.params?.sprung === true;
  // A shallow pit under a lattice of sticks and turf; sprung, a dark hole with the sticks broken in.
  s.surface(SURFACE.dirt);
  s.rbox(0.18, 0, 0.18, 0.82, 0.02, 0.82, vary(0x8a6a48, rnd, 0.3), 0.01);
  if (sprung) {
    s.surface(SURFACE.plain);
    s.box(0.26, 0.02, 0.26, 0.74, 0.024, 0.74, 0x2f2620);
    s.surface(SURFACE.timber);
    for (let i = 0; i < 4; i++) {
      const a = rnd() * Math.PI;
      const cx = 0.5 + (rnd() - 0.5) * 0.3;
      const cz = 0.5 + (rnd() - 0.5) * 0.3;
      beam(
        s,
        [cx - Math.cos(a) * 0.15, 0.03, cz - Math.sin(a) * 0.15],
        [cx + Math.cos(a) * 0.15, 0.06, cz + Math.sin(a) * 0.15],
        0.012,
        palette.wood,
      );
    }
  } else {
    s.surface(SURFACE.grass);
    s.box(0.24, 0.02, 0.24, 0.76, 0.03, 0.76, vary(palette.meadow, rnd, 0.4));
    s.surface(SURFACE.timber);
    s.nearOnly(() => {
      for (let i = 0; i < 4; i++) {
        const t = 0.28 + i * 0.15;
        beam(s, [0.22, 0.035, t], [0.78, 0.035, t], 0.01, palette.wood);
      }
    });
    s.surface(SURFACE.plain);
    s.nearOnly(() => {
      for (let i = 0; i < 6; i++) {
        const x = 0.28 + rnd() * 0.44;
        const z = 0.28 + rnd() * 0.44;
        s.box(x - 0.03, 0.03, z - 0.02, x + 0.03, 0.04, z + 0.02, vary(palette.autumnGold, rnd, 0.6));
      }
    });
  }
  // A little warning peg with a red rag, so the Watch's own folk know where it is.
  s.surface(SURFACE.timber);
  s.cylinder(0.12, 0.12, 0.015, 0.012, 0, 0.22, palette.darkWood, 5);
  s.surface(SURFACE.plain);
  s.box(0.12, 0.17, 0.11, 0.2, 0.21, 0.13, palette.accentRed);
  return { s, anchors: {} };
}

// --- Decor the C5D patterns unlock --------------------------------------------------------------

export const gateBanner: Kit = {
  id: 'gate-banner',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 67);
    const s = new ShapeBuilder();
    // A tall pole with a crossbar and a long swallowtail banner in the valley's colors.
    s.surface(SURFACE.stone);
    s.cylinder(0, 0, 0.06, 0.07, 0, 0.05, palette.stone, 8);
    s.surface(SURFACE.timber);
    s.cylinder(0, 0, 0.018, 0.015, 0.05, 0.95, palette.timber, 6);
    s.blob(0, 0.96, 0, 0.025, 0.025, 0.025, palette.mustard, 0);
    s.box(-0.14, 0.86, -0.008, 0.14, 0.88, 0.008, palette.darkWood);
    s.surface(SURFACE.plain);
    const cloth = vary([0x4e6f86, 0x8a4f43, 0x5f7a52][Math.floor(rnd() * 3)]!, rnd, 0.3);
    for (const z of [0.004, -0.004]) {
      const n: V3 = [0, 0, z > 0 ? 1 : -1];
      s.quad([-0.12, 0.86, z], [0.12, 0.86, z], [0.12, 0.42, z], [-0.12, 0.42, z], cloth, n);
      s.tri([-0.12, 0.42, z], [0, 0.48, z], [-0.12, 0.34, z], cloth, n);
      s.tri([0.12, 0.42, z], [0.12, 0.34, z], [0, 0.48, z], cloth, n);
      s.quad(
        [-0.08, 0.8, z * 2],
        [0.08, 0.8, z * 2],
        [0.08, 0.77, z * 2],
        [-0.08, 0.77, z * 2],
        palette.mustard,
        n,
      );
      s.blob(0, 0.63, z * 2.5, 0.04, 0.05, 0.004, palette.mustard, 0);
    }
    return s.build();
  },
};

function defenseKit(
  id: string,
  size: [number, number],
  entrance: [number, number],
  make: (o: KitBuildOptions | undefined) => Built,
): Kit {
  const withSize = (o: KitBuildOptions | undefined): KitBuildOptions => ({
    ...o,
    size: o?.size ?? size,
    entrance: o?.entrance ?? entrance,
  });
  return {
    id,
    kind: 'building',
    footprint: { size, entrance },
    build: (o) => make(withSize(o)).s.build(),
    anchors: (o) => make(withSize(o)).anchors,
  };
}

export const bellTowerKit = defenseKit('bell-tower', [1, 1], [0, 0], bellTower);
export const gateKitDef = defenseKit('gate', [1, 1], [0, 0], gateKit);
export const netTrapKit = defenseKit('net-trap', [1, 1], [0, 0], netTrap);
export const palisadeKit = defenseKit('palisade', [1, 1], [0, 0], palisade);
export const pitTrapKit = defenseKit('pit-trap', [1, 1], [0, 0], pitTrap);
export const stoneWallKit = defenseKit('stone-wall', [1, 1], [0, 0], stoneWall);
export const watchHouseKit = defenseKit('watch-house', [2, 2], [0, 1], watchHouse);
export const watchtowerKit = defenseKit('watchtower', [1, 1], [0, 0], watchtower);

/** Kits that join the wall pieces beside them (params `wx-`, `wx+`, `wz-`, `wz+`). */
export const WALL_KITS: ReadonlySet<string> = new Set(['gate', 'palisade', 'stone-wall']);
