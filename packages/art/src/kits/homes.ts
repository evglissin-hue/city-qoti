// Homes that look lived in. The doorstep through the year (pots in bloom, pumpkins and a
// sheaf, a wreath and a lantern at midwinter) and the signs of who lives there (toys and a swing
// for children, a bench and a pipe for elders, a handcart for a busy family). Small decor kits like
// the yard's (yard.ts): centered on the origin, base at y 0, in tile units, facing +z, the back (-z)
// against the wall they stand at, with a near level and a far one. Random draws come before the
// levels so both match.
import { mixHex, seeded, ShapeBuilder, vary } from '../geometry';
import { palette } from '../palette';
import { beam, cylX, panel } from '../shapes';
import { SURFACE } from '../surface';
import { cushion, sow } from './blooms';
import { farBox, farCylinder } from './decorFar';
import { bar, rod, tone } from './handwork';
import { basket } from './laid';
import { flameBox } from './lamplight';
import { smallLantern } from './lanterns';
import { buntingRun, FESTIVAL_COLORS, garlandRun, type GarlandStyle } from './festival';
import { bulbOf, sortOf } from './sorts';
import { sack as sackOf } from './stores';
import type { Kit, KitAnchors, KitBuildOptions } from './types';
import { wheel } from './wheels';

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

const pick = <T>(list: readonly T[], n: number): T => list[Math.abs(Math.floor(n)) % list.length]!;

/** Blooms for pots, a little warmer than the window boxes' so a doorstep reads from the lane. */
const BLOOMS = [0xe86f6a, 0xf2c14e, 0xd77fb4, 0xf4f0e6, 0x8f7fd8, 0xef8a3c] as const;
const POT = 0xb8673f;
const PUMPKIN = [0xe0782c, 0xd4692a, 0xe8a23a, 0xc9a86a] as const;
const STRAW = 0xd8b45e;
const EVERGREEN = 0x528a55;
const RIBBON = 0xc23a32;
const TOY_PAINT = [0xc23a32, 0x3f6fa8, 0xe2b33c, 0x5f8f4a] as const;

// --- Pots in bloom (spring and summer) ----------------------------------------------------------

/**
 * Two or three terracotta pots in bloom, a tall one behind; `seed` picks sizes and colors. What is in them is
 * sown (blooms.ts), as in any pot of the valley: a named flower, and the bulb that comes up there before it.
 */
export const yardPots: Kit = piece('yard-pots', 701, ({ s, rnd, seed }) => {
  const n = 2 + (Math.abs(seed) % 2);
  const pots = Array.from({ length: n }, (_, i) => {
    const r = 0.028 + rnd() * 0.012 + (i === 0 ? 0.008 : 0);
    return {
      x: (i - (n - 1) / 2) * 0.075 + (rnd() - 0.5) * 0.015,
      z: i === 0 ? -0.02 : 0.02 + (rnd() - 0.5) * 0.02,
      r,
      h: r * (1.3 + rnd() * 0.4),
      pot: vary(POT, rnd, 0.5),
      bloom: pick(BLOOMS, seed + i * 3),
      leaf: vary(palette.leaf, rnd, 0.7),
    };
  });
  const grow = seeded(Math.abs(seed) * 53 + 11);
  pots.forEach((p, i) => {
    const main = sortOf(p.bloom, 0, grow());
    const bulb = bulbOf(p.bloom, grow());
    // The big one at the back is full; a small one has a plant in it and is glad of that.
    const heads = i === 0 ? 3 : 2;
    const turn = grow() * 6.28;
    for (let k = 0; k < heads; k++) {
      const a = turn + (k / heads) * 6.28;
      const at: V3 = [p.x + Math.cos(a) * p.r * 0.42, p.h - 0.004, p.z + Math.sin(a) * p.r * 0.42];
      sow(s, main, at, p.r * (2 + 0.5 * grow()), grow());
      if (k < 2) sow(s, bulb, [at[0], at[1], p.z], bulb.tall * 0.62, grow());
    }
  });
  s.levels(
    () => {
      for (const p of pots) {
        s.surface(SURFACE.terracotta);
        s.cylinder(p.x, p.z, p.r * 0.75, p.r, 0, p.h, p.pot, 7);
        s.cylinder(
          p.x,
          p.z,
          p.r * 1.08,
          p.r * 1.08,
          p.h - 0.012,
          p.h + 0.004,
          mixHex(p.pot, 0xffffff, 0.12),
          7,
        );
        cushion(s, p.x, p.h - 0.002, p.z, p.r * 1.12, p.r * 2.4, p.leaf);
      }
    },
    () => {
      for (const p of pots) {
        s.surface(SURFACE.terracotta);
        farCylinder(s, p.x, p.z, p.r * 0.8, p.r, 0, p.h, p.pot, 5);
        s.surface(SURFACE.leaf);
        farBox(s, p.x - p.r, p.h, p.z - p.r, p.x + p.r, p.h + p.r * 0.7, p.z + p.r, p.leaf);
      }
    },
  );
});

// --- Pumpkins and a sheaf (autumn) --------------------------------------------------------------

function pumpkin(s: ShapeBuilder, x: number, z: number, r: number, hex: number, stalk: number): void {
  // Ribbed: three squashed blobs turned about the stalk read as the lobes of a pumpkin.
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    s.blob(
      x,
      r * 0.72,
      z,
      r * (1 - 0.15 * Math.abs(Math.cos(a))),
      r * 0.72,
      r * (0.85 + 0.15 * Math.abs(Math.cos(a))),
      vary(hex, () => 0.5 + i * 0.2, 0.4),
      1,
    );
  }
  s.cylinder(x, z, r * 0.12, r * 0.08, r * 1.3, r * 1.62, stalk, 5);
}

/** Two or three pumpkins on the step, the big one at the back. */
export const yardPumpkins: Kit = piece('yard-pumpkins', 702, ({ s, rnd, seed }) => {
  const n = 2 + (Math.abs(seed) % 2);
  const ps = Array.from({ length: n }, (_, i) => ({
    x: (i - (n - 1) / 2) * 0.085 + (rnd() - 0.5) * 0.02,
    z: i === 0 ? -0.025 : 0.025,
    r: (i === 0 ? 0.048 : 0.032) + rnd() * 0.01,
    hex: pick(PUMPKIN, seed + i),
  }));
  const stalk = vary(0x5d6a2e, rnd, 0.5);
  s.levels(
    () => {
      s.surface(SURFACE.plain);
      for (const p of ps) pumpkin(s, p.x, p.z, p.r, p.hex, stalk);
    },
    () => {
      s.surface(SURFACE.plain);
      for (const p of ps) farBox(s, p.x - p.r, 0, p.z - p.r, p.x + p.r, p.r * 1.4, p.z + p.r, p.hex);
    },
  );
});

/** A corn sheaf leaned on the wall, tied at the waist with a red band. */
export const yardSheaf: Kit = piece('yard-sheaf', 703, ({ s, rnd }) => {
  const straw = vary(STRAW, rnd, 0.6);
  const dark = mixHex(straw, 0x7a5a2a, 0.3);
  const stalks = Array.from({ length: 9 }, (_, i) => {
    const a = (i / 9) * Math.PI * 2;
    return { a, lean: 0.018 + rnd() * 0.01, hex: i % 2 ? straw : dark };
  });
  s.levels(
    () => {
      s.surface(SURFACE.thatch);
      for (const st of stalks) {
        const bx = Math.cos(st.a) * 0.03;
        const bz = Math.sin(st.a) * 0.03 - 0.01;
        const tx = Math.cos(st.a) * (0.03 + st.lean * 2);
        const tz = Math.sin(st.a) * (0.03 + st.lean * 2) - 0.01;
        beam(s, [bx, 0.008, bz], [bx * 0.4, 0.16, bz * 0.4], 0.008, st.hex);
        beam(s, [bx * 0.4, 0.16, bz * 0.4], [tx, 0.3, tz], 0.008, st.hex);
        s.blob(tx, 0.31, tz, 0.016, 0.03, 0.016, mixHex(st.hex, 0xf0d890, 0.3), 0);
      }
      s.surface(SURFACE.cloth);
      s.cylinder(0, -0.01, 0.018, 0.018, 0.15, 0.175, RIBBON, 8);
    },
    () => {
      s.surface(SURFACE.thatch);
      farCylinder(s, 0, -0.01, 0.035, 0.01, 0, 0.16, straw, 5);
      farCylinder(s, 0, -0.01, 0.01, 0.06, 0.16, 0.33, straw, 5);
    },
  );
});

// --- Midwinter: a wreath on the door and a lantern on the step ----------------------------------

/**
 * A holly wreath with a red bow, flat against the door (its back at z 0, hung at y 0 to 0.2: the
 * dressing layer lifts it to the door's height; the ring's foot at about 0.03).
 */
export const yardWreath: Kit = piece('yard-wreath', 704, ({ s, rnd }) => {
  const r = 0.06;
  const leaves = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { a, hex: vary(EVERGREEN, rnd, 0.9), berry: rnd() < 0.35 };
  });
  s.levels(
    () => {
      s.surface(SURFACE.leaf);
      for (const l of leaves) {
        const x = Math.cos(l.a) * r;
        const y = 0.11 + Math.sin(l.a) * r;
        s.blob(x, y, 0.016, 0.024, 0.024, 0.014, l.hex, 0);
        if (l.berry) {
          s.surface(SURFACE.plain);
          s.blob(x * 0.8, y * 0.8 + 0.016, 0.03, 0.008, 0.008, 0.008, RIBBON, 0);
          s.surface(SURFACE.leaf);
        }
      }
      s.surface(SURFACE.cloth);
      s.blob(-0.016, 0.05, 0.03, 0.016, 0.012, 0.008, RIBBON, 0);
      s.blob(0.016, 0.05, 0.03, 0.016, 0.012, 0.008, RIBBON, 0);
      panel(
        s,
        [-0.006, 0.05, 0.032],
        [0.006, 0.05, 0.032],
        [0.014, 0.012, 0.03],
        [0.004, 0.012, 0.03],
        RIBBON,
      );
    },
    () => {
      s.surface(SURFACE.leaf);
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2;
        const a1 = ((i + 1) / 6) * Math.PI * 2;
        s.quad(
          [Math.cos(a0) * r * 0.6, 0.11 + Math.sin(a0) * r * 0.6, 0.02],
          [Math.cos(a0) * r * 1.3, 0.11 + Math.sin(a0) * r * 1.3, 0.02],
          [Math.cos(a1) * r * 1.3, 0.11 + Math.sin(a1) * r * 1.3, 0.02],
          [Math.cos(a1) * r * 0.6, 0.11 + Math.sin(a1) * r * 0.6, 0.02],
          EVERGREEN,
          [0, 0, 1],
        );
      }
    },
  );
});

/** Where a lantern's flame is (for the yards' lamplight). */
const lanternAt =
  (at: V3): Kit['anchors'] =>
  (_opts?: KitBuildOptions): KitAnchors => ({ lights: [at] });

/** A candle lantern set on the step at midwinter, with a sprig of holly at its foot. */
export const yardDoorLantern: Kit = piece(
  'yard-door-lantern',
  705,
  ({ s, rnd }) => {
    const iron = vary(palette.metal, rnd, 0.4);
    const holly = vary(EVERGREEN, rnd, 0.6);
    s.levels(
      () => {
        smallLantern(s, flameBox(-0.026, 0.014, -0.026, 0.026, 0.086, 0.026), iron, true);
        s.surface(SURFACE.leaf);
        s.blob(0.05, 0.015, 0.02, 0.026, 0.014, 0.02, holly, 0);
        s.surface(SURFACE.plain);
        s.blob(0.05, 0.029, 0.025, 0.007, 0.007, 0.007, RIBBON, 0);
      },
      () => {
        s.surface(SURFACE.plain);
        s.glow(2);
        farBox(s, -0.03, 0, -0.03, 0.03, 0.09, 0.03, palette.lantern);
        s.glow(0);
        s.surface(SURFACE.wroughtIron);
        farCylinder(s, 0, 0, 0.042, 0, 0.09, 0.13, iron, 4, Math.PI / 4);
      },
    );
  },
  lanternAt([0, 0.05, 0]),
);

// --- Children: toys in the yard, a swing ----------------------------------------------------------

/** A painted horse on wheels, a ball and a hoop left where they fell. */
export const yardToys: Kit = piece('yard-toys', 706, ({ s, rnd, seed }) => {
  const horse = pick(TOY_PAINT, seed);
  const ball = pick(TOY_PAINT, seed + 1);
  const wood = vary(palette.wood, rnd, 0.6);
  const turn = (rnd() - 0.5) * 1.2;
  const hx = -0.06;
  const bx = 0.07 + rnd() * 0.03;
  const bz = 0.05 + rnd() * 0.04;
  const hoop = rnd() < 0.6;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const at = (x: number, y: number, z: number): V3 => [hx + x * cos + z * sin, y, -x * sin + z * cos];
  s.levels(
    () => {
      // The horse: a board on four wheels, a body, a neck and a head with a dark mane.
      s.surface(SURFACE.paintedWood);
      const b0 = at(-0.05, 0.022, -0.02);
      const b1 = at(0.05, 0.03, 0.02);
      s.box(
        Math.min(b0[0], b1[0]),
        0.018,
        Math.min(b0[2], b1[2]),
        Math.max(b0[0], b1[0]),
        0.026,
        Math.max(b0[2], b1[2]),
        wood,
      );
      for (const [x, z] of [
        [-0.038, -0.024],
        [0.038, -0.024],
        [-0.038, 0.024],
        [0.038, 0.024],
      ] as const) {
        const p = at(x, 0, z);
        s.cylinder(p[0], p[2], 0.012, 0.012, 0, 0.018, palette.timber, 6);
      }
      const c = at(0, 0, 0);
      s.blob(
        c[0],
        0.07,
        c[2],
        0.045 * Math.abs(cos) + 0.022 * Math.abs(sin),
        0.026,
        0.045 * Math.abs(sin) + 0.022 * Math.abs(cos),
        horse,
        1,
      );
      const n = at(0.04, 0, 0);
      beam(s, [n[0], 0.08, n[2]], [at(0.055, 0, 0)[0], 0.125, at(0.055, 0, 0)[2]], 0.012, horse);
      const h = at(0.065, 0, 0);
      s.blob(h[0], 0.13, h[2], 0.022, 0.016, 0.016, horse, 0);
      s.blob(n[0], 0.115, n[2], 0.01, 0.022, 0.01, 0x3a2a20, 0);
      for (const lx of [-0.03, 0.03]) {
        const l = at(lx, 0, 0);
        s.cylinder(l[0], l[2], 0.006, 0.006, 0.026, 0.055, horse, 4);
      }
      // The ball.
      s.surface(SURFACE.plain);
      s.blob(bx, 0.028, bz, 0.028, 0.028, 0.028, ball, 1);
      s.blob(bx, 0.03, bz, 0.029, 0.012, 0.029, palette.white, 0);
      // A hoop lying in the grass.
      if (hoop) {
        s.surface(SURFACE.woodGrain);
        const hz = -0.06;
        for (let i = 0; i < 10; i++) {
          const a0 = (i / 10) * Math.PI * 2;
          const a1 = ((i + 1) / 10) * Math.PI * 2;
          beam(
            s,
            [0.05 + Math.cos(a0) * 0.06, 0.004, hz + Math.sin(a0) * 0.06],
            [0.05 + Math.cos(a1) * 0.06, 0.004, hz + Math.sin(a1) * 0.06],
            0.004,
            wood,
          );
        }
      }
    },
    () => {
      s.surface(SURFACE.paintedWood);
      farBox(s, hx - 0.045, 0, -0.02, hx + 0.045, 0.1, 0.02, horse);
      s.surface(SURFACE.plain);
      farBox(s, bx - 0.025, 0, bz - 0.025, bx + 0.025, 0.05, bz + 0.025, ball);
    },
  );
});

/** A garden swing: an A-frame of poles, a board on two ropes. */
export const yardSwingFrame: Kit = piece('yard-swing-frame', 707, ({ s, rnd, seed }) => {
  const pole = vary(palette.wood, rnd, 0.6);
  const seat = pick(TOY_PAINT, seed);
  const sway = (rnd() - 0.5) * 0.06;
  const w = 0.2;
  const top = 0.42;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      for (const x of [-w, w]) {
        beam(s, [x, 0.012, -0.1], [x, top, 0], 0.012, pole);
        beam(s, [x, 0.012, 0.1], [x, top, 0], 0.012, pole);
      }
      cylX(s, -w - 0.02, w + 0.02, top, 0, 0.013, pole, 6);
      s.surface(SURFACE.plain);
      for (const x of [-0.055, 0.055]) beam(s, [x, top, 0], [x, 0.12, sway], 0.003, 0xd8cdb0);
      s.surface(SURFACE.paintedWood);
      s.box(-0.07, 0.11, sway - 0.025, 0.07, 0.125, sway + 0.025, seat);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -w - 0.012, 0, -0.012, -w + 0.012, top, 0.012, pole, 'b');
      farBox(s, w - 0.012, 0, -0.012, w + 0.012, top, 0.012, pole, 'b');
      farBox(s, -w, top - 0.02, -0.01, w, top, 0.01, pole, 'b');
      s.surface(SURFACE.paintedWood);
      farBox(s, -0.07, 0.11, sway - 0.025, 0.07, 0.125, sway + 0.025, seat, '');
    },
  );
});

// --- Elders: a bench by the wall and a pipe -----------------------------------------------------

/** A bench against the wall, a cushion, and a stool beside it with a pipe and a tin. */
export const yardElderBench: Kit = piece('yard-elder-bench', 708, ({ s, rnd, seed }) => {
  const wood = vary(palette.wood, rnd, 0.6);
  const cushion = pick([0x7d5a8a, 0x8a4a3a, 0x4f6f8a, 0x6f7a4a], seed);
  const tin = vary(0x9aa3a8, rnd, 0.4);
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      s.box(-0.16, 0.085, -0.05, 0.12, 0.1, 0.04, wood);
      for (const x of [-0.14, 0.1])
        for (const z of [-0.035, 0.025]) s.box(x - 0.008, 0, z - 0.008, x + 0.008, 0.085, z + 0.008, wood);
      s.box(-0.16, 0.1, -0.06, 0.12, 0.22, -0.045, wood);
      s.surface(SURFACE.cloth);
      s.rbox(-0.12, 0.1, -0.035, -0.01, 0.12, 0.03, cushion, 0.01);
      // The stool, the pipe and the tobacco tin on it.
      s.surface(SURFACE.woodGrain);
      s.cylinder(0.17, 0, 0.03, 0.03, 0.06, 0.072, wood, 7);
      for (const a of [0.4, 2.5, 4.6])
        s.box(
          0.17 + Math.cos(a) * 0.018 - 0.005,
          0,
          Math.sin(a) * 0.018 - 0.005,
          0.17 + Math.cos(a) * 0.018 + 0.005,
          0.06,
          Math.sin(a) * 0.018 + 0.005,
          wood,
        );
      s.surface(SURFACE.plain);
      s.cylinder(0.16, 0.008, 0.01, 0.011, 0.072, 0.09, 0x5a3a28, 6);
      beam(s, [0.16, 0.078, 0.008], [0.2, 0.076, -0.01], 0.003, 0x3a2a20);
      s.cylinder(0.185, -0.012, 0.012, 0.012, 0.072, 0.082, tin, 7);
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.16, 0, -0.05, 0.12, 0.1, 0.04, wood);
      farBox(s, -0.16, 0.1, -0.06, 0.12, 0.22, -0.045, wood);
      s.surface(SURFACE.cloth);
      farBox(s, -0.12, 0.1, -0.035, -0.01, 0.12, 0.03, cushion);
      s.surface(SURFACE.woodGrain);
      farCylinder(s, 0.17, 0, 0.03, 0.03, 0, 0.072, wood, 5);
    },
  );
});

// --- A busy family: a handcart ------------------------------------------------------------------

/** A two-wheeled handcart tipped on its legs, a sack and a basket in it. */
/** A little two-wheeled cart for one pair of arms, faces +z; `k` scales it. */
export function handBarrow(s: ShapeBuilder, wood: number, rnd: () => number, k: number): void {
  const P = (x: number, y: number, z: number): V3 => [x * k, y * k, z * k];
  s.surface(SURFACE.woodGrain);
  const floor = (x: number, z: number, lift = 0): V3 => P(x, 0.08 - z * 0.2 + lift, z);
  for (let i = 0; i < 4; i++) {
    const own = vary(wood, rnd, 1.2);
    const x = (i - 1.5) * 0.046;
    bar(s, floor(x, -0.106), floor(x, 0.106), own, {
      w: 0.044 * k,
      h: 0.011 * k,
      wear: 0.34,
      soft: 0.2,
      end: tone(own, 0.35),
    });
  }
  for (const d of [-1, 1]) {
    // The shafts run right through under the bed to the handles.
    rod(
      s,
      [
        floor(d * 0.074, -0.1, -0.011),
        floor(d * 0.074, 0.1, -0.011),
        P(d * 0.074, 0.075, 0.19),
        P(d * 0.07, 0.092, 0.262),
      ],
      0.0088 * k,
      tone(wood, -0.16),
      { sides: 5, caps: true, tip: tone(wood, 0.24) },
    );
    rod(s, [floor(d * 0.074, 0.094, -0.01), P(d * 0.082, 0.004, 0.106)], 0.0085 * k, tone(wood, -0.16), {
      sides: 5,
    });
    bar(s, floor(d * 0.094, -0.104, 0.062), floor(d * 0.094, 0.104, 0.05), wood, {
      w: 0.012 * k,
      h: 0.02 * k,
      wear: 0.4,
      end: tone(wood, 0.35),
    });
    for (const z of [-0.09, 0, 0.09])
      rod(s, [floor(d * 0.091, z, -0.004), floor(d * 0.094, z, 0.058)], 0.0055 * k, tone(wood, -0.1), {
        sides: 4,
      });
    wheel(s, P(d * 0.118, 0.077, -0.06), 0.077 * k, [d, 0, 0], tone(wood, -0.05), {
      wide: 0.016 * k,
      spokes: 8,
      sides: 14,
    });
  }
  bar(s, floor(-0.09, -0.107, 0.03), floor(0.09, -0.107, 0.03), wood, {
    w: 0.01 * k,
    h: 0.052 * k,
    wear: 0.4,
  });
  s.surface(SURFACE.wroughtIron);
  rod(s, [P(-0.11, 0.077, -0.06), P(0.11, 0.077, -0.06)], 0.0068 * k, 0x6f7078, { sides: 5 });
}

export const yardHandcart: Kit = piece('yard-handcart', 709, ({ s, rnd, seed }) => {
  const wood = vary(palette.wood, rnd, 0.6);
  const sack = vary(0xc8b48a, rnd, 0.5);
  const load = Math.abs(seed) % 3;
  s.levels(
    () => {
      // The bed tips down onto its legs in front; two spoked wheels behind, a rail along each side.
      handBarrow(s, wood, rnd, 1);
      s.surface(SURFACE.cloth);
      if (load !== 1) sackOf(s, -0.03, 0.092, -0.045, 0.044, 0.112, sack, rnd);
      if (load !== 0) {
        s.surface(SURFACE.thatch);
        basket(s, [0.042, 0.074, 0.04], 0.042, 0.036, 0.046, vary(0xb08a4e, rnd, 0.5), { fill: 0x7fae4e });
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farBox(s, -0.09, 0.06, -0.1, 0.09, 0.16, 0.1, wood);
      s.surface(SURFACE.paintedWood);
      farBox(s, -0.12, 0, -0.13, -0.1, 0.14, 0.01, palette.timber, 'b');
      farBox(s, 0.1, 0, -0.13, 0.12, 0.14, 0.01, palette.timber, 'b');
    },
  );
});

// --- The front dressed for the season (the players' 'front' choice) ------------------------

/** The eaves garland's kinds: blossom (spring), bunting (summer), leaves (autumn), evergreen (winter). */
export const EAVES_KINDS = ['blossom', 'bunting', 'leaves', 'evergreen'] as const;
export type EavesKind = (typeof EAVES_KINDS)[number];

const BLOSSOM = [0xf6c9d4, 0xfbeef0, 0xeea5b8, 0xfff6e8] as const;
const AUTUMN_LEAVES = [0xc8642a, 0xd89a3a, 0xa8452a, 0xc9a045, 0x8f5a2a] as const;
const SWAG = [0x3f7a50, 0x528a55, 0x467f55] as const;
/** How far apart the garland's hooks are, tiles: one swag between each pair. */
const HOOK_SPACING = 0.55;
/** Where the hanging lanterns' flames sit under the line (tiles below it, and out from the wall). */
const LANTERN_DROP = 0.07;
const WALL_OUT = 0.035;
/** The garland's line above the kit's ground (y 0): the swags and lanterns hang below it. */
export const EAVES_TOP = 0.14;

function eavesKind(params: Params): EavesKind {
  const k = params.kind;
  return (EAVES_KINDS as readonly unknown[]).includes(k) ? (k as EavesKind) : 'blossom';
}

/** The run's width (tiles, default 1.6) and its hooks' x, evenly from one end to the other. */
export function eavesHooks(params: Params): number[] {
  const w = Math.max(0.4, Math.min(6, Number(params.width ?? 1.6) || 1.6));
  const swags = Math.max(1, Math.round(w / HOOK_SPACING));
  return Array.from({ length: swags + 1 }, (_, i) => -w / 2 + (w * i) / swags);
}

/** The winter string's lanterns: one at each hook; the light map gets every other one (ends included). */
function eavesLights(params: Params): V3[] {
  if (eavesKind(params) !== 'evergreen') return [];
  const hooks = eavesHooks(params);
  return hooks
    .filter((_, i) => i % 2 === 0 || i === hooks.length - 1)
    .map((x) => [x, EAVES_TOP - LANTERN_DROP, WALL_OUT + 0.02] as V3);
}

/**
 * A garland hung along the eaves, `width` tiles (param) across, centered on x 0: the line at
 * `EAVES_TOP` against the wall at z 0 (the layer hangs it at the measured eave), swags dipping below. Blossom in
 * spring, bunting in summer, turned leaves in autumn, and in winter an evergreen swag with a small
 * candle lantern on a wire under each hook (glow 2, each flame a few hundredths of a tile).
 */
export const yardEavesGarland: Kit = piece(
  'yard-eaves-garland',
  710,
  ({ s, rnd, params }) => {
    const kind = eavesKind(params);
    const hooks = eavesHooks(params);
    const z = WALL_OUT;
    const style: GarlandStyle =
      kind === 'blossom'
        ? {
            leaves: [palette.leaf, 0x8fb86a],
            blooms: BLOSSOM,
            every: 1,
            size: 0.8,
            sag: 0.08,
            perTile: 9,
            bloomsFront: true,
          }
        : kind === 'leaves'
          ? {
              leaves: AUTUMN_LEAVES,
              blooms: [0xd4692a, 0xe8a23a],
              every: 2,
              size: 0.8,
              sag: 0.08,
              perTile: 9,
              bloomsFront: true,
            }
          : { leaves: SWAG, blooms: [RIBBON], every: 4, size: 0.8, sag: 0.08, perTile: 9, bloomsFront: true };
    const main = kind === 'blossom' ? BLOSSOM[0] : kind === 'leaves' ? AUTUMN_LEAVES[0] : SWAG[1];
    const iron = vary(palette.metal, rnd, 0.3);
    s.levels(
      () => {
        for (let i = 0; i + 1 < hooks.length; i++) {
          const a: V3 = [hooks[i]!, EAVES_TOP, z];
          const b: V3 = [hooks[i + 1]!, EAVES_TOP, z];
          if (kind === 'bunting') buntingRun(s, a, b, 5, rnd, 0.05);
          else garlandRun(s, a, b, rnd, style);
        }
        if (kind === 'evergreen')
          for (const x of hooks) {
            // A red bow at the hook, and a little lantern on a wire under it.
            s.surface(SURFACE.cloth);
            s.blob(x, EAVES_TOP + 0.005, z + 0.012, 0.016, 0.01, 0.006, RIBBON, 0);
            s.surface(SURFACE.wroughtIron);
            beam(
              s,
              [x, EAVES_TOP - 0.005, z + 0.02],
              [x, EAVES_TOP - LANTERN_DROP + 0.025, z + 0.02],
              0.002,
              iron,
            );
            s.box(
              x - 0.014,
              EAVES_TOP - LANTERN_DROP + 0.016,
              z + 0.006,
              x + 0.014,
              EAVES_TOP - LANTERN_DROP + 0.024,
              z + 0.034,
              iron,
            );
            s.box(
              x - 0.012,
              EAVES_TOP - LANTERN_DROP - 0.024,
              z + 0.008,
              x + 0.012,
              EAVES_TOP - LANTERN_DROP - 0.018,
              z + 0.032,
              iron,
            );
            s.surface(SURFACE.plain);
            s.glow(2);
            s.box(
              x - 0.009,
              EAVES_TOP - LANTERN_DROP - 0.018,
              z + 0.011,
              x + 0.009,
              EAVES_TOP - LANTERN_DROP + 0.016,
              z + 0.029,
              palette.lantern,
            );
            s.glow(0);
          }
      },
      () => {
        // Far: the line of the garland, and in winter the lanterns' small warm points.
        const x0 = hooks[0]!;
        const x1 = hooks[hooks.length - 1]!;
        s.surface(kind === 'bunting' ? SURFACE.flags : SURFACE.leaf);
        if (kind === 'bunting')
          for (let i = 0; i + 1 < hooks.length; i++)
            farBox(
              s,
              hooks[i]! + 0.04,
              EAVES_TOP - 0.07,
              z - 0.004,
              hooks[i + 1]! - 0.04,
              EAVES_TOP - 0.01,
              z + 0.004,
              FESTIVAL_COLORS[i % FESTIVAL_COLORS.length]!,
              '',
            );
        else farBox(s, x0, EAVES_TOP - 0.05, z - 0.02, x1, EAVES_TOP - 0.005, z + 0.02, main, '');
        if (kind === 'evergreen') {
          s.surface(SURFACE.plain);
          s.glow(2);
          for (const x of hooks)
            farBox(
              s,
              x - 0.01,
              EAVES_TOP - LANTERN_DROP - 0.018,
              z + 0.01,
              x + 0.01,
              EAVES_TOP - LANTERN_DROP + 0.016,
              z + 0.03,
              palette.lantern,
              '',
            );
          s.glow(0);
        }
      },
    );
  },
  (opts?: KitBuildOptions): KitAnchors => ({ lights: eavesLights(opts?.params ?? {}) }),
);

/** Corn at the door for autumn: a shock of dry stalks tied at the waist, and three ears hung by their husks. */
export const yardCorn: Kit = piece('yard-corn', 711, ({ s, rnd, seed }) => {
  const straw = vary(0xdec382, rnd, 0.5);
  const dry = mixHex(straw, 0x8a6a3a, 0.35);
  const stalks = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + rnd() * 0.3;
    return { a, h: 0.4 + rnd() * 0.08, hex: i % 3 ? straw : dry };
  });
  const EARS = [0xc8642a, 0xe2b33c, 0x8a3a2a, 0xd8a050] as const;
  const ears = [0, 1, 2].map((i) => pick(EARS, seed + i));
  s.levels(
    () => {
      s.surface(SURFACE.thatch);
      for (const st of stalks) {
        const bx = Math.cos(st.a) * 0.045;
        const bz = Math.sin(st.a) * 0.03 - 0.015;
        const tx = Math.cos(st.a) * 0.07;
        const tz = Math.sin(st.a) * 0.045 - 0.015;
        beam(s, [bx, 0.005, bz], [bx * 0.35, 0.2, bz * 0.35], 0.006, st.hex);
        beam(s, [bx * 0.35, 0.2, bz * 0.35], [tx, st.h, tz], 0.006, st.hex);
        // A broad leaf hanging off each stalk.
        beam(s, [tx * 0.6, st.h * 0.8, tz * 0.6], [tx * 1.4, st.h * 0.66, tz * 1.4], 0.01, dry);
      }
      s.surface(SURFACE.cloth);
      s.cylinder(0, -0.01, 0.022, 0.022, 0.19, 0.215, RIBBON, 8);
      // The ears, hung in a bunch at the tie, husks pulled up.
      s.surface(SURFACE.plain);
      ears.forEach((hex, i) => {
        const x = (i - 1) * 0.022;
        s.blob(x, 0.15, 0.03, 0.013, 0.04, 0.013, hex, 0);
        s.blob(x, 0.2, 0.028, 0.01, 0.018, 0.006, 0xe8d8a8, 0);
      });
    },
    () => {
      s.surface(SURFACE.thatch);
      farCylinder(s, 0, -0.015, 0.05, 0.025, 0, 0.2, straw, 5);
      farCylinder(s, 0, -0.015, 0.025, 0.07, 0.2, 0.44, straw, 5);
    },
  );
});

/** Where a window candle's flame is (for the yards' lamplight). */
export const CANDLE_FLAME: V3 = [0, 0.062, 0];

/** A candle in the window for midwinter: a brass stick on the sill, a white candle and a small flame. */
export const yardWindowCandle: Kit = piece(
  'yard-window-candle',
  712,
  ({ s, rnd }) => {
    const brass = vary(0xc9a24a, rnd, 0.3);
    const wax = vary(0xf4ecdd, rnd, 0.2);
    s.levels(
      () => {
        s.surface(SURFACE.plain);
        s.cylinder(0, 0, 0.016, 0.014, 0, 0.006, brass, 8);
        s.cylinder(0, 0, 0.005, 0.005, 0.006, 0.014, brass, 6);
        s.cylinder(0, 0, 0.0075, 0.0075, 0.014, 0.054, wax, 7);
        s.glow(2);
        s.blob(CANDLE_FLAME[0], CANDLE_FLAME[1], CANDLE_FLAME[2], 0.0055, 0.01, 0.0055, palette.lantern, 0);
        s.glow(0);
      },
      () => {
        s.surface(SURFACE.plain);
        farBox(s, -0.008, 0, -0.008, 0.008, 0.054, 0.008, wax);
        s.glow(2);
        farBox(s, -0.006, 0.054, -0.006, 0.006, 0.072, 0.006, palette.lantern);
        s.glow(0);
      },
    );
  },
  lanternAt(CANDLE_FLAME),
);
