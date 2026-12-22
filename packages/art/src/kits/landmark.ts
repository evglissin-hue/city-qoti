// The pieces the town's landmarks and workplaces are built from, over and above a home's parts: big
// plank doors on strap hinges, hoist towers, louvered cupolas, swept spires, buttresses, outside
// stairs, walls of stacked cordwood, cart wheels, arcades and flags. Each is made to give a building a
// silhouette of its own from across the valley, so each has a far version worth a few triangles.
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { beam } from '../shapes';
import { flowerDrifts } from './blooms';
import type { Shell } from './buildings';
import { eraSet } from './era';
import { slopeDormer, type Character, type Skin } from './massing';
import {
  dormerPart,
  faceBox,
  facePoint,
  faceQuad,
  noteOpening,
  outwardOf,
  WALL_JITTER,
  wallSurface,
  type Face,
  type WallMaterial,
} from './parts';
import { ROOF_SURFACE, roofPart, type RoofMaterial, type RoofSpec } from './roofs';
import type { KitBuildOptions } from './types';

/** Rope, and the pale end of a cut log. */
export const ROPE = 0xc3a67c;
const CUT_END = 0xdcbb8a;
const SHADE = 0x2a2536;

/** The way along a face (its `u`), as a direction. */
function alongOf(f: Face): V3 {
  return f.dir[0] === 'z' ? [1, 0, 0] : [0, 0, 1];
}

function unit(v: V3): V3 {
  const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Which of `choices` this one of its kind got (its paint, its covering), from its seed: the same at both
 * levels and for good, and drawn apart so nothing else about it shifts. A player's own choice comes first
 * wherever this is asked.
 */
export function paintOf<T>(opts: KitBuildOptions | undefined, salt: number, choices: readonly T[]): T {
  const roll = seeded((opts?.seed ?? 1) * 6007 + salt * 131 + 1);
  roll();
  return choices[Math.floor(roll() * choices.length)]!;
}

// --- Doors ----------------------------------------------------------------------------------------

export interface PlankDoors {
  /** The leaves' paint and the frame's timber (or stone, with `arch`). */
  paint: number;
  frame: number;
  /** Out from the wall plane (cladding). */
  o?: number;
  /** A round head over the leaves, ringed in cut stone of this color. */
  arch?: number;
  /** One leaf instead of a pair. */
  single?: boolean;
}

/**
 * A pair of big plank doors: boards that never quite match, ledges and a brace on each leaf, iron
 * straps reaching in from the hinges and a ring to pull. `h` is the height of the straight part; an
 * arched head stands half the width above it.
 */
export function plankDoors(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  h: number,
  sp: PlankDoors,
  rnd: () => number,
): void {
  const o = sp.o ?? 0;
  const r = w / 2;
  const headed = sp.arch !== undefined;
  const p = (uu: number, y: number, oo: number): V3 => facePoint(f, uu, y, o + oo);
  const out = outwardOf(f);
  noteOpening(s, f, u - r - 0.08, 0, u + r + 0.08, h + (headed ? r + 0.1 : 0.08));
  const SEG = 6;
  const rise = (uu: number): number => {
    const t = Math.min(1, Math.abs(uu - u) / r);
    return headed ? h + Math.sqrt(Math.max(0, 1 - t * t)) * r * 0.92 : h;
  };
  s.levels(
    () => {
      if (headed) {
        // Cut stone jambs and a ring of wedge stones.
        s.surface(SURFACE.stone);
        for (const side of [-1, 1])
          faceBox(
            s,
            f,
            side < 0 ? u - r - 0.075 : u + r,
            0,
            o,
            side < 0 ? u - r : u + r + 0.075,
            h,
            o + 0.05,
            vary(sp.arch!, rnd, 0.6),
            true,
          );
        for (let i = 0; i < SEG; i++) {
          const a0 = Math.PI * (i / SEG);
          const a1 = Math.PI * ((i + 1) / SEG);
          const at = (a: number, k: number, oo: number): V3 =>
            p(u - Math.cos(a) * (r + k), h + Math.sin(a) * (r * 0.92 + k), oo);
          const hex = vary(sp.arch!, rnd, i === SEG / 2 ? 0.6 : 1.4);
          s.quad(at(a0, 0, 0.05), at(a1, 0, 0.05), at(a1, 0.085, 0.05), at(a0, 0.085, 0.05), hex, out);
          s.quad(at(a0, 0.085, 0.05), at(a1, 0.085, 0.05), at(a1, 0.085, 0), at(a0, 0.085, 0), hex, [
            out[0],
            1,
            out[2],
          ]);
        }
      } else {
        s.surface(SURFACE.timber);
        for (const side of [-1, 1])
          faceBox(
            s,
            f,
            side < 0 ? u - r - 0.055 : u + r,
            0,
            o,
            side < 0 ? u - r : u + r + 0.055,
            h + 0.01,
            o + 0.045,
            sp.frame,
            true,
          );
        faceBox(s, f, u - r - 0.085, h, o, u + r + 0.085, h + 0.065, o + 0.06, sp.frame, true);
      }
      // The boards.
      s.surface(SURFACE.timber);
      const boards = Math.max(4, Math.round(w / 0.105));
      for (let i = 0; i < boards; i++) {
        const a = u - r + (w * i) / boards;
        const b = u - r + (w * (i + 1)) / boards;
        const hex = vary(sp.paint, rnd, 1.1);
        s.quad(
          p(a + 0.003, 0.03, 0.022),
          p(b - 0.003, 0.03, 0.022),
          p(b - 0.003, rise(b), 0.022),
          p(a + 0.003, rise(a), 0.022),
          hex,
          out,
        );
      }
      const dark = mixHex(sp.paint, SHADE, 0.22);
      const pale = mixHex(sp.paint, 0xfff4e0, 0.16);
      const leaves: readonly (readonly [number, number, number])[] = sp.single
        ? [[u - r, u + r, 1]]
        : [
            [u - r, u - 0.006, 1],
            [u + 0.006, u + r, -1],
          ];
      faceQuad(
        s,
        f,
        u - (sp.single ? 0 : 0.006),
        0.03,
        u + (sp.single ? 0 : 0.006),
        rise(u),
        o + 0.023,
        SHADE,
      );
      for (const [a, b, dir] of leaves) {
        // Two ledges and a brace up from the hinge side.
        const [y0, y1] = [h * 0.2, h * 0.8];
        for (const y of [y0, y1]) faceQuad(s, f, a + 0.012, y - 0.026, b - 0.012, y + 0.026, o + 0.03, pale);
        const [ha, hb] = dir > 0 ? [a + 0.02, b - 0.02] : [b - 0.02, a + 0.02];
        const t = 0.03 * dir;
        s.quad(
          p(ha, y0 + 0.026, 0.028),
          p(ha + t, y0 + 0.026, 0.028),
          p(hb, y1 - 0.026, 0.028),
          p(hb - t, y1 - 0.026, 0.028),
          pale,
          out,
        );
        // Iron straps, forged to a point, and the ring by the meeting edge.
        s.surface(SURFACE.wroughtIron);
        for (const y of [y0, y1])
          s.tri(
            p(ha - 0.02 * dir, y - 0.017, 0.034),
            p(ha - 0.02 * dir, y + 0.017, 0.034),
            p(lerp(ha, hb, 0.72), y, 0.034),
            palette.metal,
            out,
          );
        faceQuad(s, f, hb - 0.014, h * 0.46, hb + 0.014, h * 0.54, o + 0.036, dark);
        s.surface(SURFACE.timber);
      }
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(headed ? SURFACE.stone : SURFACE.timber);
      faceQuad(
        s,
        f,
        u - r - 0.06,
        0,
        u + r + 0.06,
        h + (headed ? r * 0.7 : 0.06),
        o + 0.014,
        headed ? sp.arch! : sp.frame,
      );
      s.surface(SURFACE.timber);
      faceQuad(s, f, u - r, 0.02, u + r, h + (headed ? r * 0.5 : 0), o + 0.022, sp.paint);
      s.surface(SURFACE.plain);
    },
  );
}

// --- Hoists -----------------------------------------------------------------------------------------

/** A hoist beam running out of a wall at (u, y): a wheel, a rope and an iron hook at its end. */
export function hoist(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  reach: number,
  drop: number,
  hex: number,
): V3 {
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  s.surface(SURFACE.timber);
  beam(s, p(u, y, -0.12), p(u, y, reach), 0.026, hex);
  s.nearOnly(() => {
    beam(s, p(u, y - 0.17, 0), p(u, y - 0.02, reach * 0.62), 0.014, hex);
    s.surface(SURFACE.wroughtIron);
    const c = p(u, y - 0.055, reach - 0.05);
    s.blob(c[0], c[1], c[2], 0.032, 0.036, 0.032, palette.metal, 0);
    s.surface(SURFACE.plain);
    beam(s, p(u, y - 0.08, reach - 0.05), p(u, y - drop, reach - 0.05), 0.005, ROPE);
    beam(s, p(u, y - drop, reach - 0.05), p(u, y - drop - 0.05, reach - 0.05), 0.009, palette.metal);
  });
  s.surface(SURFACE.plain);
  return p(u, y - drop - 0.06, reach - 0.05);
}

export interface Lucam {
  /** Its middle along the front, its width, and how far it stands out. */
  u: number;
  w: number;
  out: number;
  /** The heights of its floor, its wall plate and its peak. */
  foot: number;
  plate: number;
  peak: number;
  /** How far back its roof runs (in from the front wall), until the big roof swallows it. */
  back: number;
  wall: number;
  trim: number;
  door: number;
  roofMaterial: RoofMaterial;
  roofColor: number;
  /** Heights of its loading doors' sills. */
  doors: readonly number[];
}

/**
 * A lucam: the tall boarded housing on a warehouse's front that keeps the rain off its hoist. It
 * stands out over the platform on heavy brackets, a loading door at every floor, the beam running out
 * of its peak. Returns where the hook hangs.
 */
export function lucam(s: ShapeBuilder, f: Face, l: Lucam, rnd: () => number): V3 {
  const x0 = l.u - l.w / 2;
  const x1 = l.u + l.w / 2;
  const front: Face = { dir: f.dir, plane: f.plane + (f.dir[1] === '+' ? l.out : -l.out) };
  const p = (u: number, y: number, o: number): V3 => facePoint(f, u, y, o);
  const out = outwardOf(f);
  const along = alongOf(f);
  const over = 0.075;
  const a = p(x0 - over, 0, l.out + 0.06);
  const b = p(x1 + over, 0, -l.back);
  const roof: RoofSpec = {
    shape: 'gable',
    material: l.roofMaterial,
    x0: Math.min(a[0], b[0]),
    z0: Math.min(a[2], b[2]),
    x1: Math.max(a[0], b[0]),
    z1: Math.max(a[2], b[2]),
    y0: l.plate - 0.05,
    y1: l.peak,
    color: l.roofColor,
    trim: l.trim,
    ridgeAlongX: f.dir[0] === 'x',
    rnd,
    sag: 0,
    flush: f.dir === 'z+' ? 'k' : f.dir === 'z-' ? 'f' : f.dir === 'x+' ? 'l' : 'r',
  };
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      // The cheeks and the front, boarded upright.
      const boards = Math.max(4, Math.round(l.w / 0.09));
      for (let i = 0; i < boards; i++) {
        const [ua, ub] = [lerp(x0, x1, i / boards), lerp(x0, x1, (i + 1) / boards)];
        const top = (u: number): number =>
          l.plate + (l.peak - 0.09 - l.plate) * (1 - Math.abs(u - l.u) / (l.w / 2));
        const hex = vary(l.wall, rnd, 1);
        const um = Math.min(ub, Math.max(ua, l.u));
        s.quad(
          p(ua, l.foot, l.out),
          p(ub, l.foot, l.out),
          p(ub, top(ub), l.out),
          p(ua, top(ua), l.out),
          hex,
          out,
        );
        if (um > ua && um < ub)
          s.tri(p(ua, top(ua), l.out), p(ub, top(ub), l.out), p(um, top(um), l.out), hex, out);
      }
      for (const [u, side] of [
        [x0, -1],
        [x1, 1],
      ] as const)
        s.quad(
          p(u, l.foot, -0.03),
          p(u, l.foot, l.out),
          p(u, l.plate, l.out),
          p(u, l.plate, -0.03),
          vary(l.wall, rnd, 0.8),
          [along[0] * side, 0, along[2] * side],
        );
      // Corner posts, the floor beam and its brackets.
      for (const u of [x0, x1])
        faceBox(s, front, u - 0.03, l.foot, -0.02, u + 0.03, l.plate + 0.02, 0.018, l.trim);
      faceBox(s, f, x0 - 0.05, l.foot - 0.055, -0.02, x1 + 0.05, l.foot + 0.02, l.out + 0.03, l.trim);
      for (const side of [-1, 1]) {
        const u = l.u + side * (l.w / 2 - 0.04);
        beam(s, p(u, l.foot - 0.36, 0.01), p(u, l.foot - 0.17, l.out * 0.52), 0.028, l.trim);
        beam(s, p(u, l.foot - 0.17, l.out * 0.52), p(u, l.foot - 0.04, l.out - 0.03), 0.028, l.trim);
      }
      s.surface(SURFACE.plain);
      // The loading doors, one to a floor, in white frames so they read from the street.
      for (const y of l.doors) {
        const dw = Math.min(0.32, l.w - 0.16);
        s.surface(SURFACE.timber);
        faceBox(
          s,
          front,
          l.u - dw / 2 - 0.03,
          y - 0.02,
          0,
          l.u + dw / 2 + 0.03,
          y + 0.31,
          0.02,
          l.trim,
          true,
        );
        for (const side of [-1, 1]) {
          const [da, db] = side < 0 ? [l.u - dw / 2, l.u - 0.004] : [l.u + 0.004, l.u + dw / 2];
          faceQuad(s, front, da, y, db, y + 0.28, 0.024, vary(l.door, rnd, 0.8));
          faceQuad(
            s,
            front,
            da + 0.01,
            y + 0.05,
            db - 0.01,
            y + 0.075,
            0.028,
            mixHex(l.door, 0xfff4e0, 0.25),
          );
          faceQuad(
            s,
            front,
            da + 0.01,
            y + 0.205,
            db - 0.01,
            y + 0.23,
            0.028,
            mixHex(l.door, 0xfff4e0, 0.25),
          );
        }
        s.surface(SURFACE.plain);
      }
    },
    () => {
      s.surface(SURFACE.timber);
      s.quad(
        p(x0, l.foot, l.out),
        p(x1, l.foot, l.out),
        p(x1, l.plate, l.out),
        p(x0, l.plate, l.out),
        l.wall,
        out,
      );
      s.tri(p(x0, l.plate, l.out), p(x1, l.plate, l.out), p(l.u, l.peak - 0.06, l.out), l.wall, out);
      for (const [u, side] of [
        [x0, -1],
        [x1, 1],
      ] as const)
        s.quad(p(u, l.foot, 0), p(u, l.foot, l.out), p(u, l.plate, l.out), p(u, l.plate, 0), l.wall, [
          along[0] * side,
          0,
          along[2] * side,
        ]);
      const y = l.doors[0];
      if (y !== undefined) faceQuad(s, front, l.u - 0.15, y, l.u + 0.15, y + 0.28, 0.02, l.door);
      s.surface(SURFACE.plain);
    },
  );
  const lo = p(x0, l.foot - 0.4, 0);
  const hi = p(x1, l.foot, l.out);
  s.occlude(lo[0], lo[1], lo[2], hi[0], hi[1], hi[2], 0.2, 0.16);
  roofPart(s, roof);
  const top = l.doors[l.doors.length - 1] ?? l.foot;
  return hoist(s, front, l.u, l.peak - 0.17, 0.27, l.peak - 0.17 - top + 0.5, l.trim);
}

/**
 * A hay hood: the point a barn's ridge runs out to over its loft door, to keep the rain off the hoist.
 * (`ridge` and `fall` are the roof's, at the gable face `f`.)
 */
export function hayHood(
  s: ShapeBuilder,
  f: Face,
  u: number,
  ridge: number,
  fall: number,
  reach: number,
  w: number,
  hex: number,
  trim: number,
  material: RoofMaterial,
  o = 0.05,
): void {
  const p = (uu: number, y: number, oo: number): V3 => facePoint(f, uu, y, o + oo);
  const along = alongOf(f);
  const n = outwardOf(f);
  const drop = (w / 2) * fall;
  const tip = p(u, ridge - 0.015, reach);
  for (const side of [-1, 1]) {
    const low = p(u + side * (w / 2), ridge - drop, 0);
    const up: V3 = [along[0] * side * fall + n[0] * 0.2, 1, along[2] * side * fall + n[2] * 0.2];
    s.surface(ROOF_SURFACE[material]);
    s.tri(p(u, ridge + 0.02, -0.04), tip, low, hex, up);
    s.surface(SURFACE.timber);
    s.nearOnly(() => {
      s.tri(
        p(u, ridge - 0.02, 0),
        p(u, ridge - 0.04, reach),
        p(u + side * (w / 2), ridge - drop - 0.02, 0),
        mixHex(trim, SHADE, 0.45),
        [0, -1, 0],
      );
      s.quad(tip, low, p(u + side * (w / 2), ridge - drop - 0.055, 0), p(u, ridge - 0.065, reach), trim, [
        n[0] + along[0] * side,
        0,
        n[2] + along[2] * side,
      ]);
    });
  }
  s.surface(SURFACE.plain);
}

/** A round bin woven of split hazel, daubed at the foot, under a hat of thatch: grain keeps in it. */
export function grainBin(
  s: ShapeBuilder,
  x: number,
  z: number,
  r: number,
  h: number,
  rnd: () => number,
): void {
  const straw = vary(palette.roofThatch, rnd, 0.6);
  const hazel = vary(0xb08a5c, rnd, 0.5);
  s.levels(
    () => {
      const n = 8;
      const at = (k: number, rad: number, y: number): V3 => {
        const a = (k / n) * Math.PI * 2;
        return [x + Math.cos(a) * rad, y, z + Math.sin(a) * rad];
      };
      s.surface(SURFACE.stone);
      s.cylinder(x, z, r * 1.06, r * 1.02, 0, 0.08, palette.foundation, n);
      s.surface(SURFACE.woodGrain);
      // Woven in bands, each a little proud of the next as the rods go in and out.
      const bands = Math.max(3, Math.round(h / 0.13));
      for (let b = 0; b < bands; b++) {
        const [ya, yb] = [0.08 + ((h - 0.08) * b) / bands, 0.08 + ((h - 0.08) * (b + 1)) / bands];
        const belly = (t: number): number => r * (0.94 + 0.12 * Math.sin(Math.PI * t));
        const [ra, rb] = [belly(b / bands), belly((b + 1) / bands)];
        for (let k = 0; k < n; k++) {
          const m = ((k + 0.5) / n) * Math.PI * 2;
          const proud = (k + b) % 2 ? 0.012 : 0;
          s.quad(
            at(k, ra + proud, ya),
            at(k + 1, ra + proud, ya),
            at(k + 1, rb + proud, yb),
            at(k, rb + proud, yb),
            vary(hazel, rnd, (k + b) % 2 ? 1 : 1.8),
            [Math.cos(m), 0, Math.sin(m)],
          );
        }
      }
      // The hat: two coats of thatch and a tied knot.
      s.surface(SURFACE.thatch);
      const coats: readonly (readonly [number, number, number, number])[] = [
        [r * 1.32, h - 0.05, r * 0.78, h + r * 0.62],
        [r * 0.86, h + r * 0.56, 0.03, h + r * 1.5],
      ];
      for (const [r0, y0, r1, y1] of coats) {
        const tone = vary(straw, rnd, 0.6);
        for (let k = 0; k < n; k++) {
          const m = ((k + 0.5) / n) * Math.PI * 2;
          const out: V3 = [Math.cos(m), 0.8, Math.sin(m)];
          s.quad(
            at(k, r0, y0),
            at(k + 1, r0, y0),
            at(k + 1, r1, y1),
            at(k, r1, y1),
            vary(tone, rnd, 0.5),
            out,
          );
          s.quad(
            at(k, r0, y0),
            at(k + 1, r0, y0),
            at(k + 1, r0 * 0.94, y0 - 0.05),
            at(k, r0 * 0.94, y0 - 0.05),
            mixHex(tone, SHADE, 0.2),
            [out[0], -0.2, out[2]],
          );
        }
      }
      s.cylinder(x, z, 0.03, 0.045, h + r * 1.46, h + r * 1.62, mixHex(straw, SHADE, 0.12), 6);
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      s.cylinder(x, z, r, r, 0, h, hazel, 6);
      s.surface(SURFACE.thatch);
      s.cylinder(x, z, r * 1.32, 0, h - 0.05, h + r * 1.6, straw, 6);
      s.surface(SURFACE.plain);
    },
  );
}

// --- What stands on a ridge -------------------------------------------------------------------------

/**
 * A louvered cupola astride a ridge at (x, z), its foot at `y`: a boxed vent with slatted sides under a
 * little swept hat and a gilt ball. `r` is half its width. Returns the hat's tip.
 */
export function cupola(
  s: ShapeBuilder,
  x: number,
  z: number,
  y: number,
  r: number,
  h: number,
  paint: number,
  hat: number,
  material: RoofMaterial,
  rnd: () => number,
): V3 {
  const top = y + h;
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      s.box(
        x - r - 0.02,
        y,
        z - r - 0.02,
        x + r + 0.02,
        y + h * 0.3,
        z + r + 0.02,
        vary(paint, rnd, 0.5),
        'b',
      );
      s.box(
        x - r + 0.02,
        y + h * 0.3,
        z - r + 0.02,
        x + r - 0.02,
        top,
        z + r - 0.02,
        mixHex(paint, SHADE, 0.72),
        'tb',
      );
      for (const sx of [-1, 1])
        for (const sz of [-1, 1])
          s.box(
            x + sx * r - 0.018,
            y + h * 0.3,
            z + sz * r - 0.018,
            x + sx * r + 0.018,
            top,
            z + sz * r + 0.018,
            paint,
            'tb',
          );
      const slats = 3;
      for (let i = 0; i < slats; i++) {
        const ya = y + h * (0.34 + 0.2 * i);
        const hex = vary(paint, rnd, 0.8);
        for (const [nx, nz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const e = (k: number, yy: number, o: number): V3 =>
            nx !== 0
              ? [x + nx * (r - 0.02 + o), yy, z + k * (r - 0.02)]
              : [x + k * (r - 0.02), yy, z + nz * (r - 0.02 + o)];
          s.quad(
            e(-1, ya, 0.035),
            e(1, ya, 0.035),
            e(1, ya + h * 0.13, 0.006),
            e(-1, ya + h * 0.13, 0.006),
            hex,
            [nx, 0.8, nz],
          );
        }
      }
      s.box(x - r - 0.035, top - 0.012, z - r - 0.035, x + r + 0.035, top + 0.02, z + r + 0.035, paint);
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.timber);
      s.box(x - r, y, z - r, x + r, top, z + r, paint, 'tb');
      s.surface(SURFACE.plain);
    },
  );
  return spire(s, x, z, top + 0.02, r + 0.055, r * 1.9, 4, hat, material, rnd);
}

/**
 * A swept spire on `sides` faces: it kicks out at the brim, climbs in courses to a needle and carries
 * a gilt ball. `r` is the brim's reach (to the middle of a face), `h` its height. Returns its tip.
 */
export function spire(
  s: ShapeBuilder,
  x: number,
  z: number,
  y: number,
  r: number,
  h: number,
  sides: 4 | 6 | 8,
  hex: number,
  material: RoofMaterial,
  rnd: () => number,
  ball = true,
): V3 {
  const reach = r / Math.cos(Math.PI / sides);
  const turn = Math.PI / sides;
  const pt = (k: number, rad: number, yy: number): V3 => {
    const a = turn + (k / sides) * Math.PI * 2;
    return [x + Math.cos(a) * rad, yy, z + Math.sin(a) * rad];
  };
  const face = (k: number, up: number): V3 => {
    const a = ((k + 1) / sides) * Math.PI * 2;
    return unit([Math.cos(a), up, Math.sin(a)]);
  };
  const curve = (v: number): number => reach * (0.8 * (1 - v) + 0.2 * (1 - v) ** 4);
  s.surface(ROOF_SURFACE[material]);
  s.levels(
    () => {
      const courses = Math.max(3, Math.min(9, Math.round(h / 0.13)));
      for (let c = 0; c < courses; c++) {
        const [v0, v1] = [c / courses, (c + 1) / courses];
        const row = vary(hex, rnd, 0.8);
        const [ya, yb] = [y + v0 * h, y + v1 * h];
        const lip = 0.018 * (1 - v0 * 0.7);
        for (let k = 0; k < sides; k++) {
          const tint = vary(row, rnd, 0.6);
          const n = face(k, (r / h) * 0.9 + 0.12);
          const [a, b] = [pt(k, curve(v0) + lip, ya), pt(k + 1, curve(v0) + lip, ya)];
          s.triN(a, b, pt(k + 1, curve(v1), yb), n, tint);
          if (c < courses - 1) s.triN(a, pt(k + 1, curve(v1), yb), pt(k, curve(v1), yb), n, tint);
          s.quad(
            pt(k, curve(v0), ya - 0.012),
            pt(k + 1, curve(v0), ya - 0.012),
            b,
            a,
            mixHex(tint, SHADE, 0.3),
            face(k, 0),
          );
        }
      }
      // The brim's shaded underside.
      s.surface(SURFACE.timber);
      for (let k = 0; k < sides; k++)
        s.tri(
          [x, y - 0.01, z],
          pt(k, reach, y - 0.012),
          pt(k + 1, reach, y - 0.012),
          mixHex(palette.timber, SHADE, 0.5),
          [0, -1, 0],
        );
      s.surface(SURFACE.plain);
      if (ball) {
        s.cylinder(x, z, 0.012, 0.004, y + h - 0.06, y + h + 0.16, palette.metal, 5);
        s.blob(x, y + h + 0.035, z, 0.027, 0.027, 0.027, 0xd9b04a, 0);
      }
    },
    () => {
      const mid = 0.22;
      for (let k = 0; k < sides; k++) {
        const n = face(k, 0.5);
        s.quad(
          pt(k, reach, y),
          pt(k + 1, reach, y),
          pt(k + 1, curve(mid), y + h * mid),
          pt(k, curve(mid), y + h * mid),
          hex,
          n,
        );
        s.tri(pt(k, curve(mid), y + h * mid), pt(k + 1, curve(mid), y + h * mid), [x, y + h, z], hex, n);
      }
    },
  );
  s.surface(SURFACE.plain);
  return [x, y + h, z];
}

// --- Against a wall ----------------------------------------------------------------------------------

/** A stepped stone buttress against a face: broad at the foot, its shoulder sloped to shed the rain. */
export function buttress(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  h: number,
  out: number,
  hex: number,
  rnd: () => number,
): void {
  const p = (uu: number, y: number, o: number): V3 => facePoint(f, uu, y, o);
  const n = outwardOf(f);
  const along = alongOf(f);
  const [a, b] = [u - w / 2, u + w / 2];
  const knee = h * 0.58;
  const tone = vary(hex, rnd, 0.7);
  const cap = vary(hex, rnd, 1.2);
  s.surface(SURFACE.stone);
  const wedge = (y0: number, y1: number, o0: number, o1: number, c: number): void => {
    s.quad(p(a, y0, o0), p(b, y0, o0), p(b, y1, o1), p(a, y1, o1), c, [n[0], 0.8, n[2]]);
    for (const [uu, side] of [
      [a, -1],
      [b, 1],
    ] as const)
      s.quad(p(uu, y0, 0), p(uu, y0, o0), p(uu, y1, o1), p(uu, y1, 0), tone, [
        along[0] * side,
        0,
        along[2] * side,
      ]);
  };
  faceBox(s, f, a, 0, 0, b, knee, out, tone, true);
  s.nearOnly(() => {
    wedge(knee, knee + 0.1, out, out * 0.55, cap);
    faceBox(s, f, a, knee + 0.1, 0, b, h - 0.12, out * 0.55, tone, true);
    wedge(h - 0.12, h, out * 0.55, 0.005, cap);
  });
  s.surface(SURFACE.plain);
}

/**
 * A straight flight of steps up along a wall from the ground at `u0` to a landing at height `y` ending
 * at `u1`, with a rail on its open side. Solid in stone, on stringers in timber.
 */
export function outsideStair(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y: number,
  out: number,
  landing: number,
  hex: number,
  trim: number,
  solid: boolean,
  rnd: () => number,
): void {
  const dir = Math.sign(u1 - u0) || 1;
  const run = Math.abs(u1 - u0) - landing;
  const steps = Math.max(3, Math.round(y / 0.085));
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  const n = outwardOf(f);
  const top = u0 + dir * run;
  s.levels(
    () => {
      s.surface(solid ? SURFACE.stone : SURFACE.timber);
      for (let i = 0; i < steps; i++) {
        const a = u0 + (dir * run * i) / steps;
        const b = u0 + (dir * run * (i + 1)) / steps;
        const yy = (y * (i + 1)) / steps;
        const tone = vary(hex, rnd, 1);
        const [lo, hi] = [Math.min(a, b), Math.max(a, b)];
        if (solid) faceBox(s, f, lo, 0, 0, hi, yy, out, tone, true);
        else faceBox(s, f, lo - 0.008, yy - 0.022, 0, hi + 0.008, yy, out, tone);
      }
      const [la, lb] = [Math.min(top, u1), Math.max(top, u1)];
      if (solid) faceBox(s, f, la, 0, 0, lb, y, out, vary(hex, rnd, 0.6), true);
      else {
        faceBox(s, f, la, y - 0.03, 0, lb, y, out, vary(hex, rnd, 0.6));
        for (const u of [la + 0.025, lb - 0.025])
          faceBox(s, f, u - 0.02, 0, out - 0.045, u + 0.02, y - 0.03, out - 0.005, trim);
        // The stringer up the open side.
        const w = 0.05;
        s.quad(
          p(u0, 0, out),
          p(top, y - 0.02, out),
          p(top, y - 0.02 - w * 1.8, out),
          p(u0 + dir * w, 0, out),
          trim,
          n,
        );
      }
      // The rail: posts at the foot, the turn and the end.
      s.surface(SURFACE.timber);
      const rail = 0.21;
      for (const [u, yy] of [
        [u0 + dir * 0.03, y / steps],
        [top, y],
        [u1 - dir * 0.02, y],
      ] as const)
        faceBox(s, f, u - 0.015, yy, out - 0.035, u + 0.015, yy + rail + 0.02, out - 0.005, trim);
      beam(s, p(u0 + dir * 0.03, y / steps + rail, out - 0.02), p(top, y + rail, out - 0.02), 0.013, trim);
      beam(s, p(top, y + rail, out - 0.02), p(u1, y + rail, out - 0.02), 0.013, trim);
      beam(
        s,
        p(u0 + dir * 0.03, y / steps + rail * 0.5, out - 0.02),
        p(top, y + rail * 0.5, out - 0.02),
        0.009,
        trim,
      );
      s.surface(SURFACE.plain);
    },
    () => {
      // Far off, one slope and its side.
      s.surface(solid ? SURFACE.stone : SURFACE.timber);
      s.quad(p(u0, 0, 0), p(u0, 0, out), p(top, y, out), p(top, y, 0), hex, [0, 1, 0]);
      s.quad(p(top, y, 0), p(top, y, out), p(u1, y, out), p(u1, y, 0), hex, [0, 1, 0]);
      s.tri(p(u0, 0, out), p(top, 0, out), p(top, y, out), hex, n);
      s.quad(p(top, 0, out), p(u1, 0, out), p(u1, y, out), p(top, y, out), hex, n);
      s.surface(SURFACE.plain);
    },
  );
}

/**
 * Cordwood stacked against a face, sawn ends out: from u0 to u1 and y0 up to y1, `out` deep. The top
 * row is short, as a woodpile in use is.
 */
export function cordwood(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  out: number,
  rnd: () => number,
): void {
  const r = 0.043;
  const p = (uu: number, y: number, o: number): V3 => facePoint(f, uu, y, o);
  const n = outwardOf(f);
  const rows = Math.max(1, Math.round((y1 - y0) / (r * 1.78)));
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      faceBox(s, f, u0 + 0.01, y0, 0, u1 - 0.01, y1 - r, out - 0.02, 0x4f3a2c, true);
      for (let j = 0; j < rows; j++) {
        const odd = j % 2;
        const count = Math.floor((u1 - u0) / (r * 2)) - odd;
        // The last row has been drawn on: only some of it is left.
        const kept = j === rows - 1 ? Math.max(1, Math.floor(count * (0.35 + 0.5 * rnd()))) : count;
        for (let i = 0; i < count; i++) {
          const size = r * (0.86 + 0.26 * rnd());
          const tone = vary(CUT_END, rnd, 1.5);
          const bark = vary(palette.bark, rnd, 1.2);
          if (i >= kept) continue;
          const c = u0 + r + odd * r + i * r * 2;
          const y = y0 + r + j * r * 1.78;
          const at = (k: number, o: number): V3 =>
            p(c + Math.cos((k / 6) * 6.283 + 0.3) * size, y + Math.sin((k / 6) * 6.283 + 0.3) * size, o);
          for (let k = 1; k < 5; k++)
            s.triC(at(0, out), at(k, out), at(k + 1, out), tone, k % 2 ? tone : bark, tone, n, 0);
          // Bark shows on the logs nothing lies on.
          if (j >= rows - 2)
            for (let k = 0; k < 3; k++)
              s.quad(at(k, out), at(k + 1, out), at(k + 1, 0.01), at(k, 0.01), bark, [
                n[0] * 0.1,
                1,
                n[2] * 0.1,
              ]);
        }
      }
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      faceBox(s, f, u0, y0, 0, u1, y1 - r, out, 0xb8946a, true);
      s.surface(SURFACE.plain);
    },
  );
}

/**
 * Flowers grown up against the foot of a wall, in painted drifts like the homes' own planting
 * (blooms.ts), a drift to each of `hues` in turn. Near only.
 */
export function footFlowers(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  hues: readonly number[],
  rnd: () => number,
): void {
  const seed = Math.floor(rnd() * 1e5);
  const n = Math.max(1, Math.round(Math.abs(u1 - u0) / 0.15));
  const first = Math.floor(rnd() * hues.length);
  const drifts = Array.from({ length: n }, (_, i) => {
    const c = facePoint(f, lerp(u0, u1, (i + 0.5) / n) + (rnd() - 0.5) * 0.03, 0, 0.08 + 0.02 * rnd());
    return {
      x: c[0],
      z: c[2],
      r: 0.08 + 0.025 * rnd(),
      h: 0.11 + 0.07 * rnd(),
      hex: hues[(first + i) % hues.length] ?? palette.flowerA,
    };
  });
  // A finger over the ground, so no leaf dips under it.
  flowerDrifts(s, drifts, seed, { y: 0.024, leaves: 10, petals: 11, blooms: 1, far: false });
}

// --- Stone and arches ---------------------------------------------------------------------------------

/**
 * An arcade: `bays` round arches on square piers across a face from u0 to u1, springing at `spring` and
 * topped at `y1`, its skin `o` out from the face plane and `deep` thick, the shade of the walk behind.
 */
export function arcade(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  bays: number,
  spring: number,
  y1: number,
  o: number,
  deep: number,
  hex: number,
  rnd: () => number,
): void {
  const p = (uu: number, y: number, oo: number): V3 => facePoint(f, uu, y, oo);
  const n = outwardOf(f);
  const pier = 0.11;
  const bay = (u1 - u0 - pier) / bays;
  const r = (bay - pier) / 2;
  s.levels(
    () => {
      s.surface(SURFACE.stone);
      for (let i = 0; i <= bays; i++) {
        const u = u0 + bay * i;
        faceBox(s, f, u, 0, o - deep, u + pier, spring, o, vary(hex, rnd, 0.6));
        faceBox(
          s,
          f,
          u - 0.015,
          spring - 0.045,
          o - deep,
          u + pier + 0.015,
          spring,
          o + 0.018,
          vary(hex, rnd, 1),
        );
        faceBox(s, f, u - 0.02, 0, o - deep, u + pier + 0.02, 0.07, o + 0.022, vary(hex, rnd, 1));
      }
      const SEG = 6;
      for (let i = 0; i < bays; i++) {
        const c = u0 + bay * i + pier + r;
        const at = (k: number, oo: number, grow = 0): V3 => {
          const a = Math.PI * (1 - k / SEG);
          return p(c + Math.cos(a) * (r + grow), spring + Math.sin(a) * (r + grow), oo);
        };
        const left = u0 + bay * i;
        for (let k = 0; k < SEG; k++) {
          const a = at(k, o);
          const b = at(k + 1, o);
          const ua = k === 0 ? left + pier * 0.5 : c - Math.cos((Math.PI * k) / SEG) * r;
          const ub = k === SEG - 1 ? left + bay + pier * 0.5 : c - Math.cos((Math.PI * (k + 1)) / SEG) * r;
          s.surface(SURFACE.stone);
          s.quad(
            k === 0 ? p(ua, spring, o) : a,
            k === SEG - 1 ? p(ub, spring, o) : b,
            p(ub, y1, o),
            p(ua, y1, o),
            hex,
            n,
          );
          if (k === 0) s.tri(p(ua, spring, o), a, b, hex, n);
          if (k === SEG - 1) s.tri(a, b, p(ub, spring, o), hex, n);
          // The wedge stones round the arch, and its underside.
          s.quad(
            at(k, o + 0.012),
            at(k + 1, o + 0.012),
            at(k + 1, o + 0.012, 0.055),
            at(k, o + 0.012, 0.055),
            vary(hex, rnd, 1.6),
            n,
          );
          s.quad(
            at(k, o),
            at(k + 1, o),
            at(k + 1, o - deep),
            at(k, o - deep),
            mixHex(hex, SHADE, 0.25),
            [0, -1, 0],
          );
        }
      }
      // A molded string over it.
      faceBox(s, f, u0 - 0.02, y1 - 0.045, o - deep, u1 + 0.02, y1, o + 0.03, vary(hex, rnd, 0.6));
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.stone);
      for (let i = 0; i <= bays; i++) {
        const u = u0 + bay * i;
        faceQuad(s, f, u, 0, u + pier, spring + r * 0.6, o, hex);
      }
      faceQuad(s, f, u0, spring + r * 0.6, u1, y1, o, hex);
      s.surface(SURFACE.plain);
    },
  );
}

/** A little gabled hood over a door on a pair of cut brackets, in the house's own roofing. */
export function doorHood(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  y: number,
  out: number,
  material: RoofMaterial,
  hex: number,
  trim: number,
  rnd: () => number,
): void {
  const p = (uu: number, yy: number, o: number): V3 => facePoint(f, uu, yy, o);
  const n = outwardOf(f);
  const along = alongOf(f);
  const peak = y + w * 0.46;
  s.levels(
    () => {
      for (const side of [-1, 1]) {
        const edge = u + side * (w / 2);
        const up: V3 = [along[0] * side, 1, along[2] * side];
        const mid = (t: number, lift: number, o: number): V3 =>
          p(lerp(edge, u, t), lerp(y, peak, t) + lift, o);
        s.surface(ROOF_SURFACE[material]);
        s.quad(
          mid(0, 0.012, 0),
          mid(0, 0.012, out),
          mid(0.56, 0.012, out),
          mid(0.56, 0.012, 0),
          vary(hex, rnd, 1),
          up,
        );
        s.quad(
          mid(0.5, 0.03, 0),
          mid(0.5, 0.03, out + 0.006),
          mid(1, 0.024, out + 0.006),
          mid(1, 0.024, 0),
          vary(hex, rnd, 1),
          up,
        );
        s.surface(SURFACE.timber);
        s.quad(
          mid(0, -0.012, 0),
          mid(0, -0.012, out),
          mid(1, -0.012, out),
          mid(1, -0.012, 0),
          mixHex(trim, SHADE, 0.45),
          [-up[0], -1, -up[2]],
        );
        s.quad(
          mid(0, 0.02, out + 0.004),
          mid(1, 0.034, out + 0.004),
          mid(1, -0.03, out + 0.004),
          mid(0, -0.035, out + 0.004),
          trim,
          n,
        );
        const c = edge - side * 0.05;
        beam(s, p(c, y - 0.25, 0.005), p(c, y - 0.12, out * 0.5), 0.017, trim);
        beam(s, p(c, y - 0.12, out * 0.5), p(c, y - 0.015, out - 0.03), 0.017, trim);
      }
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(ROOF_SURFACE[material]);
      for (const side of [-1, 1])
        s.quad(
          p(u + side * (w / 2), y, 0),
          p(u + side * (w / 2), y, out),
          p(u, peak + 0.02, out),
          p(u, peak + 0.02, 0),
          hex,
          [along[0] * side, 1, along[2] * side],
        );
      s.surface(SURFACE.plain);
    },
  );
}

/**
 * A dormer on the street slope of one of these steep roofs, in either era. The homes' `slopeDormer`
 * stands the Age of Steam's painted dormer at a set height over the eaves, where a steeper slope would
 * swallow it; this one finds the slope.
 */
export function roofDormer(
  s: ShapeBuilder,
  sh: Shell,
  C: Character,
  skin: Pick<Skin, 'trim' | 'frame'>,
  u: number,
  wall: number,
  rnd: () => number,
  lights: V3[],
): void {
  const r = sh.roof;
  if (!eraSet(s) || r.shape === 'mansard' || !r.ridgeAlongX) {
    slopeDormer(s, sh, C, skin, u, wall, rnd, lights);
    return;
  }
  const half = (r.z1 - r.z0) / 2;
  const fall = (r.y1 - r.y0) / half;
  const plane = sh.outer[3] - 0.02;
  // A little over the straight slope: the roof swells above it where the eaves sweep out.
  const y = r.y0 + fall * (r.z1 - plane) + 0.06;
  dormerPart(
    s,
    { dir: 'z+', plane },
    u,
    y,
    Math.min(half, 0.36 / fall + 0.12),
    wall,
    r.color,
    skin.trim,
    rnd,
    lights,
  );
}

/** What a masonry gable is told; heights are the world's, `back` how far its roof runs in. */
export interface WallGable {
  u: number;
  w: number;
  foot: number;
  plate: number;
  peak: number;
  back: number;
  surface: number;
  color: number;
  stone: number;
  trim: number;
  roofMaterial: RoofMaterial;
  roofColor: number;
}

/**
 * A gable that stands up through the eaves in the plane of a masonry front: coped in cut stone from its
 * kneelers to a ball at the peak, its own little roof running back into the big one.
 */
export function wallGable(s: ShapeBuilder, f: Face, g: WallGable, rnd: () => number): void {
  const p = (u: number, y: number, o: number): V3 => facePoint(f, u, y, o);
  const n = outwardOf(f);
  const along = alongOf(f);
  const [x0, x1] = [g.u - g.w / 2, g.u + g.w / 2];
  const o = 0.035;
  s.surface(g.surface);
  faceQuad(s, f, x0, g.foot, x1, g.plate, o, g.color);
  s.tri(p(x0, g.plate, o), p(x1, g.plate, o), p(g.u, g.peak - 0.03, o), g.color, n);
  for (const [u, side] of [
    [x0, -1],
    [x1, 1],
  ] as const)
    s.quad(p(u, g.foot, -0.3), p(u, g.foot, o), p(u, g.plate, o), p(u, g.plate, -0.3), g.color, [
      along[0] * side,
      0,
      along[2] * side,
    ]);
  s.nearOnly(() => {
    s.surface(SURFACE.stone);
    for (const side of [-1, 1]) {
      const edge = g.u + side * (g.w / 2);
      const at = (t: number, lift: number, oo: number): V3 =>
        p(lerp(edge + side * 0.04, g.u, t), lerp(g.plate - 0.02, g.peak, t) + lift, oo);
      const up: V3 = [along[0] * side, 1, along[2] * side];
      const tone = vary(g.stone, rnd, 0.5);
      s.quad(
        at(0, 0.055, o + 0.03),
        at(1, 0.055, o + 0.03),
        at(1, -0.03, o + 0.03),
        at(0, -0.03, o + 0.03),
        tone,
        n,
      );
      s.quad(
        at(0, 0.055, o + 0.03),
        at(1, 0.055, o + 0.03),
        at(1, 0.055, o - 0.09),
        at(0, 0.055, o - 0.09),
        tone,
        up,
      );
      s.quad(
        at(0, 0.055, o - 0.09),
        at(1, 0.055, o - 0.09),
        at(1, -0.06, o - 0.09),
        at(0, -0.06, o - 0.09),
        tone,
        [-n[0], 0, -n[2]],
      );
      faceBox(
        s,
        f,
        Math.min(edge - side * 0.05, edge + side * 0.06),
        g.plate - 0.07,
        -0.05,
        Math.max(edge - side * 0.05, edge + side * 0.06),
        g.plate + 0.03,
        o + 0.045,
        vary(g.stone, rnd, 0.8),
      );
    }
    const c = p(g.u, 0, o - 0.03);
    s.cylinder(c[0], c[2], 0.03, 0.045, g.peak + 0.02, g.peak + 0.09, g.stone, 6);
    s.blob(c[0], g.peak + 0.135, c[2], 0.05, 0.05, 0.05, g.stone, 1);
  });
  s.surface(SURFACE.plain);
  const a = p(x0 - 0.02, 0, o - 0.05);
  const b = p(x1 + 0.02, 0, -g.back);
  roofPart(s, {
    shape: 'gable',
    material: g.roofMaterial,
    x0: Math.min(a[0], b[0]),
    z0: Math.min(a[2], b[2]),
    x1: Math.max(a[0], b[0]),
    z1: Math.max(a[2], b[2]),
    y0: g.plate - 0.03,
    y1: g.peak,
    color: g.roofColor,
    trim: g.trim,
    ridgeAlongX: f.dir[0] === 'x',
    rnd,
    sag: 0,
    bell: 0,
    flush: f.dir[0] === 'x' ? 'lr' : 'fk',
  });
}

/**
 * A pigeon loft at (x, z) on a roof ridge, its foot at `y`: an eight-sided box of white boards with two
 * tiers of round-headed holes, a ledge under each to land on, a pointed hat, and the pigeons.
 */
export function pigeonLoft(
  s: ShapeBuilder,
  x: number,
  z: number,
  y: number,
  r: number,
  hat: number,
  material: RoofMaterial,
  rnd: () => number,
): V3 {
  const n = 8;
  const top = y + r * 2.5;
  const at = (k: number, rad: number, yy: number): V3 => {
    const a = (k / n) * Math.PI * 2 + Math.PI / n;
    return [x + Math.cos(a) * rad, yy, z + Math.sin(a) * rad];
  };
  const white = vary(palette.plasterCream, rnd, 0.2);
  s.levels(
    () => {
      for (let k = 0; k < n; k++) {
        const m = ((k + 0.5) / n) * Math.PI * 2 + Math.PI / n;
        const out: V3 = [Math.cos(m), 0, Math.sin(m)];
        s.surface(SURFACE.timber);
        s.quad(
          at(k, r * 1.12, y),
          at(k + 1, r * 1.12, y),
          at(k + 1, r, y + r * 0.7),
          at(k, r, y + r * 0.7),
          vary(white, rnd, 0.6),
          out,
        );
        s.quad(
          at(k, r, y + r * 0.7),
          at(k + 1, r, y + r * 0.7),
          at(k + 1, r, top),
          at(k, r, top),
          vary(white, rnd, 0.6),
          out,
        );
        const mid = r * Math.cos(Math.PI / n);
        const side: V3 = [-out[2], 0, out[0]];
        const p = (a: number, yy: number, o: number): V3 => [
          x + out[0] * (mid + o) + side[0] * a,
          yy,
          z + out[2] * (mid + o) + side[2] * a,
        ];
        const hw = r * 0.2;
        for (const tier of [0.92, 1.72]) {
          if (tier > 1 && k % 2) continue;
          const yb = y + r * tier;
          s.surface(SURFACE.plain);
          s.quad(
            p(-hw, yb, 0.004),
            p(hw, yb, 0.004),
            p(hw, yb + hw * 1.4, 0.004),
            p(-hw, yb + hw * 1.4, 0.004),
            SHADE,
            out,
          );
          s.tri(
            p(-hw, yb + hw * 1.4, 0.004),
            p(hw, yb + hw * 1.4, 0.004),
            p(0, yb + hw * 2.3, 0.004),
            SHADE,
            out,
          );
          s.surface(SURFACE.timber);
          s.quad(
            p(-hw * 1.5, yb - 0.006, 0),
            p(hw * 1.5, yb - 0.006, 0),
            p(hw * 1.5, yb - 0.006, 0.05),
            p(-hw * 1.5, yb - 0.006, 0.05),
            palette.wood,
            [0, 1, 0],
          );
          s.quad(
            p(-hw * 1.5, yb - 0.02, 0.05),
            p(hw * 1.5, yb - 0.02, 0.05),
            p(hw * 1.5, yb - 0.006, 0.05),
            p(-hw * 1.5, yb - 0.006, 0.05),
            palette.wood,
            out,
          );
          // Somebody is home at some of them.
          if (rnd() < 0.3) {
            const c = p(0, yb + 0.02, 0.035);
            s.surface(SURFACE.plain);
            s.blob(c[0], c[1], c[2], 0.022, 0.018, 0.022, rnd() < 0.6 ? 0xf4f0e6 : 0xa9b0ba, 0);
            const h = p(0.004, yb + 0.042, 0.048);
            s.blob(h[0], h[1], h[2], 0.011, 0.011, 0.011, 0xf4f0e6, 0);
          }
        }
      }
      s.surface(SURFACE.plain);
    },
    () => {
      s.surface(SURFACE.timber);
      for (let k = 0; k < n; k += 2) {
        const m = ((k + 1) / n) * Math.PI * 2 + Math.PI / n;
        s.quad(at(k, r, y), at(k + 2, r, y), at(k + 2, r, top), at(k, r, top), white, [
          Math.cos(m),
          0,
          Math.sin(m),
        ]);
      }
      s.surface(SURFACE.plain);
    },
  );
  return spire(s, x, z, top, r * 1.28, r * 2.3, 8, hat, material, rnd);
}

/** Steps up to a door from the street: `n` broad treads, each narrower than the one below. */
export function doorSteps(
  s: ShapeBuilder,
  f: Face,
  u: number,
  w: number,
  n: number,
  h: number,
  hex: number,
  rnd: () => number,
  o = 0,
): void {
  s.surface(SURFACE.stone);
  for (let i = 0; i < n; i++) {
    const reach = o + 0.11 * (n - i);
    faceBox(
      s,
      f,
      u - w / 2 - 0.05 * (n - 1 - i),
      i === 0 ? 0 : (h * i) / n,
      o - 0.02,
      u + w / 2 + 0.05 * (n - 1 - i),
      (h * (i + 1)) / n,
      reach,
      vary(hex, rnd, 0.8),
      true,
    );
  }
  s.surface(SURFACE.plain);
}

// --- Small things ---------------------------------------------------------------------------------------

/**
 * A great cask lying on its cradle, its head to the street: staves bellied to the middle, iron hoops, a
 * tap and a chalked number. Its middle is at (x, z), its axis along z.
 */
export function tun(s: ShapeBuilder, x: number, z: number, r: number, len: number, rnd: () => number): void {
  const y = r + 0.07;
  const n = 10;
  const at = (k: number, rad: number, zz: number): V3 => {
    const a = (k / n) * Math.PI * 2 + 0.15;
    return [x + Math.cos(a) * rad, y + Math.sin(a) * rad, zz];
  };
  const oak = vary(0xa97a50, rnd, 0.5);
  s.levels(
    () => {
      const cuts: readonly (readonly [number, number])[] = [
        [-0.5, 0.86],
        [-0.2, 0.98],
        [0.2, 0.98],
        [0.5, 0.86],
      ];
      s.surface(SURFACE.woodGrain);
      for (let k = 0; k < n; k++) {
        const stave = vary(oak, rnd, 1.6);
        const m = ((k + 0.5) / n) * Math.PI * 2 + 0.15;
        for (let i = 0; i + 1 < cuts.length; i++) {
          const [t0, r0] = cuts[i]!;
          const [t1, r1] = cuts[i + 1]!;
          s.quad(
            at(k, r * r0, z + t0 * len),
            at(k + 1, r * r0, z + t0 * len),
            at(k + 1, r * r1, z + t1 * len),
            at(k, r * r1, z + t1 * len),
            stave,
            [Math.cos(m), Math.sin(m), 0],
          );
        }
        for (const side of [-1, 1])
          s.tri(
            [x, y, z + side * len * 0.47],
            at(k, r * 0.8, z + side * len * 0.47),
            at(k + 1, r * 0.8, z + side * len * 0.47),
            vary(oak, rnd, k % 2 ? 1.4 : 0.6),
            [0, 0, side],
          );
        s.surface(SURFACE.wroughtIron);
        for (const t of [-0.42, -0.16, 0.13, 0.39]) {
          const rr = r * (0.985 - 0.5 * t * t) + 0.008;
          s.quad(
            at(k, rr, z + t * len),
            at(k + 1, rr, z + t * len),
            at(k + 1, rr, z + (t + 0.045) * len),
            at(k, rr, z + (t + 0.045) * len),
            palette.metal,
            [Math.cos(m), Math.sin(m), 0],
          );
        }
        s.surface(SURFACE.woodGrain);
      }
      // Its cradle, and the tap.
      s.surface(SURFACE.timber);
      for (const t of [-0.3, 0.3])
        s.box(x - r * 0.82, 0, z + t * len - 0.03, x + r * 0.82, 0.12, z + t * len + 0.03, palette.timber);
      s.surface(SURFACE.plain);
      beam(s, [x, y - r * 0.5, z + len * 0.47], [x, y - r * 0.5, z + len * 0.47 + 0.07], 0.014, 0xd2a548);
      beam(
        s,
        [x, y - r * 0.5 + 0.015, z + len * 0.47 + 0.045],
        [x, y - r * 0.5 + 0.05, z + len * 0.47 + 0.045],
        0.008,
        0xd2a548,
      );
    },
    () => {
      s.surface(SURFACE.woodGrain);
      const m = 6;
      const q = (k: number, zz: number): V3 => [
        x + Math.cos((k / m) * 6.283) * r * 0.95,
        y + Math.sin((k / m) * 6.283) * r * 0.95,
        zz,
      ];
      for (let k = 0; k < m; k++) {
        const a = ((k + 0.5) / m) * 6.283;
        s.quad(q(k, z - len / 2), q(k + 1, z - len / 2), q(k + 1, z + len / 2), q(k, z + len / 2), oak, [
          Math.cos(a),
          Math.sin(a),
          0,
        ]);
        s.tri([x, y, z + len / 2], q(k, z + len / 2), q(k + 1, z + len / 2), oak, [0, 0, 1]);
      }
      s.surface(SURFACE.plain);
    },
  );
}

/**
 * Dyed cloth hung out from a wall on poles, a length to a pole, stirring a little in the air of the
 * street: how you find the weaver's from the other end of the town.
 */
export function clothPoles(
  s: ShapeBuilder,
  f: Face,
  us: readonly number[],
  y: number,
  out: number,
  drop: number,
  hues: readonly number[],
  rnd: () => number,
): void {
  const along = alongOf(f);
  const p = (u: number, yy: number, o: number): V3 => facePoint(f, u, yy, o);
  us.forEach((u, i) => {
    const hex = hues[i % hues.length]!;
    const long = drop * (0.8 + 0.35 * rnd());
    const sway = (rnd() - 0.5) * 0.05;
    s.levels(
      () => {
        s.surface(SURFACE.timber);
        beam(s, p(u, y, 0), p(u, y + 0.03, out + 0.03), 0.011, palette.timber);
        beam(s, p(u, y - 0.12, 0), p(u, y + 0.01, out * 0.5), 0.008, palette.timber);
        s.surface(SURFACE.cloth);
        const n = 3;
        for (let k = 0; k < n; k++) {
          const [t0, t1] = [k / n, (k + 1) / n];
          const w = (t: number): number => u + Math.sin(t * 3.4 + i) * 0.02 + sway * t;
          for (const side of [-1, 1])
            s.quad(
              p(w(t0) + side * 0.002, y - long * t0 + 0.01, 0.035),
              p(w(t0) + side * 0.002, y - long * t0 + 0.02, out),
              p(w(t1) + side * 0.002, y - long * t1 + 0.02, out - 0.01),
              p(w(t1) + side * 0.002, y - long * t1 + 0.01, 0.045),
              k % 2 ? hex : mixHex(hex, 0xfff4e0, 0.07),
              [along[0] * side, 0, along[2] * side],
            );
        }
        s.surface(SURFACE.plain);
      },
      () => {
        s.surface(SURFACE.cloth);
        for (const side of [-1, 1])
          s.quad(p(u, y, 0.03), p(u, y, out), p(u, y - drop, out), p(u, y - drop, 0.03), hex, [
            along[0] * side,
            0,
            along[2] * side,
          ]);
        s.surface(SURFACE.plain);
      },
    );
  });
}

/** Half a pretzel's rope from its loose end, round one loop and down to the middle of its belly. */
const PRETZEL: readonly (readonly [number, number])[] = [
  [-0.36, -0.62],
  [0, -0.08],
  [0.28, 0.42],
  [0.56, 0.62],
  [0.86, 0.44],
  [0.92, 0],
  [0.62, -0.5],
  [0, -0.76],
];

/** The baker's gilded pretzel, hung edge-on to the street from an iron bracket. Near only. */
export function pretzelSign(s: ShapeBuilder, f: Face, u: number, y: number, r: number): void {
  s.nearOnly(() => {
    const reach = 0.1 + r;
    s.surface(SURFACE.wroughtIron);
    beam(s, facePoint(f, u, y, 0), facePoint(f, u, y, reach + r * 0.7), 0.012, palette.metal);
    beam(s, facePoint(f, u, y - 0.13, 0), facePoint(f, u, y, reach * 0.8), 0.008, palette.metal);
    for (const k of [-0.56, 0.56])
      beam(
        s,
        facePoint(f, u, y, reach + k * r),
        facePoint(f, u, y - 0.05, reach + k * r),
        0.004,
        palette.metal,
      );
    s.surface(SURFACE.plain);
    const at = (p: readonly [number, number], side: number, lift: number): V3 =>
      facePoint(f, u + lift, y - 0.05 - r * 0.62 + p[1] * r, reach + side * p[0] * r);
    const crust = 0xc58237;
    for (const side of [1, -1])
      for (let i = 0; i + 1 < PRETZEL.length; i++)
        beam(
          s,
          at(PRETZEL[i]!, side, i < 2 ? side * r * 0.08 : 0),
          at(PRETZEL[i + 1]!, side, i < 1 ? side * r * 0.08 : 0),
          r * (i === 0 ? 0.1 : 0.15),
          i % 2 ? crust : mixHex(crust, 0xffd890, 0.22),
        );
  });
}

/** A two-man saw hung flat on a wall: a long belly of steel, its teeth, and a handle at each end. */
export function wallSaw(s: ShapeBuilder, f: Face, u: number, y: number, len: number, o: number): void {
  s.nearOnly(() => {
    const p = (uu: number, yy: number, oo: number): V3 => facePoint(f, uu, yy, oo);
    const out = outwardOf(f);
    const n = 9;
    s.surface(SURFACE.zinc);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      const belly = (t: number): number => 0.05 + 0.045 * Math.sin(Math.PI * t);
      const [a, b] = [u - len / 2 + len * t0, u - len / 2 + len * t1];
      s.quad(
        p(a, y - belly(t0), o),
        p(b, y - belly(t1), o),
        p(b, y + 0.02, o),
        p(a, y + 0.02, o),
        0xb4bcc2,
        out,
      );
      s.tri(
        p(a, y - belly(t0), o),
        p(b, y - belly(t1), o),
        p((a + b) / 2, y - belly((t0 + t1) / 2) - 0.022, o),
        0xb4bcc2,
        out,
      );
    }
    s.surface(SURFACE.timber);
    for (const side of [-1, 1]) {
      const c = u + side * (len / 2 + 0.012);
      faceBox(s, f, c - 0.013, y - 0.075, o - 0.012, c + 0.013, y + 0.1, o + 0.014, palette.wood);
    }
    s.surface(SURFACE.plain);
  });
}

/** A stag's shed antlers on a shield, over a forester's door. */
export function antlers(s: ShapeBuilder, f: Face, u: number, y: number, o: number, k = 1): void {
  s.nearOnly(() => {
    const p = (uu: number, yy: number, oo: number): V3 => facePoint(f, u + uu * k, y + yy * k, o + oo * k);
    const bone = 0xe6d9bd;
    s.surface(SURFACE.timber);
    faceBox(s, f, u - 0.035 * k, y - 0.05 * k, o, u + 0.035 * k, y + 0.04 * k, o + 0.02, palette.darkWood);
    s.surface(SURFACE.plain);
    for (const side of [-1, 1]) {
      const path: readonly V3[] = [
        p(side * 0.02, 0.0, 0.02),
        p(side * 0.1, 0.045, 0.06),
        p(side * 0.17, 0.13, 0.07),
        p(side * 0.16, 0.24, 0.05),
      ];
      for (let i = 0; i + 1 < path.length; i++)
        beam(s, path[i]!, path[i + 1]!, (0.012 - i * 0.002) * k, bone);
      beam(s, path[1]!, p(side * 0.07, 0.13, 0.1), 0.007 * k, bone);
      beam(s, path[2]!, p(side * 0.24, 0.2, 0.09), 0.007 * k, bone);
    }
  });
}

/**
 * A house carpenter's frame going up in the yard: posts, plates and rafters pegged together with the
 * sky still between them. From (x0, z0) to (x1, z1), its ridge along z.
 */
export function openFrame(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  h: number,
  rise: number,
  hex: number,
  rnd: () => number,
): void {
  const xm = (x0 + x1) / 2;
  s.surface(SURFACE.woodGrain);
  const oak = (): number => vary(hex, rnd, 1);
  for (const x of [x0, x1]) {
    for (const z of [z0, z1]) beam(s, [x, 0, z], [x, h, z], 0.026, oak());
    beam(s, [x, h, z0 - 0.05], [x, h, z1 + 0.05], 0.026, oak());
  }
  const pairs = 3;
  for (let i = 0; i < pairs; i++) {
    const z = z0 + ((z1 - z0) * i) / (pairs - 1);
    beam(s, [x0, h, z], [x1, h, z], 0.022, oak());
    for (const x of [x0 - 0.06, x1 + 0.06]) beam(s, [x, h - 0.03, z], [xm, h + rise, z], 0.02, oak());
    s.nearOnly(() => {
      beam(s, [xm, h, z], [xm, h + rise - 0.03, z], 0.014, oak());
      for (const x of [x0, x1]) {
        const dir = x < xm ? 1 : -1;
        beam(s, [x, h - 0.22, z], [x + dir * 0.17, h - 0.02, z], 0.013, oak());
      }
    });
  }
  beam(s, [xm, h + rise, z0 - 0.06], [xm, h + rise, z1 + 0.06], 0.018, oak());
  s.surface(SURFACE.plain);
}

/**
 * A treadwheel crane: a stout mast braced to its sole plates, a jib over (tx, tz), a man-high wheel for
 * the rope and a block of stone on the hook.
 */
export function treadwheelCrane(
  s: ShapeBuilder,
  x: number,
  z: number,
  tx: number,
  tz: number,
  h: number,
  rnd: () => number,
): void {
  const oak = vary(palette.timber, rnd, 0.6);
  const pale = vary(palette.wood, rnd, 0.6);
  s.surface(SURFACE.woodGrain);
  s.box(x - 0.045, 0, z - 0.045, x + 0.045, h, z + 0.045, oak);
  s.nearOnly(() => {
    s.box(x - 0.36, 0, z - 0.035, x + 0.36, 0.055, z + 0.035, oak);
    s.box(x - 0.035, 0, z - 0.36, x + 0.035, 0.055, z + 0.36, oak);
    for (const [dx, dz] of [
      [-0.32, 0],
      [0.32, 0],
      [0, -0.32],
      [0, 0.32],
    ] as const)
      beam(s, [x + dx, 0.05, z + dz], [x + dx * 0.1, h * 0.46, z + dz * 0.1], 0.02, oak);
  });
  // The jib leans out over the work, stayed from the mast's head.
  const bx = x + (tx - x);
  const bz = z + (tz - z);
  const jib = h * 1.22;
  beam(s, [x, h * 0.55, z], [bx, jib, bz], 0.034, pale);
  beam(
    s,
    [x, h, z],
    [x + (bx - x) * 0.62, h * 0.55 + (jib - h * 0.55) * 0.62, z + (bz - z) * 0.62],
    0.02,
    oak,
  );
  // The wheel hangs on the mast's far side; its rope runs up over the jib.
  const wheelR = 0.33;
  const side = Math.abs(tx - x) > Math.abs(tz - z);
  const wx = side ? x : x + 0.13;
  const wz = side ? z + 0.13 : z;
  cartWheel(s, wx, 0.42, wz, wheelR, !side, pale);
  s.nearOnly(() => {
    cartWheel(s, side ? wx : wx + 0.12, 0.42, side ? wz + 0.12 : wz, wheelR, !side, pale);
    // The treads between the two rims.
    s.surface(SURFACE.woodGrain);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283;
      const [cy, c] = [0.42 + Math.sin(a) * wheelR * 0.92, Math.cos(a) * wheelR * 0.92];
      if (side) beam(s, [wx + c, cy, wz], [wx + c, cy, wz + 0.12], 0.014, oak);
      else beam(s, [wx, cy, wz + c], [wx + 0.12, cy, wz + c], 0.014, oak);
    }
    s.surface(SURFACE.plain);
    beam(s, [wx, 0.42 + wheelR, wz], [bx, jib + 0.03, bz], 0.006, ROPE);
  });
  s.surface(SURFACE.plain);
  beam(s, [bx, jib, bz], [bx, h * 0.42, bz], 0.006, ROPE);
  s.surface(SURFACE.stone);
  s.rbox(
    bx - 0.11,
    h * 0.42 - 0.17,
    bz - 0.09,
    bx + 0.11,
    h * 0.42,
    bz + 0.09,
    vary(palette.stone, rnd, 0.8),
    0.015,
  );
  s.surface(SURFACE.plain);
}

/** A spoked cart wheel standing at (x, y, z), its axle along x or along z. */
export function cartWheel(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  axleX: boolean,
  hex: number,
): void {
  const at = (a: number, rad: number, o: number): V3 =>
    axleX
      ? [x + o, y + Math.sin(a) * rad, z + Math.cos(a) * rad]
      : [x + Math.cos(a) * rad, y + Math.sin(a) * rad, z + o];
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      const n = 10;
      const t = 0.02;
      for (let i = 0; i < n; i++) {
        const [a0, a1] = [(i / n) * 6.283, ((i + 1) / n) * 6.283];
        const m = (a0 + a1) / 2;
        const outward: V3 = axleX ? [0, Math.sin(m), Math.cos(m)] : [Math.cos(m), Math.sin(m), 0];
        for (const side of [-1, 1])
          s.quad(
            at(a0, r, side * t),
            at(a1, r, side * t),
            at(a1, r * 0.82, side * t),
            at(a0, r * 0.82, side * t),
            hex,
            axleX ? [side, 0, 0] : [0, 0, side],
          );
        s.surface(SURFACE.wroughtIron);
        s.quad(at(a0, r, -t), at(a1, r, -t), at(a1, r, t), at(a0, r, t), palette.metal, outward);
        s.surface(SURFACE.woodGrain);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI + 0.2;
        beam(s, at(a, -r * 0.86, 0), at(a, r * 0.86, 0), 0.01, hex);
      }
      for (const side of [-1, 1]) {
        const c = at(0, 0, side * (t + 0.008));
        s.blob(
          c[0],
          c[1],
          c[2],
          axleX ? 0.02 : r * 0.2,
          r * 0.2,
          axleX ? r * 0.2 : 0.02,
          mixHex(hex, SHADE, 0.25),
          0,
        );
      }
      s.surface(SURFACE.plain);
    },
    () => {
      // Far off, six sides, and dark as the gaps between its spokes: any plainer and it reads as a board.
      const dim = mixHex(hex, SHADE, 0.38);
      s.surface(SURFACE.woodGrain);
      const third = Math.PI / 3;
      for (const side of [-1, 1]) {
        const n: V3 = axleX ? [side, 0, 0] : [0, 0, side];
        const p = (k: number): V3 => at(k * third, r, side * 0.01);
        s.quad(p(0), p(1), p(2), p(3), dim, n);
        s.quad(p(3), p(4), p(5), p(0), dim, n);
      }
      s.surface(SURFACE.plain);
    },
  );
}

/** A round window in a ring of stone (or of white boards), lit in the evenings. */
export function bullseye(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  r: number,
  o: number,
  stone: number,
  lights: V3[],
): void {
  const n = 10;
  const out = outwardOf(f);
  const at = (k: number, rad: number, lift: number): V3 => {
    const a = (k / n) * Math.PI * 2;
    return facePoint(f, u + Math.cos(a) * rad, y + Math.sin(a) * rad, o + lift);
  };
  s.levels(
    () => {
      for (let k = 0; k < n; k++) {
        s.surface(SURFACE.glass).glow(1);
        s.tri(facePoint(f, u, y, o + 0.006), at(k, r, 0.006), at(k + 1, r, 0.006), palette.windowDay, out);
        s.surface(SURFACE.stone).glow(0);
        s.quad(
          at(k, r, 0.02),
          at(k + 1, r, 0.02),
          at(k + 1, r * 1.38, 0.02),
          at(k, r * 1.38, 0.02),
          stone,
          out,
        );
      }
      s.surface(SURFACE.plain);
      faceQuad(s, f, u - 0.007, y - r, u + 0.007, y + r, o + 0.014, palette.white);
      faceQuad(s, f, u - r, y - 0.007, u + r, y + 0.007, o + 0.014, palette.white);
    },
    () => {
      s.surface(SURFACE.glass).glow(1);
      faceQuad(s, f, u - r * 0.8, y - r * 0.8, u + r * 0.8, y + r * 0.8, o + 0.012, palette.windowDay);
      s.surface(SURFACE.plain).glow(0);
    },
  );
  lights.push(facePoint(f, u, y, o + 0.05));
}

/** A round clock dial on a face, its hands stopped at `hour` (3.25 is a quarter past three). */
export function dial(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  r: number,
  o: number,
  hour: number,
): void {
  const n = outwardOf(f);
  const at = (a: number, rad: number, lift: number): V3 =>
    facePoint(f, u + Math.sin(a) * rad, y + Math.cos(a) * rad, o + lift);
  const seg = 12;
  s.levels(
    () => {
      for (let i = 0; i < seg; i++) {
        const [a, b] = [(i / seg) * Math.PI * 2, ((i + 1) / seg) * Math.PI * 2];
        s.surface(SURFACE.paintedWood);
        s.tri(facePoint(f, u, y, o + 0.012), at(a, r, 0.012), at(b, r, 0.012), palette.paper, n);
        s.surface(SURFACE.timber);
        s.quad(
          at(a, r, 0.022),
          at(b, r, 0.022),
          at(b, r * 1.16, 0.016),
          at(a, r * 1.16, 0.016),
          palette.darkWood,
          n,
        );
        s.surface(SURFACE.plain);
        if (i % 3 === 0) {
          const w = 0.09;
          s.quad(
            at(a - w, r * 0.78, 0.015),
            at(a + w, r * 0.78, 0.015),
            at(a + w, r * 0.94, 0.015),
            at(a - w, r * 0.94, 0.015),
            palette.ink,
            n,
          );
        }
      }
      for (const [a, long, w] of [
        [(hour / 12) * Math.PI * 2, 0.52, 0.13],
        [(hour % 1) * Math.PI * 2, 0.82, 0.08],
      ] as const)
        s.quad(
          at(a - Math.PI / 2, r * w, 0.018),
          at(a + Math.PI / 2, r * w, 0.018),
          at(a + w * 0.5, r * long, 0.018),
          at(a - w * 0.5, r * long, 0.018),
          palette.ink,
          n,
        );
    },
    () => faceQuad(s, f, u - r * 0.8, y - r * 0.8, u + r * 0.8, y + r * 0.8, o + 0.012, palette.paper),
  );
  s.surface(SURFACE.plain);
}

/** A string of little flags from `a` to `b`, sagging in the middle. Near only. */
export function bunting(
  s: ShapeBuilder,
  a: V3,
  b: V3,
  n: number,
  sag: number,
  hues: readonly number[],
): void {
  s.nearOnly(() => {
    const at = (t: number, down = 0): V3 => [
      lerp(a[0], b[0], t),
      lerp(a[1], b[1], t) - Math.sin(Math.PI * t) * sag - down,
      lerp(a[2], b[2], t),
    ];
    const len = Math.sqrt((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2) || 1;
    const face: V3 = [-(b[2] - a[2]) / len, 0, (b[0] - a[0]) / len];
    const cords = 4;
    for (let i = 0; i < cords; i++) beam(s, at(i / cords), at((i + 1) / cords), 0.004, ROPE);
    s.surface(SURFACE.cloth);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.7) / (n + 0.4);
      const half = 0.034 / len;
      for (const side of [1, -1])
        s.tri(at(t - half), at(t + half), at(t, 0.09), hues[i % hues.length]!, [
          face[0] * side,
          0,
          face[2] * side,
        ]);
    }
    s.surface(SURFACE.plain);
  });
}

/** A swallow-tailed flag flying from a mast at (x, z), its head at `y`, streaming along +x. */
export function flag(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  len: number,
  drop: number,
  hex: number,
  field: number | null = null,
): void {
  s.surface(SURFACE.cloth);
  const wave = (t: number): number => Math.sin(t * 5.2) * 0.035 * (0.3 + t);
  const at = (t: number, v: number): V3 => [x + 0.012 + len * t, y - drop * v - 0.05 * t * t, z + wave(t)];
  const n = 4;
  for (const side of [1, -1]) {
    for (let i = 0; i < n - 1; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      s.quad(at(t0, 0), at(t1, 0), at(t1, 1), at(t0, 1), side > 0 ? hex : mixHex(hex, SHADE, 0.12), [
        0,
        0,
        side,
      ]);
      if (field !== null && i < 2)
        s.nearOnly(() => {
          const lift = (q: V3): V3 => [q[0], q[1], q[2] + side * 0.004];
          s.quad(lift(at(t0, 0.32)), lift(at(t1, 0.32)), lift(at(t1, 0.68)), lift(at(t0, 0.68)), field, [
            0,
            0,
            side,
          ]);
        });
    }
    // The tail, cut in a notch.
    s.tri(at((n - 1) / n, 0), at(1, 0), at((n - 1) / n, 0.5), hex, [0, 0, side]);
    s.tri(at((n - 1) / n, 0.5), at(1, 1), at((n - 1) / n, 1), hex, [0, 0, side]);
  }
  s.surface(SURFACE.plain);
}

/** A flagpole at (x, z) with a gilt truck at its top and a flag. */
export function flagpole(
  s: ShapeBuilder,
  x: number,
  z: number,
  y0: number,
  y1: number,
  hex: number,
  field: number | null = null,
  size = 0.42,
): void {
  s.surface(SURFACE.paintedWood);
  s.cylinder(x, z, 0.018, 0.011, y0, y1, palette.white, 5);
  s.surface(SURFACE.plain);
  s.blob(x, y1 + 0.015, z, 0.024, 0.024, 0.024, 0xd9b04a, 0);
  flag(s, x, y1 - 0.03, z, size, size * 0.52, hex, field);
}

/** A closed lean-to of masonry or boards under one slope, its high side against a wall (a catslide). */
export interface Catslide {
  f: Face;
  u0: number;
  u1: number;
  out: number;
  /** The roof's height at the wall and at its eave. */
  high: number;
  low: number;
  wall: WallMaterial;
  wallColor: number;
  trim: number;
  roofMaterial: RoofMaterial;
  roofColor: number;
}

export function catslide(s: ShapeBuilder, c: Catslide, rnd: () => number): Face {
  const { f, u0, u1, out, high, low } = c;
  const p = (u: number, y: number, o: number): V3 => facePoint(f, u, y, o);
  const along = alongOf(f);
  const n = outwardOf(f);
  s.surface(SURFACE.stone);
  faceBox(s, f, u0 - 0.03, 0, 0, u1 + 0.03, 0.09, out + 0.03, palette.foundation, true);
  s.surface(wallSurface(c.wall)).jitter(WALL_JITTER);
  s.quad(p(u0, 0.09, out), p(u1, 0.09, out), p(u1, low, out), p(u0, low, out), c.wallColor, n);
  for (const [u, side] of [
    [u0, -1],
    [u1, 1],
  ] as const)
    s.quad(p(u, 0.09, 0), p(u, 0.09, out), p(u, low, out), p(u, high - 0.05, 0), c.wallColor, [
      along[0] * side,
      0,
      along[2] * side,
    ]);
  s.jitter(0).surface(SURFACE.timber);
  s.nearOnly(() => {
    for (const u of [u0, u1]) faceBox(s, f, u - 0.03, 0.09, out - 0.03, u + 0.03, low, out + 0.014, c.trim);
    faceBox(s, f, u0, low - 0.05, out - 0.01, u1, low, out + 0.02, c.trim, true);
  });
  s.surface(SURFACE.plain);
  const a = p(u0 - 0.06, 0, -0.02);
  const b = p(u1 + 0.06, 0, out + 0.1);
  const slope = (high - low) / out;
  roofPart(s, {
    shape: 'lean',
    material: c.roofMaterial,
    x0: Math.min(a[0], b[0]),
    z0: Math.min(a[2], b[2]),
    x1: Math.max(a[0], b[0]),
    z1: Math.max(a[2], b[2]),
    y0: low - slope * 0.1 + 0.02,
    y1: high + 0.02,
    color: c.roofColor,
    trim: c.trim,
    ridgeAlongX: f.dir[0] === 'z',
    rnd,
    ...(n[0] + n[2] < 0 ? { highAtC1: true } : {}),
  });
  return { dir: f.dir, plane: f.plane + (f.dir[1] === '+' ? out : -out) };
}
