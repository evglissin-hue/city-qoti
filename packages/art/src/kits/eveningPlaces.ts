// Where a Town spends its evenings (docs/spec/18-eras.md): the theater's lit front and fly tower,
// the inn with its sign and carriage arch, and the Lighthouse.
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { beam, cylX } from '../shapes';
import { SURFACE } from '../surface';
import { shell, signBoard, type Built } from './buildings';
import { bayWindow, ironBalcony } from './details';
import { eraSet, eraWall } from './era';
import {
  chimneyPart,
  doorPart,
  dormerPart,
  faceBox,
  facePoint,
  kitBuilder,
  wallsOf,
  WALL_JITTER,
  windowPart,
  type Face,
  type WallSpec,
  type WindowStyle,
} from './parts';
import { cupola, flagpole } from './landmark';
import { gallery } from './massing';
import { barrel, bench, flowerPot, groundPatch, wallLantern } from './props';
import { roofPart } from './roofs';
import { customOf, streams } from './style';
import type { KitAnchors, KitBuildOptions } from './types';
import { villageKit } from './village';

const IRON = 0x34373c;
const STONE = palette2.stones[1]!;
const LEAD = 0x6b6f73;
const GOLD = 0xd9b04a;

function start(opts?: KitBuildOptions): Built {
  return { s: kitBuilder(opts), anchors: { smoke: [], lights: [] } };
}

/** A box whose faces always draw: for small lit things the far level would drop as minor. */
function block(
  s: ShapeBuilder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  hex: number,
): void {
  s.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], hex, [0, 1, 0]);
  s.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], hex, [0, 0, 1]);
  s.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], hex, [0, 0, -1]);
  s.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], hex, [1, 0, 0]);
  s.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], hex, [-1, 0, 0]);
}

/** Tall sashes drawn as asked in either era. */
function sash(frame: number, arch = false): WindowStyle {
  return {
    frame,
    shutter: null,
    box: false,
    flowers: [],
    arch,
    sash: true,
    panes: [2, arch ? 2 : 4],
    sill: STONE,
    ...(arch ? {} : { lintel: STONE }),
  };
}

/** Sheer brick: the Old Age's quoins up a wall this tall would cost more than the rest of the house. */
const sheer = (s: ShapeBuilder, w: WallSpec): void => wallsOf(s, { ...w, plain: true });

// --- Theater ------------------------------------------------------------------------------------

/** A framed poster: a painted sheet with a title band and a figure in a spotlight. */
function poster(s: ShapeBuilder, f: Face, u: number, y: number, sheet: number, ink: number): void {
  s.surface(SURFACE.paintedWood);
  faceBox(s, f, u - 0.15, y - 0.25, 0.012, u + 0.15, y + 0.25, 0.04, GOLD, true);
  s.surface(SURFACE.cloth);
  faceBox(s, f, u - 0.125, y - 0.225, 0.04, u + 0.125, y + 0.225, 0.048, sheet, true);
  s.nearOnly(() => {
    faceBox(s, f, u - 0.1, y + 0.13, 0.048, u + 0.1, y + 0.18, 0.052, ink, true);
    faceBox(s, f, u - 0.04, y - 0.14, 0.048, u + 0.04, y + 0.02, 0.052, ink, true);
    const h = facePoint(f, u, y + 0.055, 0.05);
    s.blob(h[0], h[1], h[2], 0.032, 0.032, 0.008, ink, 0);
    faceBox(s, f, u - 0.09, y - 0.19, 0.048, u + 0.09, y - 0.165, 0.052, ink, true);
  });
  s.surface(SURFACE.plain);
}

/** A stone pilaster up a face, with a foot and a cap. */
function pilaster(s: ShapeBuilder, f: Face, u: number, y0: number, y1: number, hex: number): void {
  s.surface(SURFACE.stone);
  faceBox(s, f, u - 0.055, y0, 0, u + 0.055, y1, 0.035, hex, true);
  s.nearOnly(() => {
    faceBox(s, f, u - 0.07, y0, 0, u + 0.07, y0 + 0.12, 0.05, hex, true);
    faceBox(s, f, u - 0.075, y1 - 0.07, 0, u + 0.075, y1, 0.055, hex, true);
  });
  s.surface(SURFACE.plain);
}

/**
 * The iron and glass canopy over the doors: a sloping glazed roof on a lit fascia, carried by two
 * slim columns at its outer corners, with small lamps along the edge.
 */
function canopy(s: ShapeBuilder, u0: number, u1: number, z0: number, out: number, anchors: KitAnchors): void {
  const z1 = z0 + out;
  const yi = 0.98;
  const yo = 0.9;
  const glass = 0x9fc0bd;
  s.essential(() => {
    s.surface(SURFACE.glass);
    s.quad([u0, yi, z0], [u1, yi, z0], [u1, yo, z1], [u0, yo, z1], glass, [0, 1, 0.2]);
    s.quad(
      [u0, yi - 0.012, z0],
      [u1, yi - 0.012, z0],
      [u1, yo - 0.012, z1],
      [u0, yo - 0.012, z1],
      IRON,
      [0, -1, 0],
    );
    s.surface(SURFACE.wroughtIron);
    block(s, u0 - 0.015, yo - 0.075, z1 - 0.012, u1 + 0.015, yo + 0.012, z1 + 0.012, IRON);
    for (const u of [u0, u1]) block(s, u - 0.012, yo - 0.05, z0, u + 0.012, yo + 0.03, z1, IRON);
    s.surface(SURFACE.plain);
  });
  s.nearOnly(() => {
    s.surface(SURFACE.wroughtIron);
    const n = 6;
    for (let i = 1; i < n; i++) {
      const u = u0 + ((u1 - u0) * i) / n;
      beam(s, [u, yi + 0.008, z0], [u, yo + 0.008, z1], 0.006, IRON);
    }
    for (const u of [u0 + 0.04, u1 - 0.04]) {
      beam(s, [u, 0, z1 - 0.04], [u, yo - 0.05, z1 - 0.04], 0.016, IRON);
      s.cylinder(u, z1 - 0.04, 0.035, 0.026, 0, 0.09, IRON, 6);
      beam(s, [u, yo - 0.24, z1 - 0.04], [u, yo - 0.07, z1 - 0.17], 0.008, IRON);
      beam(s, [u, yo + 0.2, z0], [u, yo + 0.02, z1 - 0.06], 0.005, IRON);
    }
    // Scrolled cresting along the edge.
    for (let i = 0; i <= 10; i++) {
      const u = u0 + ((u1 - u0) * i) / 10;
      s.blob(u, yo + 0.035, z1, 0.012, 0.022, 0.012, GOLD, 0);
    }
    s.surface(SURFACE.plain);
  });
  const n = 9;
  s.levels(
    () => {
      s.glow(2);
      for (let i = 0; i < n; i++) {
        const u = u0 + 0.04 + ((u1 - u0 - 0.08) * i) / (n - 1);
        s.blob(u, yo - 0.1, z1 + 0.006, 0.034, 0.038, 0.034, palette.lantern, 0);
      }
      s.glow(0);
    },
    () => {
      // Far off the bulbs are cards, one each: a single lit strip would burn as one long flame.
      s.glow(2);
      for (let i = 0; i < n; i++) {
        const u = u0 + 0.04 + ((u1 - u0 - 0.08) * i) / (n - 1);
        const y = yo - 0.1;
        const z = z1 + 0.016;
        s.quad(
          [u - 0.03, y, z],
          [u + 0.03, y, z],
          [u + 0.03, y + 0.04, z],
          [u - 0.03, y + 0.04, z],
          palette.lantern,
          [0, 0, 1],
        );
      }
      s.glow(0);
    },
  );
  for (let i = 0; i < n; i += 2)
    anchors.lights!.push([u0 + 0.04 + ((u1 - u0 - 0.08) * i) / (n - 1), yo - 0.095, z1 + 0.03]);
}

/** The theater. */
function theater(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [4, 3];
  const [ex] = opts?.entrance ?? [2, d - 1];
  const { rnd, look } = streams(opts, 191);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const du = ex + 0.5;
  // The house proper is centered on the doors; the box office fills the rest of the lot's width.
  const x0 = du - 1.34;
  const x1 = Math.min(w - 0.16, du + 1.34);
  const z1 = d - 0.55;
  const fz0 = z1 - 0.55;
  const base = 0.1;
  const top = 2.0;
  const stucco = c.wall ?? vary([0xf0e6d2, 0xefdcae, 0xe8cbbd, 0xe6d1c0][Math.floor(look() * 4)]!, rnd, 0.3);
  const brick = vary(palette2.bricks[Math.floor(look() * 4)]!, rnd, 0.4);
  const slate = c.roof ?? vary(palette2.slates[Math.floor(look() * 3)]!, rnd, 0.4);
  const doorHex = c.accent ?? [0x7a2e2a, 0x3f7a62, 0x33466a][Math.floor(look() * 3)]!;
  const front: Face = { dir: 'z+', plane: z1 };

  // The fly tower at the back: plain brick, taller than everything, under a shallow slate hip.
  const tx0 = du - 0.95;
  const tx1 = du + 0.95;
  const tz0 = 0.18;
  const tz1 = 0.98;
  shell(s, {
    x0: tx0,
    z0: tz0,
    x1: tx1,
    z1: tz1,
    base,
    wallH: 2.55,
    wall: 'brick',
    wallColor: brick,
    trim: palette.timber,
    lowerWalls: sheer,
    noDownpipe: true,
    roof: { shape: 'hip', material: 'slate', color: slate, rise: 0.28, overhang: 0.07, ridgeAlongX: true },
    rnd,
  });
  s.essential(() => {
    s.surface(SURFACE.stone);
    s.box(tx0 - 0.03, 2.5, tz0 - 0.03, tx1 + 0.03, 2.55, tz1 + 0.03, STONE);
    s.surface(SURFACE.plain);
  });
  // The house flag over the fly tower: up when there is a show, and there is always a show.
  s.nearOnly(() =>
    flagpole(s, du, (tz0 + tz1) / 2, base + 2.55 + 0.2, base + 2.55 + 0.86, doorHex, GOLD, 0.44),
  );
  s.detail(() => {
    s.surface(SURFACE.woodGrain);
    for (const u of [du - 0.45, du + 0.45]) {
      faceBox(s, { dir: 'z-', plane: tz0 }, u - 0.14, 2.14, 0, u + 0.14, 2.42, 0.025, 0x4a3a30, true);
    }
    for (const f of [
      { dir: 'x+', plane: tx1 },
      { dir: 'x-', plane: tx0 },
    ] as Face[])
      faceBox(s, f, (tz0 + tz1) / 2 - 0.13, 2.14, 0, (tz0 + tz1) / 2 + 0.13, 2.42, 0.025, 0x4a3a30, true);
    s.surface(SURFACE.plain);
  });

  // The auditorium between them, under its slate roof.
  const hall = shell(s, {
    x0,
    z0: 0.94,
    x1,
    z1: fz0 + 0.04,
    base,
    wallH: 1.55,
    wall: 'brick',
    wallColor: brick,
    trim: palette.timber,
    lowerWalls: sheer,
    noDownpipe: true,
    roof: { shape: 'hip', material: 'slate', color: slate, rise: 0.56, overhang: 0.07, ridgeAlongX: true },
    rnd,
  });
  s.detail(() => {
    for (const f of [
      { dir: 'x+', plane: x1 },
      { dir: 'x-', plane: x0 },
    ] as Face[])
      windowPart(s, f, 1.4, 1.05, 0.18, 0.6, sash(palette.white, true), rnd, anchors.lights, 0.012);
  });

  // The front: stucco, two tall storeys, a flat lead roof behind the parapet.
  wallsOf(s, {
    material: 'stucco',
    x0,
    z0: fz0,
    x1,
    z1,
    y0: base,
    y1: top,
    color: stucco,
    trim: STONE,
    rnd,
  });
  s.essential(() => {
    s.surface(SURFACE.stone);
    s.box(x0 - 0.04, 0, fz0, x1 + 0.04, base, z1 + 0.04, palette.foundation, 'b');
    s.surface(SURFACE.zinc);
    s.box(x0, top - 0.01, fz0, x1, top + 0.02, z1, LEAD, 'b');
    // Cornice, then the parapet's three sides.
    s.surface(SURFACE.stone);
    s.box(x0 - 0.06, top - 0.04, fz0 - 0.02, x1 + 0.06, top + 0.045, z1 + 0.065, STONE);
    s.surface(SURFACE.stucco);
    block(s, x0, top + 0.045, z1 - 0.07, x1, top + 0.18, z1 + 0.005, stucco);
    block(s, x0, top + 0.045, fz0, x0 + 0.075, top + 0.18, z1 - 0.07, stucco);
    block(s, x1 - 0.075, top + 0.045, fz0, x1, top + 0.18, z1 - 0.07, stucco);
    s.surface(SURFACE.stone);
    block(s, x0 - 0.02, top + 0.18, z1 - 0.085, x1 + 0.02, top + 0.21, z1 + 0.025, STONE);
    // String course between the storeys.
    s.box(x0 - 0.035, 1.02, fz0, x1 + 0.035, 1.07, z1 + 0.035, STONE);
    // The pediment over the middle: a stone triangle with a paler field.
    const pa: V3 = [du - 0.82, top + 0.19, z1 + 0.035];
    const pb: V3 = [du + 0.82, top + 0.19, z1 + 0.035];
    const pc: V3 = [du, top + 0.56, z1 + 0.035];
    const back = (p: V3): V3 => [p[0], p[1], z1 - 0.09];
    s.tri(pa, pb, pc, STONE, [0, 0, 1]);
    s.tri(back(pa), back(pb), back(pc), STONE, [0, 0, -1]);
    s.quad(pa, pc, back(pc), back(pa), mixHex(STONE, 0x000000, 0.12), [-0.4, 1, 0]);
    s.quad(pc, pb, back(pb), back(pc), mixHex(STONE, 0x000000, 0.12), [0.4, 1, 0]);
    s.surface(SURFACE.stucco);
    s.tri(
      [du - 0.62, top + 0.225, z1 + 0.042],
      [du + 0.62, top + 0.225, z1 + 0.042],
      [du, top + 0.48, z1 + 0.042],
      mixHex(stucco, doorHex, 0.35),
      [0, 0, 1],
    );
    s.surface(SURFACE.plain);
  });
  s.detail(() => {
    s.surface(SURFACE.stone);
    // A lyre of sorts in the pediment, and urns on the parapet's corners.
    s.blob(du, top + 0.31, z1 + 0.05, 0.07, 0.07, 0.015, GOLD, 0);
    for (const u of [x0 + 0.06, x1 - 0.06, du]) {
      const y = u === du ? top + 0.55 : top + 0.21;
      const z = z1 - 0.03;
      s.cylinder(u, z, 0.025, 0.055, y, y + 0.09, STONE, 8);
      s.blob(u, y + 0.11, z, 0.04, 0.035, 0.04, STONE, 0);
    }
    s.surface(SURFACE.plain);
  });

  // Pilasters framing the middle and the corners.
  for (const u of [x0 + 0.06, du - 0.72, du + 0.72, x1 - 0.06])
    pilaster(s, front, u, base, top - 0.04, STONE);
  // Three round-headed doors, the middle one on the entrance tile, their upper panes lit.
  for (const u of [du - 0.44, du, du + 0.44]) {
    doorPart(s, front, u, 0.3, 0.7, doorHex, STONE, 'arched', 0.012);
    s.nearOnly(() => {
      s.glow(1).surface(SURFACE.glass);
      for (const side of [-1, 1])
        faceBox(
          s,
          front,
          u + side * 0.065 - 0.04,
          0.32,
          0.045,
          u + side * 0.065 + 0.04,
          0.54,
          0.05,
          palette.window,
          true,
        );
      s.glow(0).surface(SURFACE.plain);
    });
  }
  canopy(s, du - 0.75, du + 0.75, z1, 0.42, anchors);
  // Tall windows onto an iron balcony, and narrower ones over the posters.
  ironBalcony(s, front, du - 0.66, du + 0.66, 1.09, STONE, 0.12);
  for (const u of [du - 0.44, du, du + 0.44])
    windowPart(s, front, u, 1.37, 0.22, 0.44, sash(palette.white, true), rnd, anchors.lights, 0.012);
  for (const u of [du - 1.08, du + 1.08])
    windowPart(s, front, u, 1.47, 0.18, 0.38, sash(palette.white), rnd, anchors.lights, 0.012);
  const sheets = [0xb8402c, 0x2f6f7c, 0xd1a24a, 0x7a5468];
  const first = Math.floor(look() * 4);
  poster(s, front, du - 1.08, 0.56, sheets[first]!, palette.paper);
  poster(s, front, du + 1.08, 0.56, sheets[(first + 1) % 4]!, palette.paper);
  signBoard(s, front, du, 1.83, 1.1, 0.012, anchors);

  // Windows down the open sides.
  s.detail(() => {
    for (const f of [
      { dir: 'x+', plane: x1 },
      { dir: 'x-', plane: x0 },
    ] as Face[])
      windowPart(s, f, z1 - 0.28, 1.47, 0.18, 0.38, sash(palette.white), rnd, anchors.lights, 0.012);
    windowPart(
      s,
      { dir: 'x+', plane: x1 },
      z1 - 0.28,
      0.56,
      0.18,
      0.38,
      sash(palette.white),
      rnd,
      anchors.lights,
      0.012,
    );
  });

  // The box office: a low stucco wing with its own door to the ticket window.
  const wx0 = 0.14;
  const wz0 = 1.3;
  const wz1 = z1 - 0.06;
  if (x0 - wx0 > 0.4) {
    const wf: Face = { dir: 'z+', plane: wz1 };
    wallsOf(s, {
      material: 'stucco',
      x0: wx0,
      z0: wz0,
      x1: x0,
      z1: wz1,
      y0: 0,
      y1: 1.02,
      color: stucco,
      trim: STONE,
      rnd,
    });
    s.essential(() => {
      s.surface(SURFACE.zinc);
      s.box(wx0, 1.01, wz0, x0, 1.04, wz1, LEAD, 'b');
      s.surface(SURFACE.stone);
      s.box(wx0 - 0.035, 1.02, wz0 - 0.035, x0, 1.1, wz1 + 0.035, STONE, 'b');
      s.surface(SURFACE.plain);
    });
    const mid = (wx0 + x0) / 2;
    windowPart(s, wf, mid - 0.2, 0.52, 0.2, 0.36, sash(palette.white, true), rnd, anchors.lights, 0.012);
    poster(s, wf, mid + 0.22, 0.52, sheets[(first + 2) % 4]!, palette.paper);
  }
  anchors.smoke!.push(chimneyPart(s, x0 + 0.28, 1.4, hall.top, hall.ridge + 0.06, palette.brick));
  s.detail(() => {
    // The stage door, round the back of the box office.
    const rear: Face = { dir: 'z-', plane: wz0 };
    if (x0 - wx0 > 0.4) doorPart(s, rear, x0 - 0.3, 0.24, 0.56, doorHex, STONE, 'plank', 0.012);
  });
  s.detail(() => {
    // Behind the box office: the stage door's clutter.
    barrel(s, 0.35, 0, 1.12, rnd, 0.9);
    barrel(s, 0.52, 0, 1.05, rnd, 0.75);
    s.surface(SURFACE.woodGrain);
    s.box(0.2, 0, 0.55, 0.55, 0.22, 0.85, vary(palette.wood, rnd, 0.5));
    s.box(0.26, 0.22, 0.6, 0.48, 0.38, 0.8, vary(palette.wood, rnd, 0.5));
    s.surface(SURFACE.plain);
    for (const u of [wx0 + 0.15, x0 - 0.12]) flowerPot(s, u, 0, wz1 + 0.14, rnd);
    anchors.lights!.push(wallLantern(s, facePoint(front, du - 1.3, 0.95, 0.012), [0, 0, 1]));
  });
  return { s, anchors };
}

// --- Inn ----------------------------------------------------------------------------------------

/**
 * The ground floor with a passage clean through it: two blocks and a lintel, a round arch front
 * and back with its vault, stone voussoirs and a cobbled floor.
 */
function archedGround(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  a0: number,
  a1: number,
  top: number,
  wall: { surface: number; color: number },
): void {
  const r = (a1 - a0) / 2;
  const mid = (a0 + a1) / 2;
  const spring = 0.6;
  const crown = spring + r;
  s.essential(() => {
    s.surface(wall.surface).jitter(WALL_JITTER);
    s.box(x0, 0, z0, a0, top, z1, wall.color, 'b');
    s.box(a1, 0, z0, x1, top, z1, wall.color, 'b');
    s.box(a0, crown, z0, a1, top, z1, wall.color, 'b');
    const seg = s.low ? 4 : 8;
    const pt = (i: number, z: number, grow = 0): V3 => {
      const a = Math.PI - (i / seg) * Math.PI;
      return [mid + Math.cos(a) * (r + grow), spring + Math.sin(a) * (r + grow), z];
    };
    for (let i = 0; i < seg; i++) {
      for (const [z, n] of [
        [z1, 1],
        [z0, -1],
      ] as const) {
        const cx = i < seg / 2 ? a0 : a1;
        s.surface(wall.surface);
        s.tri([cx, crown, z], pt(i, z), pt(i + 1, z), wall.color, [0, 0, n]);
        s.surface(SURFACE.stone);
        const o = z + n * 0.022;
        s.quad(pt(i, o), pt(i + 1, o), pt(i + 1, o, 0.07), pt(i, o, 0.07), i % 2 ? STONE : 0xdbd3c0, [
          0,
          0,
          n,
        ]);
      }
      // The vault, seen from below.
      s.surface(SURFACE.brick);
      const m = pt(i + 0.5, 0);
      s.quad(pt(i, z0), pt(i + 1, z0), pt(i + 1, z1), pt(i, z1), 0x8a5a48, [mid - m[0], spring - m[1], 0]);
    }
    s.surface(SURFACE.cobble);
    s.box(a0, 0, z0 - 0.02, a1, 0.014, z1 + 0.02, 0x8d857a, 'b');
    s.jitter(0).surface(SURFACE.stone);
    for (const z of [z1 + 0.011, z0 - 0.011]) {
      for (const u of [a0 - 0.035, a1 + 0.035])
        block(s, u - 0.035, 0, z - 0.012, u + 0.035, spring, z + 0.012, STONE);
      block(s, mid - 0.04, crown - 0.01, z - 0.018, mid + 0.04, crown + 0.11, z + 0.018, 0xdbd3c0);
    }
    // Plinth and the band under the first floor.
    s.box(x0 - 0.035, 0, z0 - 0.035, a0 - 0.07, 0.11, z1 + 0.035, palette.foundation, 'b');
    s.box(x0 - 0.035, top - 0.06, z0 - 0.035, x1 + 0.035, top + 0.005, z1 + 0.035, STONE);
    s.surface(SURFACE.plain);
  });
}

/** The inn's sign: a tall post at the pavement, a wrought iron arm and a big painted board. */
function inSign(
  s: ShapeBuilder,
  x: number,
  z: number,
  board: number,
  field: number,
  anchors: KitAnchors,
): void {
  s.surface(SURFACE.wroughtIron);
  beam(s, [x, 0, z], [x, 1.66, z], 0.028, IRON);
  s.surface(SURFACE.stone);
  s.box(x - 0.06, 0, z - 0.06, x + 0.06, 0.1, z + 0.06, STONE, 'b');
  s.surface(SURFACE.wroughtIron);
  beam(s, [x, 1.6, z], [x + 0.56, 1.6, z], 0.018, IRON);
  beam(s, [x, 1.3, z], [x + 0.26, 1.59, z], 0.012, IRON);
  s.nearOnly(() => {
    s.blob(x, 1.69, z, 0.04, 0.045, 0.04, GOLD, 0);
    s.blob(x + 0.58, 1.6, z, 0.025, 0.025, 0.025, GOLD, 0);
    for (const dx of [0.14, 0.46]) beam(s, [x + dx, 1.6, z], [x + dx, 1.52, z], 0.005, IRON);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = ((i + 1) / 8) * Math.PI * 2;
      beam(
        s,
        [x + 0.09 + Math.cos(a) * 0.055, 1.52 + Math.sin(a) * 0.055, z],
        [x + 0.09 + Math.cos(b) * 0.055, 1.52 + Math.sin(b) * 0.055, z],
        0.005,
        IRON,
      );
    }
  });
  const cx = x + 0.3;
  s.surface(SURFACE.paintedWood);
  block(s, cx - 0.23, 1.11, z - 0.022, cx + 0.23, 1.52, z + 0.022, field);
  s.surface(SURFACE.plain);
  block(s, cx - 0.2, 1.14, z - 0.028, cx + 0.2, 1.49, z + 0.028, board);
  anchors.sign = { center: [cx, 1.315, z + 0.03], normal: [0, 0, 1], width: 0.36, height: 0.26 };
}

/** A traveling trunk with straps. */
function trunk(s: ShapeBuilder, x: number, y: number, z: number, w: number, hex: number): void {
  s.surface(SURFACE.woodGrain);
  s.rbox(x - w / 2, y, z - 0.07, x + w / 2, y + 0.13, z + 0.07, hex, 0.025);
  s.surface(SURFACE.plain);
  for (const u of [x - w / 4, x + w / 4])
    s.box(u - 0.012, y, z - 0.074, u + 0.012, y + 0.134, z + 0.074, 0x3b2a1f);
}

/** The inn. */
function inn(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd, look } = streams(opts, 192);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const set = eraSet(s);
  const x0 = 0.18;
  const x1 = w - 0.18;
  const z0 = 0.85;
  const z1 = d - 0.55;
  const du = ex + 0.5;
  // The arch takes the end farther from the door, the taproom's bay the other side.
  const right = du <= w / 2;
  const a0 = right ? x1 - 0.72 : x0 + 0.2;
  const a1 = a0 + 0.52;
  const bayU = right ? (x0 + du - 0.22) / 2 : (du + 0.22 + x1) / 2;
  const material = look() < 0.6 ? 'brick' : 'stucco';
  const own =
    c.wall ??
    (material === 'brick'
      ? vary(palette2.bricks[Math.floor(look() * 4)]!, rnd, 0.4)
      : vary([0xefdcae, 0xf0e6d2, 0xe8cbbd][Math.floor(look() * 3)]!, rnd, 0.3));
  const upper = eraWall(set, material, own);
  // A ground floor of dressed stone under either: the old coaching house, built up on since.
  const stonework = upper.material === 'stone' ? 0x938a7b : 0xa89d8a;
  const ground = { surface: SURFACE.stone, color: vary(stonework, rnd, 0.4) };
  const slate = c.roof ?? vary(palette2.slates[Math.floor(look() * 3)]!, rnd, 0.4);
  const accent = c.accent ?? [0x3f7a62, 0x7a2e2a, 0x33466a][Math.floor(look() * 3)]!;
  const mansard = look() < 0.6;
  const gtop = 0.99;
  const top = 2.4;
  const front: Face = { dir: 'z+', plane: z1 };
  const back: Face = { dir: 'z-', plane: z0 };

  archedGround(s, x0, z0, x1, z1, a0, a1, gtop, ground);
  wallsOf(s, {
    material: upper.material,
    x0,
    z0,
    x1,
    z1,
    y0: gtop,
    y1: top,
    color: upper.color,
    trim: palette.timber,
    rnd,
  });
  s.essential(() => {
    s.surface(SURFACE.stone);
    s.box(x0 - 0.05, top - 0.04, z0 - 0.05, x1 + 0.05, top + 0.025, z1 + 0.05, STONE);
    s.surface(SURFACE.plain);
  });
  const rise = mansard ? 0.62 : 0.7;
  roofPart(s, {
    shape: mansard ? 'mansard' : 'hip',
    material: 'slate',
    x0: x0 - 0.07,
    z0: z0 - 0.08,
    x1: x1 + 0.07,
    z1: z1 + 0.08,
    y0: top,
    y1: top + rise,
    color: slate,
    trim: palette.timber,
    ridgeAlongX: true,
    rnd,
  });
  for (const u of [x0 + 0.82, x1 - 0.82])
    dormerPart(
      s,
      // Proud of the slope's foot, which sweeps out over the wall.
      { dir: 'z+', plane: z1 + (mansard ? 0.05 : 0) },
      u,
      top + (mansard ? 0.05 : 0.06),
      0.3,
      palette.white,
      slate,
      palette.timber,
      rnd,
      anchors.lights,
    );

  // The coach bell, in a turret on the ridge between the chimneys.
  const touch = seeded((opts?.seed ?? 1) * 4229 + 192);
  cupola(
    s,
    (x0 + x1) / 2,
    (z0 + z1) / 2,
    top + rise - 0.05,
    0.12,
    0.26,
    palette.white,
    0x74a08f,
    'slate',
    touch,
  );
  // The gallery the guests take their breakfast on, right across the first floor and hung with flowers.
  gallery(s, front, x0 + 0.08, x1 - 0.08, 1.1, 0.2, palette.timber, [0xe07a4a, 0xf4ecdd, 0xd85f6a], touch);
  // The regular grid of sashes, two floors of four across.
  const style = sash(palette.white);
  const span = x1 - x0;
  const us = [0, 1, 2, 3].map((i) => x0 + (span * (i + 0.5)) / 4);
  for (const u of us)
    for (const y of [1.36, 2.02]) windowPart(s, front, u, y, 0.2, 0.36, style, rnd, anchors.lights, 0.012);
  s.detail(() => {
    for (const u of us)
      for (const y of [1.36, 2.02]) windowPart(s, back, u, y, 0.2, 0.34, style, rnd, anchors.lights, 0.012);
    for (const f of [
      { dir: 'x+', plane: x1 },
      { dir: 'x-', plane: x0 },
    ] as Face[])
      for (const u of [z0 + 0.4, z1 - 0.4])
        for (const y of [0.55, 1.36, 2.02])
          windowPart(s, f, u, y, 0.2, 0.34, style, rnd, anchors.lights, 0.012);
  });
  doorPart(s, front, du, 0.3, 0.62, accent, palette.white, 'plank', 0.012);
  bayWindow(s, front, bayU, 0.28, 0.66, 0.44, 0.15, palette.white, slate, rnd, anchors.lights!, 0.012);

  for (const u of [x0 + 0.24, x1 - 0.24])
    anchors.smoke!.push(
      chimneyPart(s, u, (z0 + z1) / 2, top, top + rise + 0.18, vary(palette.brick, rnd, 0.4), true),
    );

  const sx = right ? 0.18 : w - 0.78;
  inSign(s, sx, d - 0.14, vary(palette.paper, rnd, 0.2), accent, anchors);
  s.detail(() => {
    groundPatch(s, 0.1, z1 + 0.05, w - 0.1, d - 0.1, vary(0xb8a58a, rnd, 0.3), rnd);
    groundPatch(s, 0.1, 0.1, w - 0.1, z0 - 0.04, vary(0xb09673, rnd, 0.3), rnd);
    if (!c.sign) {
      // A gold crown on the board, for want of a name.
      const cx = sx + 0.3;
      const z = d - 0.108;
      s.box(cx - 0.1, 1.22, z - 0.006, cx + 0.1, 1.28, z, GOLD);
      for (const [u, h] of [
        [cx - 0.085, 1.37],
        [cx, 1.41],
        [cx + 0.085, 1.37],
      ] as const) {
        s.tri([u - 0.035, 1.28, z], [u + 0.035, 1.28, z], [u, h, z], GOLD, [0, 0, 1]);
        s.blob(u, h + 0.008, z, 0.014, 0.014, 0.006, GOLD, 0);
      }
    }
    for (const u of [du - 0.27, du + 0.27])
      anchors.lights!.push(wallLantern(s, facePoint(front, u, 0.7, 0.012), [0, 0, 1]));
    anchors.lights!.push(wallLantern(s, [a0, 0.62, (z0 + z1) / 2], [1, 0, 0]));
    // Luggage waiting by the arch, a barrel, and a bench under the bay.
    const lx = right ? a1 + 0.06 : a0 - 0.06;
    trunk(s, lx, 0, z1 + 0.2, 0.26, vary(0x8a6549, rnd, 0.6));
    trunk(s, lx + 0.02, 0.135, z1 + 0.2, 0.18, vary(0x7a3b2e, rnd, 0.6));
    barrel(s, right ? a0 - 0.14 : a1 + 0.14, 0, z1 + 0.13, rnd, 0.95);
    bench(s, bayU, z1 + 0.27, true, rnd);
    // A mounting block: two stone steps.
    const mx = right ? du + 0.42 : du - 0.42;
    s.surface(SURFACE.stone);
    s.box(mx - 0.1, 0, d - 0.28, mx + 0.04, 0.08, d - 0.12, STONE);
    s.box(mx + 0.04, 0, d - 0.28, mx + 0.16, 0.16, d - 0.12, STONE);
    s.surface(SURFACE.plain);
    // The yard: a low wall, hay, barrels and a cart wheel against it.
    s.surface(SURFACE.stone);
    s.box(0.1, 0, 0.1, w - 0.1, 0.26, 0.18, palette.stone);
    s.box(0.1, 0, 0.18, 0.18, 0.26, z0 - 0.1, palette.stone);
    s.box(w - 0.18, 0, 0.18, w - 0.1, 0.26, z0 - 0.1, palette.stone);
    s.surface(SURFACE.thatch);
    s.rbox(0.3, 0, 0.26, 0.66, 0.2, 0.55, 0xc9a85a, 0.05);
    s.rbox(0.4, 0.2, 0.3, 0.62, 0.34, 0.5, 0xd1b265, 0.05);
    s.surface(SURFACE.plain);
    barrel(s, 1.0, 0, 0.34, rnd, 0.9);
    barrel(s, 1.18, 0, 0.32, rnd, 0.8);
    cylX(s, w - 0.24, w - 0.2, 0.17, 0.48, 0.17, palette.darkWood, 10, palette.wood);
  });
  return { s, anchors };
}

// --- Lighthouse ---------------------------------------------------------------------------------

/** An upturned rowing boat along z: a keel over two flared sides, pointed at the bow. */
function upturnedBoat(s: ShapeBuilder, x: number, z: number, hex: number): void {
  // Stations from stern to bow: z offset, half beam, keel height.
  const st: [number, number, number][] = [
    [-0.3, 0.09, 0.13],
    [-0.13, 0.15, 0.17],
    [0.08, 0.15, 0.17],
    [0.22, 0.09, 0.14],
    [0.32, 0.005, 0.11],
  ];
  s.surface(SURFACE.paintedWood);
  for (let i = 0; i + 1 < st.length; i++) {
    const [za, wa, ha] = st[i]!;
    const [zb, wb, hb] = st[i + 1]!;
    for (const side of [-1, 1]) {
      const rail = (zz: number, hw: number): V3 => [x + side * hw, 0.015, z + zz];
      const chine = (zz: number, hw: number, h: number): V3 => [x + side * hw * 0.78, h * 0.72, z + zz];
      const keel = (zz: number, h: number): V3 => [x, h, z + zz];
      s.quad(rail(za, wa), rail(zb, wb), chine(zb, wb, hb), chine(za, wa, ha), hex, [side, 0.3, 0]);
      s.quad(chine(za, wa, ha), chine(zb, wb, hb), keel(zb, hb), keel(za, ha), mixHex(hex, 0xffffff, 0.25), [
        side,
        1,
        0,
      ]);
    }
    beam(s, [x, ha + 0.008, z + za], [x, hb + 0.008, z + zb], 0.01, palette.darkWood);
  }
  const [zs, ws, hs] = st[0]!;
  s.tri([x - ws, 0.015, z + zs], [x + ws, 0.015, z + zs], [x, hs, z + zs], palette.wood, [0, 0, -1]);
  s.surface(SURFACE.plain);
}

/** A coil of rope lying flat: three rings of short lengths. */
function ropeCoil(s: ShapeBuilder, x: number, z: number): void {
  for (const [r, y] of [
    [0.095, 0.014],
    [0.07, 0.03],
    [0.048, 0.044],
  ] as const)
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const b = ((i + 1) / 10) * Math.PI * 2;
      beam(
        s,
        [x + Math.cos(a) * r, y, z + Math.sin(a) * r],
        [x + Math.cos(b) * r, y, z + Math.sin(b) * r],
        0.012,
        0xc9a86a,
      );
    }
}

/** A lobster pot: hoops of willow over a slatted base. */
function lobsterPot(s: ShapeBuilder, x: number, y: number, z: number): void {
  s.surface(SURFACE.woodGrain);
  s.box(x - 0.09, y, z - 0.07, x + 0.09, y + 0.02, z + 0.07, palette.darkWood);
  for (const dx of [-0.085, 0, 0.085]) {
    const hoop: V3[] = [
      [x + dx, y + 0.02, z - 0.068],
      [x + dx, y + 0.09, z - 0.05],
      [x + dx, y + 0.115, z],
      [x + dx, y + 0.09, z + 0.05],
      [x + dx, y + 0.02, z + 0.068],
    ];
    for (let i = 0; i + 1 < hoop.length; i++) beam(s, hoop[i]!, hoop[i + 1]!, 0.008, palette.wood);
  }
  for (const [yy, zz] of [
    [0.115, 0],
    [0.09, -0.05],
    [0.09, 0.05],
  ] as const)
    beam(s, [x - 0.085, y + yy, z + zz], [x + 0.085, y + yy, z + zz], 0.006, palette.wood);
  s.surface(SURFACE.plain);
}

/** The Lighthouse. */
function lighthouse(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd, look } = streams(opts, 193);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const du = ex + 0.5;
  // The tower stands on the side away from the door, the keeper's store by it.
  const cx = du > w / 2 ? 0.74 : w - 0.74;
  const cz = 0.82;
  const sx0 = du > w / 2 ? cx + 0.22 : du - 0.38;
  const sx1 = du > w / 2 ? du + 0.38 : cx - 0.22;
  const z0 = 0.66;
  const z1 = d - 0.55;
  const white = c.wall ?? 0xf2ede0;
  const band = c.accent ?? (look() < 0.55 ? 0xa63d33 : 0x2f4466);
  const bands = look() < 0.5 ? 2 : 1;
  const cap = look() < 0.5 ? palette2.copper : 0x4a4f57;
  const slate = c.roof ?? vary(palette2.slates[Math.floor(look() * 3)]!, rnd, 0.4);
  const H = 3.0;
  const rAt = (y: number): number => 0.32 - (0.11 * y) / H;
  // Half a side round, so a face (not an edge) looks out along each axis for the windows.
  const turn = Math.PI / 16;
  const LAMP: V3 = [cx, 3.24, cz];
  anchors.lights!.push(LAMP);

  // The plinth and the shaft, white with painted bands.
  s.essential(() => {
    s.surface(SURFACE.stone);
    s.cylinder(cx, cz, 0.37, 0.35, 0, 0.16, palette.foundation, 16);
    const cuts = bands === 2 ? [0.16, 0.8, 1.25, 1.85, 2.3, H] : [0.16, 1.3, 2.05, H];
    s.surface(SURFACE.stucco);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cuts[i]!;
      const b = cuts[i + 1]!;
      s.cylinder(cx, cz, rAt(a), rAt(b), a, b, i % 2 ? band : white, 16, turn);
    }
    // The gallery: a corbelled stone deck.
    s.surface(SURFACE.stone);
    s.cylinder(cx, cz, rAt(H), 0.3, H - 0.12, H, STONE, 16);
    s.cylinder(cx, cz, 0.32, 0.32, H, H + 0.055, STONE, 16);
    // The lantern room's floor curb.
    s.surface(SURFACE.wroughtIron);
    s.cylinder(cx, cz, 0.19, 0.19, H + 0.055, H + 0.11, IRON, 16);
    s.surface(SURFACE.plain);
  });
  // The lamp: a lens in a brass cradle, bright every night.
  s.glow(2);
  s.essential(() => s.cylinder(cx, cz, 0.085, 0.105, H + 0.11, H + 0.24, 0xffe39a, 8));
  s.essential(() => {
    if (s.low) block(s, cx - 0.09, H + 0.11, cz - 0.09, cx + 0.09, H + 0.4, cz + 0.09, 0xffe39a);
    else s.cylinder(cx, cz, 0.105, 0.075, H + 0.24, H + 0.4, 0xffd977, 8);
  });
  s.glow(0);
  // Glazing bars round it, and the glass's upper panes.
  s.nearOnly(() => {
    s.surface(SURFACE.wroughtIron);
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      const x = cx + Math.cos(a) * 0.17;
      const z = cz + Math.sin(a) * 0.17;
      beam(s, [x, H + 0.11, z], [x, H + 0.45, z], 0.009, IRON);
      const b = ((i + 1.5) / 8) * Math.PI * 2;
      for (const y of [H + 0.27, H + 0.43])
        beam(s, [x, y, z], [cx + Math.cos(b) * 0.17, y, cz + Math.sin(b) * 0.17], 0.006, IRON);
    }
    // The gallery railing.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const b = ((i + 1) / 14) * Math.PI * 2;
      const p = (t: number, y: number): V3 => [cx + Math.cos(t) * 0.3, y, cz + Math.sin(t) * 0.3];
      beam(s, p(a, H + 0.055), p(a, H + 0.23), 0.007, IRON);
      beam(s, p(a, H + 0.23), p(b, H + 0.23), 0.009, IRON);
      beam(s, p(a, H + 0.14), p(b, H + 0.14), 0.005, IRON);
    }
    s.surface(SURFACE.plain);
  });
  if (s.low) {
    s.essential(() => {
      s.surface(SURFACE.wroughtIron);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const b = ((i + 1) / 8) * Math.PI * 2;
        const p = (t: number, y: number): V3 => [cx + Math.cos(t) * 0.3, y, cz + Math.sin(t) * 0.3];
        const out: V3 = [Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)];
        s.quad(p(a, H + 0.2), p(b, H + 0.2), p(b, H + 0.24), p(a, H + 0.24), IRON, out);
        // A post under each corner of the rail, as a flat strip.
        const q = p(a, H);
        s.quad(
          [q[0] - 0.009, H + 0.05, q[2]],
          [q[0] + 0.009, H + 0.05, q[2]],
          [q[0] + 0.009, H + 0.2, q[2]],
          [q[0] - 0.009, H + 0.2, q[2]],
          IRON,
          [Math.cos(a), 0, Math.sin(a)],
        );
      }
      for (let i = 0; i < 4; i++) {
        const a = ((i + 0.5) / 4) * Math.PI * 2;
        const x = cx + Math.cos(a) * 0.15;
        const z = cz + Math.sin(a) * 0.15;
        block(s, x - 0.012, H + 0.11, z - 0.012, x + 0.012, H + 0.45, z + 0.012, IRON);
      }
      s.surface(SURFACE.plain);
    });
  }
  // The cap: a soffit ring, a dome in two courses and a ball and spike on top.
  s.essential(() => {
    s.surface(SURFACE.zinc);
    s.cylinder(cx, cz, 0.215, 0.215, H + 0.44, H + 0.49, cap, 16);
    s.cylinder(cx, cz, 0.2, 0.14, H + 0.49, H + 0.6, cap, 16);
    s.cylinder(cx, cz, 0.14, 0, H + 0.6, H + 0.73, cap, 16);
    s.surface(SURFACE.wroughtIron);
    block(s, cx - 0.009, H + 0.72, cz - 0.009, cx + 0.009, H + 0.86, cz + 0.009, IRON);
    s.surface(SURFACE.plain);
  });
  s.nearOnly(() => {
    s.blob(cx, H + 0.77, cz, 0.035, 0.035, 0.035, GOLD, 1);
  });

  // Small windows winding up the shaft.
  const pane = sash(palette2.frames, true);
  for (const [dir, y] of [
    ['z+', 1.05],
    ['x+', 1.6],
    ['z+', 2.55],
    ['x-', 2.55],
    ['z-', 1.05],
  ] as const) {
    const r = rAt(y) * Math.cos(turn) - 0.008;
    const plane = dir === 'z+' ? cz + r : dir === 'z-' ? cz - r : dir === 'x+' ? cx + r : cx - r;
    const u = dir === 'z+' || dir === 'z-' ? cx : cz;
    windowPart(s, { dir, plane }, u, y, 0.085, 0.13, pane, rnd, anchors.lights);
  }

  // The keeper's store: a little stone room under slate, its door on the entrance tile.
  const stone = vary(palette2.stones[Math.floor(look() * 3)]!, rnd, 0.4);
  shell(s, {
    x0: sx0,
    z0,
    x1: sx1,
    z1,
    base: 0.06,
    wallH: 0.66,
    wall: 'stone',
    wallColor: stone,
    trim: palette.timber,
    noDownpipe: true,
    roof: { shape: 'gable', material: 'slate', color: slate, rise: 0.42, overhang: 0.09, ridgeAlongX: true },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  doorPart(s, front, du, 0.24, 0.54, band, palette2.frames, 'plank', 0.015);
  const winU = du > w / 2 ? sx0 + 0.22 : sx1 - 0.22;
  windowPart(s, front, winU, 0.44, 0.13, 0.17, sash(palette2.frames), rnd, anchors.lights, 0.015);

  s.detail(() => {
    anchors.lights!.push(wallLantern(s, facePoint(front, du + 0.22, 0.56, 0.015), [0, 0, 1]));
    const left = du > w / 2;
    const m = (x: number): number => (left ? x : w - x);
    groundPatch(s, 0.1, 0.1, w - 0.1, d - 0.1, vary(0xb9a98c, rnd, 0.3), rnd);
    // Rocks along the back and the open side.
    s.surface(SURFACE.stone);
    for (const [x, z, r] of [
      [0.29, 0.3, 0.15],
      [0.52, 0.2, 0.09],
      [0.2, 0.58, 0.09],
      [1.02, 0.25, 0.12],
      [1.72, 0.3, 0.1],
      [0.22, 0.95, 0.11],
    ] as const)
      s.blob(m(x), r * 0.75, z, r * 1.05, r * 0.75, r * 0.9, vary(palette.rock, rnd, 1.4), 1, rnd, 0.18);
    // A low dry wall down the far side and along the back.
    for (let i = 0; i < 6; i++) {
      const z = 0.55 + i * 0.16;
      const x = m(w - 0.14);
      s.box(x - 0.045, 0, z - 0.07, x + 0.045, 0.14 + rnd() * 0.04, z + 0.07, vary(palette.stone, rnd, 1.2));
    }
    for (let i = 0; i < 4; i++) {
      const x = m(1.22 + i * 0.17);
      s.box(x - 0.075, 0, 0.11, x + 0.075, 0.13 + rnd() * 0.05, 0.2, vary(palette.stone, rnd, 1.2));
    }
    s.surface(SURFACE.plain);
    upturnedBoat(s, m(0.4), d - 0.5, vary(band, rnd, 0.3));
    ropeCoil(s, m(0.82), d - 0.62);
    lobsterPot(s, m(0.82), 0, d - 0.27);
    barrel(s, m(1.82), 0, z1 + 0.13, rnd, 0.8);
  });
  return { s, anchors };
}

export const theaterKit = villageKit('theater', [4, 3], [2, 2], theater);
export const innKit = villageKit('inn', [3, 3], [1, 2], inn);
export const lighthouseKit = villageKit('lighthouse', [2, 2], [1, 1], lighthouse);
