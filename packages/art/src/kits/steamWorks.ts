// The Age of Steam's works (docs/spec/18-eras.md): the steam mill with its engine house and tall
// stack, the Glassworks under its brick cone, and the Printing Press with its north lights. They
// read as works, not homes: plain brick, big openings, and one landmark each to carry the outline.
import { vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { beam, cylX, panel } from '../shapes';
import { SURFACE } from '../surface';
import { shell, signBoard, stringCourses, type Built } from './buildings';
import {
  chimneyPart,
  doorPart,
  faceBox,
  facePoint,
  faceQuad,
  foundationPart,
  hangingSign,
  kitBuilder,
  outwardOf,
  wallsOf,
  windowPart,
  type Face,
  type WindowStyle,
} from './parts';
import { barrel, groundPatch, wallLantern } from './props';
import { streams } from './style';
import type { KitAnchors, KitBuildOptions } from './types';
import { villageKit } from './village';

const IRON = 0x34363c;
const COAL = 0x2b2a2e;
const EMBER = 0xf08a34;
/** A pane's glow turned down, for glass too large to burn as bright as a window. */
const SOFT_GLOW = 0.45;

function start(opts?: KitBuildOptions): Built {
  return { s: kitBuilder(opts), anchors: { smoke: [], lights: [] } };
}

/** Works windows: white sashes under stone lintels, no shutters or boxes. */
const WORKS_WINDOW: WindowStyle = {
  frame: palette.white,
  shutter: null,
  box: false,
  flowers: [],
  lintel: palette.stone,
  sill: palette.stone,
};

/** A half disc in a face plane, standing on the line at height `y`. */
function halfDisc(s: ShapeBuilder, f: Face, u: number, y: number, r: number, o: number, hex: number): void {
  const n = s.low ? 4 : 8;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI;
    const a1 = ((i + 1) / n) * Math.PI;
    s.tri(
      facePoint(f, u, y, o),
      facePoint(f, u + Math.cos(a0) * r, y + Math.sin(a0) * r, o),
      facePoint(f, u + Math.cos(a1) * r, y + Math.sin(a1) * r, o),
      hex,
      outwardOf(f),
    );
  }
}

/** A round-headed opening: a rectangle from `y0` to the spring line `ys` with a half disc on it. */
function archFace(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y0: number,
  ys: number,
  r: number,
  o: number,
  hex: number,
): void {
  faceQuad(s, f, u - r, y0, u + r, ys, o, hex);
  halfDisc(s, f, u, ys, r, o, hex);
}

/** A flat ring in a face plane (a flywheel's rim, a press's wheel). */
function faceRing(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  r0: number,
  r1: number,
  o: number,
  hex: number,
): void {
  const n = 10;
  const p = (r: number, i: number): V3 => {
    const a = (i / n) * Math.PI * 2;
    return facePoint(f, u + Math.cos(a) * r, y + Math.sin(a) * r, o);
  };
  for (let i = 0; i < n; i++) s.quad(p(r0, i), p(r1, i), p(r1, i + 1), p(r0, i + 1), hex, outwardOf(f));
}

/** A thin bar in a face plane from one (u, y) to another. */
function faceBar(
  s: ShapeBuilder,
  f: Face,
  ua: number,
  ya: number,
  ub: number,
  yb: number,
  t: number,
  o: number,
  hex: number,
): void {
  const du = ub - ua;
  const dy = yb - ya;
  const l = Math.sqrt(du * du + dy * dy) || 1;
  const nu = (-dy / l) * t;
  const ny = (du / l) * t;
  s.quad(
    facePoint(f, ua + nu, ya + ny, o),
    facePoint(f, ub + nu, yb + ny, o),
    facePoint(f, ub - nu, yb - ny, o),
    facePoint(f, ua - nu, ya - ny, o),
    hex,
    outwardOf(f),
  );
}

/** A heap: a low cone with loose lumps over and round it (coal, sand). */
function heap(
  s: ShapeBuilder,
  x: number,
  z: number,
  r: number,
  h: number,
  hex: number,
  rnd: () => number,
): void {
  s.surface(SURFACE.dirt);
  s.cylinder(x, z, r, r * 0.25, 0, h * 0.85, hex, 9, rnd());
  for (let i = 0; i < 10; i++) {
    const a = rnd() * Math.PI * 2;
    const k = 0.15 + rnd() * 0.9;
    const size = 0.035 + rnd() * 0.03;
    const y = size * 0.6 + h * 0.75 * Math.max(0, 1 - k);
    s.blob(x + Math.cos(a) * r * k, y, z + Math.sin(a) * r * k, size, size * 0.6, size, vary(hex, rnd, 2), 0);
  }
  s.surface(SURFACE.plain);
}

/** A tied flour sack. */
function flourSack(s: ShapeBuilder, x: number, y: number, z: number, rnd: () => number): void {
  const hex = vary(0xe6dcc4, rnd, 0.8);
  s.surface(SURFACE.cloth);
  s.rbox(x - 0.065, y, z - 0.05, x + 0.065, y + 0.13, z + 0.05, hex, 0.03);
  s.rbox(x - 0.025, y + 0.12, z - 0.022, x + 0.025, y + 0.17, z + 0.022, hex, 0.008);
  s.box(x - 0.03, y + 0.13, z - 0.027, x + 0.03, y + 0.145, z + 0.027, 0x9a7a52);
  s.surface(SURFACE.plain);
}

/** A two-wheeled hand cart, shafts toward the street; `load` draws what rides on the bed. */
function handCart(s: ShapeBuilder, x: number, z: number, rnd: () => number, load: () => void): void {
  s.surface(SURFACE.woodGrain);
  s.box(x - 0.13, 0.11, z - 0.14, x + 0.13, 0.14, z + 0.1, vary(palette.wood, rnd, 0.5));
  for (const dx of [-0.155, 0.155]) cylX(s, x + dx - 0.015, x + dx + 0.015, 0.09, z - 0.02, 0.09, IRON, 10);
  for (const dx of [-0.09, 0.09])
    beam(s, [x + dx, 0.125, z + 0.1], [x + dx, 0.03, z + 0.22], 0.01, palette.timber);
  s.surface(SURFACE.plain);
  load();
}

/** A square brick stack tapering to a corbelled cap with a dark band; returns its top. */
function millStack(s: ShapeBuilder, x: number, z: number, hex: number, rnd: () => number): V3 {
  const q = Math.PI / 4;
  const k = Math.SQRT2;
  const square = (h0: number, h1: number, y0: number, y1: number, c: number): void => {
    s.cylinder(x, z, h0 * k, h1 * k, y0, y1, c, 4, q);
  };
  const dark = vary(0x5a3a32, rnd, 0.5);
  s.essential(() => {
    s.surface(SURFACE.brick).jitter(0.03);
    square(0.23, 0.23, 0, 0.42, hex);
    square(0.2, 0.135, 0.42, 3.18, hex);
    square(0.15, 0.148, 3.18, 3.3, dark);
    square(0.135, 0.132, 3.3, 3.48, hex);
    square(0.16, 0.165, 3.48, 3.56, hex);
    s.surface(SURFACE.stone);
    square(0.19, 0.19, 3.56, 3.64, palette.stone);
    s.surface(SURFACE.plain).jitter(0);
    square(0.11, 0.105, 3.64, 3.7, IRON);
  });
  s.nearOnly(() => {
    s.surface(SURFACE.stone);
    square(0.245, 0.235, 0.42, 0.47, palette.stone);
    s.surface(SURFACE.plain);
  });
  return [x, 3.7, z];
}

/** The engine house's tall window: the furnace's warmth and the flywheel turning behind the bars. */
function engineWindow(s: ShapeBuilder, f: Face, u: number): void {
  const y0 = 0.22;
  const ys = 0.78;
  const r = 0.21;
  s.essential(() => {
    s.surface(SURFACE.stone);
    archFace(s, f, u, y0 - 0.03, ys, r + 0.045, 0.014, palette.stone);
    s.glow(1).surface(SURFACE.glass);
    archFace(s, f, u, y0, ys, r, 0.02, 0xd9a05a);
    s.glow(0).surface(SURFACE.plain);
  });
  // A flame stays small (a big flat flame face blows out at night): the firebox door by the engine.
  s.essential(() => {
    s.glow(2);
    archFace(s, f, u + 0.12, y0 + 0.11, y0 + 0.14, 0.05, 0.033, EMBER);
    s.glow(0);
  });
  s.levels(
    () => {
      const wy = 0.58;
      s.surface(SURFACE.wroughtIron);
      faceRing(s, f, u, wy, 0.14, 0.175, 0.024, IRON);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI + 0.3;
        const du = Math.cos(a) * 0.15;
        const dy = Math.sin(a) * 0.15;
        faceBar(s, f, u - du, wy - dy, u + du, wy + dy, 0.01, 0.026, IRON);
      }
      faceRing(s, f, u, wy, 0, 0.04, 0.028, IRON);
      // The connecting rod running down to the engine bed.
      faceBar(s, f, u + 0.08, wy - 0.06, u - 0.12, y0 + 0.06, 0.014, 0.029, IRON);
      faceQuad(s, f, u - r, y0, u + r, y0 + 0.1, 0.027, IRON);
      s.surface(SURFACE.plain);
      for (const du of [-r / 2.2, r / 2.2])
        faceQuad(s, f, u + du - 0.006, y0, u + du + 0.006, ys + 0.15, 0.031, palette.white);
      faceQuad(s, f, u - r, ys - 0.006, u + r, ys + 0.006, 0.031, palette.white);
      s.surface(SURFACE.stone);
      faceBox(s, f, u - r - 0.07, y0 - 0.07, 0, u + r + 0.07, y0 - 0.02, 0.055, palette.stone);
      s.surface(SURFACE.plain);
    },
    () => faceRing(s, f, u, 0.56, 0.09, 0.17, 0.025, IRON),
  );
}

/** A loft loading door: two plank leaves in a stone case over a projecting sill. */
function loadingDoor(s: ShapeBuilder, f: Face, u: number, y0: number, hex: number): void {
  s.essential(() => {
    s.surface(SURFACE.stone);
    faceQuad(s, f, u - 0.17, y0 - 0.02, u + 0.17, y0 + 0.5, 0.014, palette.stone);
    s.surface(SURFACE.paintedWood);
    faceQuad(s, f, u - 0.13, y0, u + 0.13, y0 + 0.45, 0.02, hex);
    s.surface(SURFACE.plain);
  });
  s.nearOnly(() => {
    faceQuad(s, f, u - 0.005, y0, u + 0.005, y0 + 0.45, 0.024, IRON);
    for (const side of [-1, 1])
      faceBar(s, f, u + side * 0.015, y0 + 0.04, u + side * 0.12, y0 + 0.41, 0.008, 0.024, palette.white);
    s.surface(SURFACE.stone);
    faceBox(s, f, u - 0.19, y0 - 0.06, 0, u + 0.19, y0 - 0.02, 0.07, palette.stone);
    s.surface(SURFACE.plain);
  });
}

/** The steam mill. */
function steamMill(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 171);
  const { s, anchors } = start(opts);
  const lights = anchors.lights!;
  const brick = vary(palette2.bricks[Math.floor(rnd() * palette2.bricks.length)]!, rnd, 0.4);
  const slate = vary(palette.roofSlate, rnd, 0.6);
  const doorHex = vary(palette2.doors[[0, 3, 4][Math.floor(rnd() * 3)]!]!, rnd, 0.4);
  const doorU = ex + 0.5;
  const x0 = 0.8;
  const x1 = w - 0.16;
  const z0 = 0.3;
  const z1 = d - 0.55;

  // The mill: three floors under a gabled slate roof, the gable to the street for the hoist.
  const mill = shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.12,
    wallH: 2.23,
    wall: 'brick',
    wallColor: brick,
    trim: palette.timber,
    noDownpipe: true,
    roof: { shape: 'gable', material: 'slate', color: slate, rise: 0.55, overhang: 0.08, ridgeAlongX: false },
    rnd,
  });
  stringCourses(s, mill.outer, '', [0.84, 1.52], palette.stone);

  // The engine house, built against the mill's flank.
  const ex0 = 0.14;
  const ez0 = 1.1;
  const ez1 = d - 0.68;
  shell(s, {
    lot: [w, d],
    x0: ex0,
    z0: ez0,
    x1: x0 + 0.04,
    z1: ez1,
    base: 0.1,
    wallH: 1.02,
    wall: 'brick',
    wallColor: brick,
    trim: palette.timber,
    noDownpipe: true,
    roof: { shape: 'gable', material: 'slate', color: slate, rise: 0.34, overhang: 0.07, ridgeAlongX: false },
    rnd,
  });

  const front: Face = { dir: 'z+', plane: z1 };
  const back: Face = { dir: 'z-', plane: z0 };
  const right: Face = { dir: 'x+', plane: x1 };
  const left: Face = { dir: 'x-', plane: x0 };
  const pane = (f: Face, u: number, y: number): void =>
    windowPart(s, f, u, y, 0.17, 0.3, WORKS_WINDOW, rnd, lights, 0.012);
  const floors = [0.52, 1.18, 1.86];
  for (const y of floors) {
    pane(front, x0 + 0.25, y);
    for (let i = 0; i < 4; i++) pane(right, z0 + 0.3 + i * ((z1 - z0 - 0.6) / 3), y);
    for (const u of [x0 + 0.3, x1 - 0.3]) pane(back, u, y);
    pane(left, z0 + 0.38, y);
  }
  // Above the engine house roof the flank keeps its grid.
  for (const u of [1.42, z1 - 0.3]) pane(left, u, 1.86);

  // The wide front door, the loft doors above it and the hoist that serves them.
  doorPart(s, front, doorU, 0.42, 0.6, doorHex, palette.stone, 'double', 0.012);
  const loft = vary(palette.wood, rnd, 0.5);
  loadingDoor(s, front, doorU, 0.92, loft);
  loadingDoor(s, front, doorU, 1.6, loft);
  s.essential(() => {
    s.surface(SURFACE.timber);
    s.box(doorU - 0.03, 2.2, z1 - 0.04, doorU + 0.03, 2.27, z1 + 0.25, palette.timber);
    s.surface(SURFACE.plain);
  });
  s.nearOnly(() => {
    beam(s, [doorU, 2.2, z1 + 0.22], [doorU, 1.42, z1 + 0.22], 0.006, 0x3b3229);
    flourSack(s, doorU, 1.27, z1 + 0.22, rnd);
    beam(s, [doorU, 2.02, z1], [doorU, 2.2, z1 + 0.16], 0.012, palette.timber);
  });
  // A round window in the front gable.
  s.essential(() => {
    s.surface(SURFACE.stone);
    faceRing(s, front, (x0 + x1) / 2, mill.top + 0.18, 0, 0.11, 0.008, palette.stone);
    s.glow(1).surface(SURFACE.glass);
    faceRing(s, front, (x0 + x1) / 2, mill.top + 0.18, 0, 0.075, 0.014, palette.windowDay);
    s.glow(0).surface(SURFACE.plain);
  });

  // The engine house's windows: the tall one to the street, a smaller round head on the side.
  engineWindow(s, { dir: 'z+', plane: ez1 }, 0.48);
  const arched: WindowStyle = { ...WORKS_WINDOW, arch: true };
  for (const u of [ez0 + 0.27, ez1 - 0.27])
    windowPart(s, { dir: 'x-', plane: ex0 }, u, 0.55, 0.18, 0.36, arched, rnd, lights, 0.012);
  lights.push([0.48, 0.6, ez1 + 0.06]);

  const stack = millStack(s, 0.44, 0.56, brick, rnd);
  anchors.stacks = [stack];

  s.detail(() => {
    groundPatch(s, 0.1, ez1, 0.84, d - 0.08, vary(0x6e665c, rnd, 0.4), rnd);
    heap(s, 0.4, d - 0.33, 0.23, 0.17, COAL, rnd);
    handCart(s, 1.02, d - 0.34, rnd, () => {
      flourSack(s, 0.96, 0.14, d - 0.43, rnd);
      flourSack(s, 1.08, 0.14, d - 0.34, rnd);
      flourSack(s, 1.0, 0.24, d - 0.38, rnd);
    });
    barrel(s, w - 0.17, 0, z1 + 0.11, rnd);
    barrel(s, w - 0.2, 0, z1 + 0.27, rnd, 0.85);
    flourSack(s, 0.92, 0, z1 + 0.09, rnd);
    lights.push(wallLantern(s, facePoint(front, doorU - 0.29, 0.62, 0.012), [0, 0, 1]));
  });
  return { s, anchors };
}

/** A many-sided brick ring of the Glassworks' cone. */
function coneRing(
  s: ShapeBuilder,
  x: number,
  z: number,
  y0: number,
  r0: number,
  y1: number,
  r1: number,
  hex: number,
): void {
  s.cylinder(x, z, r0, r1, y0, y1, hex, 16);
}

/** The cone and the furnace mouth at its foot. */
function glassCone(
  s: ShapeBuilder,
  x: number,
  z: number,
  hex: number,
  rnd: () => number,
  anchors: KitAnchors,
): void {
  const dark = vary(0x6a4238, rnd, 0.6);
  s.essential(() => {
    s.surface(SURFACE.brick).jitter(0.035);
    coneRing(s, x, z, 0, 0.64, 0.16, 0.63, dark);
    coneRing(s, x, z, 0.16, 0.62, 0.9, 0.51, hex);
    coneRing(s, x, z, 0.9, 0.53, 0.98, 0.52, dark);
    coneRing(s, x, z, 0.98, 0.5, 1.8, 0.33, hex);
    coneRing(s, x, z, 1.8, 0.33, 2.55, 0.22, hex);
    coneRing(s, x, z, 2.55, 0.265, 2.68, 0.25, dark);
    s.surface(SURFACE.plain).jitter(0);
    coneRing(s, x, z, 2.68, 0.19, 2.69, 0.19, COAL);
    // The fire seen down the open throat: a fan of triangles, so the far level keeps it.
    s.glow(2);
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      const a1 = ((i + 1) / 6) * Math.PI * 2;
      s.tri(
        [x, 2.695, z],
        [x + Math.cos(a0) * 0.065, 2.695, z + Math.sin(a0) * 0.065],
        [x + Math.cos(a1) * 0.065, 2.695, z + Math.sin(a1) * 0.065],
        EMBER,
        [0, 1, 0],
      );
    }
    s.glow(0);
  });
  anchors.stacks = [[x, 2.695, z]];
  // The mouth: a brick porch on the cone's foot, its arch full of the furnace.
  const face = z + 0.68;
  const f: Face = { dir: 'z+', plane: face };
  s.essential(() => {
    s.surface(SURFACE.brick);
    s.box(x - 0.26, 0, z + 0.4, x + 0.26, 0.64, face, hex, 'bk');
    s.surface(SURFACE.stone);
    s.box(x - 0.29, 0.64, z + 0.4, x + 0.29, 0.69, face + 0.02, palette.stone, 'bk');
    archFace(s, f, x, 0, 0.36, 0.2, 0.008, palette.stone);
    s.glow(1).surface(SURFACE.plain);
    archFace(s, f, x, 0, 0.36, 0.15, 0.014, EMBER);
    // The heart of the fire: small, so it flickers as a flame should.
    s.glow(2);
    archFace(s, f, x, 0.04, 0.1, 0.06, 0.02, 0xffcf6a);
    s.glow(0);
  });
  s.nearOnly(() => {
    s.surface(SURFACE.wroughtIron);
    for (const du of [-0.08, 0.08]) faceQuad(s, f, x + du - 0.006, 0, x + du + 0.006, 0.47, 0.024, IRON);
    faceQuad(s, f, x - 0.15, 0.22, x + 0.15, 0.24, 0.025, IRON);
    s.surface(SURFACE.plain);
  });
  anchors.lights!.push([x, 0.3, face + 0.08]);
}

/** The Glassworks. */
function glassworks(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 2];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 172);
  const { s, anchors } = start(opts);
  const lights = anchors.lights!;
  const brick = vary(palette2.bricks[Math.floor(rnd() * palette2.bricks.length)]!, rnd, 0.4);
  const coneBrick = vary(palette2.bricks[Math.floor(rnd() * palette2.bricks.length)]!, rnd, 0.8);
  const slate = vary(palette.roofSlate, rnd, 0.6);
  const doorHex = vary(palette2.doors[[0, 1, 3][Math.floor(rnd() * 3)]!]!, rnd, 0.4);
  const doorU = ex + 0.5;
  const x0 = 0.14;
  const x1 = 1.82;
  const z0 = 0.3;
  const z1 = d - 0.5;
  shell(s, {
    lot: [w, d],
    x0,
    z0,
    x1,
    z1,
    base: 0.1,
    wallH: 0.96,
    wall: 'brick',
    wallColor: brick,
    trim: palette.timber,
    noDownpipe: true,
    roof: { shape: 'gable', material: 'slate', color: slate, rise: 0.56, overhang: 0.08, ridgeAlongX: true },
    rnd,
  });
  const front: Face = { dir: 'z+', plane: z1 };
  const round: WindowStyle = { ...WORKS_WINDOW, arch: true, panes: [3, 2] };
  const big = (f: Face, u: number): void => {
    windowPart(s, f, u, 0.52, 0.3, 0.42, round, rnd, lights, 0.012);
    // The shared far window is square: give it back its round head.
    s.levels(
      () => undefined,
      () => {
        s.glow(1).surface(SURFACE.glass);
        halfDisc(s, f, u, 0.73, 0.15, 0.038, palette.windowDay);
        s.glow(0).surface(SURFACE.plain);
      },
    );
  };
  for (const u of [0.46, 0.98]) big(front, u);
  for (const u of [0.5, 1.1]) big({ dir: 'z-', plane: z0 }, u);
  big({ dir: 'x-', plane: x0 }, (z0 + z1) / 2);
  doorPart(s, front, doorU, 0.34, 0.6, doorHex, palette.stone, 'arched', 0.012);
  glassCone(s, w - 0.74, 0.82, coneBrick, rnd, anchors);

  s.detail(() => {
    groundPatch(s, 0.1, z1, 1.2, d - 0.06, vary(0xbfa983, rnd, 0.3), rnd);
    // A rack of new panes leaning in the sun.
    const za = d - 0.3;
    s.surface(SURFACE.woodGrain);
    // The legs start a hair up: a tilted beam's end would dip into the ground.
    for (const x of [0.22, 0.92]) {
      beam(s, [x, 0.012, za + 0.2], [x, 0.4, za + 0.02], 0.014, palette.timber);
      beam(s, [x, 0.012, za - 0.12], [x, 0.4, za + 0.02], 0.014, palette.timber);
    }
    beam(s, [0.2, 0.4, za + 0.02], [0.94, 0.4, za + 0.02], 0.014, palette.timber);
    beam(s, [0.2, 0.04, za + 0.19], [0.94, 0.04, za + 0.19], 0.014, palette.timber);
    for (let i = 0; i < 3; i++) {
      const a = 0.26 + i * 0.22;
      const tint = vary(0xaed3cf, rnd, 1);
      s.surface(SURFACE.glass);
      panel(
        s,
        [a, 0.04, za + 0.19],
        [a + 0.18, 0.04, za + 0.19],
        [a + 0.18, 0.38, za + 0.05],
        [a, 0.38, za + 0.05],
        tint,
      );
      s.surface(SURFACE.plain);
      beam(s, [a + 0.02, 0.09, za + 0.175], [a + 0.1, 0.34, za + 0.075], 0.004, 0xf4f9fa);
    }
    // A crate of green and brown bottles.
    const cx = 1.92;
    const cz = d - 0.22;
    s.surface(SURFACE.woodGrain);
    s.box(cx - 0.11, 0, cz - 0.09, cx + 0.11, 0.09, cz + 0.09, vary(palette.wood, rnd, 0.5));
    s.surface(SURFACE.glass);
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 2; k++) {
        const bx = cx - 0.065 + i * 0.065;
        const bz = cz - 0.038 + k * 0.076;
        const hex = vary(rnd() < 0.5 ? 0x3f7a4c : 0x7a4f2a, rnd, 0.6);
        s.cylinder(bx, bz, 0.024, 0.024, 0.09, 0.15, hex, 6);
        s.cylinder(bx, bz, 0.011, 0.011, 0.15, 0.19, hex, 5);
      }
    s.surface(SURFACE.plain);
    heap(s, w - 0.3, d - 0.28, 0.2, 0.15, 0xcdb37c, rnd);
    lights.push(wallLantern(s, facePoint(front, doorU + 0.25, 0.62, 0.012), [0, 0, 1]));
  });
  return { s, anchors };
}

/** The sawtooth roof: a slate slope climbing to a steep glazed face, bay after bay. */
function northLights(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  rise: number,
  brick: number,
  slate: number,
): void {
  const bays = 3;
  const bw = (x1 - x0) / bays;
  for (let i = 0; i < bays; i++) {
    const a = x0 + i * bw;
    const b = a + bw;
    const top = b - 0.14;
    s.essential(() => {
      s.surface(SURFACE.slate).jitter(0.03);
      s.quad([a, y, z0], [a, y, z1], [top, y + rise, z1], [top, y + rise, z0], slate, [-1, 1, 0]);
      s.surface(SURFACE.brick);
      for (const z of [z0, z1])
        s.tri([a, y, z], [b, y, z], [top, y + rise, z], brick, [0, 0, z === z0 ? -1 : 1]);
      // The glazed face: a soft glow, not a lantern the size of a wall.
      s.glow(SOFT_GLOW).surface(SURFACE.glass).jitter(0);
      s.quad([b, y, z0], [b, y, z1], [top, y + rise, z1], [top, y + rise, z0], 0x9fc0cc, [1, 0.3, 0]);
      s.glow(0).surface(SURFACE.plain);
    });
    s.nearOnly(() => {
      const n = 6;
      for (let k = 0; k <= n; k++) {
        const z = z0 + 0.02 + ((z1 - z0 - 0.04) * k) / n;
        beam(s, [b + 0.006, y + 0.01, z], [top + 0.006, y + rise, z], 0.008, palette.white);
      }
      // Ridge, gutter and the stone coping up each gable.
      beam(s, [top, y + rise, z0], [top, y + rise, z1], 0.022, IRON);
      beam(s, [b, y + 0.012, z0], [b, y + 0.012, z1], 0.018, IRON);
      s.surface(SURFACE.stone);
      for (const z of [z0, z1]) {
        beam(s, [a, y + 0.005, z], [top, y + rise, z], 0.018, palette.stone);
        beam(s, [top, y + rise, z], [b, y + 0.005, z], 0.018, palette.stone);
      }
      s.surface(SURFACE.plain);
    });
  }
}

/** The shop window with the press standing in it, black iron against the lamplight. */
function pressWindow(s: ShapeBuilder, f: Face, u0: number, u1: number, rnd: () => number): void {
  const y0 = 0.19;
  const y1 = 0.77;
  s.essential(() => {
    s.surface(SURFACE.stone);
    faceQuad(s, f, u0 - 0.045, y0 - 0.04, u1 + 0.045, y1 + 0.045, 0.014, palette.stone);
    s.glow(1).surface(SURFACE.glass);
    faceQuad(s, f, u0, y0, u1, y1, 0.02, 0xd8bd86);
    s.glow(0).surface(SURFACE.wroughtIron);
    const c = u0 + 0.28;
    faceQuad(s, f, c - 0.17, y0 + 0.1, c + 0.17, y0 + 0.19, 0.026, IRON);
    for (const du of [-0.14, 0.14])
      faceQuad(s, f, c + du - 0.025, y0, c + du + 0.025, y1 - 0.09, 0.028, IRON);
    faceQuad(s, f, c - 0.18, y1 - 0.16, c + 0.18, y1 - 0.09, 0.029, IRON);
    faceRing(s, f, u1 - 0.14, y0 + 0.24, 0.075, 0.11, 0.028, IRON);
    s.surface(SURFACE.plain);
  });
  s.nearOnly(() => {
    const c = u0 + 0.28;
    s.surface(SURFACE.wroughtIron);
    faceBar(s, f, c, y1 - 0.16, c, y0 + 0.2, 0.022, 0.03, IRON);
    faceBar(s, f, c, y1 - 0.2, c + 0.2, y1 - 0.24, 0.01, 0.031, IRON);
    const wu = u1 - 0.14;
    const wy = y0 + 0.24;
    faceBar(s, f, wu - 0.08, wy, wu + 0.08, wy, 0.009, 0.031, IRON);
    faceBar(s, f, wu, wy - 0.08, wu, wy + 0.08, 0.009, 0.031, IRON);
    s.surface(SURFACE.plain);
    // Reams on the floor and a fresh sheet on the bed.
    for (let i = 0; i < 4; i++) {
      const y = y0 + i * 0.034;
      const du = (rnd() - 0.5) * 0.02;
      faceQuad(s, f, u1 - 0.22 + du, y + 0.004, u1 - 0.06 + du, y + 0.032, 0.033, palette.paper);
    }
    faceQuad(s, f, c - 0.1, y0 + 0.19, c + 0.1, y0 + 0.21, 0.033, palette.paper);
    // Glazing bars and the sill.
    for (const u of [u0 + (u1 - u0) / 3, u0 + ((u1 - u0) * 2) / 3])
      faceQuad(s, f, u - 0.006, y0, u + 0.006, y1, 0.036, palette.white);
    faceQuad(s, f, u0, y1 - 0.07, u1, y1 - 0.055, 0.036, palette.white);
    s.surface(SURFACE.stone);
    faceBox(s, f, u0 - 0.05, y0 - 0.06, 0, u1 + 0.05, y0, 0.06, palette.stone);
    s.surface(SURFACE.plain);
  });
}

/** A bundle of newspapers, tied crosswise. */
function bundle(s: ShapeBuilder, x: number, y: number, z: number, rnd: () => number): void {
  s.box(x - 0.07, y, z - 0.05, x + 0.07, y + 0.07, z + 0.05, vary(0xe4ddca, rnd, 0.8));
  s.box(x - 0.008, y, z - 0.052, x + 0.008, y + 0.072, z + 0.052, 0x5a4434);
  s.box(x - 0.072, y, z - 0.008, x + 0.072, y + 0.073, z + 0.008, 0x5a4434);
}

/** The Printing Press. */
function printingPress(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 2];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd } = streams(opts, 173);
  const { s, anchors } = start(opts);
  const lights = anchors.lights!;
  const brick = vary(palette2.bricks[Math.floor(rnd() * palette2.bricks.length)]!, rnd, 0.4);
  const slate = vary(palette.roofSlate, rnd, 0.6);
  const paint = [0x34506a, 0x3e5e4e, 0x7a352e][Math.floor(rnd() * 3)]!;
  const doorU = ex + 0.5;
  const x0 = 0.14;
  const x1 = w - 0.14;
  const z0 = 0.22;
  const z1 = d - 0.45;
  const base = 0.1;
  const top = 1.62;
  foundationPart(s, x0 - 0.04, z0 - 0.04, x1 + 0.04, z1 + 0.04, base);
  wallsOf(s, {
    material: 'brick',
    x0,
    z0,
    x1,
    z1,
    y0: base,
    y1: top,
    color: brick,
    trim: palette.timber,
    rnd,
  });
  // The roof sits behind a stone cornice.
  s.essential(() => {
    s.surface(SURFACE.stone);
    s.box(x0 - 0.04, top - 0.03, z0 - 0.04, x1 + 0.04, top + 0.04, z1 + 0.04, palette.stone);
    s.surface(SURFACE.plain);
  });
  northLights(s, x0, z0, x1, z1, top + 0.04, 0.5, brick, slate);

  const front: Face = { dir: 'z+', plane: z1 };
  const pane = (f: Face, u: number, y: number, pw: number, ph: number): void =>
    windowPart(s, f, u, y, pw, ph, WORKS_WINDOW, rnd, lights, 0.012);
  for (let i = 0; i < 5; i++) pane(front, 0.45 + i * 0.525, 1.27, 0.24, 0.3);
  for (const u of [0.45, 0.99]) pane(front, u, 0.47, 0.32, 0.4);
  for (let i = 0; i < 5; i++) pane({ dir: 'z-', plane: z0 }, 0.45 + i * 0.525, 1.19, 0.24, 0.3);
  for (let i = 0; i < 4; i++) pane({ dir: 'z-', plane: z0 }, 0.55 + i * 0.63, 0.5, 0.28, 0.34);
  for (const y of [0.5, 1.19])
    for (const u of [z0 + 0.34, z1 - 0.34]) pane({ dir: 'x-', plane: x0 }, u, y, 0.22, 0.32);
  for (const u of [z0 + 0.34, z1 - 0.34]) pane({ dir: 'x+', plane: x1 }, u, 1.19, 0.22, 0.32);

  doorPart(s, front, doorU, 0.36, 0.6, paint, palette.stone, 'double', 0.012);
  pressWindow(s, front, 1.92, 2.72, rnd);
  // The painted fascia and its sheet of a sign.
  s.essential(() => {
    faceQuad(s, front, x0 + 0.06, 0.83, x1 - 0.06, 1.01, 0.018, paint);
  });
  signBoard(s, front, 2.32, 0.92, 0.62, 0.018, anchors);
  const sheet = hangingSign(s, front, x0 + 0.04, 1.14, palette.paper, (b, c) => {
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++)
        b.box(
          c[0] + side * 0.016,
          c[1] + 0.05 - i * 0.035,
          c[2] - 0.09,
          c[0] + side * 0.02,
          c[1] + (i === 0 ? 0.075 : 0.062) - i * 0.035,
          c[2] + 0.09,
          IRON,
        );
  });
  lights.push([sheet.center[0], sheet.center[1], sheet.center[2]]);

  anchors.smoke!.push(chimneyPart(s, 0.5, z0 + 0.24, top, 2.34, brick));

  s.detail(() => {
    groundPatch(s, 0.1, z1, w - 0.1, d - 0.06, vary(palette2.flags, rnd, 0.3), rnd);
    bundle(s, 1.96, 0, z1 + 0.11, rnd);
    bundle(s, 2.12, 0, z1 + 0.13, rnd);
    bundle(s, 2.03, 0.072, z1 + 0.11, rnd);
    bundle(s, 1.12, 0, z1 + 0.1, rnd);
    handCart(s, 2.56, d - 0.3, rnd, () => {
      for (const [dx, y, dz] of [
        [-0.06, 0.14, -0.06],
        [0.06, 0.14, 0.02],
        [-0.01, 0.21, -0.03],
      ] as const) {
        const x = 2.56 + dx;
        const z = d - 0.3 + dz;
        s.box(x - 0.055, y, z - 0.06, x + 0.055, y + 0.07, z + 0.06, vary(palette.paper, rnd, 0.6));
        s.box(x - 0.012, y, z - 0.062, x + 0.012, y + 0.072, z + 0.062, paint);
      }
    });
    // Bills pasted up the side wall.
    const side: Face = { dir: 'x+', plane: x1 };
    const bills = [0xd1a24a, 0xb2564a, 0x4e7c78, 0xe4ddca, 0x45607a];
    s.surface(SURFACE.cloth);
    for (let i = 0; i < 5; i++) {
      const u = z0 + 0.2 + i * 0.2 + (rnd() - 0.5) * 0.04;
      const y = 0.3 + (i % 2) * 0.14 + (rnd() - 0.5) * 0.05;
      faceQuad(s, side, u - 0.075, y, u + 0.075, y + 0.25, 0.018 + i * 0.001, bills[i]!);
      faceQuad(s, side, u - 0.05, y + 0.18, u + 0.05, y + 0.215, 0.025, IRON);
      faceQuad(s, side, u - 0.05, y + 0.07, u + 0.05, y + 0.085, 0.025, IRON);
    }
    s.surface(SURFACE.plain);
    lights.push(wallLantern(s, facePoint(front, doorU - 0.26, 0.62, 0.012), [0, 0, 1]));
  });
  return { s, anchors };
}

export const steamMillKit = villageKit('steam-mill', [2, 3], [1, 2], steamMill);
export const glassworksKit = villageKit('glassworks', [3, 2], [1, 1], glassworks);
export const printingPressKit = villageKit('printing-press', [3, 2], [1, 1], printingPress);
