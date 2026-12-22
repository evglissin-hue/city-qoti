// A Town's services (docs/spec/18-eras.md): the clinic behind its herb garden, the library's
// reading room under a lantern, and the post office with its pillar box.
import { mixHex, seeded, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { beam, cylZ } from '../shapes';
import { SURFACE } from '../surface';
import { shell, type Built } from './buildings';
import {
  chimneyPart,
  claddingDepth,
  doorPart,
  faceBox,
  facePoint,
  faceQuad,
  hangingSign,
  kitBuilder,
  outwardOf,
  wallSurface,
  windowPart,
  type Face,
  type WallMaterial,
  type WindowStyle,
} from './parts';
import { cupola, footFlowers, pigeonLoft, wallGable } from './landmark';
import { bench, groundPatch } from './props';
import { customOf, roofColor, streams, type Custom } from './style';
import type { KitAnchors, KitBuildOptions } from './types';
import { villageKit } from './village';

const IRON = 0x33363b;
const BRASS = 0xc9a24a;
const PAPER = 0xf4ecdd;
const CANVAS = 0xc7b58d;
const GREEN = 0x2f6b47;
const POST_RED = 0xa8352c;
const POST_GREEN = 0x2f5a3a;
const LAMP_GREEN = 0x4f9a6a;

function start(opts?: KitBuildOptions): Built {
  return { s: kitBuilder(opts), anchors: { smoke: [], lights: [] } };
}

/** The roof the town's services wear: slate unless the player chose otherwise. */
function roofOf(
  c: Custom,
  rnd: () => number,
): { material: 'tile' | 'slate' | 'thatch' | 'shingle'; color: number } {
  const material = c.roofMaterial ?? 'slate';
  const fallback = material === 'slate' ? palette2.slates[0]! : undefined;
  return { material, color: vary(roofColor(c, material, fallback), rnd, 0.3) };
}

/** A box's four sides and top, never its bottom: for things that stand on the ground. */
function standing(
  s: ShapeBuilder,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  hex: number,
): void {
  s.box(x0, y0, z0, x1, y1, z1, hex, 'b');
}

/**
 * A low stone wall with iron palings and a rail along it. Far off only the wall shows: the
 * palings are thinner than a pixel there.
 */
function fence(s: ShapeBuilder, a: [number, number], b: [number, number]): void {
  const along = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
  const x0 = Math.min(a[0], b[0]) - (along ? 0 : 0.03);
  const x1 = Math.max(a[0], b[0]) + (along ? 0 : 0.03);
  const z0 = Math.min(a[1], b[1]) - (along ? 0.03 : 0);
  const z1 = Math.max(a[1], b[1]) + (along ? 0.03 : 0);
  s.surface(SURFACE.stone);
  standing(s, x0, 0, z0, x1, 0.09, z1, palette2.stones[2]!);
  s.nearOnly(() => {
    const len = along ? x1 - x0 : z1 - z0;
    const n = Math.max(2, Math.round(len / 0.095));
    s.surface(SURFACE.wroughtIron);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = a[0] + (b[0] - a[0]) * t;
      const z = a[1] + (b[1] - a[1]) * t;
      s.box(x - 0.007, 0.09, z - 0.007, x + 0.007, 0.23, z + 0.007, IRON, 'b');
    }
    beam(s, [a[0], 0.2, a[1]], [b[0], 0.2, b[1]], 0.008, IRON);
  });
  s.surface(SURFACE.plain);
}

/** A stone gate pier with a cap. */
function pier(s: ShapeBuilder, x: number, z: number, h: number): void {
  s.surface(SURFACE.stone);
  standing(s, x - 0.05, 0, z - 0.05, x + 0.05, h, z + 0.05, palette2.stones[0]!);
  standing(s, x - 0.065, h, z - 0.065, x + 0.065, h + 0.035, z + 0.065, palette2.stones[1]!);
  s.surface(SURFACE.plain);
}

/**
 * A lamp's glass with its cap, burning every night. Far off it is two crossed cards, since a
 * box that small would drop out and the town would lose its light.
 */
function lampGlass(s: ShapeBuilder, x: number, y: number, z: number, hex: number, anchors: KitAnchors): void {
  const r = 0.035;
  const h = 0.085;
  s.levels(
    () => {
      s.glow(2).surface(SURFACE.glass);
      s.cylinder(x, z, r * 0.7, r, y, y + h, hex, 6);
      s.glow(0).surface(SURFACE.wroughtIron);
      s.cylinder(x, z, r * 1.35, 0.008, y + h, y + h + 0.04, IRON, 6);
      s.surface(SURFACE.plain);
    },
    () => {
      s.glow(2).surface(SURFACE.glass);
      s.quad([x - r, y, z], [x + r, y, z], [x + r, y + h, z], [x - r, y + h, z], hex, [0, 0, 1]);
      s.quad([x, y, z - r], [x, y, z + r], [x, y + h, z + r], [x, y + h, z - r], hex, [1, 0, 0]);
      s.glow(0).surface(SURFACE.plain);
    },
  );
  anchors.lights!.push([x, y + h / 2, z]);
}

/** A round-headed window: glass, glazing bars, a dressed stone arch with its keystone, and a sill. */
function roundWindow(
  s: ShapeBuilder,
  f: Face,
  u: number,
  sill: number,
  spring: number,
  w: number,
  stone: number,
  frame: number,
  o: number,
  anchors: KitAnchors,
): void {
  const r = w / 2;
  const out = outwardOf(f);
  const at = (a: number, rad: number, off: number): V3 =>
    facePoint(f, u + Math.cos(a) * rad, spring + Math.sin(a) * rad, off);
  const glass = (seg: number): void => {
    s.glow(1).surface(SURFACE.glass);
    faceQuad(s, f, u - r, sill, u + r, spring, o + 0.008, palette.windowDay);
    for (let i = 0; i < seg; i++)
      s.tri(
        facePoint(f, u, spring, o + 0.008),
        at((i / seg) * Math.PI, r, o + 0.008),
        at(((i + 1) / seg) * Math.PI, r, o + 0.008),
        palette.windowDay,
        out,
      );
    s.glow(0).surface(SURFACE.plain);
  };
  /** The arch ring from radius r to r + t, at offset off. */
  const ring = (seg: number, t: number, off: number, hex: number): void => {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI;
      const a1 = ((i + 1) / seg) * Math.PI;
      s.quad(at(a0, r, off), at(a0, r + t, off), at(a1, r + t, off), at(a1, r, off), hex, out);
    }
  };
  s.levels(
    () => {
      glass(7);
      s.surface(SURFACE.plain);
      const bar = o + 0.014;
      faceQuad(s, f, u - 0.008, sill, u + 0.008, spring + r - 0.01, bar, frame);
      for (let k = 1; k < 4; k++) {
        const y = sill + ((spring - sill) * k) / 3;
        if (k < 3) faceQuad(s, f, u - r, y - 0.007, u + r, y + 0.007, bar, frame);
        else faceQuad(s, f, u - r, spring - 0.009, u + r, spring + 0.009, bar, frame);
      }
      s.surface(SURFACE.stone);
      for (const side of [-1, 1])
        faceBox(
          s,
          f,
          u + side * r - (side < 0 ? 0.035 : 0),
          sill,
          o,
          u + side * r + (side < 0 ? 0 : 0.035),
          spring,
          o + 0.024,
          stone,
          true,
        );
      ring(7, 0.042, o + 0.024, stone);
      faceBox(s, f, u - 0.025, spring + r - 0.01, o, u + 0.025, spring + r + 0.065, o + 0.035, stone, true);
      faceBox(s, f, u - r - 0.055, sill - 0.04, o, u + r + 0.055, sill, o + 0.055, stone, true);
      s.surface(SURFACE.plain);
    },
    () => {
      glass(3);
      s.surface(SURFACE.stone);
      ring(3, 0.042, o + 0.012, stone);
      s.surface(SURFACE.plain);
    },
  );
  anchors.lights!.push(facePoint(f, u, (sill + spring) / 2, o + 0.05));
}

// --- Clinic ----------------------------------------------------------------------------------------

/** One herb bed: dark earth in a timber edging with rows of greens and lavender. */
function herbBed(s: ShapeBuilder, x0: number, z0: number, x1: number, z1: number, rnd: () => number): void {
  s.surface(SURFACE.timber);
  standing(s, x0, 0, z0, x1, 0.04, z1, palette.darkWood);
  s.surface(SURFACE.dirt);
  s.quad(
    [x0 + 0.02, 0.043, z0 + 0.02],
    [x1 - 0.02, 0.043, z0 + 0.02],
    [x1 - 0.02, 0.043, z1 - 0.02],
    [x0 + 0.02, 0.043, z1 - 0.02],
    palette.soil,
    [0, 1, 0],
  );
  s.surface(SURFACE.leaf);
  const rows = 3;
  const colors = [0x6f9a4a, 0x8f7fbd, 0x86ab58];
  for (let k = 0; k < rows; k++) {
    const z = z0 + ((z1 - z0) * (k + 0.5)) / rows;
    const hex = colors[k]!;
    const n = Math.max(3, Math.round((x1 - x0) / 0.12));
    s.levels(
      () => {
        for (let i = 0; i < n; i++) {
          const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
          const tall = k === 1;
          s.blob(x, 0.09, z, 0.058, tall ? 0.062 : 0.042, 0.055, vary(hex, rnd, 0.8), 0, rnd, 0.35);
        }
      },
      () => standing(s, x0 + 0.04, 0.04, z - 0.04, x1 - 0.04, 0.09, z + 0.04, hex),
    );
  }
  s.surface(SURFACE.plain);
}

/** A stretcher on two spoked wheels, with a blanket and pillow, standing along x. */
function handAmbulance(s: ShapeBuilder, x: number, z: number): void {
  const L = 0.24;
  s.surface(SURFACE.cloth);
  standing(s, x - L, 0.17, z - 0.085, x + L, 0.205, z + 0.085, CANVAS);
  s.surface(SURFACE.cloth);
  standing(s, x - L + 0.02, 0.205, z - 0.075, x + 0.06, 0.235, z + 0.075, 0x8d3f38);
  standing(s, x + 0.12, 0.205, z - 0.06, x + L - 0.03, 0.245, z + 0.06, PAPER);
  s.surface(SURFACE.woodGrain);
  for (const side of [-1, 1])
    beam(
      s,
      [x - L - 0.08, 0.19, z + side * 0.09],
      [x + L + 0.08, 0.19, z + side * 0.09],
      0.011,
      palette.wood,
    );
  for (const a of [-L + 0.03, L - 0.03]) beam(s, [x + a, 0, z], [x + a, 0.17, z], 0.012, palette.timber);
  for (const side of [-1, 1]) {
    const zz = z + side * 0.11;
    s.surface(SURFACE.wroughtIron);
    cylZ(s, zz - 0.009, zz + 0.009, x, 0.095, 0.095, IRON, 10);
    s.surface(SURFACE.paintedWood);
    cylZ(s, zz + side * 0.009 - 0.002, zz + side * 0.009 + 0.002, x, 0.095, 0.072, CANVAS, 10);
    s.nearOnly(() => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        const dx = Math.cos(a) * 0.07;
        const dy = Math.sin(a) * 0.07;
        const at = zz + side * 0.013;
        beam(s, [x - dx, 0.095 - dy, at], [x + dx, 0.095 + dy, at], 0.006, IRON);
      }
    });
  }
  s.surface(SURFACE.plain);
}

/** A white board carrying a green cross, flat on a face. */
function crossBoard(s: ShapeBuilder, f: Face, u: number, y: number, o: number): void {
  s.surface(SURFACE.plain);
  faceBox(s, f, u - 0.17, y - 0.17, o, u + 0.17, y + 0.17, o + 0.025, palette.timber, true);
  faceBox(s, f, u - 0.148, y - 0.148, o + 0.025, u + 0.148, y + 0.148, o + 0.032, PAPER, true);
  faceQuad(s, f, u - 0.042, y - 0.115, u + 0.042, y + 0.115, o + 0.035, GREEN);
  faceQuad(s, f, u - 0.115, y - 0.042, u + 0.115, y + 0.042, o + 0.036, GREEN);
  s.surface(SURFACE.plain);
}

/** The clinic. */
/** A round window in a ring of cut stone, lit in the evenings. */
function bullseye(
  s: ShapeBuilder,
  f: Face,
  u: number,
  y: number,
  r: number,
  o: number,
  stone: number,
  anchors: KitAnchors,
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
  anchors.lights!.push(facePoint(f, u, y, o + 0.05));
}

function clinic(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd, look } = streams(opts, 181);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const x0 = 0.28;
  const x1 = w - 0.28;
  const z0 = 0.2;
  const z1 = d - 1.15;
  const base = 0.1;
  const paleBrick = look() < 0.22;
  const wall: WallMaterial = paleBrick ? 'brick' : 'stucco';
  const wallColor = c.wall ?? vary(paleBrick ? 0xc59174 : look() < 0.6 ? 0xefe4cc : 0xecdcb4, rnd, 0.25);
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base,
    wallH: 1.55,
    wall,
    wallColor,
    trim: palette.timber,
    roof: { shape: 'hip', ...roofOf(c, rnd), rise: 0.72, overhang: 0.13, ridgeAlongX: true },
    rnd,
  });
  const stone = palette2.stones[1]!;
  const front: Face = { dir: 'z+', plane: z1 };
  const o = claddingDepth(wall);
  const doorU = ex + 0.5;
  const cu = w / 2;
  // The string course between the floors, all round.
  s.surface(SURFACE.stone);
  s.box(x0 - 0.035, 0.89, z0 - 0.035, x1 + 0.035, 0.94, z1 + 0.035, stone);
  s.surface(SURFACE.plain);
  doorPart(s, front, doorU, 0.32, 0.62, c.accent ?? 0x3f7a62, palette.white, 'panel', o);
  const style: WindowStyle = { frame: palette.white, shutter: null, box: false, flowers: [], sill: stone };
  const bays = [-2, -1, 0, 1, 2].map((k) => cu + k * 0.46);
  for (const u of bays) {
    if (Math.abs(u - doorU) > 0.3) windowPart(s, front, u, 0.54, 0.22, 0.38, style, rnd, anchors.lights, o);
    if (Math.abs(u - cu) > 0.1) windowPart(s, front, u, 1.28, 0.22, 0.29, style, rnd, anchors.lights, o);
  }
  crossBoard(s, front, cu, 1.28, o);
  // The matron's gable over the door, with a round window she sees the whole street from, and the bell
  // for the doctor in a louvered turret behind it.
  const own = seeded((opts?.seed ?? 1) * 4211 + 181);
  const half = (sh.roof.z1 - sh.roof.z0) / 2;
  const peak = sh.top + 0.62;
  wallGable(
    s,
    front,
    {
      u: cu,
      w: 0.86,
      foot: sh.top - 0.12,
      plate: sh.top + 0.12,
      peak,
      back: half * ((peak - sh.roof.y0) / (sh.roof.y1 - sh.roof.y0)) + 0.06,
      surface: wallSurface(wall),
      color: wallColor,
      stone,
      trim: palette.timber,
      roofMaterial: sh.roof.material,
      roofColor: sh.roof.color,
    },
    own,
  );
  bullseye(s, front, cu, sh.top + 0.26, 0.105, 0.036, stone, anchors);
  cupola(s, cu, (z0 + z1) / 2, sh.ridge - 0.06, 0.105, 0.24, palette.white, 0x74a08f, 'slate', own);
  footFlowers(s, front, x0 + 0.1, doorU - 0.42, [0x9a82c4, 0xf4ecdd, 0xe58fb0], own);
  footFlowers(s, front, doorU + 0.42, x1 - 0.1, [0x9a82c4, 0xf4ecdd, 0xe58fb0], own);
  const zb: Face = { dir: 'z-', plane: z0 };
  for (const u of [cu - 0.8, cu, cu + 0.8])
    for (const [y, h] of [
      [0.54, 0.36],
      [1.28, 0.29],
    ] as const)
      windowPart(s, zb, u, y, 0.22, h, style, rnd, anchors.lights, o);
  for (const f of [
    { dir: 'x+', plane: x1 },
    { dir: 'x-', plane: x0 },
  ] as Face[])
    for (const u of [z0 + 0.42, z1 - 0.42])
      for (const [y, h] of [
        [0.54, 0.36],
        [1.28, 0.29],
      ] as const)
        windowPart(s, f, u, y, 0.22, h, style, rnd, anchors.lights, o);

  // The porch: a flat stone hood on two slim columns, one step up.
  const porch = z1 + 0.27;
  s.surface(SURFACE.stone);
  standing(s, doorU - 0.31, 0, z1, doorU + 0.31, 0.04, porch + 0.05, palette2.stones[0]!);
  for (const side of [-1, 1]) {
    const x = doorU + side * 0.245;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        standing(s, x - 0.038, 0.04, porch - 0.075, x + 0.038, 0.09, porch + 0.001, stone);
        s.cylinder(x, porch - 0.037, 0.028, 0.024, 0.09, 0.81, PAPER, 8);
        standing(s, x - 0.038, 0.81, porch - 0.075, x + 0.038, 0.85, porch + 0.001, stone);
      },
      () => standing(s, x - 0.028, 0.04, porch - 0.065, x + 0.028, 0.85, porch - 0.009, PAPER),
    );
  }
  s.surface(SURFACE.stone);
  s.box(doorU - 0.33, 0.85, z1, doorU + 0.33, 0.93, porch + 0.04, stone);
  s.box(doorU - 0.36, 0.93, z1, doorU + 0.36, 0.965, porch + 0.07, palette2.stones[0]!);
  s.surface(SURFACE.plain);
  s.occlude(doorU - 0.3, 0, z1, doorU + 0.3, 0.84, porch, 0.1, 0.1);

  // Chimneys at either end of the ridge.
  if (c.chimney ?? true)
    for (const x of [x0 + 0.36, x1 - 0.36])
      anchors.smoke!.push(
        chimneyPart(s, x, (z0 + z1) / 2, sh.top, sh.ridge + 0.08, palette2.chimney, false, 2),
      );

  // The physic garden behind railings, a path to the door down the middle.
  const fz = d - 0.14;
  const gate = 0.25;
  s.detail(() => {
    groundPatch(s, 0.1, z1 + 0.05, w - 0.1, fz, vary(0xcdbd9c, rnd, 0.2), rnd);
  });
  s.surface(SURFACE.stone);
  s.quad(
    [doorU - 0.17, 0.014, z1 + 0.05],
    [doorU + 0.17, 0.014, z1 + 0.05],
    [doorU + 0.17, 0.014, d - 0.1],
    [doorU - 0.17, 0.014, d - 0.1],
    palette2.stones[0]!,
    [0, 1, 0],
  );
  s.surface(SURFACE.plain);
  fence(s, [0.12, fz], [doorU - gate, fz]);
  fence(s, [doorU + gate, fz], [w - 0.12, fz]);
  fence(s, [0.12, z1 + 0.1], [0.12, fz]);
  fence(s, [w - 0.12, z1 + 0.1], [w - 0.12, fz]);
  pier(s, doorU - gate, fz, 0.3);
  pier(s, doorU + gate, fz, 0.3);
  // The doctor's lamp on the gate pier.
  s.surface(SURFACE.wroughtIron);
  s.levels(
    () => beam(s, [doorU + gate, 0.33, fz], [doorU + gate, 0.55, fz], 0.011, IRON),
    () => undefined,
  );
  s.surface(SURFACE.plain);
  lampGlass(s, doorU + gate, 0.55, fz, LAMP_GREEN, anchors);
  const bedZ0 = z1 + 0.4;
  const bedZ1 = fz - 0.1;
  herbBed(s, 0.24, bedZ0, doorU - 0.32, bedZ1, rnd);
  herbBed(s, doorU + 0.32, bedZ0, w - 0.24, bedZ1, rnd);
  s.detail(() => {
    bench(s, 0.62, z1 + 0.19, true, rnd);
    handAmbulance(s, w - 0.66, z1 + 0.22);
  });
  return { s, anchors };
}

// --- Library -------------------------------------------------------------------------------------

/** A lamp standard: a slim iron post with a lit lantern on top. */
function lampStandard(s: ShapeBuilder, x: number, z: number, anchors: KitAnchors): void {
  s.surface(SURFACE.wroughtIron);
  s.cylinder(x, z, 0.045, 0.03, 0, 0.06, IRON, 6);
  s.levels(
    () => beam(s, [x, 0.06, z], [x, 0.56, z], 0.013, IRON),
    () => s.box(x - 0.013, 0.06, z - 0.013, x + 0.013, 0.56, z + 0.013, IRON),
  );
  s.surface(SURFACE.plain);
  lampGlass(s, x, 0.56, z, 0xf1ddb0, anchors);
}

/** A notice board on two posts under a little cap, pinned with bills. */
function noticeBoard(s: ShapeBuilder, x: number, z: number): void {
  s.surface(SURFACE.woodGrain);
  for (const dx of [-0.2, 0.2])
    standing(s, x + dx - 0.015, 0, z - 0.015, x + dx + 0.015, 0.45, z + 0.015, palette.timber);
  standing(s, x - 0.23, 0.2, z - 0.02, x + 0.23, 0.46, z + 0.02, palette.darkWood);
  standing(s, x - 0.26, 0.46, z - 0.035, x + 0.26, 0.49, z + 0.035, palette.timber);
  s.nearOnly(() => {
    const f: Face = { dir: 'z+', plane: z + 0.02 };
    s.surface(SURFACE.plain);
    faceQuad(s, f, x - 0.17, 0.26, x - 0.03, 0.43, 0.004, PAPER);
    faceQuad(s, f, x + 0.0, 0.3, x + 0.09, 0.43, 0.004, 0xe8cf8f);
    faceQuad(s, f, x + 0.1, 0.24, x + 0.19, 0.38, 0.004, 0xd9d4c2);
  });
  s.surface(SURFACE.plain);
}

/** A hand cart of books: a tray of spines on two wheels, with a handle. */
function bookBarrow(s: ShapeBuilder, x: number, z: number, rnd: () => number): void {
  s.surface(SURFACE.woodGrain);
  standing(s, x - 0.2, 0.12, z - 0.09, x + 0.2, 0.16, z + 0.09, palette.wood);
  for (const side of [-1, 1])
    standing(
      s,
      x - 0.2,
      0.16,
      z + side * 0.085 - 0.008,
      x + 0.2,
      0.19,
      z + side * 0.085 + 0.008,
      palette.darkWood,
    );
  beam(s, [x - 0.2, 0.15, z], [x - 0.32, 0.22, z], 0.012, palette.timber);
  beam(s, [x - 0.14, 0, z], [x - 0.14, 0.12, z], 0.012, palette.timber);
  for (const side of [-1, 1]) {
    s.surface(SURFACE.wroughtIron);
    cylZ(s, z + side * 0.105 - 0.008, z + side * 0.105 + 0.008, x + 0.09, 0.08, 0.08, IRON, 8);
    s.surface(SURFACE.woodGrain);
    cylZ(s, z + side * 0.114 - 0.002, z + side * 0.114 + 0.002, x + 0.09, 0.08, 0.055, palette.wood, 8);
  }
  s.surface(SURFACE.paintedWood);
  const spines = [0x9c4f43, 0x45607a, 0x4e7c78, 0xd1a24a, 0x7a5468, 0x6f8b68];
  s.levels(
    () => {
      let at = x - 0.185;
      for (let i = 0; at < x + 0.17; i++) {
        const wide = 0.022 + rnd() * 0.012;
        const h = 0.07 + rnd() * 0.035;
        standing(
          s,
          at,
          0.16,
          z - 0.06,
          at + wide,
          0.16 + h,
          z + 0.06,
          spines[(i + Math.floor(rnd() * 2)) % spines.length]!,
        );
        at += wide + 0.003;
      }
    },
    () => {
      standing(s, x - 0.185, 0.16, z - 0.06, x, 0.25, z + 0.06, spines[0]!);
      standing(s, x, 0.16, z - 0.06, x + 0.18, 0.245, z + 0.06, spines[1]!);
    },
  );
  s.surface(SURFACE.plain);
}

/** A tall double door in a stone case, at height `y` above the steps. */
function readingDoor(s: ShapeBuilder, f: Face, u: number, y: number, hex: number, o: number): void {
  const r = 0.18;
  const h = 0.64;
  s.surface(SURFACE.stone);
  faceBox(s, f, u - r - 0.05, y, o, u + r + 0.05, y + h + 0.06, o + 0.022, palette2.stones[0]!, true);
  s.surface(SURFACE.plain);
  s.levels(
    () => {
      for (const side of [-1, 1]) {
        const a = side < 0 ? u - r : u + 0.004;
        const b = side < 0 ? u - 0.004 : u + r;
        faceBox(s, f, a, y, o + 0.022, b, y + h, o + 0.034, hex, true);
        const raised = mixHex(hex, 0xffffff, 0.14);
        for (const [p, q] of [
          [0.08, 0.38],
          [0.46, 0.92],
        ] as const)
          faceQuad(s, f, a + 0.025, y + h * p, b - 0.025, y + h * q, o + 0.037, raised);
        const k = facePoint(f, u + side * 0.035, y + h * 0.45, o + 0.042);
        s.blob(k[0], k[1], k[2], 0.012, 0.012, 0.012, BRASS, 0);
      }
    },
    () => faceQuad(s, f, u - r, y, u + r, y + h, o + 0.034, hex),
  );
  s.surface(SURFACE.plain);
}

/** The lantern on the ridge: a drum, eight glass lights lit with the reading room, a copper cap. */
function ridgeLantern(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  cap: number,
  anchors: KitAnchors,
): void {
  const turn = Math.PI / 8;
  s.surface(SURFACE.stone);
  s.cylinder(x, z, 0.29, 0.27, y - 0.2, y + 0.08, palette2.stones[0]!, 8, turn);
  s.cylinder(x, z, 0.3, 0.3, y + 0.08, y + 0.11, palette2.stones[1]!, 8, turn);
  // Panes, lit by the hour as the windows under them are (a flame this size would blaze).
  s.glow(1).surface(SURFACE.glass);
  s.cylinder(x, z, 0.22, 0.22, y + 0.11, y + 0.42, 0xc9d8c9, 8, turn);
  s.glow(0).surface(SURFACE.plain);
  s.nearOnly(() => {
    s.surface(SURFACE.plain);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + turn;
      const px = x + Math.cos(a) * 0.225;
      const pz = z + Math.sin(a) * 0.225;
      beam(s, [px, y + 0.11, pz], [px, y + 0.42, pz], 0.013, PAPER);
    }
    s.cylinder(x, z, 0.235, 0.235, y + 0.3, y + 0.315, PAPER, 8, turn);
  });
  s.surface(SURFACE.zinc);
  s.cylinder(x, z, 0.28, 0.28, y + 0.42, y + 0.46, PAPER, 8, turn);
  s.cylinder(x, z, 0.27, 0.13, y + 0.46, y + 0.6, cap, 8, turn);
  s.cylinder(x, z, 0.13, 0.02, y + 0.6, y + 0.68, cap, 8, turn);
  s.nearOnly(() => {
    beam(s, [x, y + 0.66, z], [x, y + 0.8, z], 0.008, BRASS);
    s.blob(x, y + 0.75, z, 0.026, 0.026, 0.026, BRASS, 0);
  });
  s.surface(SURFACE.plain);
  anchors.lights!.push([x, y + 0.27, z]);
}

/** The library. */
function library(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [3, 3];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd, look } = streams(opts, 182);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const x0 = 0.25;
  const x1 = w - 0.25;
  const z0 = 0.2;
  const z1 = d - 1.0;
  const base = 0.2;
  const wall: WallMaterial = look() < 0.5 ? 'stone' : 'brick';
  const wallColor =
    c.wall ?? vary(wall === 'stone' ? 0xd2c4a4 : palette2.bricks[Math.floor(look() * 3)]!, rnd, 0.3);
  const cap = look() < 0.6 ? palette2.copper : palette2.zinc;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base,
    wallH: 1.42,
    wall,
    wallColor,
    trim: palette.timber,
    roof: { shape: 'hip', ...roofOf(c, rnd), rise: 0.66, overhang: 0.12, ridgeAlongX: true },
    rnd,
  });
  const stone = palette2.stones[1]!;
  const front: Face = { dir: 'z+', plane: z1 };
  const o = claddingDepth(wall);
  const doorU = ex + 0.5;
  const cu = w / 2;
  // A deep stone cornice under the eaves.
  s.surface(SURFACE.stone);
  s.box(x0 - 0.05, sh.top - 0.12, z0 - 0.05, x1 + 0.05, sh.top - 0.04, z1 + 0.05, stone);
  s.surface(SURFACE.plain);
  const sill = 0.48;
  const spring = 1.2;
  const win = (f: Face, u: number): void =>
    roundWindow(s, f, u, sill, spring, 0.23, stone, palette.white, o, anchors);
  for (const u of [cu - 0.98, cu - 0.66, cu + 0.66, cu + 0.98]) win(front, u);
  for (const u of [cu - 0.9, cu - 0.3, cu + 0.3, cu + 0.9]) win({ dir: 'z-', plane: z0 }, u);
  for (const f of [
    { dir: 'x+', plane: x1 },
    { dir: 'x-', plane: x0 },
  ] as Face[])
    for (const u of [z0 + 0.38, (z0 + z1) / 2, z1 - 0.38]) win(f, u);

  // Three steps, two columns, an entablature and a pediment over the double door.
  s.surface(SURFACE.stone);
  const pale = palette2.stones[0]!;
  standing(s, doorU - 0.58, 0, z1, doorU + 0.58, 0.067, z1 + 0.46, stone);
  standing(s, doorU - 0.52, 0.067, z1, doorU + 0.52, 0.134, z1 + 0.38, pale);
  standing(s, doorU - 0.46, 0.134, z1, doorU + 0.46, base, z1 + 0.3, stone);
  s.surface(SURFACE.plain);
  readingDoor(s, front, doorU, base, c.accent ?? 0x45607a, o);
  // The stone tablet where the name is carved.
  s.surface(SURFACE.stone);
  faceBox(s, front, doorU - 0.3, 0.95, o, doorU + 0.3, 1.11, o + 0.035, PAPER, true);
  s.nearOnly(() => {
    s.surface(SURFACE.plain);
    const lengths = [0.04, 0.028, 0.04, 0.02, 0.035, 0.04, 0.025];
    let u = doorU - 0.19;
    for (const len of lengths) {
      faceQuad(s, front, u, 1.0, u + len * 0.8, 1.06, o + 0.037, 0x857a68);
      u += len + 0.018;
    }
  });
  const colZ = z1 + 0.23;
  for (const side of [-1, 1]) {
    const x = doorU + side * 0.37;
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        standing(s, x - 0.065, base, colZ - 0.065, x + 0.065, base + 0.06, colZ + 0.065, stone);
        s.cylinder(x, colZ, 0.052, 0.042, base + 0.06, 1.17, PAPER, 10);
        standing(s, x - 0.065, 1.17, colZ - 0.065, x + 0.065, 1.22, colZ + 0.065, stone);
      },
      () => standing(s, x - 0.048, base, colZ - 0.048, x + 0.048, 1.22, colZ + 0.048, PAPER),
    );
  }
  s.surface(SURFACE.stone);
  s.box(doorU - 0.48, 1.22, z1, doorU + 0.48, 1.31, z1 + 0.31, pale);
  const peak = 1.6;
  const pz = z1 + 0.31;
  s.tri([doorU - 0.48, 1.31, pz], [doorU + 0.48, 1.31, pz], [doorU, peak, pz], pale, [0, 0, 1]);
  s.surface(SURFACE.slate);
  for (const side of [-1, 1])
    s.quad(
      [doorU + side * 0.52, 1.31, z1],
      [doorU + side * 0.52, 1.31, pz + 0.04],
      [doorU, peak + 0.025, pz + 0.04],
      [doorU, peak + 0.025, z1],
      sh.roof.color,
      [side, 1, 0],
    );
  s.surface(SURFACE.stone);
  s.nearOnly(() => {
    for (const side of [-1, 1])
      beam(s, [doorU + side * 0.5, 1.315, pz + 0.01], [doorU, peak + 0.005, pz + 0.01], 0.022, stone);
    s.cylinder(doorU, pz - 0.01, 0.045, 0.045, 1.39, 1.405, stone, 8);
    s.blob(doorU, 1.42, pz, 0.05, 0.05, 0.015, stone, 0);
  });
  s.surface(SURFACE.plain);
  s.occlude(doorU - 0.45, base, z1, doorU + 0.45, 1.22, z1 + 0.25, 0.12, 0.12);

  ridgeLantern(s, cu, sh.ridge, (z0 + z1) / 2, cap, anchors);
  if (c.chimney ?? true)
    anchors.smoke!.push(chimneyPart(s, x0 + 0.34, z0 + 0.36, sh.top, sh.ridge - 0.02, palette2.chimney));

  // The front strip: lawn and flowers behind railings, lamps at the steps.
  const fz = d - 0.12;
  s.detail(() => {
    for (const [a, b] of [
      [0.12, doorU - 0.6],
      [doorU + 0.6, w - 0.12],
    ] as const) {
      groundPatch(s, a, z1 + 0.05, b, fz, vary(palette2.grass, rnd, 0.3), rnd);
      const n = Math.round((b - a) / 0.13);
      for (let i = 0; i < n; i++) {
        const x = a + ((b - a) * (i + 0.5)) / n;
        s.surface(SURFACE.leaf);
        s.blob(x, 0.04, fz - 0.1, 0.05, 0.04, 0.045, vary(palette.leaf, rnd, 0.6), 0);
        s.surface(SURFACE.plain);
        const bloom = [palette.flowerA, palette.flowerB, palette.flowerC, PAPER][Math.floor(rnd() * 4)]!;
        s.blob(x, 0.078, fz - 0.1, 0.026, 0.02, 0.026, bloom, 0);
      }
    }
    noticeBoard(s, 0.46, z1 + 0.36);
    bookBarrow(s, w - 0.48, z1 + 0.22, rnd);
    bench(s, w - 0.62, z1 + 0.64, true, rnd);
  });
  fence(s, [0.12, fz], [doorU - 0.6, fz]);
  fence(s, [doorU + 0.6, fz], [w - 0.12, fz]);
  pier(s, doorU - 0.6, fz, 0.24);
  pier(s, doorU + 0.6, fz, 0.24);
  for (const side of [-1, 1]) lampStandard(s, doorU + side * 0.62, z1 + 0.4, anchors);
  return { s, anchors };
}

// --- Post office ---------------------------------------------------------------------------------

/** An envelope: a pale paper with the dark lines of its flap. */
function envelope(s: ShapeBuilder, f: Face, u: number, y: number, w: number, o: number): void {
  const h = w * 0.66;
  // An inked edge, so the paper stands off a pale wall.
  s.surface(SURFACE.plain);
  faceQuad(
    s,
    f,
    u - w / 2 - 0.012,
    y - h / 2 - 0.012,
    u + w / 2 + 0.012,
    y + h / 2 + 0.012,
    o - 0.002,
    palette.ink,
  );
  faceQuad(s, f, u - w / 2, y - h / 2, u + w / 2, y + h / 2, o, 0xfffaf0);
  const out = outwardOf(f);
  for (const side of [-1, 1]) {
    const from = u + (side * w) / 2;
    s.quad(
      facePoint(f, from, y + h / 2, o + 0.003),
      facePoint(f, from, y + h / 2 - 0.022, o + 0.003),
      facePoint(f, u, y - 0.018, o + 0.003),
      facePoint(f, u, y + 0.006, o + 0.003),
      palette.ink,
      out,
    );
  }
}

/** A pillar box: a fat iron post with a domed cap, a slot and a plate, painted to be found. */
function pillarBox(s: ShapeBuilder, x: number, z: number, paint: number): void {
  s.surface(SURFACE.wroughtIron);
  s.cylinder(x, z, 0.072, 0.072, 0, 0.045, IRON, 10);
  s.surface(SURFACE.plain);
  s.cylinder(x, z, 0.062, 0.062, 0.045, 0.3, paint, 10);
  s.cylinder(x, z, 0.074, 0.074, 0.3, 0.325, paint, 10);
  s.cylinder(x, z, 0.07, 0.045, 0.325, 0.36, paint, 10);
  s.cylinder(x, z, 0.045, 0.006, 0.36, 0.38, paint, 10);
  s.nearOnly(() => {
    const f: Face = { dir: 'z+', plane: z + 0.06 };
    s.surface(SURFACE.plain);
    faceBox(s, f, x - 0.038, 0.245, 0, x + 0.038, 0.265, 0.008, 0x141414, true);
    faceQuad(s, f, x - 0.025, 0.15, x + 0.025, 0.205, 0.004, BRASS);
  });
  s.surface(SURFACE.plain);
}

/** A hand barrow with three mail sacks on it, their necks tied. */
function mailBarrow(s: ShapeBuilder, x: number, z: number, rnd: () => number): void {
  s.surface(SURFACE.woodGrain);
  standing(s, x - 0.18, 0.1, z - 0.085, x + 0.16, 0.14, z + 0.085, palette.wood);
  beam(s, [x - 0.18, 0.12, z], [x - 0.3, 0.2, z], 0.012, palette.timber);
  beam(s, [x - 0.14, 0, z], [x - 0.14, 0.1, z], 0.012, palette.timber);
  for (const side of [-1, 1]) {
    s.surface(SURFACE.wroughtIron);
    cylZ(s, z + side * 0.1 - 0.008, z + side * 0.1 + 0.008, x + 0.09, 0.075, 0.075, IRON, 8);
  }
  s.surface(SURFACE.cloth);
  // Two sacks standing on the tray and one thrown on top, each gathered at the neck.
  for (const [dx, y, dz, r] of [
    [-0.085, 0.14, -0.01, 0.068],
    [0.065, 0.14, 0.015, 0.072],
    [-0.005, 0.225, 0.0, 0.058],
  ] as const) {
    const hex = vary(0xcdb684, rnd, 0.8);
    s.cylinder(x + dx, z + dz, r, r * 0.9, y, y + r * 1.1, hex, 7);
    s.cylinder(x + dx, z + dz, r * 0.9, r * 0.25, y + r * 1.1, y + r * 1.65, hex, 7);
    s.cylinder(x + dx, z + dz, r * 0.2, r * 0.42, y + r * 1.65, y + r * 2.05, hex, 7);
  }
  s.surface(SURFACE.plain);
}

/** The post office. */
function postOffice(opts: KitBuildOptions | undefined): Built {
  const [w, d] = opts?.size ?? [2, 2];
  const [ex] = opts?.entrance ?? [1, d - 1];
  const { rnd, look } = streams(opts, 183);
  const c = customOf(opts);
  const { s, anchors } = start(opts);
  const x0 = 0.16;
  const x1 = w - 0.16;
  const z0 = 0.18;
  const z1 = d - 0.6;
  const base = 0.08;
  const paint = c.accent ?? (look() < 0.5 ? POST_RED : POST_GREEN);
  const brick = c.wall ?? vary(palette2.bricks[Math.floor(look() * palette2.bricks.length)]!, rnd, 0.3);
  const gable = look() < 0.35;
  const sh = shell(s, {
    x0,
    z0,
    x1,
    z1,
    base,
    wallH: 1.5,
    wall: 'stone',
    wallColor: vary(0xd3c7ab, rnd, 0.25),
    trim: palette.timber,
    // The sign hangs on the right front corner, where the pipe would run.
    noDownpipe: true,
    upper: { at: 0.88, wall: 'brick', color: brick, jetty: 0 },
    roof: {
      shape: gable ? 'gable' : 'hip',
      ...roofOf(c, rnd),
      rise: 0.6,
      overhang: 0.12,
      ridgeAlongX: true,
    },
    rnd,
  });
  const stone = palette2.stones[1]!;
  const front: Face = { dir: 'z+', plane: z1 };
  const o = claddingDepth('stone');
  const doorU = ex + 0.5;
  // The painted fascia across the shop floor, the envelope in the middle of it.
  s.surface(SURFACE.plain);
  faceBox(s, front, x0 + 0.04, base + 0.83, 0, x1 - 0.04, base + 0.99, 0.045, paint, true);
  envelope(s, front, (x0 + x1) / 2, base + 0.91, 0.23, 0.05);
  s.surface(SURFACE.stone);
  faceBox(s, front, x0 + 0.02, base + 0.99, 0, x1 - 0.02, base + 1.02, 0.07, stone, true);
  s.surface(SURFACE.plain);
  doorPart(s, front, doorU, 0.3, 0.6, paint, palette.white, 'panel', o);

  // The counter window, with its brass rail and ledge.
  const counter = x0 + 0.52;
  roundWindow(s, front, counter, 0.34, 0.6, 0.5, stone, paint, o, anchors);
  s.surface(SURFACE.woodGrain);
  faceBox(s, front, counter - 0.31, 0.27, o, counter + 0.31, 0.3, o + 0.11, palette.wood, true);
  s.nearOnly(() => {
    s.surface(SURFACE.plain);
    for (let i = -2; i <= 2; i++)
      faceQuad(
        s,
        front,
        counter + i * 0.085 - 0.005,
        0.34,
        counter + i * 0.085 + 0.005,
        0.5,
        o + 0.02,
        BRASS,
      );
    faceQuad(s, front, counter - 0.25, 0.497, counter + 0.25, 0.513, o + 0.022, BRASS);
  });
  // The letter slot: a dark slit in a brass plate.
  const slot = (counter + 0.3 + doorU - 0.2) / 2;
  s.surface(SURFACE.plain);
  faceBox(s, front, slot - 0.065, 0.4, o, slot + 0.065, 0.5, o + 0.014, BRASS, true);
  faceQuad(s, front, slot - 0.045, 0.442, slot + 0.045, 0.46, o + 0.017, 0x141414);

  const style: WindowStyle = { frame: palette.white, shutter: null, box: false, flowers: [], sill: stone };
  const oUp = claddingDepth('brick');
  for (const u of [x0 + 0.33, (x0 + x1) / 2, x1 - 0.33])
    windowPart(s, front, u, 1.31, 0.22, 0.27, style, rnd, anchors.lights, oUp);
  const zb: Face = { dir: 'z-', plane: z0 };
  for (const u of [x0 + 0.45, x1 - 0.45]) {
    windowPart(s, zb, u, 0.52, 0.22, 0.3, style, rnd, anchors.lights, o);
    windowPart(s, zb, u, 1.31, 0.22, 0.27, style, rnd, anchors.lights, oUp);
  }
  for (const f of [
    { dir: 'x+', plane: x1 },
    { dir: 'x-', plane: x0 },
  ] as Face[]) {
    const u = (z0 + z1) / 2 - 0.1;
    windowPart(s, f, u, 0.52, 0.22, 0.3, style, rnd, anchors.lights, o);
    windowPart(s, f, u, 1.31, 0.22, 0.27, style, rnd, anchors.lights, oUp);
  }
  if (c.chimney ?? true)
    anchors.smoke!.push(
      chimneyPart(s, x0 + 0.24, (z0 + z1) / 2 - 0.14, sh.top, sh.ridge + 0.06, palette2.chimney, false, 2),
    );

  // The mail that cannot wait for the cart goes by pigeon, from a loft on the ridge.
  const own = seeded((opts?.seed ?? 1) * 4217 + 183);
  pigeonLoft(
    s,
    (x0 + x1) / 2 + 0.16,
    (z0 + z1) / 2,
    sh.ridge - 0.12,
    0.17,
    sh.roof.color,
    sh.roof.material,
    own,
  );
  // The hanging sign by the door, an envelope on each side.
  const signU = x1 - 0.06;
  const hung = hangingSign(s, front, signU, 0.89, paint, (sb, center) => {
    for (const side of [-1, 1]) {
      const f: Face = { dir: side < 0 ? 'x-' : 'x+', plane: center[0] };
      envelope(sb, f, center[2], center[1], 0.18, 0.02);
    }
  });
  anchors.sign = {
    center: [hung.center[0] + 0.018, hung.center[1], hung.center[2]],
    normal: hung.normal,
    width: 0.24,
    height: 0.18,
  };

  s.detail(() => {
    groundPatch(s, 0.1, z1 + 0.05, w - 0.1, d - 0.1, vary(palette2.flags, rnd, 0.2), rnd);
    mailBarrow(s, 0.82, z1 + 0.34, rnd);
  });
  pillarBox(s, 0.27, d - 0.24, paint);
  return { s, anchors };
}

export const clinicKit = villageKit('clinic', [3, 3], [1, 2], clinic);
export const libraryKit = villageKit('library', [3, 3], [1, 2], library);
export const postOfficeKit = villageKit('post-office', [2, 2], [1, 1], postOffice);
