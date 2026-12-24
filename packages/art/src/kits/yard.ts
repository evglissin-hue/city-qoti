// The yard and household pieces that dress a plot ("goods you can see"). Each is a small decor
// kit: centered on the origin, base at y 0, in tile units, facing +z (its back, toward -z, stands
// against the wall it is placed at). Each has a near level and a far level through
// `ShapeBuilder.levels`; random draws and colors are made before the levels so both match.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam, panel } from '../shapes';
import { washingGlow } from '../homeCodes';
import { SURFACE } from '../surface';
import { catCoat, catNear, catPose } from './cats';
import { farBox, farCylinder } from './decorFar';
import { GOOD_COLORS as C } from './goods';
import { bar, cobble, cut, lathe, off, rod, tone } from './handwork';
import { dryingNet, HEMP } from './jetty';
import { flameBox } from './lamplight';
import { smallLantern } from './lanterns';
import { cask, sack } from './stores';
import type { Kit, KitAnchors, KitBuildOptions } from './types';
import { wheel as spokedWheel } from './wheels';

type V3 = [number, number, number];
type Params = Record<string, number | string | boolean>;

interface Ctx {
  s: ShapeBuilder;
  rnd: () => number;
  seed: number;
  params: Params;
}

function piece(id: string, defSeed: number, draw: (c: Ctx) => void, anchors?: Kit['anchors']): Kit {
  return {
    id,
    kind: 'decor',
    build: (opts) => {
      const seed = opts?.seed ?? defSeed;
      const s = new ShapeBuilder(opts?.lod ?? 'high');
      draw({ s, rnd: seeded(seed), seed, params: opts?.params ?? {} });
      s.glow(0);
      s.surface(SURFACE.plain);
      return s.build();
    },
    ...(anchors ? { anchors } : {}),
  };
}

const pick = <T>(list: readonly T[], seed: number): T => list[Math.abs(Math.floor(seed)) % list.length]!;

/** A flat fan (an ellipse of `n` triangles) facing +z at depth z. */
function fan(
  s: ShapeBuilder,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  n: number,
  z: number,
  hex: number,
): void {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    s.tri(
      [cx, cy, z],
      [cx + Math.cos(a0) * rx, cy + Math.sin(a0) * ry, z],
      [cx + Math.cos(a1) * rx, cy + Math.sin(a1) * ry, z],
      hex,
      [0, 0, 1],
    );
  }
}

// --- 1. woodpile ---------------------------------------------------------------------------------

export const yardWoodpile: Kit = piece('yard-woodpile', 51, ({ s, rnd, seed }) => {
  // One short stack, 0.2 wide: repeats set 0.22 apart along a wall read as one longer pile.
  const r = 0.031 + (Math.abs(seed) % 3) * 0.0016;
  const pitch = r * 1.75;
  const ends: [number, number, number][] = [];
  for (let row = 0; row < 3; row++) {
    const xs = row % 2 === 0 ? [-2 * r * 1.04, 0, 2 * r * 1.04] : [-r * 1.04, r * 1.04];
    for (const x of xs) ends.push([x, r + row * pitch, vary(C.logEnd, rnd, 0.8)]);
  }
  const top = [-r * 1.04, r * 1.04].map((x) => ({
    x,
    hex: vary(C.bark, rnd, 0.8),
    cap: vary(C.logEnd, rnd, 0.8),
  }));
  const bark = vary(C.bark, rnd, 0.6);
  const boxTop = r + 2 * pitch + r * 0.8;
  const frontZ = 0.09;
  s.levels(
    () => {
      // Split, not sawn round: halves and quarters with their bark on, pushed in to no line at all, the dark
      // of the stack between them.
      s.surface(SURFACE.woodGrain);
      s.box(-0.088, 0, -0.084, 0.088, boxTop - 0.004, frontZ - 0.026, tone(bark, -0.5), 'b');
      const split = (x: number, y: number, hex: number): void => {
        const kind = Math.floor(rnd() * 3);
        const spin = rnd() * Math.PI * 2;
        const k = r * (0.89 + rnd() * 0.07);
        // A quarter has its heart at a corner; a half is flat; a branch is whole.
        const arc = kind === 0 ? 1.9 : kind === 1 ? Math.PI : Math.PI * 2;
        const n = kind === 2 ? 7 : 5;
        const rim = Array.from({ length: kind === 2 ? n : n + 1 }, (_, i): [number, number] => {
          const q = spin + (arc * i) / n;
          return [Math.cos(q) * k, Math.sin(q) * k];
        });
        const back = kind === 2 ? 0 : 0.3;
        const m = spin + arc / 2;
        const o: [number, number] = [x - Math.cos(m) * k * back, y - Math.sin(m) * k * back];
        const deep = 0.178 + rnd() * 0.016;
        cut(
          s,
          kind === 0 ? [...rim, [0, 0]] : rim,
          [o[0], o[1], frontZ - deep / 2 + rnd() * 0.012],
          [1, 0, 0],
          [0, 1, 0],
          deep,
          hex,
          { edge: vary(kind === 2 ? bark : mixHex(bark, C.logEnd, 0.24), rnd, 1.6), back: tone(hex, -0.2) },
        );
      };
      for (const [x, y, hex] of ends) split(x, y, vary(hex, rnd, 1));
      for (const t of top) split(t.x, r + 3 * pitch - 0.002, t.cap);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      const h = r + 3 * pitch + r * 0.6;
      farBox(s, -0.1, 0, -0.09, 0.1, h, frontZ, bark, 'bf');
      s.quad(
        [-0.1, 0, frontZ],
        [0.1, 0, frontZ],
        [0.1, h, frontZ],
        [-0.1, h, frontZ],
        mixHex(C.logEnd, C.bark, 0.4),
        [0, 0, 1],
      );
    },
  );
});

// --- 2. nets -------------------------------------------------------------------------------------

export const yardNets: Kit = piece('yard-nets', 52, ({ s, rnd }) => {
  // Nets hung to dry: a pole on two pairs of crossed legs, two nets over it with corks along their feet.
  const light = vary(0xc2c9a6, rnd, 0.6);
  const dark = vary(0x6d7d5c, rnd, 0.6);
  const cork = vary(0xe0b574, rnd, 0.5);
  const barY = 0.46;
  const x0 = -0.27;
  const x1 = 0.27;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.31, 0.31])
        for (const [z0, z1] of [
          [-0.045, 0.012],
          [0.1, -0.012],
        ] as const)
          rod(
            s,
            [
              [x, 0.005, z0],
              [x * 0.985, barY + 0.035, z1],
            ],
            0.0115,
            palette.timber,
            { sides: 5, caps: true, taper: 0.85 },
          );
      rod(
        s,
        [
          [-0.345, barY + 0.002, 0],
          [0, barY - 0.006, 0],
          [0.345, barY + 0.002, 0],
        ],
        0.0105,
        tone(palette.timber, 0.12),
        { sides: 5, caps: true },
      );
      // Two nets over the one bar, the nearer let down further: one sees the wall through them.
      dryingNet(s, [x0 - 0.01, barY + 0.006, 0.004], [x1 - 0.16, barY + 0.006, 0.004], 0.15, [0, 1], dark);
      dryingNet(
        s,
        [-0.02, barY + 0.007, 0.01],
        [x1 + 0.015, barY + 0.007, 0.01],
        0.22,
        [0, 1],
        mixHex(light, dark, 0.35),
      );
      s.surface(SURFACE.plain);
      // A coil of the headline, and a float that came off.
      rod(
        s,
        Array.from({ length: 15 }, (_, i): V3 => [
          0.2 + Math.cos(i * 0.9) * (0.026 + i * 0.0014),
          0.006 + (i % 7) * 0.0012,
          0.1 + Math.sin(i * 0.9) * (0.026 + i * 0.0014),
        ]),
        0.0048,
        HEMP,
        { sides: 3 },
      );
      lathe(
        s,
        [
          [0, 0.002, cork],
          [0.017, 0.01, cork],
          [0.017, 0.024, tone(cork, 0.3)],
          [0, 0.032, tone(cork, 0.3)],
        ],
        6,
        { x: -0.2, z: 0.12 },
      );
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.31, 0.31])
        farBox(s, x - 0.012, 0, -0.02, x + 0.012, barY + 0.02, 0.012, palette.timber, 'bkt');
      s.surface(SURFACE.cloth);
      panel(s, [x0, barY, 0.008], [x1, barY, 0.008], [x1, 0.24, 0.04], [x0, 0.24, 0.04], light, dark);
    },
  );
});

// --- 3. loaf tray --------------------------------------------------------------------------------

export const yardLoafTray: Kit = piece('yard-loaf-tray', 53, ({ s, rnd, seed }) => {
  const n = 3 + (Math.abs(seed) % 2);
  const board = vary(palette.wood, rnd, 0.6);
  const loaves = Array.from({ length: n }, (_, i) => ({
    x: -0.105 + (i * 0.21) / (n - 1),
    hex: vary(C.bread, rnd, 0.8),
    k: 0.9 + rnd() * 0.2,
  }));
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      s.box(-0.15, 0, -0.055, 0.15, 0.012, 0.055, board, 'b');
      s.surface(SURFACE.plain);
      for (const l of loaves)
        s.blob(l.x, 0.032, 0.0, 0.05 * l.k, 0.026 * l.k, 0.036, l.hex, 1, rnd, 0.003, C.breadTop);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.15, 0, -0.055, 0.15, 0.012, 0.055, board);
      s.surface(SURFACE.plain);
      farBox(s, -0.145, 0.012, -0.036, 0.145, 0.056, 0.036, C.bread, 'b');
    },
  );
});

// --- 4. cloth frame ------------------------------------------------------------------------------

const CLOTH_PALETTE = [C.cloth, C.clothB, 0x8fa37a, 0xd6c49a, 0x9f8fc4, C.yarnA, C.yarnB] as const;

export const yardClothFrame: Kit = piece('yard-cloth-frame', 54, ({ s, rnd, seed }) => {
  const lengths = [0, 1, 2].map((i) => ({
    x: -0.15 + i * 0.15,
    h: 0.28 + rnd() * 0.14,
    z: i % 2 === 0 ? 0.012 : -0.012,
    hex: vary(CLOTH_PALETTE[(Math.abs(seed) + i * 3) % CLOTH_PALETTE.length]!, rnd, 0.7),
  }));
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.27, 0.27]) {
        beam(s, [x, 0, 0], [x, 0.55, 0], 0.013, palette.timber);
        beam(s, [x, 0.012, -0.07], [x, 0.012, 0.07], 0.012, palette.timber);
      }
      beam(s, [-0.29, 0.53, 0], [0.29, 0.53, 0], 0.01, palette.wood);
      beam(s, [-0.27, 0.1, 0], [0.27, 0.1, 0], 0.008, palette.wood);
      s.surface(SURFACE.cloth);
      for (const l of lengths) {
        const w = 0.065;
        panel(
          s,
          [l.x - w, 0.52, l.z],
          [l.x + w, 0.52, l.z],
          [l.x + w, 0.52 - l.h, l.z + 0.01],
          [l.x - w, 0.52 - l.h, l.z + 0.01],
          l.hex,
        );
        panel(
          s,
          [l.x - w, 0.52 - l.h, l.z + 0.01],
          [l.x + w, 0.52 - l.h, l.z + 0.01],
          [l.x + w, 0.5 - l.h, l.z + 0.012],
          [l.x - w, 0.5 - l.h, l.z + 0.012],
          mixHex(l.hex, palette.ink, 0.25),
        );
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.27, 0.27])
        farBox(s, x - 0.013, 0, -0.013, x + 0.013, 0.55, 0.013, palette.timber, 'bkt');
      s.surface(SURFACE.cloth);
      for (const l of lengths)
        panel(
          s,
          [l.x - 0.065, 0.52, l.z],
          [l.x + 0.065, 0.52, l.z],
          [l.x + 0.065, 0.52 - l.h, l.z],
          [l.x - 0.065, 0.52 - l.h, l.z],
          l.hex,
        );
    },
  );
});

// --- 5. half-made chair --------------------------------------------------------------------------

export const yardChairHalf: Kit = piece('yard-chair-half', 55, ({ s, rnd }) => {
  const wood = vary(C.chair, rnd, 0.6);
  const plank = vary(C.plank, rnd, 0.6);
  const plank2 = vary(C.plankDark, rnd, 0.6);
  const shave = vary(C.logEnd, rnd, 0.6);
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      s.rbox(-0.14, 0.13, -0.06, 0.0, 0.145, 0.06, wood, 0.004);
      for (const x of [-0.13, -0.01]) {
        beam(s, [x, 0, 0.045], [x, 0.13, 0.045], 0.009, wood);
        beam(s, [x, 0, -0.045], [x, 0.27, -0.045], 0.009, wood);
      }
      beam(s, [-0.13, 0.05, 0.045], [-0.01, 0.05, 0.045], 0.006, wood);
      beam(s, [0.1, 0.012, 0.03], [0.12, 0.28, -0.03], 0.018, plank);
      beam(s, [0.15, 0.012, 0.03], [0.17, 0.26, -0.03], 0.018, plank2);
      s.surface(SURFACE.plain);
      s.blob(0.07, 0.008, 0.07, 0.014, 0.008, 0.01, shave, 0);
      s.blob(0.05, 0.007, 0.09, 0.012, 0.007, 0.01, shave, 0);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.14, 0.13, -0.06, 0.0, 0.145, 0.06, wood);
      for (const x of [-0.13, -0.01]) farBox(s, x - 0.009, 0, -0.054, x + 0.009, 0.27, -0.036, wood, 'bkt');
    },
  );
});

// --- 6. skep -------------------------------------------------------------------------------------

export const yardSkep: Kit = piece('yard-skep', 56, ({ s, rnd }) => {
  const straw = [
    vary(0xd2b469, rnd, 0.6),
    vary(0xc4a459, rnd, 0.6),
    vary(0xd6b972, rnd, 0.6),
    vary(0xc9a85c, rnd, 0.6),
  ];
  const wood = vary(palette.wood, rnd, 0.5);
  const rings: [number, number, number, number][] = [
    [0.075, 0.07, 0.095, 0.125],
    [0.07, 0.058, 0.125, 0.155],
    [0.058, 0.04, 0.155, 0.185],
    [0.04, 0.012, 0.185, 0.215],
  ];
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      s.box(-0.08, 0.08, -0.08, 0.08, 0.095, 0.08, wood);
      for (const x of [-0.06, 0.045]) s.box(x, 0, -0.06, x + 0.015, 0.08, 0.06, palette.timber);
      s.surface(SURFACE.thatch);
      rings.forEach(([rb, rt, y0, y1], i) => farCylinder(s, 0, 0, rb, rt, y0, y1, straw[i]!, 7));
      s.surface(SURFACE.plain);
      s.box(-0.015, 0.098, 0.066, 0.015, 0.118, 0.08, palette.ink);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.08, 0, -0.06, 0.08, 0.095, 0.06, wood);
      s.surface(SURFACE.thatch);
      farCylinder(s, 0, 0, 0.075, 0, 0.095, 0.22, straw[0]!, 6);
    },
  );
});

// --- 7. pram -------------------------------------------------------------------------------------

const PRAM_BLANKETS = [0xe9e1cf, 0xc9d8d2, 0xe6c6b5, 0xd8cde0] as const;

/** A slim wheel in the plane x = `x`: a thin dark tire ring and one light spoke strip, both faces drawn so it reads from either side. */
function wheel(s: ShapeBuilder, x: number, y: number, z: number, r: number, seg: number): void {
  const ri = r * 0.78;
  const p = (a: number, rr: number): V3 => [x, y + Math.cos(a) * rr, z + Math.sin(a) * rr];
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2;
    const a1 = ((i + 1) / seg) * Math.PI * 2;
    panel(s, p(a0, r), p(a1, r), p(a1, ri), p(a0, ri), palette.ink);
  }
  // One spoke strip across the hub, lighter than the tire.
  const a = 0.35;
  const lw = 0.004;
  const ex = Math.cos(a + Math.PI / 2) * lw;
  const ez = Math.sin(a + Math.PI / 2) * lw;
  const c = Math.cos(a) * ri;
  const d = Math.sin(a) * ri;
  panel(
    s,
    [x, y + c + ex, z + d + ez],
    [x, y - c + ex, z - d + ez],
    [x, y - c - ex, z - d - ez],
    [x, y + c - ex, z + d - ez],
    palette.metal,
  );
}

export const yardPram: Kit = piece('yard-pram', 57, ({ s, rnd, seed }) => {
  const wicker = vary(C.wicker, rnd, 0.6);
  const hood = vary(pick([0x4e7c78, 0x7a5a6c, 0x6b7f93, 0x9c4f43], seed), rnd, 0.6);
  const blanket = vary(pick(PRAM_BLANKETS, seed + 1), rnd, 0.5);
  const wx = 0.07;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      s.rbox(-0.065, 0.082, -0.1, 0.065, 0.15, 0.075, wicker, 0.012);
      s.surface(SURFACE.cloth);
      s.quad(
        [-0.057, 0.152, -0.02],
        [0.057, 0.152, -0.02],
        [0.057, 0.152, 0.07],
        [-0.057, 0.152, 0.07],
        blanket,
        [0, 1, 0],
      );
      // Folded hood: two stiff folds over the head end, closed at the sides.
      panel(
        s,
        [-0.067, 0.2, -0.105],
        [0.067, 0.2, -0.105],
        [0.067, 0.212, -0.06],
        [-0.067, 0.212, -0.06],
        hood,
      );
      panel(
        s,
        [-0.067, 0.212, -0.06],
        [0.067, 0.212, -0.06],
        [0.067, 0.158, -0.01],
        [-0.067, 0.158, -0.01],
        hood,
      );
      for (const x of [-0.067, 0.067]) {
        s.tri([x, 0.15, -0.1], [x, 0.2, -0.105], [x, 0.212, -0.06], hood, [x < 0 ? -1 : 1, 0, 0]);
        s.tri([x, 0.15, -0.1], [x, 0.212, -0.06], [x, 0.158, -0.01], hood, [x < 0 ? -1 : 1, 0, 0]);
      }
      // The handle: flat iron strips, seen from either side.
      s.surface(SURFACE.wroughtIron);
      for (const x of [-0.05, 0.05])
        panel(
          s,
          [x - 0.004, 0.14, -0.1],
          [x + 0.004, 0.14, -0.1],
          [x + 0.004, 0.22, -0.17],
          [x - 0.004, 0.22, -0.17],
          palette.metal,
        );
      panel(
        s,
        [-0.05, 0.218, -0.17],
        [0.05, 0.218, -0.17],
        [0.05, 0.226, -0.17],
        [-0.05, 0.226, -0.17],
        palette.metal,
      );
      for (const dir of [-1, 1]) {
        wheel(s, dir * wx, 0.058, -0.07, 0.058, 6);
        wheel(s, dir * wx, 0.044, 0.06, 0.044, 6);
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.065, 0.1, -0.1, 0.065, 0.15, 0.075, wicker, 'bk');
      s.surface(SURFACE.cloth);
      s.quad(
        [-0.067, 0.2, -0.105],
        [0.067, 0.2, -0.105],
        [0.067, 0.158, -0.01],
        [-0.067, 0.158, -0.01],
        hood,
        [0, 1, 0],
      );
      s.surface(SURFACE.wroughtIron);
      for (const dir of [-1, 1]) {
        const x = dir * wx;
        panel(s, [x, 0, -0.128], [x, 0, -0.012], [x, 0.116, -0.012], [x, 0.116, -0.128], palette.ink);
      }
    },
  );
});

// --- 8. boots ------------------------------------------------------------------------------------

export const yardBoots: Kit = piece('yard-boots', 58, ({ s, rnd, seed }) => {
  const leather = vary(pick([0x6b4a30, 0x4a3324, 0x6f5a3a, 0x4e6a4a], seed), rnd, 0.8);
  const sole = palette.ink;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const [x, z, tilt] of [
        [-0.035, 0.0, 0.0],
        [0.035, 0.015, 0.01],
      ] as const) {
        farCylinder(s, x, z - 0.02, 0.018, 0.021, 0.02, 0.09, leather, 6);
        s.box(x - 0.02, 0.0, z - 0.035, x + 0.02 + tilt, 0.012, z + 0.06, sole, 'b');
        s.rbox(x - 0.019, 0.012, z - 0.035, x + 0.019 + tilt, 0.04, z + 0.058, leather, 0.008);
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.035, 0.035]) farBox(s, x - 0.02, 0, -0.05, x + 0.02, 0.07, 0.06, leather);
    },
  );
});

// --- 9. cat --------------------------------------------------------------------------------------

const COATS = [0xc9884a, 0x8f8d88, 0x34302f, 0xe6d4b0] as const;

/** The far make, a box or two of the near make's pose (kits/cats.ts) in its coat. */
const farCat: Kit = piece('yard-cat', 59, ({ s, seed }) => {
  const coat = COATS[catCoat(seed)]!;
  const pose = catPose(seed);
  s.surface(SURFACE.plain);
  if (pose === 'curl') farBox(s, -0.055, 0, -0.05, 0.055, 0.055, 0.065, coat);
  else if (pose === 'loaf') farBox(s, -0.04, 0, -0.065, 0.04, 0.09, 0.08, coat);
  else farBox(s, -0.045, 0, -0.06, 0.045, 0.15, 0.05, coat);
});

/** The yard cat, its near make sculpted as a cat (kits/cats.ts), its far make a box. */
export const yardCat: Kit = {
  id: 'yard-cat',
  kind: 'decor',
  build: (opts) => ((opts?.lod ?? 'high') === 'high' ? catNear(opts?.seed ?? 59) : farCat.build(opts)),
};

// --- 10. washing line ----------------------------------------------------------------------------

/** Washing that reads from across the street: clean whites, a red, a blue, a yellow, a green. */
const WASHING = [0xf4efe4, 0xc8423a, 0x3f6fa8, 0xe8b84a, 0x6a9a4a, 0xe08aa0, 0xf4efe4] as const;
const STRIPE = 0x2f4f8a;

type WashKind = 'sheet' | 'shirt' | 'striped' | 'dress' | 'trousers' | 'towel' | 'small' | 'socks';

/** What hangs on a line, left to right: a grown household's, or one with children (`small`). */
const LINE_GROWN: readonly WashKind[] = ['sheet', 'striped', 'dress', 'trousers', 'shirt'];
const LINE_SMALL: readonly WashKind[] = ['sheet', 'small', 'dress', 'socks', 'small', 'striped'];

export const yardWashingLine: Kit = piece('yard-washing-line', 60, ({ s, rnd, seed, params }) => {
  // A fuller, brighter line (the master's note: gray pieces read as rags at mid distance); a
  // household with children hangs out their small things too (`params.small`).
  const kinds = params.small === true ? LINE_SMALL : LINE_GROWN;
  const width = (k: WashKind): number =>
    k === 'sheet'
      ? 0.2
      : k === 'dress'
        ? 0.11
        : k === 'trousers'
          ? 0.1
          : k === 'socks'
            ? 0.07
            : k === 'small'
              ? 0.08
              : 0.11;
  const total = kinds.reduce((n, k) => n + width(k) + 0.025, -0.025);
  let x = -total / 2;
  const items = kinds.map((kind, i) => {
    const w = width(kind);
    const it = {
      kind,
      x: x + w / 2,
      w,
      hex:
        kind === 'sheet'
          ? WASHING[0]
          : kind === 'dress'
            ? WASHING[1]
            : WASHING[1 + ((Math.abs(seed) + i * 3) % (WASHING.length - 1))]!,
      z: (rnd() - 0.5) * 0.02,
    };
    x += w + 0.025;
    return it;
  });
  const lineY = 0.46;
  const half = Math.max(0.42, total / 2 + 0.04);
  const sag = (x: number): number => lineY - 0.025 * (1 - (x / half) * (x / half));
  const wash = washingGlow(Math.abs(seed) % 10, lineY);
  /** One piece hung at the line's height `t`, on both faces. */
  const hang = (it: (typeof items)[number], t: number, far: boolean): void => {
    const { x, w, z, hex } = it;
    const h2 = w / 2;
    const rect = (x0: number, y0: number, x1: number, y1: number, c: number, dz = 0): void =>
      panel(s, [x0, y0, z + dz], [x1, y0, z + dz], [x1, y1, z + dz], [x0, y1, z + dz], c);
    if (far) {
      // Far off each piece is one cloth of its color and about its size (the far budget).
      const drop =
        it.kind === 'sheet' ? 0.24 : it.kind === 'socks' ? 0.07 : it.kind === 'small' ? 0.11 : 0.18;
      rect(
        x - h2 * (it.kind === 'dress' ? 0.8 : 1),
        t,
        x + h2 * (it.kind === 'dress' ? 0.8 : 1),
        t - drop,
        hex,
      );
      return;
    }
    switch (it.kind) {
      case 'sheet':
        rect(x - h2, t, x + h2, t - 0.24, hex);
        if (!far) rect(x - h2, t - 0.2, x + h2, t - 0.215, 0xd8cdb8, 0.002);
        return;
      case 'towel':
        rect(x - h2, t, x + h2, t - 0.14, hex);
        return;
      case 'dress':
        // A sleeveless summer dress: narrow at the shoulders, flared at the hem.
        panel(s, [x - 0.03, t, z], [x + 0.03, t, z], [x + 0.055, t - 0.2, z], [x - 0.055, t - 0.2, z], hex);
        return;
      case 'trousers':
        rect(x - h2, t, x + h2, t - 0.05, hex);
        rect(x - h2, t - 0.05, x - 0.005, t - 0.2, hex);
        rect(x + 0.005, t - 0.05, x + h2, t - 0.2, hex);
        return;
      case 'socks':
        for (const dx of [-0.02, 0.02]) {
          rect(x + dx - 0.01, t, x + dx + 0.01, t - 0.06, hex);
          if (!far)
            panel(
              s,
              [x + dx - 0.01, t - 0.06, z],
              [x + dx + 0.01, t - 0.06, z],
              [x + dx + 0.028, t - 0.08, z],
              [x + dx + 0.006, t - 0.085, z],
              hex,
            );
        }
        return;
      default: {
        // A shirt (a child's when small), with stripes across when striped.
        const k = it.kind === 'small' ? 0.7 : 1;
        rect(x - 0.045 * k, t, x + 0.045 * k, t - 0.16 * k, hex);
        for (const d of [-1, 1])
          panel(
            s,
            [x + d * 0.045 * k, t, z],
            [x + d * 0.045 * k, t - 0.045 * k, z],
            [x + d * 0.095 * k, t - 0.1 * k, z],
            [x + d * 0.085 * k, t - 0.06 * k, z],
            hex,
          );
        if (it.kind === 'striped')
          for (let j = 0; j < (far ? 2 : 3); j++) {
            const y = t - 0.035 - j * 0.045;
            rect(x - 0.045, y, x + 0.045, y - 0.016, STRIPE, 0.002);
            rect(x - 0.045, y, x + 0.045, y - 0.016, STRIPE, -0.002);
          }
      }
    }
  };
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-half, half]) {
        beam(s, [x, 0, 0], [x, lineY + 0.06, 0], 0.014, palette.timber);
        beam(s, [x, 0.01, 0], [x * 0.88, 0.01, 0.1], 0.008, palette.timber);
      }
      s.surface(SURFACE.plain);
      const xs = [-half, -half / 3, half / 3, half];
      for (let i = 0; i < 3; i++)
        beam(
          s,
          [xs[i]!, i === 0 || i === 2 ? lineY : sag(xs[i]!), 0],
          [xs[i + 1]!, sag(xs[i + 1]!), 0],
          0.003,
          C.rope,
        );
      s.surface(SURFACE.cloth);
      s.glow(wash);
      for (const it of items) hang(it, sag(it.x), false);
      s.glow(0);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-half, half])
        farBox(s, x - 0.014, 0, -0.014, x + 0.014, lineY + 0.06, 0.014, palette.timber, 'bkt');
      s.surface(SURFACE.cloth);
      s.glow(wash);
      for (const it of items) hang(it, lineY, true);
      s.glow(0);
    },
  );
});

// --- 11. sign ------------------------------------------------------------------------------------

/** Emblem painters: flat shapes on the board face, u across and v up, within about 0.06 by 0.065. */
interface Brush {
  fan(cx: number, cy: number, rx: number, ry: number, n: number, hex: number): void;
  rect(x0: number, y0: number, x1: number, y1: number, hex: number): void;
  tri(a: [number, number], b: [number, number], c: [number, number], hex: number): void;
}

const EMBLEMS: Readonly<Record<string, { main: number; draw: (b: Brush) => void }>> = {
  apples: {
    main: C.apple,
    draw: (b) => {
      b.rect(-0.003, 0.03, 0.005, 0.055, 0x6b4a30);
      b.fan(0, -0.008, 0.042, 0.038, 8, C.apple);
      b.tri([0.005, 0.045], [0.04, 0.05], [0.015, 0.025], 0x6f9a4a);
    },
  },
  bread: {
    main: C.bread,
    draw: (b) => {
      b.fan(0, 0, 0.052, 0.032, 8, C.bread);
      for (const x of [-0.025, 0, 0.025]) b.rect(x - 0.004, -0.012, x + 0.004, 0.018, 0xf0dcb0);
    },
  },
  candles: {
    main: C.candle,
    draw: (b) => {
      b.rect(-0.048, -0.05, 0.048, -0.034, 0x8a6549);
      for (const [x, h] of [
        [-0.03, 0.03],
        [0, 0.05],
        [0.03, 0.02],
      ] as const) {
        b.rect(x - 0.009, -0.034, x + 0.009, h, C.candle);
        b.tri([x - 0.009, h], [x + 0.009, h], [x, h + 0.02], 0xe0a02c);
      }
    },
  },
  cheese: {
    main: C.cheese,
    draw: (b) => {
      b.tri([-0.055, -0.035], [0.055, -0.035], [0.055, 0.04], C.cheese);
      b.rect(-0.055, -0.035, 0.055, -0.02, C.cheeseRind);
      for (const [x, y] of [
        [0.03, 0.0],
        [0.01, -0.01],
        [0.04, 0.02],
      ] as const)
        b.fan(x, y, 0.008, 0.008, 4, 0xb98a3a);
    },
  },
  chair: {
    main: C.chair,
    draw: (b) => {
      b.rect(-0.03, 0.04, 0.03, 0.054, C.chair);
      b.rect(-0.03, -0.01, -0.02, 0.054, C.chair);
      b.rect(0.02, -0.01, 0.03, 0.054, C.chair);
      b.rect(-0.034, -0.015, 0.034, -0.002, C.chair);
      b.rect(-0.034, -0.055, -0.024, -0.015, C.chair);
      b.rect(0.024, -0.055, 0.034, -0.015, C.chair);
      b.rect(-0.02, 0.01, 0.02, 0.02, C.chair);
    },
  },
  cider: {
    main: C.jug,
    draw: (b) => {
      b.fan(0, -0.015, 0.036, 0.04, 8, C.jug);
      b.rect(-0.012, 0.02, 0.012, 0.05, C.jug);
      b.rect(-0.014, 0.05, 0.014, 0.058, 0x8a6549);
      b.fan(0.04, 0.0, 0.016, 0.022, 4, 0x8a6549);
    },
  },
  cloth: {
    main: C.cloth,
    draw: (b) => {
      b.rect(-0.05, -0.035, 0.04, 0.035, 0x9c4f43);
      b.rect(-0.05, -0.008, 0.04, 0.012, 0xefe3cc);
      b.fan(0.045, 0, 0.012, 0.035, 6, 0x7a3a34);
    },
  },
  fish: {
    main: C.fish,
    draw: (b) => {
      b.fan(-0.008, 0, 0.045, 0.026, 8, 0x6f8f9f);
      b.tri([0.03, 0], [0.058, 0.03], [0.058, -0.03], 0x6f8f9f);
      b.fan(-0.03, 0.007, 0.006, 0.006, 4, palette.ink);
    },
  },
  grain: {
    main: C.wheat,
    draw: (b) => {
      b.rect(-0.003, -0.06, 0.003, 0.04, 0xb98a3a);
      for (const y of [-0.02, 0.005, 0.03]) {
        b.tri([0, y], [-0.03, y + 0.03], [-0.004, y + 0.012], C.wheatDark);
        b.tri([0, y], [0.03, y + 0.03], [0.004, y + 0.012], C.wheatDark);
      }
      b.tri([-0.012, 0.04], [0.012, 0.04], [0, 0.065], C.wheatDark);
    },
  },
  honey: {
    main: C.honey,
    draw: (b) => {
      b.fan(0, -0.01, 0.04, 0.036, 8, C.honey);
      b.rect(-0.032, 0.026, 0.032, 0.04, 0xf3ecdc);
      b.tri([-0.01, 0.026], [0.01, 0.026], [0, 0.0], C.honeyDark);
      b.fan(0.045, 0.04, 0.012, 0.009, 4, palette.ink);
    },
  },
  sundries: {
    main: C.wicker,
    draw: (b) => {
      b.fan(-0.02, -0.01, 0.03, 0.03, 6, C.wicker);
      b.rect(-0.04, 0.02, 0.0, 0.032, 0x8a6549);
      b.fan(0.04, 0.02, 0.018, 0.018, 5, C.yarnA);
      b.rect(0.032, -0.05, 0.048, 0.0, C.candle);
    },
  },
  veg: {
    main: C.cabbage,
    draw: (b) => {
      b.tri([-0.05, 0.03], [-0.01, 0.03], [-0.03, -0.05], C.carrot);
      b.tri([-0.045, 0.03], [-0.015, 0.03], [-0.03, 0.058], 0x6f9a4a);
      b.fan(0.025, -0.01, 0.035, 0.035, 7, C.cabbage);
      b.fan(0.025, -0.005, 0.018, 0.018, 5, 0x5f8a3e);
    },
  },
  wool: {
    main: C.wool,
    draw: (b) => {
      for (const [x, y] of [
        [-0.025, 0.005],
        [0.005, 0.015],
        [0.03, 0.0],
      ] as const)
        b.fan(x, y, 0.028, 0.026, 6, C.wool);
      b.fan(-0.05, -0.005, 0.014, 0.016, 5, 0x4a3a2c);
      b.rect(-0.03, -0.055, -0.022, -0.02, 0x4a3a2c);
      b.rect(0.015, -0.055, 0.023, -0.02, 0x4a3a2c);
    },
  },
};

export const SIGN_EMBLEMS: readonly string[] = Object.keys(EMBLEMS);
const FRAMES = [0x9c4f43, 0x6f8c73, 0x4f6f86, 0xb98a3a] as const;

export const yardSign: Kit = piece('yard-sign', 61, ({ s, rnd, seed, params }) => {
  const key = typeof params.emblem === 'string' && EMBLEMS[params.emblem] ? params.emblem : 'sundries';
  const em = EMBLEMS[key]!;
  const frame = vary(pick(FRAMES, seed), rnd, 0.6);
  const face = vary(0xeadcb8, rnd, 0.4);
  const wood = vary(palette.timber, rnd, 0.5);
  const cx = 0.03;
  const cy = 0.345;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      beam(s, [-0.15, 0, 0], [-0.15, 0.5, 0], 0.014, wood);
      beam(s, [-0.15, 0.46, 0], [0.14, 0.46, 0], 0.01, wood);
      beam(s, [-0.15, 0.34, 0], [-0.05, 0.455, 0], 0.008, wood);
      for (const x of [-0.04, 0.1]) beam(s, [x, 0.46, 0], [x, 0.42, 0], 0.004, palette.metal);
      s.surface(SURFACE.paintedWood);
      s.box(cx - 0.1, 0.27, -0.01, cx + 0.1, 0.42, 0.01, frame);
      s.box(cx - 0.088, 0.282, 0.01, cx + 0.088, 0.408, 0.014, face, 'b');
      s.surface(SURFACE.plain);
      let layer = 0;
      const z = (): number => 0.0145 + layer++ * 0.0004;
      em.draw({
        fan: (x, y, rx, ry, n, hex) => fan(s, cx + x, cy + y, rx, ry, n, z(), hex),
        rect: (x0, y0, x1, y1, hex) =>
          s.quad(
            [cx + x0, cy + y0, z()],
            [cx + x1, cy + y0, z()],
            [cx + x1, cy + y1, z()],
            [cx + x0, cy + y1, z()],
            hex,
            [0, 0, 1],
          ),
        tri: (a, b, c, hex) => {
          const zz = z();
          s.tri(
            [cx + a[0], cy + a[1], zz],
            [cx + b[0], cy + b[1], zz],
            [cx + c[0], cy + c[1], zz],
            hex,
            [0, 0, 1],
          );
        },
      });
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.164, 0, -0.014, -0.136, 0.5, 0.014, wood, 'bkt');
      farBox(s, -0.15, 0.455, -0.006, 0.14, 0.465, 0.006, wood, 'bfkrlb');
      s.surface(SURFACE.paintedWood);
      farBox(s, cx - 0.1, 0.27, -0.01, cx + 0.1, 0.42, 0.014, frame, 'bk');
      s.surface(SURFACE.plain);
      s.quad(
        [cx - 0.05, cy - 0.05, 0.0145],
        [cx + 0.05, cy - 0.05, 0.0145],
        [cx + 0.05, cy + 0.05, 0.0145],
        [cx - 0.05, cy + 0.05, 0.0145],
        em.main,
        [0, 0, 1],
      );
    },
  );
});

// --- 12. awning ----------------------------------------------------------------------------------

const AWNING_PAIRS: readonly (readonly [number, number])[] = [
  [0xa4574a, 0xefe3cc],
  [0x7f9a7c, 0xefe3cc],
  [0xc79a45, 0xefe3cc],
  [0x5f7a93, 0xefe3cc],
];

export const yardAwning: Kit = piece('yard-awning', 62, ({ s, rnd, seed }) => {
  const [a, b] = pick(AWNING_PAIRS, seed);
  const stripes = Array.from({ length: 6 }, (_, i) => vary(i % 2 === 0 ? a : b, rnd, 0.4));
  const x0 = -0.45;
  const w = 0.15;
  const backY = 0.62;
  const frontY = 0.48;
  const dropY = 0.41;
  const D = 0.42;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.44, 0.44]) {
        beam(s, [x, 0, D - 0.02], [x, frontY, D - 0.02], 0.011, palette.timber);
        beam(s, [x, frontY - 0.01, D - 0.02], [x, backY - 0.02, 0.0], 0.008, palette.timber);
      }
      beam(s, [-0.45, backY, 0.01], [0.45, backY, 0.01], 0.01, palette.timber);
      s.surface(SURFACE.awning);
      stripes.forEach((hex, i) => {
        const xa = x0 + i * w;
        const xb = xa + w;
        panel(s, [xa, backY, 0], [xb, backY, 0], [xb, frontY, D], [xa, frontY, D], hex);
        panel(s, [xa, frontY, D], [xb, frontY, D], [xb, dropY, D + 0.005], [xa, dropY, D + 0.005], hex);
        panel(
          s,
          [xa, dropY, D + 0.005],
          [xb, dropY, D + 0.005],
          [(xa + xb) / 2, dropY - 0.035, D + 0.005],
          [(xa + xb) / 2, dropY - 0.035, D + 0.005],
          hex,
        );
      });
    },
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-0.44, 0.44])
        farBox(s, x - 0.011, 0, D - 0.03, x + 0.011, frontY, D - 0.01, palette.timber, 'bkt');
      s.surface(SURFACE.awning);
      stripes.forEach((hex, i) => {
        const xa = x0 + i * w;
        const xb = xa + w;
        s.quad([xa, backY, 0], [xb, backY, 0], [xb, frontY, D], [xa, frontY, D], hex, [0, 1, 0.4]);
        s.quad([xa, frontY, D], [xb, frontY, D], [xb, dropY, D], [xa, dropY, D], hex, [0, 0, 1]);
      });
    },
  );
});

// --- 13 and 14. lamps ----------------------------------------------------------------------------

const lampAnchors =
  (at: V3): Kit['anchors'] =>
  (_opts?: KitBuildOptions): KitAnchors => ({ lights: [at] });

export const yardLamp: Kit = piece(
  'yard-lamp',
  63,
  ({ s, rnd }) => {
    const post = vary(palette.wood, rnd, 0.6);
    s.levels(
      () => {
        // A crooked stick of a post in a stone, two struts, and the kitchen lantern stood on its head.
        s.surface(SURFACE.plain);
        cobble(s, 0, 0, 0.042, 0.03, 0xb9b0a2, rnd);
        s.surface(SURFACE.woodGrain);
        rod(
          s,
          [
            [0.004, 0.01, 0.003],
            [-0.005, 0.17, -0.003],
            [0, 0.338, 0],
          ],
          0.0155,
          post,
          { sides: 6, taper: 0.86 },
        );
        for (const k of [-1, 1])
          rod(
            s,
            [
              [0, 0.262, 0],
              [k * 0.036, 0.332, 0],
            ],
            0.0062,
            tone(post, 0.14),
            { sides: 4 },
          );
        bar(s, [-0.044, 0.34, 0], [0.044, 0.34, 0], tone(post, 0.1), { w: 0.07, h: 0.012, wear: 0.4 });
        smallLantern(s, flameBox(-0.026, 0.358, -0.026, 0.026, 0.418, 0.026), palette.metal);
      },
      () => {
        s.surface(SURFACE.woodGrain);
        farBox(s, -0.016, 0, -0.016, 0.016, 0.34, 0.016, post, 'btk');
        s.surface(SURFACE.plain);
        s.glow(2);
        farBox(s, -0.03, 0.34, -0.03, 0.03, 0.42, 0.03, palette.lantern, 'b');
        s.glow(0);
      },
    );
  },
  lampAnchors([0, 0.385, 0]),
);

export const yardSillLamp: Kit = piece(
  'yard-sill-lamp',
  64,
  ({ s, rnd, seed }) => {
    const jar = Math.abs(seed) % 2 === 0;
    const glass = vary(0xcfe0d8, rnd, 0.4);
    s.levels(
      () => {
        if (jar) {
          s.surface(SURFACE.plain);
          farCylinder(s, 0, 0, 0.028, 0.03, 0, 0.05, glass, 8);
          farCylinder(s, 0, 0, 0.009, 0.009, 0.05, 0.072, C.candle, 5);
          s.glow(2);
          s.box(-0.006, 0.072, -0.006, 0.006, 0.09, 0.006, palette.lantern);
          s.glow(0);
        } else {
          smallLantern(s, flameBox(-0.022, 0.01, -0.022, 0.022, 0.062, 0.022), palette.metal);
        }
      },
      () => {
        s.surface(SURFACE.plain);
        farBox(s, -0.028, 0, -0.028, 0.028, 0.05, 0.028, jar ? glass : palette.metal, 'b');
        s.glow(2);
        farBox(s, -0.012, 0.05, -0.012, 0.012, 0.085, 0.012, palette.lantern, 'b');
        s.glow(0);
      },
    );
  },
  (opts) => lampAnchors(Math.abs(opts?.seed ?? 64) % 2 === 0 ? [0, 0.081, 0] : [0, 0.035, 0])!(opts),
);

// --- 15. chopping block, water butt, wheelbarrow -------------------------------------------------

export const yardChoppingBlock: Kit = piece('yard-chopping-block', 65, ({ s, rnd }) => {
  const stump = vary(palette.bark, rnd, 0.6);
  const logs = [
    { x: 0.1, z: 0.07, a: 0.3, hex: vary(0xd2ae78, rnd, 0.6) },
    { x: -0.12, z: 0.08, a: -0.4, hex: vary(0xd2ae78, rnd, 0.6) },
    { x: 0.13, z: -0.02, a: 1.2, hex: vary(0xc9a56d, rnd, 0.6) },
  ];
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      s.cylinder(-0.01, 0, 0.075, 0.068, 0, 0.16, stump, 7);
      farCylinder(s, -0.01, 0, 0.066, 0.066, 0.16, 0.164, 0xd9b98a, 7);
      beam(s, [0.0, 0.17, 0.0], [0.13, 0.31, 0.03], 0.01, palette.wood);
      s.surface(SURFACE.wroughtIron);
      s.box(-0.04, 0.15, -0.012, 0.03, 0.2, 0.012, palette.metal);
      s.surface(SURFACE.woodGrain);
      for (const l of logs) {
        const c = Math.cos(l.a);
        const sn = Math.sin(l.a);
        s.quad(
          [l.x - c * 0.045 - sn * 0.02, 0.0, l.z - sn * 0.045 + c * 0.02],
          [l.x + c * 0.045 - sn * 0.02, 0.0, l.z + sn * 0.045 + c * 0.02],
          [l.x + c * 0.045 - sn * 0.02, 0.03, l.z + sn * 0.045 + c * 0.02],
          [l.x - c * 0.045 - sn * 0.02, 0.03, l.z - sn * 0.045 + c * 0.02],
          l.hex,
          [0, 0, 1],
        );
        s.box(l.x - 0.04, 0, l.z - 0.02, l.x + 0.04, 0.036, l.z + 0.02, l.hex, 'b');
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farCylinder(s, -0.01, 0, 0.075, 0.068, 0, 0.16, stump, 4, Math.PI / 4);
      farBox(s, 0.07, 0, 0.05, 0.17, 0.036, 0.1, logs[0]!.hex);
    },
  );
});

export const yardWaterButt: Kit = piece('yard-water-butt', 66, ({ s, rnd }) => {
  const wood = vary(palette.wood, rnd, 0.6);
  const lid = vary(palette.darkWood, rnd, 0.5);
  s.levels(
    () => {
      // A cask on two bricks under the spout, half its lid on, a dipper hung on the rim.
      s.surface(SURFACE.plain);
      for (const x of [-0.04, 0.04])
        s.rbox(x - 0.022, 0, -0.05, x + 0.022, 0.026, 0.05, vary(0xb5654b, rnd, 1), 0.004);
      cask(s, [0, 0.026, 0], 0.078, 0.2, wood, rnd, { staves: 10, hoops: 3, open: palette.waterDeep });
      s.surface(SURFACE.woodGrain);
      cut(
        s,
        Array.from({ length: 7 }, (_, i): [number, number] => {
          const a = (i / 6) * Math.PI;
          return [Math.cos(a) * 0.07, -Math.sin(a) * 0.07];
        }),
        [0, 0.231, -0.002],
        [1, 0, 0],
        [0, 0, 1],
        0.01,
        lid,
        { edge: tone(lid, 0.4) },
      );
      rod(
        s,
        [
          [0.024, 0.19, 0.083],
          [0.022, 0.236, 0.076],
          [0.02, 0.25, 0.05],
        ],
        0.0042,
        tone(wood, 0.2),
        { sides: 4 },
      );
      s.surface(SURFACE.zinc);
      lathe(
        s,
        [
          [0.014, 0.146, palette.metal],
          [0.019, 0.156, tone(palette.metal, 0.2)],
          [0.019, 0.18, tone(palette.metal, 0.4)],
          [0.015, 0.18, tone(palette.metal, -0.3)],
          [0, 0.16, tone(palette.metal, -0.3)],
        ],
        7,
        { x: 0.024, z: 0.096 },
      );
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farCylinder(s, 0, 0, 0.077, 0.066, 0, 0.234, wood, 6);
    },
  );
});

export const yardWheelbarrow: Kit = piece('yard-wheelbarrow', 67, ({ s, rnd, seed }) => {
  const wood = vary(palette.wood, rnd, 0.6);
  const paint = vary(pick([0x6f8c73, 0x9c4f43, 0x4f6f86, 0xb98a3a], seed), rnd, 0.6);
  const earth = Math.abs(seed) % 2 === 0;
  s.levels(
    () => {
      // A tapered tray on two ash shafts that run on to the wheel's axle, legs braced out, the handles
      // worn pale; what is in it heaped over the rim.
      s.surface(SURFACE.paintedWood);
      const P = (k: number, y: number, z: number): V3 => {
        const t = (y - 0.108) / 0.092;
        return [k * (0.046 + 0.036 * t), y, z];
      };
      const z = (end: number, y: number): number =>
        end < 0 ? -0.052 - 0.03 * ((y - 0.108) / 0.092) : 0.098 + 0.022 * ((y - 0.108) / 0.092);
      for (const k of [-1, 1])
        for (const [y0, y1] of [
          [0.108, 0.152],
          [0.155, 0.2],
        ] as const) {
          const own = vary(paint, rnd, 0.7);
          const q = [
            P(k, y0, z(-1, y0)),
            P(k, y0, z(1, y0)),
            P(k, y1, z(1, y1)),
            P(k, y1, z(-1, y1)),
          ] as const;
          s.quad(...q, own, [k, -0.3, 0]);
          s.quad(...q, tone(own, -0.24), [-k, 0.3, 0]);
          s.quad(
            q[2],
            q[3],
            off(q[3], [-k, 0, 0], 0.008),
            off(q[2], [-k, 0, 0], 0.008),
            tone(own, 0.4),
            [0, 1, 0],
          );
        }
      for (const end of [-1, 1]) {
        const q = [
          P(-1, 0.108, z(end, 0.108)),
          P(1, 0.108, z(end, 0.108)),
          P(1, 0.206, z(end, 0.206)),
          P(-1, 0.206, z(end, 0.206)),
        ] as const;
        s.quad(...q, tone(paint, -0.05), [0, -0.3, end]);
        s.quad(...q, tone(paint, -0.28), [0, 0.3, -end]);
        s.quad(
          q[2],
          q[3],
          off(q[3], [0, 0, -end], 0.008),
          off(q[2], [0, 0, -end], 0.008),
          tone(paint, 0.4),
          [0, 1, 0],
        );
      }
      s.quad(
        [-0.046, 0.109, -0.05],
        [0.046, 0.109, -0.05],
        [0.046, 0.109, 0.098],
        [-0.046, 0.109, 0.098],
        mixHex(paint, palette.ink, 0.3),
        [0, 1, 0],
      );
      s.surface(SURFACE.plain);
      if (earth) {
        s.blob(
          0,
          0.196,
          0.02,
          0.066,
          0.036,
          0.086,
          vary(palette.soil, rnd, 0.6),
          1,
          rnd,
          0.1,
          tone(palette.soil, 0.16),
        );
        // The spade left standing in it.
        s.surface(SURFACE.woodGrain);
        rod(
          s,
          [
            [0.012, 0.21, 0.03],
            [0.034, 0.34, -0.012],
          ],
          0.0062,
          tone(wood, 0.2),
          { sides: 5 },
        );
        rod(
          s,
          [
            [0.018, 0.342, -0.013],
            [0.052, 0.34, -0.013],
          ],
          0.0066,
          tone(wood, 0.3),
          { sides: 5, caps: true },
        );
      } else sack(s, 0, 0.11, 0.015, 0.058, 0.155, vary(C.sack, rnd, 0.7), rnd);
      s.surface(SURFACE.woodGrain);
      for (const k of [-1, 1]) {
        rod(
          s,
          [
            [k * 0.02, 0.052, 0.172],
            [k * 0.04, 0.098, 0.06],
            [k * 0.056, 0.128, -0.06],
            [k * 0.062, 0.176, -0.16],
            [k * 0.063, 0.182, -0.2],
          ],
          0.0092,
          wood,
          { sides: 5, caps: true, tip: tone(wood, 0.34) },
        );
        rod(
          s,
          [
            [k * 0.052, 0.12, -0.05],
            [k * 0.064, 0.004, -0.078],
          ],
          0.0082,
          tone(wood, -0.1),
          { sides: 5 },
        );
        rod(
          s,
          [
            [k * 0.045, 0.1, 0.03],
            [k * 0.061, 0.03, -0.07],
          ],
          0.0052,
          tone(wood, -0.1),
          { sides: 4 },
        );
      }
      spokedWheel(s, [0, 0.052, 0.172], 0.052, [1, 0, 0], tone(wood, 0.05), {
        both: true,
        dish: 0,
        wide: 0.02,
        spokes: 6,
        sides: 12,
      });
    },
    () => {
      s.surface(SURFACE.paintedWood);
      farBox(s, -0.08, 0.11, -0.08, 0.08, 0.2, 0.11, paint, 'bk');
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.06, 0.0, -0.13, 0.06, 0.02, -0.11, wood, 'b');
      farBox(s, -0.012, 0, 0.12, 0.012, 0.1, 0.22, palette.ink, 'btfk');
    },
  );
});
