// The little things that make a grown village look lived in: ivy up a corner, a lean-to
// against a side wall, garden edges (picket, wattle, dry stone, hedge, iron railings), bay windows,
// shopfronts with display panes, washing lines, vegetable rows, flower borders, hens, a pump, a
// water trough and post-and-rail fencing. Kit-local coordinates, like the rest of the part library.
import { brushDabs, type DabBlob } from '../dabs';
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, cylZ, panel } from '../shapes';
import { flowerBank } from './blooms';
import type { GardenEdge } from './district';
import {
  faceBox,
  facePoint,
  faceQuad,
  noteOpening,
  outwardOf,
  paneBetween,
  paneLook,
  paneQuad,
  type Face,
} from './parts';
import { picket, wattle } from './props';
import { roofPart, type RoofMaterial } from './roofs';
import { FLOWERS } from './style';
import { GLOW_SHOP, spotHash, washingGlow } from '../homeCodes';
import { DRESS, type PaneLook } from '../panes';
import { displayOf, openCard, type Wares } from './shopWindow';
import { SURFACE } from '../surface';

export const IVY = 0x5f9350;
export const IVY_LIGHT = 0x84b35c;

/** Ivy climbing a wall from the ground: a lumpy band of leaves between u0 and u1, up to `top`. */
export function ivyPart(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  top: number,
  rnd: () => number,
): void {
  s.nearOnly(() => ivyNear(s, f, u0, u1, top, rnd));
}

function ivyNear(s: ShapeBuilder, f: Face, u0: number, u1: number, top: number, rnd: () => number): void {
  const n = Math.max(4, Math.round((u1 - u0) * 9 + top * 7));
  // Ivy is leaves. Each of the old leaf blobs (the same draws from the stream as ever: t, the u
  // jitter, r, the color pick and `vary`'s two) is now a spray of two or three leaves shingled on the
  // wall: a pointed shield folded along its midrib, tip down and tipped a little out, so each half
  // takes the light its own way and the patch reads as foliage from the street. (V2B laid brush dabs
  // here: flat dark triangles from close to.)
  const spots: { u: number; y: number; r: number; color: number }[] = [];
  let seed = 0;
  for (let i = 0; i < n; i++) {
    const t = rnd();
    if (i === 0) seed = Math.floor(t * 1e6);
    // Thicker near the ground, thinning toward the top, leaning to one side as it climbs.
    const y = 0.04 + Math.sqrt(t) * top;
    const spread = (1 - (y / top) * 0.6) * (u1 - u0);
    const u = u0 + (u1 - u0) * 0.5 + (rnd() - 0.5) * spread;
    const r = 0.045 + rnd() * 0.04;
    const color = vary(rnd() < 0.5 ? IVY : IVY_LIGHT, rnd, 0.8);
    spots.push({ u, y, r, color });
  }
  // The leaves draw from a stream of their own, so the kit's stream is as it always was.
  const own = seeded(seed + 7);
  const out = outwardOf(f);
  const before = s.currentSurface;
  s.surface(SURFACE.leaf);
  // Lower leaves first, so the ones above overlap them like shingles.
  spots.sort((a, b) => a.y - b.y);
  for (const spot of spots) {
    // Two or three a spot: about the triangles the dabs took (the near budgets are tight).
    const leaves = 2 + (own() < 0.4 ? 1 : 0);
    for (let k = 0; k < leaves; k++) {
      const a = own() * Math.PI * 2;
      const d = Math.sqrt(own()) * spot.r * 1.5;
      const u = spot.u + Math.cos(a) * d;
      const y = Math.max(0.03, spot.y + Math.sin(a) * d);
      const size = 0.06 + own() * 0.035;
      // The way the tip points along the wall: down, swung up to forty degrees either side.
      const swing = (own() - 0.5) * 1.4;
      const du = Math.sin(swing);
      const dy = -Math.cos(swing);
      const lift = 0.014 + own() * 0.022;
      const at = (along: number, across: number, off: number): V3 =>
        facePoint(
          f,
          u + du * along * size - dy * across * size,
          y + dy * along * size + du * across * size,
          off,
        );
      const stem = at(-0.45, 0, lift + 0.012);
      const tip = at(0.6, 0, lift + 0.03);
      const left = at(-0.12, -0.46, lift);
      const right = at(-0.12, 0.46, lift);
      // Higher leaves catch more sky; each half of a leaf its own shade.
      const lit = mixHex(spot.color, IVY_LIGHT, 0.25 + 0.35 * Math.min(1, y / Math.max(top, 0.1)));
      const base = own() < 0.3 ? mixHex(lit, IVY, 0.5) : lit;
      s.tri(stem, left, tip, mixHex(base, 0x000000, 0.1), out);
      s.tri(stem, tip, right, mixHex(base, 0xffffff, 0.08), out);
    }
  }
  s.surface(before);
}

/** A lean-to shed against a wall face: posts or boards, a sloping roof, logs or tools inside. */
export function leanToPart(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  depth: number,
  high: number,
  low: number,
  board: number,
  roof: number,
  material: RoofMaterial,
  trim: number,
  rnd: () => number,
  open = true,
): void {
  const out = outwardOf(f);
  // Back and side boards; the front stays open when `open`, showing a woodstack.
  for (const u of [u0, u1]) faceBox(s, f, u - 0.02, 0, 0, u + 0.02, low, depth, vary(board, rnd, 0.4));
  faceBox(s, f, u0, 0, depth - 0.03, u1, open ? 0.06 : low - 0.02, depth, vary(board, rnd, 0.5));
  if (!open) {
    const steps = Math.max(3, Math.round((u1 - u0) / 0.09));
    for (let i = 1; i < steps; i++) {
      const u = u0 + ((u1 - u0) * i) / steps;
      faceBox(s, f, u - 0.004, 0.02, depth, u + 0.004, low - 0.04, depth + 0.006, vary(board, rnd, 1.4));
    }
  } else {
    // Split logs stacked under the roof.
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      const n = Math.max(2, Math.round((u1 - u0 - 0.08) / 0.07));
      for (let i = 0; i < n; i++) {
        const u = u0 + 0.06 + i * 0.07 + (r % 2) * 0.03;
        if (u > u1 - 0.05) continue;
        const p = facePoint(f, u, 0.035 + r * 0.06, depth * 0.5);
        if (f.dir[0] === 'z')
          cylZ(
            s,
            p[2] - depth * 0.35,
            p[2] + depth * 0.35,
            p[0],
            p[1],
            0.03,
            vary(palette.bark, rnd),
            3,
            0xd9b98a,
          );
        else
          cylX(
            s,
            p[0] - depth * 0.35,
            p[0] + depth * 0.35,
            p[1],
            p[2],
            0.03,
            vary(palette.bark, rnd),
            3,
            0xd9b98a,
          );
      }
    }
  }
  // The roof: high against the wall, low at the outer edge.
  const a = facePoint(f, u0 - 0.06, 0, -0.02);
  const b = facePoint(f, u1 + 0.06, 0, depth + 0.1);
  const along = f.dir[0] === 'z';
  roofPart(s, {
    shape: 'lean',
    material,
    x0: Math.min(a[0], b[0]),
    z0: Math.min(a[2], b[2]),
    x1: Math.max(a[0], b[0]),
    z1: Math.max(a[2], b[2]),
    y0: low,
    y1: high,
    color: roof,
    trim,
    ridgeAlongX: along,
    rnd,
    // High against the wall: the low coordinate for + faces, the high one for - faces.
    ...(out[0] + out[2] < 0 ? { highAtC1: true } : {}),
  });
}

/** A run of garden edge between two ground points, with an optional gate gap around `gate`. */
export function gardenEdge(
  s: ShapeBuilder,
  kind: GardenEdge,
  a: [number, number],
  b: [number, number],
  rnd: () => number,
  gate?: [number, number],
  paint: number = palette.white,
): void {
  if (gate) {
    // Split the run either side of the gate (0.34 wide), leaving posts at the gap.
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.sqrt(dx * dx + dz * dz);
    const t = ((gate[0] - a[0]) * dx + (gate[1] - a[1]) * dz) / (len * len);
    const g = 0.17 / len;
    const p = (k: number): [number, number] => [a[0] + dx * k, a[1] + dz * k];
    if (t - g > 0.02) gardenEdge(s, kind, a, p(t - g), rnd, undefined, paint);
    if (t + g < 0.98) gardenEdge(s, kind, p(t + g), b, rnd, undefined, paint);
    if (kind !== 'hedge') {
      for (const k of [t - g, t + g]) {
        const q = p(k);
        const h = kind === 'wall' ? 0.24 : 0.26;
        const c = kind === 'wall' ? vary(palette.stone, rnd) : kind === 'railing' ? palette.ink : paint;
        s.box(q[0] - 0.025, 0, q[1] - 0.025, q[0] + 0.025, h, q[1] + 0.025, c);
        s.box(q[0] - 0.03, h, q[1] - 0.03, q[0] + 0.03, h + 0.02, q[1] + 0.03, c);
      }
    }
    return;
  }
  switch (kind) {
    case 'picket':
      picket(s, a, b, paint);
      break;
    case 'wattle':
      wattle(s, a, b, rnd);
      break;
    case 'wall':
      dryStoneWall(s, a, b, rnd);
      break;
    case 'hedge':
      hedgeRun(s, a, b, rnd);
      break;
    case 'railing':
      railing(s, a, b);
      break;
  }
}

/** A low dry stone wall with a row of coping stones. */
export function dryStoneWall(
  s: ShapeBuilder,
  a: [number, number],
  b: [number, number],
  rnd: () => number,
): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.05) return;
  const n = Math.max(1, Math.round(len / 0.14));
  const ux = dx / len;
  const uz = dz / len;
  const t = 0.06;
  for (let i = 0; i < n; i++) {
    const k0 = (i / n) * len;
    const k1 = ((i + 1) / n) * len;
    for (let row = 0; row < 2; row++) {
      const off = row === 1 ? 0.07 : 0;
      const ka = Math.max(0, k0 - off);
      const kb = Math.min(len, k1 - off);
      if (kb - ka < 0.03) continue;
      const x0 = a[0] + ux * ka;
      const z0 = a[1] + uz * ka;
      const x1 = a[0] + ux * kb;
      const z1 = a[1] + uz * kb;
      const y0 = row * 0.09;
      const y1 = y0 + 0.085 + (rnd() - 0.5) * 0.02;
      s.box(
        Math.min(x0, x1) - Math.abs(uz) * t,
        y0,
        Math.min(z0, z1) - Math.abs(ux) * t,
        Math.max(x0, x1) + Math.abs(uz) * t,
        y1,
        Math.max(z0, z1) + Math.abs(ux) * t,
        vary(palette.stone, rnd, 1.6),
      );
    }
  }
  // Coping: stones on edge along the top.
  const m = Math.max(2, Math.round(len / 0.07));
  for (let i = 0; i < m; i++) {
    const k = ((i + 0.5) / m) * len;
    const x = a[0] + ux * k;
    const z = a[1] + uz * k;
    s.box(x - 0.025, 0.17, z - 0.025, x + 0.025, 0.215, z + 0.025, vary(0xa39c90, rnd, 1.2));
  }
}

/** A clipped hedge run. */
export function hedgeRun(s: ShapeBuilder, a: [number, number], b: [number, number], rnd: () => number): void {
  // A clipped box hedge with a soft, leafy top.
  const w = 0.075;
  const x0 = Math.min(a[0], b[0]) - (a[0] === b[0] ? w : 0);
  const x1 = Math.max(a[0], b[0]) + (a[0] === b[0] ? w : 0);
  const z0 = Math.min(a[1], b[1]) - (a[1] === b[1] ? w : 0);
  const z1 = Math.max(a[1], b[1]) + (a[1] === b[1] ? w : 0);
  const len = Math.max(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 0.14));
  if (s.low) {
    // The far level: today's look exactly.
    s.rbox(x0, 0, z0, x1, 0.17, z1, vary(0x69994f, rnd, 0.5), 0.04);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      s.blob(x, 0.17, z, 0.07, 0.035, 0.07, vary(0x84b35c, rnd, 0.7), 0, rnd, 0.2);
    }
    return;
  }
  // Near: a deep core box under a shell of dabs over a chain of flattened ellipsoids. The draws
  // are today's (the box color's two, then per lump the color's two and the blob's six wobble draws).
  const inset = 0.04;
  const core = mixHex(vary(0x69994f, rnd, 0.5), 0x2f5f50, 0.4);
  s.rbox(x0 + inset, 0, z0 + inset, x1 - inset, 0.14, z1 - inset, core, 0.03);
  const blobs: DabBlob[] = [];
  let seed = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = a[0] + (b[0] - a[0]) * t;
    const z = a[1] + (b[1] - a[1]) * t;
    const color = vary(0x84b35c, rnd, 0.7);
    const wobble: number[] = [];
    for (let k = 0; k < 6; k++) wobble.push(rnd());
    if (i === 0) seed = Math.floor(wobble[0]! * 1e6);
    const grow = 1 + (wobble[1]! - 0.5) * 0.2;
    blobs.push({
      center: [x, 0.1, z],
      radii: [0.09, 0.11 * grow, 0.09],
      normalFrom: [x, 0.1 - 0.25, z],
      color,
    });
  }
  brushDabs(s, blobs, {
    count: Math.max(10, Math.round(78 * len)),
    size: 0.078,
    tintSpread: 0.3,
    skyLighten: 0.6,
    gaps: 0,
    thin: 1,
    seed,
    lift: -1,
  });
}

/** Iron railings on a low plinth, for town fronts. */
export function railing(s: ShapeBuilder, a: [number, number], b: [number, number]): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.05) return;
  const ux = dx / len;
  const uz = dz / len;
  const w = 0.04;
  s.box(
    Math.min(a[0], b[0]) - Math.abs(uz) * w,
    0,
    Math.min(a[1], b[1]) - Math.abs(ux) * w,
    Math.max(a[0], b[0]) + Math.abs(uz) * w,
    0.05,
    Math.max(a[1], b[1]) + Math.abs(ux) * w,
    palette.stone,
  );
  const n = Math.max(2, Math.round(len / 0.07));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    beam(s, [x, 0.05, z], [x, 0.24, z], 0.006, palette.ink);
    if (i % 2 === 0) s.blob(x, 0.25, z, 0.011, 0.016, 0.011, palette.ink, 0);
  }
  beam(s, [a[0], 0.21, a[1]], [b[0], 0.21, b[1]], 0.007, palette.ink);
  beam(s, [a[0], 0.09, a[1]], [b[0], 0.09, b[1]], 0.006, palette.ink);
}

/**
 * An iron balcony along a face: a thin stone slab on scrolled brackets at height `y` (the sill of
 * the floor it serves), a railing of fine bars under a hand rail. Far off it is one dark band
 * where the railing stands (nothing at all with `far` false: a short balcony is too small to miss).
 */
export function ironBalcony(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  y: number,
  stone: number,
  out = 0.1,
  o = 0,
  far = true,
): void {
  if (u1 - u0 < 0.3) return;
  const h = 0.15;
  const p = (u: number, yy: number, off: number): V3 => facePoint(f, u, yy, o + off);
  s.levels(
    () => {
      s.surface(SURFACE.stone);
      faceBox(s, f, u0, y - 0.025, o, u1, y, o + out, stone, true);
      const nb = Math.max(2, Math.round((u1 - u0) / 0.5) + 1);
      for (let i = 0; i < nb; i++) {
        const u = u0 + 0.05 + ((u1 - u0 - 0.1) * i) / (nb - 1);
        faceBox(s, f, u - 0.018, y - 0.1, o, u + 0.018, y - 0.025, o + out * 0.7, stone, true);
      }
      s.surface(SURFACE.wroughtIron);
      const r = out - 0.012;
      const n = Math.max(2, Math.round((u1 - u0) / 0.055));
      for (let i = 0; i <= n; i++) {
        const u = u0 + 0.012 + ((u1 - u0 - 0.024) * i) / n;
        beam(s, p(u, y, r), p(u, y + h, r), 0.005, palette.ink);
      }
      for (const u of [u0 + 0.012, u1 - 0.012]) {
        beam(s, p(u, y + h, 0), p(u, y + h, r), 0.007, palette.ink);
        beam(s, p(u, y, r / 2), p(u, y + h, r / 2), 0.005, palette.ink);
      }
      beam(s, p(u0 + 0.012, y + h, r), p(u1 - 0.012, y + h, r), 0.008, palette.ink);
      beam(s, p(u0 + 0.012, y + 0.03, r), p(u1 - 0.012, y + 0.03, r), 0.005, palette.ink);
      s.surface(SURFACE.plain);
    },
    () => {
      // Far off: the railing's dark band and the slab's top, two faces (the homes' far cap is tight).
      if (!far) return;
      const band = mixHex(palette.ink, stone, 0.35);
      s.surface(SURFACE.wroughtIron);
      faceQuad(s, f, u0, y - 0.025, u1, y + h * 0.75, o + out, band);
      s.quad(
        p(u0, y + h * 0.75, 0),
        p(u0, y + h * 0.75, out),
        p(u1, y + h * 0.75, out),
        p(u1, y + h * 0.75, 0),
        band,
        [0, 1, 0],
      );
      s.surface(SURFACE.plain);
    },
  );
}

/** Post and rail fencing (paddocks and pastures): stout posts, two rails. */
export function postAndRail(
  s: ShapeBuilder,
  a: [number, number],
  b: [number, number],
  rnd: () => number,
): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dz * dz);
  const n = Math.max(1, Math.round(len / 0.45));
  const wood = vary(0x9a7a52, rnd, 0.5);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = a[0] + dx * t;
    const z = a[1] + dz * t;
    s.box(x - 0.022, 0, z - 0.022, x + 0.022, 0.27, z + 0.022, vary(palette.timber, rnd, 0.4));
  }
  for (const y of [0.12, 0.22]) beam(s, [a[0], y, a[1]], [b[0], y, b[1]], 0.014, wood);
}

/** A canted bay window on a face: three glowing panes under a little lead roof. */
export function bayWindow(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y0: number,
  w: number,
  h: number,
  depth: number,
  frame: number,
  roof: number,
  rnd: () => number,
  lights: V3[],
  o = 0,
  box = false,
): void {
  const half = w / 2;
  const front = half * 0.62;
  const out0 = outwardOf(f);
  noteOpening(s, f, u - half - 0.04, y0 - 0.06, u + half + 0.04, y0 + h + 0.2);
  // The far level is the three lights as flat glass (lit at night) under the lead roof.
  if (s.low) {
    s.nearOnly(() => bayNear(s, f, u, y0, w, h, depth, frame, roof, rnd, [], o, box));
    s.essential(() => {
      const p = (uu: number, yy: number, oo: number): V3 => facePoint(f, uu, yy, o + oo);
      const ring: [number, number][] = [
        [u - half, 0],
        [u - front, depth],
        [u + front, depth],
        [u + half, 0],
      ];
      s.glow(1).surface(SURFACE.glass);
      for (let i = 0; i < 3; i++) {
        bayLight(s, f, ring[i]!, ring[i + 1]!, y0 + 0.02, y0 + h - 0.02, o, [u, y0]);
      }
      s.glow(0).surface(SURFACE.plain);
      const ry = y0 + h;
      s.quad(
        p(u - half, ry, 0),
        p(u + half, ry, 0),
        p(u + front, ry + 0.02, depth + 0.04),
        p(u - front, ry + 0.02, depth + 0.04),
        roof,
        [out0[0], 1, out0[2]],
      );
    });
    lights.push(facePoint(f, u, y0 + h / 2, o + depth + 0.05));
    return;
  }
  bayNear(s, f, u, y0, w, h, depth, frame, roof, rnd, lights, o, box);
}

/** One light of the bay at `bay` (its middle and its foot), dressed as the room behind it is: all three alike. */
function bayLight(
  s: ShapeBuilder,
  f: Face,
  a: readonly [number, number],
  b: readonly [number, number],
  y0: number,
  y1: number,
  o: number,
  bay: readonly [number, number],
): void {
  // Left to right as one faces it: along `u` on two of the four sides, against it on the others.
  const flip = f.dir === 'z-' || f.dir === 'x+';
  const [l, r] = flip ? [b, a] : [a, b];
  const pl = facePoint(f, l[0], y0, o + l[1]);
  const pr = facePoint(f, r[0], y0, o + r[1]);
  const [dx, dz] = [pr[0] - pl[0], pr[2] - pl[2]];
  paneBetween(
    s,
    pl,
    pr,
    [pr[0], y1, pr[2]],
    [pl[0], y1, pl[2]],
    [-dz, 0, dx],
    paneLook(s, f, bay[0], bay[1], 1, 1),
  );
}

function bayNear(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y0: number,
  w: number,
  h: number,
  depth: number,
  frame: number,
  roof: number,
  rnd: () => number,
  lights: V3[],
  o: number,
  box: boolean,
): void {
  const half = w / 2;
  const front = half * 0.62;
  const p = (uu: number, yy: number, oo: number): V3 => facePoint(f, uu, yy, o + oo);
  const out = outwardOf(f);
  // Sill block and the three faces of the bay.
  const ring: [number, number][] = [
    [u - half, 0],
    [u - front, depth],
    [u + front, depth],
    [u + half, 0],
  ];
  for (let i = 0; i < 3; i++) {
    const [ua, oa] = ring[i]!;
    const [ub, ob] = ring[i + 1]!;
    // Panel below the glass, the glass, a head above.
    s.quad(p(ua, y0, oa), p(ub, y0, ob), p(ub, y0 + 0.08, ob), p(ua, y0 + 0.08, oa), vary(frame, rnd, 0.3), [
      out[0] + (ub - ua === 0 ? 0 : 0),
      0,
      out[2],
    ]);
    s.glow(1).surface(SURFACE.glass);
    bayLight(s, f, ring[i]!, ring[i + 1]!, y0 + 0.08, y0 + h - 0.04, o, [u, y0]);
    s.glow(0).surface(SURFACE.plain);
    s.quad(p(ua, y0 + h - 0.04, oa), p(ub, y0 + h - 0.04, ob), p(ub, y0 + h, ob), p(ua, y0 + h, oa), frame, [
      out[0],
      0,
      out[2],
    ]);
    beam(s, p(ua, y0, oa + 0.01), p(ua, y0 + h, oa + 0.01), 0.012, frame);
  }
  beam(s, p(u + half, y0, 0.01), p(u + half, y0 + h, 0.01), 0.012, frame);
  // The sides of the bay are closed by the faces themselves; a floor and a lead roof cap it.
  const cap = (yy: number, hex: number, up: V3): void => {
    s.tri(p(u - half, yy, 0), p(u - front, yy, depth), p(u + front, yy, depth), hex, up);
    s.tri(p(u - half, yy, 0), p(u + front, yy, depth), p(u + half, yy, 0), hex, up);
  };
  cap(y0, frame, [0, -1, 0]);
  const ry = y0 + h;
  s.quad(
    p(u - half - 0.03, ry, 0),
    p(u + half + 0.03, ry, 0),
    p(u + front + 0.02, ry + 0.02, depth + 0.04),
    p(u - front - 0.02, ry + 0.02, depth + 0.04),
    roof,
    [out[0], 1, out[2]],
  );
  s.quad(
    p(u - half - 0.03, ry + 0.09, 0),
    p(u + half + 0.03, ry + 0.09, 0),
    p(u + front + 0.02, ry + 0.02, depth + 0.04),
    p(u - front - 0.02, ry + 0.02, depth + 0.04),
    roof,
    [out[0], 1, out[2]],
  );
  if (box) {
    const by = y0 - 0.02;
    faceBox(s, f, u - front, by - 0.06, o + depth, u + front, by, o + depth + 0.07, palette.wood);
    for (let i = 0; i < 4; i++) {
      const q = p(u - front + 0.05 + ((2 * front - 0.1) * i) / 3, by + 0.02, depth + 0.035);
      s.blob(q[0], q[1], q[2], 0.04, 0.03, 0.035, vary(palette.leaf, rnd, 0.8), 0);
      s.blob(q[0], q[1] + 0.025, q[2], 0.022, 0.02, 0.022, FLOWERS[Math.floor(rnd() * FLOWERS.length)]!, 0);
    }
  }
  lights.push(p(u, y0 + h / 2, depth + 0.05));
}

/**
 * A shopfront between u0 and u1: a stall riser, big multi-pane display windows either side of a
 * glazed door, pilasters and a fascia board. Returns the fascia's center (for the sign text).
 */
export function shopfront(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  doorU: number,
  h: number,
  paint: number,
  rnd: () => number,
  lights: V3[],
  o = 0,
  door = true,
  wares: Wares = 'jars',
): { fascia: V3; fasciaW: number } {
  noteOpening(s, f, u0 - 0.04, 0, u1 + 0.04, h + 0.2);
  let r = { fascia: facePoint(f, (u0 + u1) / 2, h + 0.075, o + FASCIA + 0.002), fasciaW: u1 - u0 - 0.1 };
  s.levels(
    () => {
      r = shopfrontNear(s, f, u0, u1, doorU, h, paint, rnd, lights, o, door, wares);
    },
    () => {
      // The far level: fascia, stall riser, the two display windows (lit) and the door, flat.
      const riser = 0.16;
      const dw = 0.15;
      s.surface(SURFACE.timber);
      faceQuad(s, f, u0 - 0.04, h, u1 + 0.04, h + 0.18, o + FASCIA, paint);
      faceQuad(s, f, u0, 0, u1, h, o + 0.02, paint);
      s.glow(GLOW_SHOP).surface(SURFACE.glass);
      for (const [a, b] of (door
        ? [
            [u0 + 0.03, doorU - dw - 0.03],
            [doorU + dw + 0.03, u1 - 0.03],
          ]
        : [[u0 + 0.03, u1 - 0.03]]) as [number, number][]) {
        if (b - a < 0.08) continue;
        paneQuad(s, f, a, riser + 0.02, b, h - 0.04, o + 0.035, shopGlass(b - a, h - 0.06 - riser));
        lights.push(facePoint(f, (a + b) / 2, (riser + h) / 2, o + 0.08));
      }
      s.glow(0).surface(SURFACE.timber);
      if (door) faceQuad(s, f, doorU - dw + 0.03, 0.02, doorU + dw - 0.03, h - 0.02, o + 0.035, paint);
      s.surface(SURFACE.plain);
    },
  );
  return r;
}

/** A shop's glass: nothing hung in it, so that one sees the shop. */
const shopGlass = (w: number, h: number): PaneLook => ({ w, h, dress: DRESS.work, seed: 0 });

/** How deep a shop's display is, out from the wall, and how far its fascia stands out over it. */
const DISPLAY = 0.07;
const FASCIA = 0.088;

function shopfrontNear(
  s: ShapeBuilder,
  f: Face,
  u0: number,
  u1: number,
  doorU: number,
  h: number,
  paint: number,
  rnd: () => number,
  lights: V3[],
  o: number,
  hasDoor = true,
  wares: Wares = 'jars',
): { fascia: V3; fasciaW: number } {
  const riser = 0.16;
  const door = 0.15;
  const front = o + DISPLAY;
  const seed = spotHash(u0 + f.plane, u1, paint / 0xffffff);
  const deep = mixHex(paint, 0x241c30, 0.24);
  // Pilasters at the ends and either side of the door, each on a plinth block with a small capital: the
  // whole front is painted joinery.
  s.surface(SURFACE.timber);
  for (const u of hasDoor ? [u0, u1, doorU - door, doorU + door] : [u0, u1]) {
    faceBox(s, f, u - 0.03, 0, o, u + 0.03, h, front + 0.004, paint, true);
    faceBox(s, f, u - 0.036, 0, o, u + 0.036, 0.06, front + 0.01, paint, true);
    faceBox(s, f, u - 0.036, h - 0.03, o, u + 0.036, h, front + 0.01, paint, true);
    faceQuad(s, f, u - 0.014, 0.085, u + 0.014, h - 0.05, front + 0.0052, deep);
  }
  for (const [a, b] of (hasDoor
    ? [
        [u0 + 0.03, doorU - door - 0.03],
        [doorU + door + 0.03, u1 - 0.03],
      ]
    : [[u0 + 0.03, u1 - 0.03]]) as [number, number][]) {
    if (b - a < 0.08) continue;
    // The stall riser with a sunk panel, and the sill the case stands on.
    const board = vary(paint, rnd, 0.6);
    faceBox(s, f, a, 0, o, b, riser, front - 0.012, board, true);
    faceQuad(s, f, a + 0.025, 0.045, b - 0.025, riser - 0.03, front - 0.0105, mixHex(board, 0x241c30, 0.2));
    faceBox(
      s,
      f,
      a - 0.004,
      riser,
      o,
      b + 0.004,
      riser + 0.02,
      front + 0.012,
      mixHex(paint, 0xffffff, 0.12),
      true,
    );
    // The lit shop behind the goods; the goods; and the bars that hold the glass before them.
    const [y0, y1] = [riser + 0.02, h - 0.04];
    s.glow(GLOW_SHOP).surface(SURFACE.glass);
    paneQuad(s, f, a, y0, b, y1, o + 0.004, shopGlass(b - a, y1 - y0));
    s.glow(0).surface(SURFACE.timber);
    displayOf(s, f, a, b, y0, y1, o, DISPLAY - 0.006, wares, seed + a);
    s.surface(SURFACE.timber);
    faceBox(s, f, a, h - 0.04, o, b, h, front, paint, true);
    const cols = Math.max(2, Math.round((b - a) / 0.15));
    for (let i = 1; i < cols; i++) {
      const u = a + ((b - a) * i) / cols;
      faceBox(s, f, u - 0.006, y0, front - 0.012, u + 0.006, y1, front, palette.white, true);
    }
    const rail = y1 - 0.085;
    faceBox(s, f, a, rail, front - 0.012, b, rail + 0.011, front - 0.001, palette.white, true);
    lights.push(facePoint(f, (a + b) / 2, (riser + h) / 2, o + 0.08));
  }
  // The door: half glazed.
  if (hasDoor) shopDoor(s, f, doorU, door, h, paint, rnd, o);
  // Fascia and cornice: a board tipped a little toward the street under a molding.
  s.surface(SURFACE.timber);
  faceBox(s, f, u0 - 0.04, h, o, u1 + 0.04, h + 0.15, o + FASCIA, paint);
  faceBox(s, f, u0 - 0.06, h + 0.15, o, u1 + 0.06, h + 0.18, o + FASCIA + 0.03, vary(paint, rnd, 0.8));
  faceBox(s, f, u0 - 0.05, h + 0.138, o, u1 + 0.05, h + 0.15, o + FASCIA + 0.014, deep, true);
  s.surface(SURFACE.plain);
  return { fascia: facePoint(f, (u0 + u1) / 2, h + 0.075, o + FASCIA + 0.002), fasciaW: u1 - u0 - 0.1 };
}

/** A shop's door, set back between its pilasters: a panel to kick, glass in six lights, a brass bar to push. */
function shopDoor(
  s: ShapeBuilder,
  f: Face,
  doorU: number,
  door: number,
  h: number,
  paint: number,
  rnd: () => number,
  o: number,
): void {
  const leaf = vary(paint, rnd, 1.2);
  const [a, b] = [doorU - door + 0.03, doorU + door - 0.03];
  const [y0, y1] = [0.034, h - 0.04];
  const front = o + 0.03;
  const dark = mixHex(leaf, 0x241c30, 0.34);
  const pale = mixHex(leaf, 0xffffff, 0.24);
  s.surface(SURFACE.timber);
  // The leaf, as the frame round its glass and its panel.
  faceBox(s, f, a, 0, o, b, y0, front + 0.012, mixHex(palette.stone, 0x241c30, 0.1), true);
  const [ga, gb, g0, g1] = [a + 0.034, b - 0.034, h * 0.46, y1 - 0.034];
  faceBox(s, f, a, y0, o, b, g0, front, leaf, true);
  faceBox(s, f, a, g1, o, b, y1, front, leaf, true);
  faceBox(s, f, a, g0, o, ga, g1, front, leaf, true);
  faceBox(s, f, gb, g0, o, b, g1, front, leaf, true);
  const p = (u: number, y: number): V3 => facePoint(f, u, y, front + 0.0012);
  const out = outwardOf(f);
  const [pa, pb, p0, p1, m] = [a + 0.03, b - 0.03, y0 + 0.032, g0 - 0.03, 0.013];
  s.quad(p(pa, p1), p(pb, p1), p(pb - m, p1 - m), p(pa + m, p1 - m), dark, out);
  s.quad(p(pa, p0), p(pa, p1), p(pa + m, p1 - m), p(pa + m, p0 + m), dark, out);
  s.quad(p(pa, p0), p(pa + m, p0 + m), p(pb - m, p0 + m), p(pb, p0), pale, out);
  s.quad(p(pb, p0), p(pb - m, p0 + m), p(pb - m, p1 - m), p(pb, p1), pale, out);
  s.glow(GLOW_SHOP).surface(SURFACE.glass);
  paneQuad(s, f, ga, g0, gb, g1, o + 0.012, shopGlass(gb - ga, g1 - g0));
  s.glow(0).surface(SURFACE.timber);
  const bar = mixHex(leaf, 0xffffff, 0.14);
  const mid = (ga + gb) / 2;
  const light = (u0: number, v0: number, u1: number, v1: number, at: number): void => {
    if (s.close) faceBox(s, f, u0, v0, o + 0.012, u1, v1, at, bar, true);
    else faceQuad(s, f, u0, v0, u1, v1, at, bar);
  };
  light(mid - 0.005, g0, mid + 0.005, g1, front - 0.004);
  for (const k of [1 / 3, 2 / 3]) {
    const y = g0 + (g1 - g0) * k;
    light(ga, y - 0.005, gb, y + 0.005, front - 0.005);
  }
  // A bar of brass across it, and at the doorstep the card on its string.
  s.surface(SURFACE.plain);
  faceBox(s, f, b - 0.026, h * 0.4, front, b - 0.014, h * 0.62, front + 0.016, 0xd3a544, true);
  if (s.close) openCard(s, f, mid, g1 - 0.075, front + 0.001);
  s.surface(SURFACE.stone);
  faceBox(s, f, doorU - door - 0.02, 0, o, doorU + door + 0.02, 0.03, o + 0.15, palette.stone);
  s.surface(SURFACE.plain);
}

/** A washing line between two posts with a few things pegged out. */
export function washingLine(
  s: ShapeBuilder,
  a: [number, number],
  b: [number, number],
  rnd: () => number,
): void {
  for (const p of [a, b]) beam(s, [p[0], 0, p[1]], [p[0], 0.46, p[1]], 0.012, palette.timber);
  beam(s, [a[0], 0.44, a[1]], [b[0], 0.42, b[1]], 0.003, 0xe8e2d4);
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const n = 3 + Math.floor(rnd() * 2);
  const colors = [palette.white, 0x7fa7c4, palette.plasterRose, palette.mustard, 0x8fa37a];
  // The washing is out on its days, in fine weather and by day (the client's render/homes.ts).
  const glow = s.glowNow;
  s.glow(washingGlow(Math.floor(spotHash(a[0], a[1], b[0] + b[1]) * 10), 0.43));
  for (let i = 0; i < n; i++) {
    const t0 = 0.12 + (i / n) * 0.78;
    const t1 = t0 + 0.12;
    const p0: V3 = [a[0] + dx * t0, 0.43, a[1] + dz * t0];
    const p1: V3 = [a[0] + dx * t1, 0.43, a[1] + dz * t1];
    const hang = 0.1 + rnd() * 0.08;
    const c = colors[Math.floor(rnd() * colors.length)]!;
    panel(s, p0, p1, [p1[0], p1[1] - hang, p1[2]], [p0[0], p0[1] - hang, p0[2]], c, vary(c, rnd, 1.4));
  }
  s.glow(glow);
}

/** Vegetable rows in a bed: soil ridges with cabbages, leeks and carrot tops. */
export function vegRows(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  rnd: () => number,
  alongX = true,
): void {
  s.rbox(x0, 0, z0, x1, 0.03, z1, vary(palette.soil, rnd, 0.4), 0.02);
  const rows = Math.max(2, Math.round((alongX ? z1 - z0 : x1 - x0) / 0.16));
  for (let r = 0; r < rows; r++) {
    const c = (alongX ? z0 : x0) + ((alongX ? z1 - z0 : x1 - x0) * (r + 0.5)) / rows;
    const len = alongX ? x1 - x0 : z1 - z0;
    const n = Math.max(2, Math.round(len / 0.13));
    const kind = r % 3;
    for (let i = 0; i < n; i++) {
      const a = (alongX ? x0 : z0) + (len * (i + 0.5)) / n;
      const x = alongX ? a : c;
      const z = alongX ? c : a;
      if (kind === 0) s.blob(x, 0.06, z, 0.045, 0.035, 0.045, vary(0x7fae4e, rnd, 0.8), 0);
      else if (kind === 1) s.cylinder(x, z, 0.012, 0.02, 0.03, 0.12, vary(0x8fbf6a, rnd, 0.6), 4);
      else s.blob(x, 0.05, z, 0.03, 0.03, 0.03, vary(0x6f9a4a, rnd, 1.2), 0);
    }
  }
}

/** A border of flowers along a line (a cottage garden's front, a vegetable plot's edge), in drifts. */
export function flowerBorder(
  s: ShapeBuilder,
  a: [number, number],
  b: [number, number],
  rnd: () => number,
): void {
  flowerBank(s, a, b, 0.12, Math.floor(rnd() * 1e5), {
    tall: 0.11,
    leaves: 13,
    petals: 14,
    blooms: 1,
    far: false,
  });
}

/** A hen: a plump body, a tail tuft and a red comb. */
export function hen(s: ShapeBuilder, x: number, z: number, heading: number, rnd: () => number): void {
  const c = [palette.white, 0xb8693a, 0x755d4a][Math.floor(rnd() * 3)]!;
  const dx = Math.cos(heading);
  const dz = Math.sin(heading);
  s.blob(x, 0.055, z, 0.045, 0.04, 0.045, c, 0);
  s.blob(x + dx * 0.04, 0.095, z + dz * 0.04, 0.022, 0.025, 0.022, c, 0);
  s.blob(x - dx * 0.045, 0.085, z - dz * 0.045, 0.018, 0.03, 0.02, vary(c, rnd, 1.5), 0);
  s.blob(x + dx * 0.045, 0.122, z + dz * 0.045, 0.008, 0.01, 0.008, palette.accentRed, 0);
  s.blob(x + dx * 0.064, 0.098, z + dz * 0.064, 0.008, 0.005, 0.008, palette.mustard, 0);
}

/** A hand pump on a stone block. */
export function pump(s: ShapeBuilder, x: number, z: number, hex: number): void {
  s.rbox(x - 0.06, 0, z - 0.06, x + 0.06, 0.05, z + 0.06, palette.stone, 0.01);
  s.cylinder(x, z, 0.03, 0.028, 0.05, 0.3, hex, 6);
  beam(s, [x, 0.27, z], [x, 0.24, z + 0.08], 0.01, hex);
  beam(s, [x, 0.3, z], [x - 0.12, 0.36, z], 0.008, hex);
  s.cylinder(
    x,
    z + 0.11,
    0.06,
    0.07,
    0,
    0.06,
    vary(palette.wood, () => 0.3, 1),
    8,
  );
}

/** A stone or wooden water trough along x or z. */
export function trough(s: ShapeBuilder, x: number, z: number, alongX: boolean, stone = true): void {
  const hx = alongX ? 0.22 : 0.08;
  const hz = alongX ? 0.08 : 0.22;
  const c = stone ? palette.stone : palette.wood;
  s.rbox(x - hx, 0, z - hz, x + hx, 0.11, z + hz, c, 0.012);
  s.box(x - hx + 0.025, 0.105, z - hz + 0.025, x + hx - 0.025, 0.112, z + hz - 0.025, palette.waterDeep);
}

/** A garden bench of the district's color tucked against something. */
export function gate(s: ShapeBuilder, a: [number, number], b: [number, number], hex: number): void {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    beam(s, [a[0] + dx * t, 0.03, a[1] + dz * t], [a[0] + dx * t, 0.22, a[1] + dz * t], 0.01, hex);
  }
  beam(s, [a[0], 0.08, a[1]], [b[0], 0.08, b[1]], 0.008, hex);
  beam(s, [a[0], 0.18, a[1]], [b[0], 0.18, b[1]], 0.008, hex);
  beam(s, [a[0], 0.08, a[1]], [b[0], 0.18, b[1]], 0.006, hex);
}
