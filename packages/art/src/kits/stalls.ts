// The market's: an awning with a belly in it and a scalloped edge, a counter of boards on trestles under a
// cloth that hangs in folds, and the trays things are set out in. The market stall and the six on the market
// square are put together from these.
import { mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox } from './decorFar';
import { heapOf } from './goods';
import { bar, rod, sheet, tone } from './handwork';
import { basket } from './laid';

export interface Awning {
  x0: number;
  x1: number;
  /** Its back edge and its front one, and how high each is. */
  zb: number;
  yb: number;
  zf: number;
  yf: number;
  /** The two stripes. */
  colors: readonly [number, number];
  stripes?: number;
  /** How far its scallops hang. */
  drop?: number;
}

/** A striped awning laid over two rails: slack between them, its edge cut in scallops. */
export function awning(s: ShapeBuilder, a: Awning): void {
  const { x0, x1, zb, yb, zf, yf, colors, stripes = 8, drop = 0.075 } = a;
  const was = s.currentSurface;
  const at = (u: number, v: number): V3 => {
    const slack = 0.024 * Math.sin(Math.PI * v) * (0.75 + 0.25 * Math.sin(Math.PI * u));
    return [x0 + (x1 - x0) * u, yb + (yf - yb) * v - slack, zb + (zf - zb) * v];
  };
  const out = Math.sign(zf - zb) || 1;
  s.levels(
    () => {
      s.surface(SURFACE.cloth);
      sheet(s, stripes, 5, at, (u) => colors[Math.floor(u * stripes) % 2]!);
      for (let i = 0; i < stripes; i++) {
        const [p, q] = [at(i / stripes, 1), at((i + 1) / stripes, 1)];
        const hex = colors[i % 2]!;
        const w = q[0] - p[0];
        const low = (t: number, y: number, o: number): V3 => [p[0] + w * t, p[1] - y * drop, p[2] + out * o];
        const rim: V3[] = [
          low(0, 0, 0),
          low(0, 0.55, 0.004),
          low(0.24, 0.92, 0.009),
          low(0.5, 1, 0.011),
          low(0.76, 0.92, 0.009),
          low(1, 0.55, 0.004),
          low(1, 0, 0),
        ];
        for (let k = 1; k + 1 < rim.length; k++) {
          s.tri(rim[0]!, rim[k]!, rim[k + 1]!, hex, [0, 0.1, out]);
          s.tri(rim[0]!, rim[k]!, rim[k + 1]!, tone(hex, -0.2), [0, 0, -out]);
        }
      }
      s.surface(SURFACE.woodGrain);
      for (const v of [0.015, 0.985]) {
        const [p, q] = [at(0, v), at(1, v)];
        rod(
          s,
          [
            [p[0] - 0.012, p[1] - 0.013, p[2]],
            [q[0] + 0.012, q[1] - 0.013, q[2]],
          ],
          0.0115,
          tone(palette.wood, -0.1),
          { sides: 5, caps: true },
        );
      }
    },
    () => {
      s.surface(SURFACE.cloth);
      const n = Math.max(3, Math.round(stripes / 2));
      for (let i = 0; i < n; i++) {
        const [u0, u1] = [i / n, (i + 1) / n];
        const hex = colors[i % 2]!;
        const [p, q, r, t] = [at(u0, 0), at(u1, 0), at(u1, 1), at(u0, 1)];
        s.quad(p, q, r, t, hex, [0, Math.abs(zf - zb), out * (yb - yf)]);
        s.quad(t, r, [r[0], r[1] - drop * 0.8, r[2]], [t[0], t[1] - drop * 0.8, t[2]], hex, [0, 0, out]);
      }
      s.quad(at(0, 0), at(1, 0), at(1, 1), at(0, 1), tone(colors[0], -0.28), [0, -1, 0]);
    },
  );
  s.surface(was);
}

export interface Counter {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** The ground under it and its top. */
  y0: number;
  y1: number;
  cloth: number;
  /** The band along the cloth's hem. */
  hem?: number;
  /** Which way it is served from: the cloth hangs on this side (1 is +z). */
  front?: 1 | -1;
}

/** Boards on two trestles, a white cloth over them, and a colored one hung down the front in folds. */
export function counter(s: ShapeBuilder, c: Counter, rnd: () => number): void {
  const { x0, x1, z0, z1, y0, y1, cloth, hem = palette.white, front = 1 } = c;
  const was = s.currentSurface;
  const [zf, zb] = front > 0 ? [z1, z0] : [z0, z1];
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      const wood = vary(palette.wood, rnd, 0.6);
      const mid = (z0 + z1) / 2;
      const half = (z1 - z0) / 2;
      for (const x of [x0 + 0.1, x1 - 0.1]) {
        for (const k of [-1, 1])
          bar(s, [x, y0, mid + k * half * 0.86], [x, y1 - 0.03, mid + k * half * 0.34], tone(wood, -0.16), {
            w: 0.024,
            h: 0.03,
            up: [1, 0, 0],
            soft: 0.3,
          });
        bar(s, [x, y1 - 0.036, z0 + 0.02], [x, y1 - 0.036, z1 - 0.02], tone(wood, -0.08), {
          w: 0.034,
          h: 0.03,
          soft: 0.2,
        });
        bar(
          s,
          [x, y0 + (y1 - y0) * 0.34, mid - half * 0.64],
          [x, y0 + (y1 - y0) * 0.34, mid + half * 0.64],
          tone(wood, -0.16),
          { w: 0.014, h: 0.024, soft: 0, open: 'ab' },
        );
      }
      bar(s, [x0, y1 - 0.012, mid], [x1, y1 - 0.012, mid], wood, {
        w: z1 - z0,
        h: 0.02,
        wear: 0.3,
        soft: 0.2,
      });
      s.surface(SURFACE.cloth);
      const nu = Math.max(8, Math.round((x1 - x0) / 0.055));
      // The hanging: gathered along the board, straight at the top and rippling to its hem.
      const hang = (u: number, v: number): V3 => {
        const ripple = (0.004 + 0.014 * v) * Math.sin(u * nu * Math.PI * 0.72 + 1.1) + 0.006 * v;
        return [
          x0 - 0.004 + (x1 - x0 + 0.008) * u,
          y1 - 0.002 - v * (y1 - y0 - 0.055),
          zf + front * (0.008 + ripple),
        ];
      };
      const seen =
        (a: (u: number, v: number) => V3) =>
        (u: number, v: number): V3 =>
          a(front > 0 ? 1 - u : u, v);
      sheet(s, nu, 5, seen(hang), (_, v) => (v > 0.8 ? hem : cloth), { single: true });
      // The white one on top, its edge just over the front.
      const white = tone(palette.white, -0.03);
      s.quad(
        [x0 - 0.006, y1 + 0.002, zb],
        [x1 + 0.006, y1 + 0.002, zb],
        [x1 + 0.006, y1 + 0.002, zf + front * 0.01],
        [x0 - 0.006, y1 + 0.002, zf + front * 0.01],
        white,
        [0, 1, 0],
      );
      const m = Math.round(nu / 2);
      for (let i = 0; i < m; i++) {
        const [a, b] = [
          x0 - 0.006 + ((x1 - x0 + 0.012) * i) / m,
          x0 - 0.006 + ((x1 - x0 + 0.012) * (i + 1)) / m,
        ];
        const z = zf + front * 0.0225;
        s.quad(
          [a, y1 + 0.002, zf + front * 0.01],
          [b, y1 + 0.002, zf + front * 0.01],
          [b, y1 - 0.026, z],
          [a, y1 - 0.026, z],
          white,
          [0, 0.4, front],
        );
        s.tri([a, y1 - 0.026, z], [b, y1 - 0.026, z], [(a + b) / 2, y1 - 0.047, z], white, [0, 0.1, front]);
      }
    },
    () => {
      farBox(s, x0, y0 + 0.05, z0, x1, y1, z1, cloth, 'b t');
      s.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], palette.white, [0, 1, 0]);
    },
  );
  s.surface(was);
}

/** A flat withy tray of `good` on a counter, as full as `level` (1 to 4), tipped a little to the street. */
export function tray(
  s: ShapeBuilder,
  good: string,
  x: number,
  y: number,
  z: number,
  level: number,
  rnd: () => number,
  k = 1,
): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    const [rx, rz, h] = [0.108 * k, 0.092 * k, 0.046 * k];
    s.surface(SURFACE.thatch);
    basket(s, [x, y, z], rx, rz, h, vary(0xc29a5e, rnd, 1), { handle: false, flare: 0.2, fill: 0xd9bf74 });
    s.surface(SURFACE.plain);
    const full = 0.62 + 0.095 * Math.min(4, Math.max(1, level));
    const [w, d] = [rx * full * 0.86, rz * full * 0.86];
    heapOf(s, good, (a, b, c) => [x + a, y + b, z + c], w, d, h * 0.86, rnd);
    // More than the tray holds goes on top, crosswise, as it does on any morning it has been a good year.
    if (level >= 3)
      heapOf(s, good, (a, b, c) => [x + c, y + b, z + a], d * 0.62, w * 0.5, h * 0.86 + 0.038 * k, rnd);
    s.surface(was);
  });
}

/** A post for an awning: squared, its edges off, its foot on a flat stone. */
export function stallPost(
  s: ShapeBuilder,
  x: number,
  z: number,
  y0: number,
  y1: number,
  hex: number,
  w = 0.046,
): void {
  const was = s.currentSurface;
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      bar(s, [x, y0, z], [x, y1, z], hex, {
        w,
        h: w,
        up: [0, 0, 1],
        edges: 'all',
        soft: 0.42,
        wear: 0.24,
        end: mixHex(hex, 0xf2d3a0, 0.4),
        open: 'a',
      });
    },
    () => {
      s.surface(SURFACE.timber);
      farBox(s, x - w / 2, y0, z - w / 2, x + w / 2, y1, z + w / 2, hex, 'b t');
    },
  );
  s.surface(was);
}
