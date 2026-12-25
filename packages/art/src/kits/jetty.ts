// The water's edge in timber: what a stage or a dock is put together from. Piles driven a little out of
// true, black and green where the water comes and goes; planks spiked across the stringers with a gap
// between, one newer than the rest; a ladder down to a boat; rings, a cleat, a line made fast; and what
// fishers leave about: creels, floats, a box of the morning's fish, a net over a rail.
//
// These draw their own far level: a stage is a shape in the river long before it is planks.
import { mixHex, vary, type ShapeBuilder, type V3 } from '../geometry';
import { palette } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { along, bar, hang, lathe, net, off, rod, tone, unit } from './handwork';
import { basket } from './laid';
import { flameBox } from './lamplight';
import { smallLantern } from './lanterns';

const TAU = Math.PI * 2;
export const HEMP = 0xcdb27c;
const IRON = 0x6f7078;
/** What the river does to a pile between low water and high. */
const WEED = 0x4c5a38;

const endGrain = (hex: number): number => mixHex(hex, 0xf2d3a0, 0.45);

export interface PileOptions {
  r?: number;
  /** Where the water comes to on it. */
  wet?: number;
  /** An iron band round its head, against the mallet. */
  band?: boolean;
  /** Turns of a mooring line round it. */
  turns?: number;
}

/** A pile from y0 (under the water) to y1, driven a hair out of true, its head cut off sloping. */
export function pile(
  s: ShapeBuilder,
  x: number,
  z: number,
  y0: number,
  y1: number,
  hex: number,
  rnd: () => number,
  o: PileOptions = {},
): void {
  const { r = 0.036, wet = 0.03, band = false, turns = 0 } = o;
  const wood = vary(hex, rnd, 1.1);
  const lean: readonly [number, number] = [(rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.07];
  const turn = rnd() * TAU;
  // `lathe` leans about y 0; the pile stands where it is asked to at the deck's height.
  const at = { x: x - lean[0] * 0.06, z: z - lean[1] * 0.06, lean, turn };
  const was = s.currentSurface;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      const dark = mixHex(tone(wood, -0.3), WEED, 0.62);
      lathe(
        s,
        [
          [r * 1.06, y0, dark],
          [r * 1.05, wet - 0.012, dark],
          [r * 1.03, wet + 0.02, mixHex(wood, WEED, 0.3)],
          [r, wet + 0.05, wood],
          [r * 0.95, y1 - 0.012, tone(wood, 0.08)],
          [r * 0.76, y1, tone(wood, 0.34)],
          [0, y1 + 0.006, endGrain(wood)],
        ],
        8,
        at,
      );
      const X = (y: number): number => at.x + lean[0] * y;
      const Z = (y: number): number => at.z + lean[1] * y;
      if (band) {
        s.surface(SURFACE.wroughtIron);
        const y = y1 - 0.04;
        lathe(
          s,
          [
            [r * 1.02, y, IRON],
            [r * 1.05, y + 0.003, IRON],
            [r * 1.04, y + 0.019, tone(IRON, 0.24)],
            [r * 0.95, y + 0.021, IRON],
          ],
          8,
          { x: X(y), z: Z(y), turn },
        );
      }
      if (turns) {
        s.surface(SURFACE.plain);
        for (let i = 0; i < turns; i++) {
          const y = y1 - 0.075 + i * 0.0125;
          const hexI = i % 2 ? tone(HEMP, -0.1) : HEMP;
          lathe(
            s,
            [
              [r * 0.98, y - 0.006, tone(hexI, -0.3)],
              [r + 0.0105, y, hexI],
              [r * 0.98, y + 0.006, tone(hexI, 0.15)],
            ],
            8,
            { x: X(y), z: Z(y), turn: turn + i },
          );
        }
      }
    },
    () => {
      s.surface(SURFACE.woodGrain);
      farCylinder(s, x, z, r, r * 0.95, wet, y1, wood, 5, turn);
      farCylinder(s, x, z, r, r, y0, wet, mixHex(tone(wood, -0.3), WEED, 0.62), 5, turn, false);
    },
  );
  s.surface(was);
}

export interface DeckOptions {
  /** The planks' width along the run. */
  plank?: number;
  /** How thick they are. */
  thick?: number;
  /** Which way one walks: along z (planks lie across, along x) or along x. */
  runs?: 'x' | 'z';
}

/**
 * Planks across two stringers over [x0, x1] by [z0, z1], their tops at `y`: none quite as long as the next,
 * one put in last spring and still pale, their spikes gone to rust.
 */
export function decking(
  s: ShapeBuilder,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  hex: number,
  rnd: () => number,
  o: DeckOptions = {},
): void {
  const { plank = 0.098, thick = 0.024, runs = 'z' } = o;
  const P = (a: number, h: number, c: number): V3 => (runs === 'z' ? [c, h, a] : [a, h, c]);
  const [a0, a1, c0, c1] = runs === 'z' ? [z0, z1, x0, x1] : [x0, x1, z0, z1];
  const was = s.currentSurface;
  s.levels(
    () => {
      s.surface(SURFACE.woodGrain);
      const n = Math.max(1, Math.round((a1 - a0) / plank));
      const w = (a1 - a0) / n;
      const fresh = Math.floor(rnd() * n);
      for (let i = 0; i < n; i++) {
        const a = a0 + (i + 0.5) * w;
        const gray = vary(mixHex(hex, 0xb3a798, 0.24 + rnd() * 0.2), rnd, 1.2);
        const own = i === fresh && n > 5 ? tone(palette.wood, 0.2) : gray;
        const [u, v] = [(rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.02];
        const skew = (rnd() - 0.5) * 0.007;
        const lift = (rnd() - 0.5) * 0.003;
        const mid = y - thick / 2 + lift;
        bar(s, P(a - skew, mid, c0 + u - 0.004), P(a + skew, mid, c1 + v + 0.004), own, {
          w: w - 0.0065,
          h: thick,
          wear: 0.26,
          soft: 0.22,
          end: endGrain(own),
          noBase: true,
        });
        for (const c of [c0 + 0.035, c1 - 0.035])
          for (const d of [-0.22, 0.22]) {
            const [q, t] = [a + d * w, 0.0042];
            const h = mid + thick / 2 + 0.0008;
            s.quad(
              P(q - t, h, c - t),
              P(q + t, h, c - t),
              P(q + t, h, c + t),
              P(q - t, h, c + t),
              0x6b4a3c,
              [0, 1, 0],
            );
          }
      }
      s.surface(SURFACE.timber);
      for (const c of [c0 + 0.035, c1 - 0.035])
        bar(s, P(a0 + 0.005, y - thick - 0.018, c), P(a1 - 0.005, y - thick - 0.018, c), tone(hex, -0.42), {
          w: 0.034,
          h: 0.036,
          soft: 0,
          end: tone(hex, -0.2),
        });
    },
    () => {
      s.surface(SURFACE.woodGrain);
      const g = mixHex(hex, 0xb3a798, 0.34);
      farBox(s, x0, y - thick - 0.03, z0, x1, y, z1, g, 'b');
    },
  );
  s.surface(was);
}

/**
 * A ladder down from a stage's edge at (x, z), facing out along (nx, nz): two stiles that stand up past the
 * planks to hold on by, and rungs down into the water.
 */
export function waterLadder(
  s: ShapeBuilder,
  x: number,
  z: number,
  nx: number,
  nz: number,
  y0: number,
  y1: number,
  hex: number,
): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    s.surface(SURFACE.timber);
    const P = (u: number, y: number, o: number): V3 => [x + nx * o - nz * u, y, z + nz * o + nx * u];
    for (const u of [-0.062, 0.062])
      rod(
        s,
        [
          P(u, y0, 0.034),
          P(u, y1 + 0.004, 0.022),
          P(u, y1 + 0.1, 0.014),
          P(u, y1 + 0.118, -0.012),
          P(u, y1 + 0.1, -0.03),
        ],
        0.0092,
        hex,
        { sides: 5 },
      );
    const n = Math.max(2, Math.floor((y1 - y0) / 0.062));
    for (let i = 0; i <= n; i++) {
      const y = y1 - 0.012 - i * 0.062;
      if (y < y0) break;
      const wet = y < 0.03;
      rod(
        s,
        [P(-0.062, y, 0.028), P(0.062, y, 0.028)],
        0.0074,
        wet ? mixHex(tone(hex, -0.2), WEED, 0.5) : tone(hex, 0.16),
        { sides: 5 },
      );
    }
    s.surface(was);
  });
}

/** An iron ring let hang from a staple in a face at `p`, facing `n` (on the ground plane). */
export function ringAt(s: ShapeBuilder, p: V3, n: readonly [number, number], r = 0.026): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    s.surface(SURFACE.wroughtIron);
    const [nx, nz] = n;
    rod(
      s,
      [
        [p[0] - nx * 0.004, p[1], p[2] - nz * 0.004],
        [p[0] + nx * 0.012, p[1] + 0.004, p[2] + nz * 0.012],
      ],
      0.0085,
      IRON,
      { sides: 5, caps: true },
    );
    const ring = Array.from({ length: 9 }, (_, i): V3 => {
      const a = (i / 8) * TAU;
      return [
        p[0] + nx * (0.012 + 0.004 * Math.cos(a)) - nz * Math.sin(a) * r,
        p[1] - r + Math.cos(a) * r,
        p[2] + nz * (0.012 + 0.004 * Math.cos(a)) + nx * Math.sin(a) * r,
      ];
    });
    rod(s, ring, 0.0044, tone(IRON, 0.1), { sides: 4 });
    s.surface(was);
  });
}

/** A line made fast from a to b, slack enough for the river to rise. */
export function mooring(s: ShapeBuilder, a: V3, b: V3, sag = 0.05): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    s.surface(SURFACE.plain);
    rod(s, hang(a, b, sag, 6), 0.0056, HEMP, { sides: 4 });
    s.surface(was);
  });
}

/** A wooden cleat on a deck with its line belayed round it. */
export function cleat(s: ShapeBuilder, x: number, y: number, z: number, turn: number, hex: number): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    const [c, d] = [Math.cos(turn), Math.sin(turn)];
    const P = (u: number, h: number, v = 0): V3 => [x + u * c - v * d, y + h, z + u * d + v * c];
    s.surface(SURFACE.woodGrain);
    for (const u of [-0.018, 0.018]) rod(s, [P(u, 0), P(u, 0.022)], 0.008, hex, { sides: 5 });
    rod(s, [P(-0.05, 0.034), P(-0.018, 0.026), P(0.018, 0.026), P(0.05, 0.034)], 0.0085, tone(hex, 0.2), {
      sides: 5,
      caps: true,
    });
    s.surface(SURFACE.plain);
    rod(
      s,
      [
        P(-0.03, 0.02, 0.014),
        P(0.03, 0.03, -0.014),
        P(0.034, 0.018, 0.012),
        P(-0.03, 0.03, -0.014),
        P(-0.034, 0.016, 0.012),
      ],
      0.0048,
      HEMP,
      { sides: 3 },
    );
    s.surface(was);
  });
}

/** A creel: a round-shouldered fish basket with a lid, a hole in the lid and a strap. */
export function creel(s: ShapeBuilder, x: number, y: number, z: number, turn: number, k = 1): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    const cane = 0xc29a5e;
    s.surface(SURFACE.thatch);
    const [rx, rz, h] = [0.062 * k, 0.042 * k, 0.07 * k];
    basket(s, [x, y, z], rx, rz, h, cane, { handle: false, flare: -0.12, turn });
    const [c, d] = [Math.cos(turn), Math.sin(turn)];
    const P = (u: number, hh: number, v: number): V3 => [x + u * c - v * d, y + hh, z + u * d + v * c];
    const n = 10;
    const rim = (i: number): V3 => P(Math.cos((i / n) * TAU) * rx, h, Math.sin((i / n) * TAU) * rz);
    const top = P(0, h * 1.2, 0);
    for (let i = 0; i < n; i++)
      s.triN(rim(i), rim((i + 1) % n), top, [0, 1, 0], i % 2 ? tone(cane, 0.16) : tone(cane, -0.06));
    const hole = (u: number, v: number): V3 => P(rx * 0.3 + u * 0.016 * k, h * 1.17, v * 0.011 * k);
    s.quad(hole(-1, -1), hole(1, -1), hole(1, 1), hole(-1, 1), 0x4a3a34, [0, 1, 0]);
    s.surface(SURFACE.cloth);
    rod(
      s,
      [
        P(-rx * 0.96, h * 0.8, 0),
        P(-rx * 1.35, h * 0.3, rz * 0.9),
        P(0, 0.006, rz * 1.7),
        P(rx * 1.3, h * 0.3, rz * 0.9),
        P(rx * 0.96, h * 0.8, 0),
      ],
      0.0048 * k,
      0x8a5a44,
      { sides: 3 },
    );
    s.surface(was);
  });
}

/** A shallow box of the morning's fish, laid head to tail on fern. */
export function fishBox(
  s: ShapeBuilder,
  x: number,
  y: number,
  z: number,
  turn: number,
  rnd: () => number,
  fish = 5,
): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    const [c, d] = [Math.cos(turn), Math.sin(turn)];
    const P = (u: number, h: number, v: number): V3 => [x + u * c - v * d, y + h, z + u * d + v * c];
    const N = (u: number, h: number, v: number): V3 => [u * c - v * d, h, u * d + v * c];
    const [W, D, H] = [0.105, 0.068, 0.058];
    s.surface(SURFACE.woodGrain);
    const wood = vary(0xc9a678, rnd, 0.8);
    for (const v of [-1, 1])
      for (const h of [0.014, 0.043])
        bar(s, P(-W, h, v * D), P(W, h, v * D), vary(wood, rnd, 1), {
          w: 0.009,
          h: 0.025,
          soft: 0.2,
          wear: 0.3,
        });
    for (const u of [-1, 1]) {
      bar(s, P(u * (W - 0.005), H / 2, -D), P(u * (W - 0.005), H / 2, D), tone(wood, -0.1), {
        w: 0.012,
        h: H,
        soft: 0.2,
        wear: 0.4,
        open: 'ab',
      });
      const o = P(u * (W + 0.0014), H * 0.62, 0);
      s.quad(
        off(o, N(0, 0, 1), -0.02),
        off(o, N(0, 0, 1), 0.02),
        off(off(o, N(0, 0, 1), 0.02), [0, 1, 0], 0.011),
        off(off(o, N(0, 0, 1), -0.02), [0, 1, 0], 0.011),
        0x4a3a34,
        N(u, 0, 0),
      );
    }
    s.surface(SURFACE.plain);
    s.quad(
      P(-W, H * 0.62, -D),
      P(W, H * 0.62, -D),
      P(W, H * 0.62, D),
      P(-W, H * 0.62, D),
      0x5f8a4c,
      [0, 1, 0],
    );
    for (let i = 0; i < fish; i++) {
      const u = -W + 0.028 + ((2 * W - 0.056) * i) / Math.max(1, fish - 1);
      const k = i % 2 ? 1 : -1;
      const slip = (rnd() - 0.5) * 0.012;
      const silver = vary([0x9fb4bd, 0xb4c0c0, 0x8aa3b2][i % 3]!, rnd, 0.8);
      const [nose, tail] = [P(u + slip, H * 0.86, k * D * 0.84), P(u - slip, H * 0.8, -k * D * 0.92)];
      const g = (t: number, w: number, h: number): V3 => {
        const q = along(nose, tail, t);
        return [q[0] + w * c, q[1] + h, q[2] + w * d];
      };
      for (const e of [-1, 1]) {
        s.tri(nose, g(0.3, e * 0.0155, -0.004), g(0.3, 0, 0.0095), silver, N(e, 1.2, 0));
        s.quad(
          g(0.3, e * 0.0155, -0.004),
          g(0.8, e * 0.005, -0.002),
          g(0.8, 0, 0.004),
          g(0.3, 0, 0.0095),
          e > 0 ? tone(silver, 0.35) : silver,
          N(e, 1.2, 0),
        );
        s.tri(g(0.79, 0, 0.002), g(1, e * 0.0145, 0.003), g(0.95, 0, 0.002), tone(silver, -0.15), [0, 1, 0]);
      }
      const eye = g(0.12, 0.004, 0.0058);
      s.quad(
        off(eye, N(1, 0, 0), -0.0024),
        off(eye, N(0, 0, 1), -0.0024),
        off(eye, N(1, 0, 0), 0.0024),
        off(eye, N(0, 0, 1), 0.0024),
        palette.ink,
        [0, 1, 0],
      );
    }
    s.surface(was);
  });
}

/**
 * A net hung to dry over a rail from a to b, its foot let fall to y `foot`: bights between its ties, corks
 * along the hem.
 */
export function dryingNet(
  s: ShapeBuilder,
  a: V3,
  b: V3,
  foot: number,
  out: readonly [number, number],
  hex = 0x6f7f74,
): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    s.surface(SURFACE.plain);
    const at = (u: number, v: number): V3 => {
      const p = along(a, b, u);
      const bight = 0.03 * Math.abs(Math.sin(Math.PI * u * 3));
      const belly = 0.03 * v * v + 0.016 * Math.sin(u * 11) * v;
      const y = p[1] - bight * (1 - v) - (p[1] - foot - 0.03 * Math.sin(u * 5)) * v;
      return [p[0] + out[0] * belly, y, p[2] + out[1] * belly];
    };
    const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.085));
    net(s, n, 5, at, hex, 0.0025);
    for (let i = 0; i <= n; i += 2) {
      const c = at(i / n, 1);
      const [w, red] = [0.0155, i % 4 ? palette.white : 0xc9764f];
      lathe(
        s,
        [
          [0, c[1] - w, tone(red, -0.2)],
          [w, c[1] - w * 0.4, red],
          [w, c[1] + w * 0.4, red],
          [0, c[1] + w, tone(red, 0.2)],
        ],
        6,
        { x: c[0], z: c[2] },
      );
    }
    s.surface(was);
  });
}

/**
 * A lantern on a post at a stage's corner: an oak post with a crook of iron and a small lantern on it.
 * Returns the flame's place for the night's lights.
 */
export function stageLantern(
  s: ShapeBuilder,
  x: number,
  z: number,
  h: number,
  turn: number,
  hex: number,
  y0 = 0,
): V3 {
  const [c, d] = [Math.cos(turn), Math.sin(turn)];
  const flame: V3 = [x + c * 0.1, h - 0.115, z + d * 0.1];
  const was = s.currentSurface;
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      bar(s, [x, y0, z], [x, h, z], hex, {
        w: 0.034,
        h: 0.034,
        up: [c, 0, d],
        edges: 'all',
        soft: 0.4,
        wear: 0.24,
        end: endGrain(hex),
        open: 'a',
      });
      s.surface(SURFACE.wroughtIron);
      rod(
        s,
        [
          [x, h - 0.075, z],
          [x + c * 0.05, h - 0.03, z + d * 0.05],
          [x + c * 0.1, h - 0.022, z + d * 0.1],
          [x + c * 0.118, h - 0.036, z + d * 0.118],
        ],
        0.0052,
        IRON,
        { sides: 4 },
      );
      const k = 0.024;
      smallLantern(
        s,
        flameBox(flame[0] - k, h - 0.142, flame[2] - k, flame[0] + k, h - 0.084, flame[2] + k),
        0x4a4650,
        true,
      );
    },
    () => {
      s.surface(SURFACE.timber);
      farBox(s, x - 0.017, y0, z - 0.017, x + 0.017, h, z + 0.017, hex, 'b');
      s.surface(SURFACE.wroughtIron);
      const was2 = s.glowNow;
      s.glow(2);
      farBox(
        s,
        flame[0] - 0.026,
        h - 0.145,
        flame[2] - 0.026,
        flame[0] + 0.026,
        h - 0.08,
        flame[2] + 0.026,
        palette.lantern,
        'b',
      );
      s.glow(was2);
    },
  );
  s.surface(was);
  return flame;
}

/**
 * A jib crane on a dock: a post stepped in the deck and shored, a boom that swings over the water, a fall of
 * rope through a block, and whatever is coming ashore on the hook (`load` draws it, hung from the point it is
 * given).
 */
export function jib(
  s: ShapeBuilder,
  foot: V3,
  h: number,
  reach: readonly [number, number],
  hex: number,
  hook: number,
  load: (at: V3) => void,
): void {
  const was = s.currentSurface;
  const [x, y, z] = foot;
  const len = Math.hypot(reach[0], reach[1]);
  const f: V3 = [reach[0] / len, 0, reach[1] / len];
  const tip: V3 = [x + reach[0], y + h * 1.04, z + reach[1]];
  const head: V3 = [x, y + h, z];
  const knee = along([x, y + h * 0.46, z], tip, 0.02);
  s.levels(
    () => {
      s.surface(SURFACE.timber);
      const o = { edges: 'all', soft: 0.4, wear: 0.22 } as const;
      bar(s, [x, y, z], head, hex, { w: 0.066, h: 0.066, up: f, ...o, end: endGrain(hex), open: 'a' });
      bar(s, off(head, f, -0.09), tip, tone(hex, 0.08), {
        w: 0.044,
        h: 0.05,
        ...o,
        end: endGrain(hex),
        bow: 0.012,
      });
      bar(s, knee, along(head, tip, 0.62), tone(hex, 0.04), { w: 0.036, h: 0.036, ...o, open: 'ab' });
      for (const k of [-1, 1])
        bar(
          s,
          [x - f[2] * k * 0.17, y, z + f[0] * k * 0.17],
          [x - f[2] * k * 0.02, y + h * 0.42, z + f[0] * k * 0.02],
          tone(hex, -0.08),
          { w: 0.03, h: 0.03, soft: 0, open: 'ab' },
        );
      s.surface(SURFACE.wroughtIron);
      for (const v of [0.1, 0.86])
        lathe(
          s,
          [
            [0.0475, y + h * v, IRON],
            [0.05, y + h * v + 0.004, IRON],
            [0.049, y + h * v + 0.024, tone(IRON, 0.2)],
            [0.044, y + h * v + 0.026, IRON],
          ],
          4,
          { x, z, turn: Math.atan2(f[2], f[0]) + Math.PI / 4, flat: true },
        );
      // The block at the boom's end, the fall, and the winch the rope comes home to.
      const b: V3 = [tip[0] - f[0] * 0.02, tip[1] - 0.052, tip[2] - f[2] * 0.02];
      s.surface(SURFACE.woodGrain);
      lathe(
        s,
        [
          [0.008, b[1] - 0.026, tone(hex, 0.3)],
          [0.021, b[1] - 0.012, tone(hex, 0.24)],
          [0.021, b[1] + 0.012, tone(hex, 0.3)],
          [0.008, b[1] + 0.024, tone(hex, 0.2)],
        ],
        6,
        { x: b[0], z: b[2] },
      );
      s.surface(SURFACE.plain);
      rod(
        s,
        [
          [b[0], b[1] - 0.02, b[2]],
          [b[0], hook + 0.03, b[2]],
        ],
        0.0056,
        HEMP,
        { sides: 4 },
      );
      const drum: V3 = [x + f[0] * 0.066, y + h * 0.3, z + f[2] * 0.066];
      rod(s, [[b[0] - f[0] * 0.012, b[1], b[2] - f[2] * 0.012], off(drum, [0, 1, 0], 0.02)], 0.0046, HEMP, {
        sides: 3,
      });
      s.surface(SURFACE.woodGrain);
      const side: V3 = [-f[2], 0, f[0]];
      rod(s, [off(drum, side, -0.06), off(drum, side, 0.06)], 0.026, tone(hex, 0.16), {
        sides: 7,
        caps: true,
      });
      s.surface(SURFACE.plain);
      rod(s, [off(drum, side, -0.034), off(drum, side, 0.034)], 0.031, HEMP, { sides: 7, caps: true });
      s.surface(SURFACE.wroughtIron);
      rod(
        s,
        [
          off(drum, side, 0.06),
          off(drum, side, 0.076),
          off(off(drum, side, 0.078), [0, 1, 0], -0.055),
          off(off(drum, side, 0.112), [0, 1, 0], -0.056),
        ],
        0.0066,
        IRON,
        { sides: 4, caps: true },
      );
      rod(
        s,
        [
          [b[0], hook + 0.034, b[2]],
          [b[0], hook + 0.012, b[2]],
          [b[0] + f[0] * 0.012, hook, b[2] + f[2] * 0.012],
          [b[0] + f[0] * 0.02, hook + 0.012, b[2] + f[2] * 0.02],
        ],
        0.0052,
        IRON,
        { sides: 4 },
      );
      load([b[0] + f[0] * 0.008, hook + 0.002, b[2] + f[2] * 0.008]);
    },
    () => {
      s.surface(SURFACE.timber);
      farBox(s, x - 0.033, y, z - 0.033, x + 0.033, y + h, z + 0.033, hex, 'b');
      bar(s, head, tip, hex, { w: 0.044, h: 0.05, soft: 0, open: 'a' });
      bar(s, knee, along(head, tip, 0.62), hex, { w: 0.036, h: 0.036, soft: 0, open: 'ab' });
    },
  );
  s.surface(was);
}

/** A lifebelt hung on a face at `p`, facing `n`: cork under canvas, four red bands and its line. */
export function lifebelt(s: ShapeBuilder, p: V3, n: readonly [number, number], r = 0.062): void {
  s.nearOnly(() => {
    const was = s.currentSurface;
    s.surface(SURFACE.cloth);
    const u: V3 = [-n[1], 0, n[0]];
    const m = 16;
    const at = (i: number): V3 => {
      const a = (i / m) * TAU;
      return [
        p[0] + u[0] * Math.cos(a) * r + n[0] * 0.014,
        p[1] + Math.sin(a) * r,
        p[2] + u[2] * Math.cos(a) * r + n[1] * 0.014,
      ];
    };
    for (let i = 0; i < m; i++)
      rod(s, [at(i), at(i + 1)], 0.0145, i % 4 === 0 ? palette.accentRed : palette.white, { sides: 6 });
    s.surface(was);
  });
}

/** The unit vector from a to b on the ground plane. */
export function toward(a: V3, b: V3): readonly [number, number] {
  const f = unit([b[0] - a[0], 0, b[2] - a[2]]);
  return [f[0], f[2]];
}
