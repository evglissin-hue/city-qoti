// Lamplight and resting pieces (docs/spec/19-evenings.md, Supplies; 17-presentation.md, The
// world carries what it can). What the supplied pieces' kits share: the `rest` and `flame` params,
// the faded cloth's wash, the lit lantern glass the client draws over a lamp the lamplighter has
// reached, and the brazier's kit of its own (it stood in as a lantern until now).
//
// Params every supplied piece's kit reads (absent: today's look, the piece supplied):
// - `rest`: how it looks resting tonight, one of the RestKinds (`unlit`, `cold`, `bare`, `faded`,
//   `dry`). A kit ignores a rest that is not its own.
// - `flame: 'off'` (lanterns, hanging lanterns, lamp posts): the glass is drawn unlit (glow 0), for
//   a client that lights it itself when the lamp is reached (`lampFlameGeometry`, `KitAnchors.flames`).
import type { BufferGeometry } from 'three';
import { mixHex, seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { LAMP_COLORS, palette } from '../palette';
import { beam } from '../shapes';
import { SURFACE } from '../surface';
import { farCylinder } from './decorFar';
import { lathe, tone, unit, type Turn } from './handwork';
import type { Kit, KitBuildOptions } from './types';

/** How a supplied piece rests (content's `RestKind`, kept as a string here: art reads no content). */
export type PieceRest = 'unlit' | 'cold' | 'bare' | 'faded' | 'dry';

const RESTS: readonly PieceRest[] = ['bare', 'cold', 'dry', 'faded', 'unlit'];

/** The rest a build asks for (`params.rest`), or null when the piece is supplied. */
export function restOf(opts?: KitBuildOptions): PieceRest | null {
  const r = opts?.params?.rest;
  return typeof r === 'string' && (RESTS as readonly string[]).includes(r) ? (r as PieceRest) : null;
}

/** The light a lamp burns, by era (content's `Era`, kept as strings here: art reads no content). */
export type LampLight = 'old' | 'steam' | 'bright';

/**
 * What a flame's glow carries for its light: a flame is glow 2 (lit every night) or 3 (lit by the
 * lamplighter), and the part after the point names its light (0 a candle, 0.2 gas, 0.4 electric),
 * so the kit material burns each lamp its own color with no color per draw.
 */
export const LIGHT_GLOW: Readonly<Record<LampLight, number>> = { old: 0, steam: 0.2, bright: 0.4 };

/** The light a build asks for (`params.light`), else the kit's own (`own`, a candle unless given). */
export function lightOf(opts?: KitBuildOptions, own: LampLight = 'old'): LampLight {
  const l = opts?.params?.light;
  return l === 'old' || l === 'steam' || l === 'bright' ? l : own;
}

/**
 * The glow written on a lamp's glass: 2 with its light (lit every night, today's) unless the lamp
 * rests unlit or the client lights it itself (`flame: 'off'`), then 0.
 */
export function lampGlassGlow(opts?: KitBuildOptions, own: LampLight = 'old'): number {
  return restOf(opts) === 'unlit' || opts?.params?.flame === 'off' ? 0 : 2 + LIGHT_GLOW[lightOf(opts, own)];
}

/** The candle seen low in a lamp's clean glass, waiting for the lamplighter (cream wax). */
const WAX = 0xf0e2bc;
/** A gas lamp's mantle by day: a white sock of ash. */
const MANTLE = 0xe9e6dc;

/**
 * How much narrower a lantern's glass is at its foot than at its head. One number for every lantern in
 * the valley, so the one lit glass the client draws (`lampFlameGeometry`) fits all of their frames.
 */
export const GLASS_TAPER = 0.8;

/** Where a flame's heart sits in its glass, up from the foot (a share of the glass's height). */
const HEART = 0.55;
/** The top of the candle, up from the foot. */
const WICK = 0.36;
/** How dim the glass is right behind the flame: the flame must stand out from it. */
const BEHIND = 0.58;

// A lit lantern is not a lit box. The flame is the bright thing; the glass behind it takes its light,
// most right behind the flame and least in the corners. So the glow of a lamp's lit face carries, past
// the lamp (2 or 3) and its light (0, 0.2, 0.4), how dim that corner of the glass is, in hundredths: 0.01
// is the flame itself, 0.09 the far corner of a pane. A flame with no hundredths (a fire, an old kit's
// glass) burns at full strength as ever. The kit material reads it back (apps/client render/material.ts).
const DIM_FROM = 0.01;
const DIM_SPAN = 0.08;
/**
 * The hundredths of a lamp's shell: the outside of its glass, whole and bright, which the material leaves
 * out up close (one looks in at the flame) and draws from across a green, where a lamp is a point of light
 * and its hat would hide it from above.
 */
const SHELL = 0.095;

/** The glow of a point of a lit lamp: `base` 2 (every night) or 3 (the lamplighter's), its light, and how
 * dim it is there, 0 the flame to 1 the corner of a pane. */
export function litGlow(base: 2 | 3, light: LampLight, dim: number): number {
  return base + LIGHT_GLOW[light] + DIM_FROM + DIM_SPAN * Math.min(1, Math.max(0, dim));
}

/** What a lamp's glow says (`litGlow` read back): `dim` is null on a flame that burns whole. */
export function readLampGlow(
  glow: number,
): { base: 2 | 3; light: LampLight; dim: number | null; shell: boolean } | null {
  if (glow < 1.5 || glow > 3.5) return null;
  const base = glow < 2.75 ? 2 : 3;
  const k = (glow - base) * 5;
  const i = Math.min(2, Math.floor(k + 0.5));
  const rest = (k - i) / 5;
  const shell = rest > (DIM_FROM + DIM_SPAN + SHELL) / 2;
  return {
    shell,
    base,
    light: (['old', 'steam', 'bright'] as const)[i]!,
    dim: shell || rest < DIM_FROM / 2 ? null : Math.min(1, Math.max(0, (rest - DIM_FROM) / DIM_SPAN)),
  };
}

/** The point of a pane at `u` (-1 to 1 across) and `v` (0 to 1 up), on side `k`, `out` of the way out. */
function paneAt(b: FlameBox, k: number, u: number, v: number, out: number): V3 {
  const w = GLASS_TAPER + (1 - GLASS_TAPER) * v;
  const [nx, nz] = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ][k] as [number, number];
  return [
    b.center[0] + b.half[0] * w * out * (nx + nz * u),
    b.center[1] + b.half[1] * (v * 2 - 1),
    b.center[2] + b.half[2] * w * out * (nz - nx * u),
  ];
}

/** The stroke of light on a pane, bottom left to top right: [left, right] at the foot and at the top. */
const GLINTS: readonly (readonly [u0: number, u1: number, v0: number, v1: number, slant: number])[] = [
  [-0.8, -0.4, 0.36, 0.9, 0.42],
];

function glints(b: FlameBox, out: number, draw: (q: readonly V3[], n: V3) => void): void {
  for (let k = 0; k < 4; k++) {
    const n = unit([paneAt(b, k, 0, 0.5, 1)[0] - b.center[0], 0, paneAt(b, k, 0, 0.5, 1)[2] - b.center[2]]);
    for (const [u0, u1, v0, v1, slant] of GLINTS)
      draw(
        [
          paneAt(b, k, u0, v0, out),
          paneAt(b, k, u1, v0, out),
          paneAt(b, k, u1 + slant, v1, out),
          paneAt(b, k, u0 + slant, v1, out),
        ],
        n,
      );
  }
}

/** A flame's outline by its light, as [radius, height, dimness]: a candle's drop, a gas mantle, a bulb. */
const FLAMES: Readonly<Record<LampLight, readonly (readonly [number, number, number])[]>> = {
  old: [
    [0, WICK - 0.02, 0.3],
    [0.13, WICK + 0.07, 0.06],
    [0.15, WICK + 0.16, 0],
    [0.085, WICK + 0.33, 0],
    [0, WICK + 0.52, 0.12],
  ],
  steam: [
    [0.08, WICK - 0.03, 0.12],
    [0.16, WICK + 0.06, 0],
    [0.15, WICK + 0.27, 0],
    [0.08, WICK + 0.36, 0.05],
    [0, WICK + 0.38, 0.1],
  ],
  bright: [
    [0.07, WICK - 0.04, 0.3],
    [0.19, WICK + 0.08, 0],
    [0.22, WICK + 0.2, 0],
    [0.13, WICK + 0.33, 0],
    [0, WICK + 0.38, 0.04],
  ],
};

/**
 * A lantern lit: the flame, the glass behind it (the inside of each pane, seen through the open front,
 * brightest behind the flame and falling off to its corners), the warm underside of its hat, its floor,
 * the top of the candle with the light in the wax, and a stroke of the light on each pane. Drawn to fit
 * `b` inside a frame of the same taper. `small` is for the little lanterns on walls and sills, the panes
 * and a plain drop of flame; `far` the panes alone. All of it hides by day.
 */
export function litGlass(
  s: ShapeBuilder,
  b: FlameBox,
  base: 2 | 3,
  light: LampLight,
  how: 'near' | 'small' | 'far' = 'near',
): void {
  const lamp = LAMP_COLORS[light];
  const heart = mixHex(lamp, 0xfff6d8, 0.45);
  const edge = mixHex(lamp, 0xb4601f, 0.6);
  const g = (dim: number): number => litGlow(base, light, dim);
  const hex = (dim: number): number => mixHex(heart, edge, dim);
  const was = s.currentSurface;
  s.surface(SURFACE.plain);
  const inside = 0.975;
  type P = readonly [u: number, v: number, dim: number];
  const tri = (k: number, n: V3, p: P, q: P, r: P): void => {
    s.triG(
      paneAt(b, k, p[0], p[1], inside),
      paneAt(b, k, q[0], q[1], inside),
      paneAt(b, k, r[0], r[1], inside),
      n,
      [hex(p[2]), hex(q[2]), hex(r[2])],
      [g(p[2]), g(q[2]), g(r[2])],
    );
  };
  const rim: P[] = [
    [-1, 0, 1],
    [0, 0, 0.9],
    [1, 0, 1],
    [1, HEART, 0.88],
    [1, 1, 1],
    [0, 1, 0.86],
    [-1, 1, 1],
    [-1, HEART, 0.88],
  ];
  const mid: P = [0, HEART, how === 'far' ? 0.3 : BEHIND];
  for (let k = 0; k < 4; k++) {
    const p = paneAt(b, k, 0, 0.5, 1);
    const n = unit([b.center[0] - p[0], 0, b.center[2] - p[2]]);
    if (how !== 'near') {
      for (const j of [0, 2, 4, 6]) tri(k, n, mid, rim[j]!, rim[(j + 2) % 8]!);
      continue;
    }
    // A ring halfway out, so the light falls off as light does and not in a straight line.
    const ring = rim.map(([u, v, d]): P => [
      u * 0.5,
      HEART + (v - HEART) * 0.5,
      BEHIND + (d - BEHIND) * 0.55,
    ]);
    for (let j = 0; j < 8; j++) {
      const i = (j + 1) % 8;
      tri(k, n, mid, ring[j]!, ring[i]!);
      tri(k, n, ring[j]!, rim[j]!, rim[i]!);
      tri(k, n, ring[j]!, rim[i]!, ring[i]!);
    }
  }
  // The same panes from outside, and a lid, for when the lamp is far off.
  const out = base + LIGHT_GLOW[light] + SHELL;
  for (let k = 0; k < 4; k++) {
    const p = paneAt(b, k, 0, 0.5, 1);
    const n = unit([p[0] - b.center[0], 0, p[2] - b.center[2]]);
    const [q0, q1, q2, q3] = [
      paneAt(b, k, -1, 0, 1),
      paneAt(b, k, 1, 0, 1),
      paneAt(b, k, 1, 1, 1),
      paneAt(b, k, -1, 1, 1),
    ];
    const top: V3 = [b.center[0], b.center[1] + b.half[1], b.center[2]];
    for (const [a, c, d, m] of [
      [q0, q1, q2, n],
      [q0, q2, q3, n],
      [top, q3, q2, [0, 1, 0]],
    ] as [V3, V3, V3, V3][])
      s.triG(a, c, d, m, [heart, heart, heart], [out, out, out]);
  }
  if (how === 'far') {
    s.surface(was);
    return;
  }
  // Under the hat, and the tray the candle stands in.
  for (const [v, up, m, e] of how === 'near'
    ? ([
        [0.99, -1, 0.66, 0.97],
        [0.01, 1, 0.7, 0.97],
      ] as const)
    : []) {
    const c: V3 = [b.center[0], b.center[1] + b.half[1] * (v * 2 - 1), b.center[2]];
    for (let k = 0; k < 4; k++)
      s.triG(
        c,
        paneAt(b, k, -1, v, inside),
        paneAt(b, k, 1, v, inside),
        [0, up, 0],
        [hex(m), hex(e), hex(e)],
        [g(m), g(e), g(e)],
      );
  }
  // The flame, turned, each ring as bright as its place in it.
  const [cx, cz] = [b.center[0], b.center[2]];
  const wide = Math.min(b.half[0], b.half[2]) * 2;
  const y = (v: number): number => b.center[1] + b.half[1] * (v * 2 - 1);
  const turned = (
    points: readonly (readonly [number, number, number])[],
    sides: number,
    core: number,
  ): void => {
    for (let k = 0; k + 1 < points.length; k++) {
      const [p, q] = [points[k]!, points[k + 1]!];
      const at = (r: number, v: number, j: number): V3 => {
        const a = (j / sides) * Math.PI * 2 + 0.4;
        return [cx + Math.cos(a) * r * wide, y(v), cz + Math.sin(a) * r * wide];
      };
      for (let j = 0; j < sides; j++) {
        const a = ((j + 0.5) / sides) * Math.PI * 2 + 0.4;
        const n: V3 = [Math.cos(a), 0.2, Math.sin(a)];
        const h = [mixHex(core, edge, p[2] * 0.6), mixHex(core, edge, q[2] * 0.6)] as const;
        const [a0, b0, a1, b1] = [
          at(p[0], p[1], j),
          at(p[0], p[1], j + 1),
          at(q[0], q[1], j),
          at(q[0], q[1], j + 1),
        ];
        if (p[0] > 0) s.triG(a0, b0, b1, n, [h[0], h[0], h[1]], [g(p[2]), g(p[2]), g(q[2])]);
        if (q[0] > 0) s.triG(a0, b1, a1, n, [h[0], h[1], h[1]], [g(p[2]), g(q[2]), g(q[2])]);
      }
    }
  };
  const flame = FLAMES[light];
  if (how === 'small') {
    turned([flame[0]!, flame[2]!, flame[flame.length - 1]!], 4, 0xfffbe6);
    s.surface(was);
    return;
  }
  turned(flame, 6, 0xfffbe6);
  // The candle's wax holds the light a little way down.
  if (light === 'old')
    turned(
      [
        [0.125, 0.1, 0.92],
        [0.125, WICK - 0.03, 0.44],
        [0.02, WICK + 0.005, 0.36],
      ],
      6,
      mixHex(WAX, lamp, 0.4),
    );
  glints(b, 1, (q, n) => {
    const c = [0.9, 0.9, 0.76, 0.76].map((d) => [hex(d * 0.7), g(d)] as const);
    for (const [i, j, k] of [
      [0, 1, 2],
      [0, 2, 3],
    ] as const)
      s.triG(q[i]!, q[j]!, q[k]!, n, [c[i]![0], c[j]![0], c[k]![0]], [c[i]![1], c[j]![1], c[k]![1]]);
  });
  s.surface(was);
}

/**
 * What stands in a lamp's glass box `b`, near or far (the frame round it is the kit's own):
 * - lit every night (no params): the candle by day and, once it is dark, the lit glass over it;
 * - unlit for the client to light (`flame: 'off'`): the candle on its pricket (or a gas burner and its
 *   mantle) behind four clear panes, each with a stroke of the sky on it, so a lamp waiting for the
 *   lamplighter, and every lamp by day, is one you can see through. The client draws the lit glass;
 * - resting unlit (no candle tonight): empty, behind sooty glass.
 * `own` is the kit's own light (a gas lamp's is 'steam'); `params.light` asks for another.
 */
export function lampGlass(
  s: ShapeBuilder,
  b: FlameBox,
  opts: KitBuildOptions | undefined,
  own: LampLight = 'old',
): void {
  const glow = lampGlassGlow(opts, own);
  const [cx, , cz] = b.center;
  const wide = Math.min(b.half[0], b.half[2]) * 2;
  const y = (v: number): number => b.center[1] + b.half[1] * (v * 2 - 1);
  const was = s.currentSurface;
  s.surface(SURFACE.plain);
  if (restOf(opts) === 'unlit') {
    const soot = palette.lanternDark;
    const panes = (): void => {
      for (let k = 0; k < 4; k++) {
        const q = [paneAt(b, k, -1, 0, 0.97), paneAt(b, k, 1, 0, 0.97)] as const;
        const t = [paneAt(b, k, 1, 1, 0.97), paneAt(b, k, -1, 1, 0.97)] as const;
        const c = paneAt(b, k, 0, 0.5, 1);
        const n: V3 = [c[0] - cx, 0, c[2] - cz];
        // Wiped clean in the middle by somebody's sleeve, blackest under the hat.
        s.triN(q[0], q[1], t[0], n, tone(soot, 0.16), tone(soot, 0.16), soot);
        s.triN(q[0], t[0], t[1], n, tone(soot, 0.16), soot, soot);
      }
    };
    s.levels(panes, panes);
    s.surface(was);
    return;
  }
  const light = lightOf(opts, own);
  s.levels(
    () => {
      if (own === 'old') {
        // The pricket's dish, the candle with a lip where it has run, and its wick.
        lathe(
          s,
          [
            [0.2 * wide, y(0.02), palette.metal],
            [0.24 * wide, y(0.07), tone(palette.metal, 0.2)],
            [0, y(0.05), palette.metal],
          ],
          6,
          { x: cx, z: cz },
        );
        const wax: Turn[] = [
          [0.12 * wide, y(0.04), tone(WAX, -0.14)],
          [0.115 * wide, y(WICK - 0.05), WAX],
          [0.075 * wide, y(WICK), 0xfbf3dc],
          [0, y(WICK - 0.03), 0xfbf3dc],
        ];
        lathe(s, wax, 6, { x: cx, z: cz });
        lathe(
          s,
          [
            [0.022 * wide, y(WICK - 0.03), palette.char],
            [0, y(WICK + 0.09), palette.char],
          ],
          3,
          { x: cx, z: cz },
        );
      } else {
        // A burner on its pipe, and the mantle over it.
        const pipe = tone(palette.mustard, -0.3);
        lathe(
          s,
          [
            [0.05 * wide, y(0), pipe],
            [0.05 * wide, y(WICK - 0.12), pipe],
            [0.12 * wide, y(WICK - 0.04), pipe],
            [0, y(WICK - 0.02), pipe],
          ],
          6,
          { x: cx, z: cz },
        );
        lathe(
          s,
          FLAMES.steam.map(([r, v, d]): Turn => [r * wide * 0.86, y(v), tone(MANTLE, -0.2 * d)]),
          6,
          { x: cx, z: cz },
        );
      }
      const sky = 0xdcebf2;
      glints(b, 0.955, (q, n) => {
        s.triN(q[0]!, q[1]!, q[2]!, n, tone(sky, -0.12), tone(sky, -0.12), sky);
        s.triN(q[0]!, q[2]!, q[3]!, n, tone(sky, -0.12), sky, sky);
      });
    },
    () =>
      farCylinder(
        s,
        cx,
        cz,
        0.15 * wide,
        0.12 * wide,
        y(0),
        y(WICK + 0.12),
        own === 'old' ? WAX : MANTLE,
        4,
        Math.PI / 4,
      ),
  );
  if (glow)
    s.levels(
      () => litGlass(s, b, 2, light),
      () => litGlass(s, b, 2, light, 'far'),
    );
  s.surface(was);
}

/** How far faded cloth is washed toward the paper. *(tune)* */
export const FADE = 0.58;

/** A cloth color washed toward the paper (bunting, ribbons, a canopy, an arch's flowers). */
export function faded(hex: number): number {
  // Washed toward the paper, and a little grey so the hues sit back rather than turn pastel.
  return mixHex(mixHex(hex, palette.paper, FADE), 0xb9b2a6, 0.18);
}

/** A cloth color for a build: washed when it rests faded. */
export function clothOf(hex: number, opts?: KitBuildOptions): number {
  return restOf(opts) === 'faded' ? faded(hex) : hex;
}

/**
 * The glow written on a lit lamp's glass drawn by the client (`lampFlameGeometry`): 3, a lamp the
 * lamplighter lit, which burns from his round at dusk (the kit material gives it a floor of
 * brightness before full night; 2 is a light that is only seen once it is dark), with its light
 * after the point (`LIGHT_GLOW`).
 */
export const LAMP_LIT_GLOW = 3 as const;

/** How much bigger than its glass box the lit glass is drawn: not at all, it stands inside the frame. */
export const LAMP_LIT_GROW: V3 = [1, 1, 1];

/**
 * A lit lamp's glass and the flame in it (`litGlass`) in a unit box (-0.5 to 0.5) with glow
 * `LAMP_LIT_GLOW`. The client scales one instance over each flame box (`KitAnchors.flames`) of each
 * lamp lit tonight, so lighting a lamp is a matrix in one instanced draw, never a change to the
 * lantern's own geometry (no shadow redrawn, no decor rebuilt). One geometry a light: the lamps of
 * a gas-lit district are a second instanced draw.
 */
export function lampFlameGeometry(light: LampLight = 'old'): BufferGeometry {
  const s = new ShapeBuilder('high');
  litGlass(s, { center: [0, 0, 0], half: [0.5, 0.5, 0.5] }, LAMP_LIT_GLOW, light);
  return s.build(false);
}

/** A flame box in kit-local space: its middle and half its size on each axis. */
export interface FlameBox {
  center: V3;
  half: V3;
}

/** A flame box from its corners. */
export function flameBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): FlameBox {
  return {
    center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
    half: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2],
  };
}

// --- Brazier ------------------------------------------------------------------------------------

/** Where the brazier's fire sits (its light's anchor). */
export const BRAZIER_FIRE: V3 = [0, 0.4, 0];

/**
 * A brazier of its own (it was drawn as a lantern): a wrought iron fire basket of bars on three
 * splayed legs over a stone pad, with live coals and a few tongues of flame, or, resting `cold`, a
 * heap of grey ash and charred ends and no glow. The far level keeps the basket, the legs as one
 * column, and the coals or the ash.
 */
export const brazier: Kit = {
  id: 'brazier',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 61);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const cold = restOf(opts) === 'cold';
    const iron = palette.metal;
    s.surface(SURFACE.stone);
    s.levels(
      () => s.cylinder(0, 0, 0.17, 0.16, 0, 0.03, vary(palette.stone, rnd, 0.8), 8, Math.PI / 8),
      () => s.cylinder(0, 0, 0.17, 0.16, 0, 0.03, palette.stone, 6),
    );
    s.surface(SURFACE.wroughtIron);
    // Three splayed legs from the pad to the basket's foot ring.
    s.levels(
      () => {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.3;
          beam(
            s,
            [Math.cos(a) * 0.13, 0.03, Math.sin(a) * 0.13],
            [Math.cos(a) * 0.06, 0.27, Math.sin(a) * 0.06],
            0.014,
            iron,
          );
        }
        s.cylinder(0, 0, 0.075, 0.075, 0.25, 0.27, iron, 8);
      },
      () => s.cylinder(0, 0, 0.05, 0.04, 0.03, 0.27, iron, 4, Math.PI / 4),
    );
    // The basket: a shallow bowl and a rim, with upright bars between (near only).
    s.cylinder(0, 0, 0.075, 0.13, 0.27, 0.33, iron, 8, Math.PI / 8);
    s.levels(
      () => {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          beam(
            s,
            [Math.cos(a) * 0.13, 0.33, Math.sin(a) * 0.13],
            [Math.cos(a) * 0.15, 0.42, Math.sin(a) * 0.15],
            0.008,
            iron,
          );
        }
        s.cylinder(0, 0, 0.155, 0.155, 0.41, 0.425, iron, 10);
      },
      () => s.cylinder(0, 0, 0.13, 0.155, 0.33, 0.42, iron, 6),
    );
    s.surface(SURFACE.plain);
    if (cold) {
      // A heap of grey ash over the rim with a few charred ends poking out: no glow anywhere.
      s.blob(0, 0.395, 0, 0.14, 0.06, 0.14, palette.ash, 1, rnd, 0.15);
      s.nearOnly(() => {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + rnd();
          beam(
            s,
            [Math.cos(a) * 0.09, 0.42, Math.sin(a) * 0.09],
            [Math.cos(a + 2.4) * 0.05, 0.46, Math.sin(a + 2.4) * 0.05],
            0.016,
            vary(palette.char, rnd, 0.5),
          );
        }
      });
    } else {
      // Live coals under a few tongues of flame (lit every night: glow 2).
      s.glow(2);
      s.blob(0, 0.4, 0, 0.14, 0.05, 0.14, palette.coals, 1, rnd, 0.15);
      s.nearOnly(() => {
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + rnd() * 0.6;
          const r = i === 0 ? 0 : 0.055;
          const h = i === 0 ? 0.2 : 0.12 + rnd() * 0.05;
          s.cylinder(
            Math.cos(a) * r,
            Math.sin(a) * r,
            0.035,
            0,
            0.42,
            0.42 + h,
            i === 0 ? 0xffc35a : 0xff9a4a,
            5,
            a,
          );
        }
      });
      s.glow(0);
    }
    return s.build();
  },
  anchors: () => ({ lights: [BRAZIER_FIRE] }),
};
