// The wheelwright's: a wheel as it is really made. Six felloes pinned end to end and drawn up tight by an
// iron tyre put on hot, ten spokes driven into an elm nave and leaning a little outward (the dish), two iron
// bonds round the nave and a pin through the axle's end. Every wheel in the valley comes from here, whatever
// runs on it: the cart's, the barrow's, the one leaning on a wall for want of a spoke.
import { mixHex, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { cross, off, tone, unit } from './handwork';

const TAU = Math.PI * 2;
const TYRE = 0x64656d;

export interface WheelOptions {
  spokes?: number;
  /** The rim's width, and its depth from the tyre in, in tiles. */
  wide?: number;
  deep?: number;
  /** How far the nave stands inside the rim's plane. */
  dish?: number;
  /** Straight pieces its rim is drawn in. */
  sides?: number;
  /** The nave's color, its rim's by default. */
  nave?: number;
  /** Turned on its axle. */
  turn?: number;
  /** The nave ends alike on both sides: one wheel drawn on either end of an axle. */
  both?: boolean;
}

/** A wheel about `c`, its axle's outer end toward the unit vector `axle`. */
export function wheel(s: ShapeBuilder, c: V3, r: number, axle: V3, hex: number, o: WheelOptions = {}): void {
  const {
    spokes = 10,
    wide = r * 0.24,
    deep = r * 0.17,
    dish = r * 0.12,
    sides = 18,
    nave = tone(hex, -0.12),
    turn = 0.13,
    both = false,
  } = o;
  const u = unit(cross(axle, Math.abs(axle[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const v = cross(axle, u);
  const was = s.currentSurface;
  const dir = (a: number): V3 => {
    const [x, y] = [Math.cos(a), Math.sin(a)];
    return [u[0] * x + v[0] * y, u[1] * x + v[1] * y, u[2] * x + v[2] * y];
  };
  const at = (a: number, rr: number, out: number): V3 => off(off(c, dir(a), rr), axle, out);
  const back: V3 = [-axle[0], -axle[1], -axle[2]];
  const H = wide / 2;
  const perFelloe = Math.max(1, Math.round(sides / 6));
  for (let i = 0; i < sides; i++) {
    const [a, b] = [turn + (i / sides) * TAU, turn + ((i + 1) / sides) * TAU];
    const m = dir((a + b) / 2);
    const own = Math.floor(i / perFelloe) % 2 ? tone(hex, 0.08) : tone(hex, -0.05);
    const inner = r - deep;
    // The tyre, a hair proud of the wood, scoured pale by the road.
    s.surface(SURFACE.wroughtIron);
    s.quad(at(a, r, -H), at(b, r, -H), at(b, r, H), at(a, r, H), tone(TYRE, 0.12), m);
    for (const [k, n] of [
      [-1, back],
      [1, axle],
    ] as const)
      s.quad(at(a, r, k * H), at(b, r, k * H), at(b, r * 0.955, k * H), at(a, r * 0.955, k * H), TYRE, n);
    s.surface(SURFACE.woodGrain);
    for (const [k, n] of [
      [-1, back],
      [1, axle],
    ] as const)
      s.quad(
        at(a, r * 0.955, k * H),
        at(b, r * 0.955, k * H),
        at(b, inner, k * H * 0.86),
        at(a, inner, k * H * 0.86),
        own,
        n,
      );
    s.quad(
      at(a, inner, -H * 0.86),
      at(b, inner, -H * 0.86),
      at(b, inner, H * 0.86),
      at(a, inner, H * 0.86),
      tone(own, -0.24),
      [-m[0], -m[1], -m[2]],
    );
  }
  const hub = r * 0.2;
  for (let i = 0; i < spokes; i++) {
    const a = turn + ((i + 0.5) / spokes) * TAU;
    const d = dir(a);
    const side = cross(axle, d);
    // Flat on the wheel's faces, thinner toward the rim, each from the nave out to the middle of the felloe.
    const p = (rr: number, w: number, k: number, out: number): V3 =>
      off(off(off(c, d, rr), side, k * w), axle, out);
    const [w0, w1, t0, t1] = [r * 0.052, r * 0.036, r * 0.05, r * 0.034];
    const own = i % 3 ? hex : tone(hex, 0.12);
    const [r0, r1] = [hub * 0.8, r - deep + 0.002];
    for (const [k, n, shade] of [
      [1, axle, tone(own, 0.14)],
      [-1, back, tone(own, -0.12)],
    ] as const)
      s.quad(
        p(r0, w0, -1, -dish + k * t0),
        p(r0, w0, 1, -dish + k * t0),
        p(r1, w1, 1, k * t1),
        p(r1, w1, -1, k * t1),
        shade,
        n,
      );
    for (const k of [-1, 1])
      s.quad(
        p(r0, w0, k, -dish - t0),
        p(r0, w0, k, -dish + t0),
        p(r1, w1, k, t1),
        p(r1, w1, k, -t1),
        tone(own, -0.06),
        [side[0] * k, side[1] * k, side[2] * k],
      );
  }
  // The nave, turned, its bonds, and the axle's end with the pin through it.
  type Bond = readonly [rr: number, out: number, hex: number];
  const outer: readonly Bond[] = [
    [hub * 1.22, -dish + wide * 0.3, tone(nave, 0.1)],
    [hub * 0.94, -dish + wide * 0.66, TYRE],
    [hub * 0.84, -dish + wide * 0.98, tone(TYRE, 0.2)],
    [hub * 0.46, -dish + wide * 0.98, 0x3f4048],
    [hub * 0.42, -dish + wide * 1.22, TYRE],
    [0, -dish + wide * 1.26, tone(TYRE, 0.3)],
  ];
  const inner: readonly Bond[] = both
    ? [...outer].reverse().map(([rr, out, h]): Bond => [rr, -out, h])
    : [
        [hub * 0.7, -dish - wide * 0.78, tone(nave, -0.2)],
        [hub, -dish - wide * 0.5, TYRE],
        [hub * 1.22, -dish - wide * 0.3, nave],
      ];
  const ring = [...inner, ...outer];
  const iron = inner.length + 1;
  const n = 8;
  for (let k = 0; k + 1 < ring.length; k++) {
    const [[r0, o0, h0], [r1, o1, h1]] = [ring[k]!, ring[k + 1]!];
    s.surface(k >= iron || (both && k < inner.length - 2) ? SURFACE.wroughtIron : SURFACE.woodGrain);
    for (let j = 0; j < n; j++) {
      const [a, b] = [(j / n) * TAU, ((j + 1) / n) * TAU];
      const out = off(off([0, 0, 0], dir((a + b) / 2), Math.abs(o1 - o0) + 1e-4), axle, r0 - r1);
      if (r0 <= 0) s.tri(at(a, 0, o0), at(a, r1, o1), at(b, r1, o1), h1, back);
      else if (r1 <= 0) s.tri(at(a, r0, o0), at(b, r0, o0), at(a, 0, o1), h0, axle);
      else s.quad(at(a, r0, o0), at(b, r0, o0), at(b, r1, o1), at(a, r1, o1), mixHex(h0, h1, 0.5), out);
    }
  }
  s.surface(was);
}

/** The same wheel from far off: its rim, and spokes enough to see through. */
export function wheelFar(s: ShapeBuilder, c: V3, r: number, axle: V3, hex: number, wide = r * 0.24): void {
  const u = unit(cross(axle, Math.abs(axle[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const v = cross(axle, u);
  const dir = (a: number): V3 => off(off([0, 0, 0], u, Math.cos(a)), v, Math.sin(a));
  const at = (a: number, rr: number, out: number): V3 => off(off(c, dir(a), rr), axle, out);
  const was = s.currentSurface;
  s.surface(SURFACE.woodGrain);
  const n = 8;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    s.quad(
      at(a, r, -wide / 2),
      at(b, r, -wide / 2),
      at(b, r, wide / 2),
      at(a, r, wide / 2),
      TYRE,
      dir((a + b) / 2),
    );
    for (const k of [-1, 1])
      s.quad(
        at(a, r, (k * wide) / 2),
        at(b, r, (k * wide) / 2),
        at(b, r * 0.8, (k * wide) / 2),
        at(a, r * 0.8, (k * wide) / 2),
        hex,
        [axle[0] * k, axle[1] * k, axle[2] * k],
      );
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + 0.3;
    const side = cross(axle, dir(a));
    for (const k of [-1, 1])
      s.quad(
        off(at(a, -r * 0.82, 0), side, -r * 0.045),
        off(at(a, -r * 0.82, 0), side, r * 0.045),
        off(at(a, r * 0.82, 0), side, r * 0.045),
        off(at(a, r * 0.82, 0), side, -r * 0.045),
        hex,
        [axle[0] * k, axle[1] * k, axle[2] * k],
      );
  }
  s.surface(was);
}

/** What the older carts are painted: a body, and the lining along its rails and spokes. */
export const CART_PAINTS: readonly (readonly [body: number, line: number])[] = [
  [0x3f7f7a, 0xf0dcae],
  [0xb8584a, 0xf0dcae],
  [0x3f5f80, 0xe2b151],
  [0x7f9a5e, 0xf7ebd3],
  [0xd2a03c, 0xb8584a],
];

export const ELM = mixHex(palette.wood, 0x9a7048, 0.3);
