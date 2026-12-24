// The lamps, which are in every picture of a town and at dusk are what the eye goes to first. All of
// them hold the same thing, a lantern head: a tray, four irons, four panes one can see through and a hat
// (`lanternHead`), with a candle or a gas burner inside (`lampGlass`, which also lights it). What tells
// them apart from across a street is what holds the head up: a post out of a stone, a shepherd's crook,
// a cast column with two arms, a tall fluted one with its ladder bar, an oak post with a bracket, a swan
// neck over the road, a scroll out of a wall.
//
// The head's glass is the box the client lights (`KitAnchors.flames`), so a frame is always built round
// the box and never the other way about.
import { seeded, ShapeBuilder, vary, type V3 } from '../geometry';
import { palette, palette2 } from '../palette';
import { SURFACE } from '../surface';
import { farBox, farCylinder } from './decorFar';
import { bar, block, cobble, curl, lathe, rod, tone, type Turn } from './handwork';
import { flameBox, GLASS_TAPER, lampGlass, litGlass, type FlameBox, type LampLight } from './lamplight';
import type { Kit, KitBuildOptions } from './types';

/** A four-sided turned piece's radius for half a side: its corners stand on the diagonals. */
const SQUARE = Math.SQRT2;
const CORNER = Math.PI / 4;

/** A turned profile given in half sides, for something square. */
const square = (points: readonly Turn[]): Turn[] => points.map(([r, y, h]) => [r * SQUARE, y, h]);

interface Head {
  /** Its glass, at the widest (the top). */
  box: FlameBox;
  iron: number;
  /** The hat: swept like a bell, rounded like a hood, a tall cone, or two tiers with a vent between. */
  hat: 'bell' | 'hood' | 'cone' | 'crown';
  /** What is on top of the hat: a brass ball, or a ring to hang by. */
  top: 'ball' | 'ring';
  /** A glazing bar round the panes, two thirds of the way up. */
  bars?: boolean;
}

/** A hat's outline in half widths of the glass: [half width, height over the glass's top, wear]. */
const HATS: Readonly<Record<Head['hat'], readonly (readonly [number, number, number])[]>> = {
  bell: [
    [1.44, 0.2, 0.05],
    [0.96, 0.4, 0],
    [0.58, 0.86, 0.04],
    [0.3, 1.34, 0.12],
    [0.17, 1.46, 0],
  ],
  hood: [
    [1.36, 0.2, 0.05],
    [1.22, 0.5, 0.02],
    [0.8, 0.96, 0.1],
    [0.3, 1.2, 0.16],
    [0.2, 1.34, 0],
  ],
  cone: [
    [1.5, 0.22, 0.04],
    [0.5, 1.5, 0.08],
    [0.24, 1.72, 0.14],
    [0.24, 1.86, 0],
    [0.34, 1.94, 0.2],
    [0.1, 2.06, 0],
  ],
  crown: [
    [1.34, 0.2, 0.05],
    [0.72, 0.78, 0.04],
    [0.46, 0.86, -0.3],
    [0.46, 1.08, -0.3],
    [0.78, 1.12, 0.22],
    [0.2, 1.5, 0.06],
  ],
};

/** How high over the glass a hat ends, in half widths. */
const hatTop = (h: Head['hat']): number => HATS[h][HATS[h].length - 1]![1];

/** The irons of a lantern round its glass (near). Everything is measured in half widths of the glass. */
function headNear(s: ShapeBuilder, o: Head): void {
  const { box, iron } = o;
  const [cx, , cz] = box.center;
  const w = box.half[0];
  const w0 = w * GLASS_TAPER;
  const y0 = box.center[1] - box.half[1];
  const y1 = box.center[1] + box.half[1];
  const lit = tone(iron, 0.3);
  const round = o.hat === 'cone';
  const at = { x: cx, z: cz, turn: CORNER, flat: true };
  s.surface(SURFACE.wroughtIron);
  // The tray, over a small cup; its lip is where hands and ladders have rubbed it.
  lathe(
    s,
    square([
      [w0 * 0.34, y0 - 0.58 * w, iron],
      [w0 * 0.8, y0 - 0.3 * w, iron],
      [w0 + 0.24 * w, y0 - 0.22 * w, lit],
      [w0 + 0.24 * w, y0 - 0.06 * w, lit],
      [w0 + 0.04 * w, y0, iron],
      [0, y0, iron],
    ]),
    4,
    at,
  );
  // Four irons that lean outward with the glass, and the rail that ties their heads.
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const) {
    const foot = w0 + 0.03 * w;
    const head = w + 0.03 * w;
    rod(
      s,
      [
        [cx + sx * foot, y0 - 0.02 * w, cz + sz * foot],
        [cx + sx * head, y1 + 0.02 * w, cz + sz * head],
      ],
      0.105 * w,
      iron,
      { sides: 4 },
    );
    if (!o.bars) continue;
    const v = 0.7;
    const h = w0 + (w - w0) * v + 0.02 * w;
    const y = y0 + (y1 - y0) * v;
    const [tx, tz] = sx === sz ? [sx, -sz] : [-sx, sz];
    rod(
      s,
      [
        [cx + sx * h, y, cz + sz * h],
        [cx + tx * h, y, cz + tz * h],
      ],
      0.055 * w,
      iron,
      { sides: 3 },
    );
  }
  lathe(
    s,
    square([
      [w * 1.0, y1 - 0.12 * w, iron],
      [w * 1.16, y1, iron],
      [w * 1.16, y1 + 0.08 * w, iron],
    ]),
    4,
    at,
  );
  // The hat: its underside (it is looked up at from the lane), a lip the light runs along, its slopes.
  const profile = HATS[o.hat];
  const eave = profile[0]!;
  const hat: Turn[] = [
    [w * 0.9, y1 + 0.1 * w, tone(iron, -0.25)],
    [w * eave[0], y1 + (eave[1] - 0.09) * w, tone(iron, -0.1)],
    [w * eave[0], y1 + eave[1] * w, tone(iron, 0.34)],
    ...profile.slice(1).map(([r, y, k]): Turn => [w * r, y1 + y * w, tone(iron, k)]),
  ];
  if (round) lathe(s, hat, 8, { x: cx, z: cz });
  else lathe(s, square(hat), 4, at);
  const top = y1 + hatTop(o.hat) * w;
  if (o.top === 'ball') {
    s.surface(SURFACE.plain);
    const brass = palette.mustard;
    lathe(
      s,
      [
        [0.11 * w, top - 0.02 * w, tone(brass, -0.25)],
        [0.24 * w, top + 0.2 * w, brass],
        [0.15 * w, top + 0.4 * w, tone(brass, 0.35)],
        [0, top + 0.56 * w, tone(brass, 0.35)],
      ],
      5,
      { x: cx, z: cz },
    );
    return;
  }
  const r = 0.3 * w;
  rod(
    s,
    curl([cx, top + r * 0.8, cz], [1, 0, 0], [0, 1, 0], r, r, -Math.PI / 2, Math.PI * 1.5, 6),
    0.075 * w,
    lit,
    { sides: 3 },
  );
}

/** The same head from afar: tray, irons, hat, each in as few faces as keep its outline. */
function headFar(s: ShapeBuilder, o: Head): void {
  const { box, iron } = o;
  const [cx, , cz] = box.center;
  const w = box.half[0];
  const w0 = w * GLASS_TAPER;
  const y0 = box.center[1] - box.half[1];
  const y1 = box.center[1] + box.half[1];
  s.surface(SURFACE.wroughtIron);
  farBox(s, cx - w0 * 1.25, y0 - 0.3 * w, cz - w0 * 1.25, cx + w0 * 1.25, y0, cz + w0 * 1.25, iron);
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const)
    rod(
      s,
      [
        [cx + sx * w0, y0, cz + sz * w0],
        [cx + sx * w, y1, cz + sz * w],
      ],
      0.17 * w,
      iron,
      { sides: 3 },
    );
  const hat = HATS[o.hat];
  const [eave, last] = [hat[0]!, hat[hat.length - 1]!];
  const mid = hat[o.hat === 'hood' ? 2 : o.hat === 'bell' ? 1 : 0]!;
  const at = { x: cx, z: cz, turn: CORNER, flat: true };
  const points: Turn[] = [
    [w, y1, tone(iron, -0.2)],
    [w * eave[0], y1 + 0.12 * w, tone(iron, 0.1)],
    ...(mid === eave ? [] : [[w * mid[0], y1 + mid[1] * w, iron] as Turn]),
    [0, y1 + (last[1] + 0.3) * w, tone(iron, 0.12)],
  ];
  lathe(s, square(points), 4, at);
}

/** A lantern head round `o.box`, with what stands in its glass, at whichever level is being built. */
export function lanternHead(
  s: ShapeBuilder,
  o: Head,
  opts: KitBuildOptions | undefined,
  own: LampLight = 'old',
): void {
  s.levels(
    () => headNear(s, o),
    () => headFar(s, o),
  );
  lampGlass(s, o.box, opts, own);
}

/** A ladder bar at height `y`: the lamplighter's ladder leans on it. */
function ladderBar(s: ShapeBuilder, y: number, reach: number, iron: number, alongZ = false): void {
  const p = (d: number): V3 => (alongZ ? [0, y, d] : [d, y, 0]);
  rod(s, [p(-reach), p(reach)], 0.0052, iron, { sides: 4 });
  for (const e of [-1, 1])
    rod(s, [p(e * (reach - 0.006)), p(e * (reach + 0.008))], 0.0092, tone(iron, 0.22), {
      sides: 5,
      caps: true,
    });
}

/** Four brackets that open from a post's neck to the corners under a tray: the cradle a head sits in. */
function cradle(s: ShapeBuilder, y: number, neck: number, box: FlameBox, iron: number): void {
  const w0 = box.half[0] * GLASS_TAPER;
  const top = box.center[1] - box.half[1] - 0.2 * box.half[0];
  for (let k = 0; k < 4; k++) {
    const a = CORNER + (k / 4) * Math.PI * 2;
    const at = (r: number, h: number): V3 => [Math.cos(a) * r, h, Math.sin(a) * r];
    const reach = w0 * SQUARE * 1.02;
    rod(
      s,
      [at(neck, y), at(neck + (reach - neck) * 0.62, y + (top - y) * 0.34), at(reach, top)],
      0.0042,
      iron,
      { sides: 3 },
    );
  }
}

// --- The lantern on its post ---------------------------------------------------------------------

const LANTERN_BOX = flameBox(-0.044, 0.503, -0.044, 0.044, 0.607, 0.044);

/**
 * The town's own lamp, a tile and a half apart along every street: an iron post let into a dressed
 * stone, stayed by four fins, a ladder bar, and a lantern under a bell of a hat in a cradle of irons.
 */
export const lantern: Kit = {
  id: 'lantern',
  kind: 'decor',
  build: (opts) => {
    const seed = opts?.seed ?? 21;
    const rnd = seeded(seed);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    const stone = vary(palette.stone, rnd, 0.7);
    s.surface(SURFACE.stone);
    s.levels(
      () =>
        block(s, [0, 0.0225, 0], [0.06, 0.0225, 0.06], stone, rnd, { soft: 0.011, turn: 0.06, rough: 0.002 }),
      () => farBox(s, -0.058, 0, -0.058, 0.058, 0.042, 0.058, stone),
    );
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        lathe(
          s,
          [
            [0.026, 0.04, iron],
            [0.026, 0.056, tone(iron, 0.16)],
            [0.0165, 0.074, iron],
            [0.0142, 0.292, iron],
            [0.0215, 0.3, tone(iron, 0.12)],
            [0.0215, 0.316, tone(iron, 0.3)],
            [0.0138, 0.325, iron],
            [0.0122, 0.45, iron],
            [0.0195, 0.457, tone(iron, 0.24)],
            [0.0105, 0.482, iron],
          ],
          6,
        );
        // Four fins from the post out over the stone.
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + 0.06;
          const [c, d] = [Math.cos(a), Math.sin(a)];
          const q = (r: number, y: number): V3 => [c * r, y, d * r];
          for (const side of [-1, 1])
            s.tri(q(0.012, 0.043), q(0.05, 0.043), q(0.012, 0.094), iron, [-d * side, 0, c * side]);
        }
        ladderBar(s, 0.412, 0.068, iron);
        cradle(s, 0.448, 0.012, LANTERN_BOX, iron);
      },
      () => {
        farCylinder(s, 0, 0, 0.022, 0.015, 0.04, 0.48, iron, 4, CORNER, false);
        farBox(s, -0.07, 0.404, -0.007, 0.07, 0.42, 0.007, iron, 'bk');
      },
    );
    lanternHead(s, { box: LANTERN_BOX, iron, hat: 'bell', top: 'ball', bars: true }, opts);
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.555, 0]], flames: [LANTERN_BOX] }),
};

// --- The hanging lantern on its crook -------------------------------------------------------------

const HANGING_BOX = flameBox(0.107, 0.478, -0.033, 0.173, 0.567, 0.033);

/**
 * A shepherd's crook with its second prong trodden into the turf, and a small round-shouldered lantern
 * hung in its hook. For gardens, doorways and the ends of paths.
 */
export const hangingLantern: Kit = {
  id: 'hanging-lantern',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 27);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    s.surface(SURFACE.wroughtIron);
    const hook: V3[] = [
      [0, 0, 0],
      [0.004, 0.3, 0],
      [0, 0.585, 0],
      [0.011, 0.645, 0],
      [0.043, 0.688, 0],
      [0.086, 0.695, 0],
      [0.118, 0.671, 0],
      [0.128, 0.64, 0],
      [0.14, 0.628, 0],
      [0.155, 0.634, 0],
      [0.161, 0.651, 0],
    ];
    s.levels(
      () => {
        rod(s, hook, 0.0102, iron, { sides: 5, taper: 0.66, tip: tone(iron, 0.16) });
        // The prong a boot pushes home.
        rod(
          s,
          [
            [-0.044, 0, 0],
            [-0.043, 0.05, 0],
            [-0.03, 0.062, 0],
            [0, 0.058, 0],
          ],
          0.0075,
          iron,
          { sides: 4 },
        );
        rod(
          s,
          [
            [-0.002, 0.05, 0],
            [0, 0.076, 0],
          ],
          0.0145,
          tone(iron, 0.14),
          { sides: 5 },
        );
      },
      () => {
        farCylinder(s, 0, 0, 0.013, 0.012, 0, 0.6, iron, 4, CORNER, false);
        rod(s, [hook[2]!, hook[4]!, hook[6]!, hook[8]!], 0.011, iron, { sides: 3 });
      },
    );
    // Three river stones to steady it.
    s.surface(SURFACE.stone);
    s.nearOnly(() => {
      for (let i = 0; i < 3; i++) {
        const a = 0.5 + i * 2.1 + rnd() * 0.5;
        const r = 0.026 + rnd() * 0.008;
        cobble(
          s,
          Math.cos(a) * r,
          Math.sin(a) * r,
          0.021 + rnd() * 0.007,
          0.017,
          vary(palette.stone, rnd, 1.6),
          rnd,
        );
      }
    });
    lanternHead(s, { box: HANGING_BOX, iron, hat: 'hood', top: 'ring' }, opts);
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[0.14, 0.52, 0]], flames: [HANGING_BOX] }),
};

// --- The lamp post with two arms ------------------------------------------------------------------

const POST_BOXES = [-1, 1].map((d) =>
  flameBox(d * 0.18 - 0.034, 0.62, -0.034, d * 0.18 + 0.034, 0.72, 0.034),
);

/**
 * The lamp post of a square: a cast column on a turned foot, two arms that sweep up and curl over, a
 * lantern hung from the curl of each and a brass knob between them.
 */
export const lampPost: Kit = {
  id: 'lamp-post',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    const lit = tone(iron, 0.24);
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        lathe(
          s,
          [
            [0.074, 0, iron],
            [0.07, 0.02, lit],
            [0.052, 0.034, iron],
            [0.047, 0.078, iron],
            [0.031, 0.102, lit],
            [0.0235, 0.13, iron],
            [0.019, 0.44, iron],
            [0.029, 0.45, lit],
            [0.029, 0.466, iron],
            [0.0175, 0.478, iron],
            [0.015, 0.8, iron],
            [0.023, 0.812, lit],
            [0.012, 0.828, iron],
          ],
          6,
        );
        ladderBar(s, 0.585, 0.055, iron, true);
        for (const d of [-1, 1]) {
          const p = (x: number, y: number): V3 => [d * x, y, 0];
          // The arm: out of the column, up and over, curling back under itself.
          rod(
            s,
            [
              p(0.008, 0.7),
              p(0.05, 0.742),
              p(0.092, 0.797),
              p(0.14, 0.826),
              p(0.182, 0.812),
              p(0.198, 0.788),
              p(0.182, 0.779),
            ],
            0.0095,
            iron,
            { sides: 4, taper: 0.62 },
          );
          // A leaf of iron under it.
          rod(
            s,
            [p(0.012, 0.635), p(0.05, 0.668), p(0.066, 0.712), p(0.045, 0.728), p(0.034, 0.708)],
            0.0065,
            iron,
            { sides: 3, taper: 0.7 },
          );
        }
      },
      () => {
        farCylinder(s, 0, 0, 0.066, 0.034, 0, 0.1, iron, 5, 0, false);
        farCylinder(s, 0, 0, 0.026, 0.017, 0.1, 0.83, iron, 4, CORNER, false);
        for (const d of [-1, 1])
          rod(
            s,
            [
              [0, 0.71, 0],
              [d * 0.1, 0.8, 0],
              [d * 0.19, 0.8, 0],
            ],
            0.011,
            iron,
            { sides: 3 },
          );
      },
    );
    for (const box of POST_BOXES) lanternHead(s, { box, iron, hat: 'hood', top: 'ring' }, opts);
    s.surface(SURFACE.plain);
    const brass = palette.mustard;
    s.levels(
      () =>
        lathe(
          s,
          [
            [0.008, 0.824, brass],
            [0.0185, 0.844, brass],
            [0.013, 0.864, tone(brass, 0.35)],
            [0, 0.88, brass],
          ],
          6,
        ),
      () => farBox(s, -0.015, 0.83, -0.015, 0.015, 0.876, 0.015, brass),
    );
    return s.build();
  },
  anchors: () => ({
    lights: [
      [-0.18, 0.67, 0],
      [0.18, 0.67, 0],
    ],
    flames: POST_BOXES,
  }),
};

// --- The gas lamp ---------------------------------------------------------------------------------

/** The gas lamp's iron: the lamp post's, a touch greener. */
const GAS_IRON = palette2.metal;
const GAS_BOX = flameBox(-0.047, 0.716, -0.047, 0.047, 0.826, 0.047);

/**
 * A cast iron gas street lamp of the 1800s (about 0.93): a stepped foot, a slender fluted column with
 * collars, a long ladder bar under the head and one tall lantern with a burner in it under a hat in two
 * tiers, the heat going out between them. One lantern on the column, where the lamp post has two on arms.
 */
export const gasLampKit: Kit = {
  id: 'gas-lamp',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = GAS_IRON;
    const lit = tone(iron, 0.24);
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        lathe(
          s,
          [
            [0.092, 0, iron],
            [0.09, 0.022, lit],
            [0.07, 0.03, iron],
            [0.066, 0.07, lit],
            [0.044, 0.084, iron],
            [0.034, 0.138, iron],
            [0.041, 0.15, lit],
            [0.041, 0.166, iron],
            [0.027, 0.176, iron],
          ],
          8,
          { turn: Math.PI / 8 },
        );
        // The fluted shaft: every other side stands proud.
        const [y0, y1] = [0.176, 0.618];
        const n = 12;
        for (let j = 0; j < n; j++) {
          const at = (i: number, r: number, y: number): V3 => {
            const a = (i / n) * Math.PI * 2;
            const k = r * (i % 2 ? 0.86 : 1.06);
            return [Math.cos(a) * k, y, Math.sin(a) * k];
          };
          const a = ((j + 0.5) / n) * Math.PI * 2;
          s.quad(at(j, 0.0265, y0), at(j + 1, 0.0265, y0), at(j + 1, 0.0185, y1), at(j, 0.0185, y1), iron, [
            Math.cos(a),
            0,
            Math.sin(a),
          ]);
        }
        lathe(
          s,
          [
            [0.0225, 0.41, iron],
            [0.032, 0.42, lit],
            [0.032, 0.436, iron],
            [0.0215, 0.446, iron],
          ],
          6,
        );
        lathe(
          s,
          [
            [0.0185, 0.612, iron],
            [0.03, 0.622, lit],
            [0.026, 0.65, iron],
            [0.0135, 0.69, iron],
          ],
          6,
        );
        ladderBar(s, 0.636, 0.105, iron);
        cradle(s, 0.652, 0.016, GAS_BOX, iron);
      },
      () => {
        farCylinder(s, 0, 0, 0.09, 0.06, 0, 0.08, iron, 6, 0, true);
        farCylinder(s, 0, 0, 0.036, 0.02, 0.08, 0.69, iron, 4, CORNER, false);
        farBox(s, -0.112, 0.628, -0.009, 0.112, 0.645, 0.009, iron, 'bk');
      },
    );
    lanternHead(s, { box: GAS_BOX, iron, hat: 'crown', top: 'ball', bars: true }, opts, 'steam');
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.77, 0]], flames: [GAS_BOX] }),
};

// --- Old Town's lantern ---------------------------------------------------------------------------

const OLD_BOX = flameBox(0.135, 0.452, -0.035, 0.205, 0.55, 0.035);

/**
 * An old-fashioned lantern for a preserved quarter: an oak post with a carved head, a wrought iron
 * bracket with a scroll under it, and a horn lantern on a chain under a tall round hat. Older than the
 * lamp posts, and plainly not gas.
 */
export const oldTownLanternKit: Kit = {
  id: 'old-town-lantern',
  kind: 'decor',
  build: (opts) => {
    const rnd = seeded(opts?.seed ?? 35);
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const oak = vary(palette.darkWood, rnd, 0.4);
    const iron = palette.metal;
    const stone = vary(palette.stone, rnd, 0.8);
    const x = OLD_BOX.center[0];
    s.surface(SURFACE.stone);
    s.levels(
      () => {
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047 + 0.2;
          const r = 0.047 + rnd() * 0.006;
          cobble(
            s,
            Math.cos(a) * r,
            Math.sin(a) * r,
            0.029 + rnd() * 0.006,
            0.032 + rnd() * 0.012,
            vary(stone, rnd, 1.6),
            rnd,
          );
        }
      },
      () => farCylinder(s, 0, 0, 0.066, 0.056, 0, 0.036, stone, 5),
    );
    s.surface(SURFACE.woodGrain);
    s.levels(
      () => {
        bar(s, [0, 0, 0], [0.006, 0.67, -0.004], oak, {
          w: 0.062,
          h: 0.062,
          up: [0, 0, 1],
          soft: 0.42,
          edges: 'all',
          taper: 0.86,
          wear: 0.24,
          open: 'ab',
        });
        // The carved head: a neck, a cushion and a point.
        lathe(
          s,
          square([
            [0.027, 0.668, oak],
            [0.02, 0.686, tone(oak, -0.2)],
            [0.036, 0.7, oak],
            [0.036, 0.72, tone(oak, 0.24)],
            [0.015, 0.752, oak],
            [0.018, 0.764, tone(oak, 0.2)],
            [0, 0.79, oak],
          ]),
          4,
          { x: 0.006, z: -0.004, turn: CORNER, flat: true },
        );
      },
      () => {
        farCylinder(s, 0, 0, 0.044, 0.036, 0, 0.69, oak, 4, CORNER, false);
        farCylinder(s, 0, 0, 0.05, 0, 0.69, 0.79, oak, 4, CORNER);
      },
    );
    s.surface(SURFACE.wroughtIron);
    s.levels(
      () => {
        // The bracket bites into the post, reaches out and curls up; a scroll carries it.
        rod(
          s,
          [
            [0.012, 0.648, 0],
            [0.1, 0.662, 0],
            [x + 0.004, 0.668, 0],
            [x + 0.03, 0.678, 0],
            [x + 0.036, 0.698, 0],
            [x + 0.02, 0.704, 0],
          ],
          0.0092,
          iron,
          { sides: 4, taper: 0.7 },
        );
        rod(
          s,
          [
            [0.026, 0.53, 0],
            [0.046, 0.592, 0],
            [0.09, 0.636, 0],
            [0.118, 0.628, 0],
            [0.114, 0.604, 0],
            [0.097, 0.608, 0],
          ],
          0.007,
          iron,
          { sides: 4, taper: 0.7 },
        );
        // Two straps that hold it to the post.
        for (const y of [0.535, 0.645])
          lathe(
            s,
            square([
              [0.034, y, iron],
              [0.034, y + 0.016, tone(iron, 0.2)],
            ]),
            4,
            { x: 0.004, turn: CORNER, flat: true },
          );
      },
      () => farBox(s, 0, 0.652, -0.01, x + 0.03, 0.674, 0.01, iron, 'bk'),
    );
    lanternHead(s, { box: OLD_BOX, iron, hat: 'cone', top: 'ring', bars: true }, opts);
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[OLD_BOX.center[0], 0.5015, 0]], flames: [OLD_BOX] }),
};

// --- The street lamp ------------------------------------------------------------------------------

const STREET_BOX = flameBox(-0.033, 0.628, -0.203, 0.033, 0.716, -0.137);

/**
 * A tall cast iron street lamp at the curb (about 0.86): a round foot, a slim post that leans out over
 * the road (toward -z, when the piece's back is turned to the houses) in a swan's neck, and a lantern
 * hung from the end of it. Nobody rounds it at dusk: it is the street's own, lit every night.
 */
export const streetLamp: Kit = {
  id: 'street-lamp',
  kind: 'decor',
  build: (opts) => {
    const s = new ShapeBuilder(opts?.lod ?? 'high');
    const iron = palette.metal;
    const lit = tone(iron, 0.24);
    s.surface(SURFACE.wroughtIron);
    const neck: V3[] = [
      [0, 0.6, 0],
      [0, 0.72, 0],
      [0, 0.79, -0.018],
      [0, 0.84, -0.06],
      [0, 0.85, -0.112],
      [0, 0.828, -0.156],
      [0, 0.79, -0.17],
    ];
    s.levels(
      () => {
        lathe(
          s,
          [
            [0.062, 0, iron],
            [0.058, 0.018, lit],
            [0.042, 0.03, iron],
            [0.036, 0.09, iron],
            [0.03, 0.108, lit],
            [0.0205, 0.124, iron],
            [0.016, 0.468, iron],
            [0.026, 0.478, lit],
            [0.026, 0.492, iron],
            [0.0142, 0.504, iron],
            [0.0125, 0.62, iron],
          ],
          6,
        );
        rod(s, neck, 0.0125, iron, { sides: 5, taper: 0.62 });
        rod(
          s,
          [
            [0, 0.63, -0.008],
            [0, 0.68, -0.05],
            [0, 0.735, -0.06],
            [0, 0.752, -0.035],
            [0, 0.732, -0.022],
          ],
          0.006,
          iron,
          { sides: 3, taper: 0.7 },
        );
      },
      () => {
        farCylinder(s, 0, 0, 0.052, 0.03, 0, 0.1, iron, 4, CORNER, false);
        farCylinder(s, 0, 0, 0.02, 0.014, 0.1, 0.74, iron, 4, CORNER, false);
        rod(s, [neck[1]!, neck[3]!, neck[5]!, neck[6]!], 0.0115, iron, { sides: 3 });
      },
    );
    lanternHead(s, { box: STREET_BOX, iron, hat: 'hood', top: 'ring' }, opts);
    s.surface(SURFACE.plain);
    return s.build();
  },
  anchors: () => ({ lights: [[0, 0.675, -0.17]] }),
};

// --- The small ones -------------------------------------------------------------------------------

/**
 * A small lantern in as few faces as it can be made in, for what stands on walls, sills and doorsteps:
 * tray, four irons, a hat, a candle, and its light at night. `ring` gives it something to hang by. One that
 * rides on something that moves is `carried`: its flame alone is lit, for the figures' paint has no glass.
 */
export function smallLantern(
  s: ShapeBuilder,
  box: FlameBox,
  iron: number,
  ring = false,
  carried = false,
): void {
  const [cx, , cz] = box.center;
  const w = box.half[0];
  const w0 = w * GLASS_TAPER;
  const y0 = box.center[1] - box.half[1];
  const y1 = box.center[1] + box.half[1];
  const at = { x: cx, z: cz, turn: CORNER, flat: true };
  s.surface(SURFACE.wroughtIron);
  lathe(
    s,
    square([
      [w0 * 0.7, y0 - 0.32 * w, iron],
      [w0 + 0.22 * w, y0 - 0.2 * w, tone(iron, 0.28)],
      [w0 + 0.1 * w, y0, iron],
      [0, y0, iron],
    ]),
    4,
    at,
  );
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const)
    rod(
      s,
      [
        [cx + sx * w0, y0, cz + sz * w0],
        [cx + sx * w, y1, cz + sz * w],
      ],
      0.13 * w,
      iron,
      { sides: 3 },
    );
  lathe(
    s,
    square([
      [w, y1 + 0.02 * w, tone(iron, -0.2)],
      [w * 1.55, y1 + 0.12 * w, tone(iron, 0.3)],
      [w * 0.62, y1 + 0.78 * w, iron],
      [0, y1 + 1.18 * w, tone(iron, 0.1)],
    ]),
    4,
    at,
  );
  if (ring)
    rod(
      s,
      [
        [cx, y1 + 1.0 * w, cz],
        [cx, y1 + 1.7 * w, cz],
      ],
      0.09 * w,
      iron,
      { sides: 3 },
    );
  s.surface(SURFACE.plain);
  lathe(
    s,
    [
      [0.24 * w, y0, 0xe3d3a8],
      [0.22 * w, y0 + 0.72 * box.half[1], 0xf6ebcb],
      [0, y0 + 0.86 * box.half[1], palette.char],
    ],
    4,
    { x: cx, z: cz },
  );
  if (carried) {
    const [y, h] = [y0 + 0.8 * box.half[1], box.half[1]];
    s.glow(2);
    lathe(
      s,
      [
        [0, y, palette.lantern],
        [0.42 * w, y + 0.24 * h, palette.lantern],
        [0.3 * w, y + 0.6 * h, palette.lantern],
        [0, y + 1.1 * h, palette.lantern],
      ],
      5,
      { x: cx, z: cz },
    );
    s.glow(0);
  } else litGlass(s, box, 2, 'old', 'small');
}

/** What a wall lantern takes near (its bracket too), for the budgets of what it hangs on. */
export function wallLanternInto(s: ShapeBuilder, p: V3, out: V3): V3 {
  const reach = 0.1;
  const at = (o: number, y: number): V3 => [p[0] + out[0] * o, p[1] + y, p[2] + out[2] * o];
  const iron = palette.metal;
  s.surface(SURFACE.wroughtIron);
  // The bracket: out along the top, curling up at its tip, a scroll under it down to the wall.
  rod(
    s,
    [at(-0.004, 0.012), at(0.06, 0.016), at(reach + 0.004, 0.012), at(reach + 0.018, 0.03)],
    0.0072,
    iron,
    {
      sides: 4,
      taper: 0.7,
    },
  );
  rod(s, [at(-0.002, -0.058), at(0.03, -0.03), at(0.052, 0.012)], 0.0052, iron, { sides: 3 });
  const [x, y, z] = at(reach, 0);
  smallLantern(s, flameBox(x - 0.029, y - 0.108, z - 0.029, x + 0.029, y - 0.036, z + 0.029), iron, true);
  return [x, y - 0.07, z];
}
