// What villagers hold and use in their doings by the hour, and the free pieces that stand by them.
import { type V3 } from '../geometry';
import { type Channel, PALM_R, RIG, RigBuilder } from '../rig';
import { SURFACE } from '../surface';
import { armPoint } from '../walk';
import { cloth, fixed, HAND_R, HOLD_POSE, REACH_POSE, READ_POSE } from './figureForm';
import { handProp, isHandProp, SEEDBAG_TOP } from './handProps';
import { HAND_UP, lute as heldLute, lantern as poleLantern, recorder, reedPipe } from './instruments';
import { onShoulder, sash } from './wardrobe';
import { type BufferGeometry } from 'three';

// ------------------------------------------------------------------------------------ Props

/**
 * What folk hold and use in their doings by the hour (docs/spec/17-presentation.md, A living
 * village), drawn by the agents layer with the resident material. Held props sit in the figure's
 * frame (feet at y 0, facing +z) and are bound to the arm that holds them, so they swing with it:
 * a broom, a watering can, a pipe and a snowball in the right hand; a newspaper, laundry, a ball and
 * an umbrella held still in front (their poses keep the hands there). Free props stand in the world
 * on their own: a ball or a snowball in flight, a skipping rope turning, a chalked hopscotch grid,
 * a snowman.
 */
export type PropKind =
  | 'axe'
  | 'ball'
  | 'basket'
  | 'broom'
  | 'bucket'
  | 'can'
  | 'chalk'
  | 'concertina'
  | 'crust'
  | 'cup'
  | 'fiddle'
  | 'flowers'
  | 'hammer'
  | 'hoe'
  | 'lantern'
  | 'laundry'
  | 'lute'
  | 'marketbasket'
  | 'paper'
  | 'pipe'
  | 'plank'
  | 'recorder'
  | 'reedpipe'
  | 'rod'
  | 'rope'
  | 'saw'
  | 'sawhorse'
  | 'scythe'
  | 'seedbag'
  | 'sheaf'
  | 'shears'
  | 'snowball'
  | 'snowman'
  | 'umbrella';

export const PROP_KINDS: readonly PropKind[] = [
  'axe',
  'ball',
  'basket',
  'broom',
  'bucket',
  'can',
  'chalk',
  'concertina',
  'crust',
  'cup',
  'fiddle',
  'flowers',
  'hammer',
  'hoe',
  'lantern',
  'laundry',
  'lute',
  'marketbasket',
  'paper',
  'pipe',
  'plank',
  'recorder',
  'reedpipe',
  'rod',
  'rope',
  'saw',
  'sawhorse',
  'scythe',
  'seedbag',
  'sheaf',
  'shears',
  'snowball',
  'snowman',
  'umbrella',
];

/** The skipping rope's loop: its ends at x -0.5 and 0.5 and its belly a unit below, in its own frame. */
export const ROPE_SPAN = 1;

/** A besom broom in the right hand, its handle on down the line of the arm to the bristles. */
function broom(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const wood: Channel = { ...fixed(0x9a7448, arm), surface: SURFACE.woodGrain };
  const [hx, hy, hz] = HAND_R;
  // At rest the arm hangs, so the handle runs straight down through the fist; the sweep raises the
  // arm about 50 degrees forward, which lays the bristles on the ground ahead.
  b.tube(
    [
      [hx, hy + 0.03, hz],
      [hx, hy - 0.06, hz],
      [hx, hy - 0.162, hz],
    ],
    [0.0034, 0.0034, 0.0038],
    4,
    wood,
  );
  b.tube(
    [
      [hx, hy - 0.158, hz],
      [hx, hy - 0.2, hz],
      [hx, hy - 0.214, hz],
    ],
    [0.0085, 0.0155, 0.012],
    6,
    fixed(0xc9a45c, arm),
  );
  b.nub([hx, hy - 0.158, hz], [0.0072, 0.0036, 0.0072], fixed(0x6b4a30, arm));
}

/** A green tin watering can hanging from the right hand, its spout forward and up. */
function can(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const tin = fixed(0x5f8a6a, arm);
  const [hx, hy, hz] = HAND_R;
  const y = hy - 0.03;
  const z = hz + 0.006;
  b.ellipsoid([hx, y, z], [0.0155, 0.017, 0.018], 8, 3, () => tin);
  b.tube(
    [
      [hx, y - 0.002, z + 0.014],
      [hx, y + 0.011, z + 0.037],
      [hx, y + 0.018, z + 0.047],
    ],
    [0.0036, 0.003, 0.005],
    5,
    tin,
  );
  b.tube(
    [
      [hx, y + 0.014, z - 0.012],
      [hx, hy + 0.001, z],
      [hx, y + 0.014, z + 0.012],
    ],
    [0.002, 0.002, 0.002],
    3,
    fixed(0x4a6e55, arm),
  );
}

/** A briar pipe in the right hand, the bowl up, the stem toward the mouth. */
function pipe(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const [hx, hy, hz] = HAND_R;
  b.tube(
    [
      [hx + 0.002, hy + 0.003, hz + 0.004],
      [hx + 0.013, hy + 0.009, hz + 0.008],
      [hx + 0.023, hy + 0.017, hz + 0.01],
    ],
    [0.002, 0.0019, 0.0017],
    4,
    fixed(0x3b2a20, arm),
  );
  b.tube(
    [
      [hx - 0.003, hy - 0.004, hz + 0.003],
      [hx - 0.003, hy + 0.0085, hz + 0.003],
    ],
    [0.0046, 0.0052],
    6,
    fixed(0x7a4a2c, arm),
  );
  b.nub([hx - 0.003, hy + 0.0085, hz + 0.003], [0.004, 0.0014, 0.004], fixed(0xe0783a, arm));
}

/**
 * A carpenter's hammer in the right hand, the shaft forward from the fist and the iron head at
 * its end (a raised arm swings it up and over, as the work motion does for a chop).
 */
function hammer(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const [hx, hy, hz] = HAND_R;
  const wood: Channel = { ...fixed(0xa5784a, arm), surface: SURFACE.woodGrain };
  b.tube(
    [
      [hx, hy - 0.002, hz - 0.01],
      [hx, hy - 0.001, hz + 0.024],
      [hx, hy, hz + 0.054],
    ],
    [0.0028, 0.0026, 0.0024],
    4,
    wood,
  );
  const iron = fixed(0x55595f, arm);
  b.box(hx - 0.0075, hy - 0.0078, hz + 0.048, hx + 0.0075, hy + 0.0078, hz + 0.061, iron);
  // The claw, a little tail of iron behind the head.
  b.nub([hx, hy + 0.003, hz + 0.0455], [0.0032, 0.004, 0.0075], iron);
}

/**
 * A plank carried in both hands in front of the chest (the hands forward, under it), bare pale
 * wood. It rests on the palms where the hold pose puts them (`HOLD_POSE`), as long as the
 * figure's reach and a little more.
 */
function plank(b: RigBuilder): void {
  const wood: Channel = { ...fixed(0xdcb682), surface: SURFACE.woodGrain };
  const end = fixed(0xb98a58);
  const [, hy, hz] = armPoint(-1, HOLD_POSE, PALM_R);
  const y0 = hy + 0.0037;
  const z0 = hz - 0.0167;
  const z1 = hz + 0.0163;
  const half = 0.14;
  b.box(-half, y0 + 0.011, z0 - 0.0003, half, y0 + 0.022, z1 + 0.0003, wood);
  // A second board under it, shorter, so it reads as timber and not a ruler.
  b.box(-half + 0.024, y0, z0, half - 0.024, y0 + 0.011, z1, { ...wood, shade: 0.9 });
  b.box(-half - 0.0015, y0 + 0.011, z0, -half, y0 + 0.022, z1, end);
  b.box(half, y0 + 0.011, z0, half + 0.0015, y0 + 0.022, z1, end);
}

/**
 * The sawyer's sawhorse, in the figure's frame (its feet at the origin, facing +z): where the
 * plank lies on it. The saw's teeth ride along `top` through the stroke (`TASK.saw`), across the
 * plank at its right-hand end, past the trestle. `top` from 0.042 to where the new arm carries
 * the teeth in the same poses (0.061 to 0.071 through the stroke): a trestle a little under the knee.
 */
export const SAWHORSE = { top: 0.063, x0: -0.088, x1: 0.12, z0: 0.133, z1: 0.195 } as const;

/**
 * A low trestle with a plank across it, the saw's kerf in the plank's overhanging end and a
 * little sawdust under it. A ground piece drawn with the sawyer at their place and scale (agents
 * layer), in the figure's frame but not the arm's or the bow's: it stays put while they saw.
 */
function sawhorse(b: RigBuilder): void {
  const { top, x0, x1, z0, z1 } = SAWHORSE;
  const wood: Channel = { ...fixed(0xdcb682), surface: SURFACE.woodGrain };
  const frame: Channel = { ...fixed(0x8a6a48), surface: SURFACE.woodGrain };
  const zc = (z0 + z1) / 2;
  const t = 0.006;
  const beam = top - t;
  // The trestle: a beam along under the plank on two splayed pairs of legs.
  b.box(-0.022, beam - 0.008, zc - 0.005, 0.092, beam, zc + 0.005, frame);
  for (const x of [-0.014, 0.084])
    for (const s of [-1, 1])
      b.tube(
        [
          [x, beam - 0.004, zc],
          [x + (x < 0.03 ? -0.006 : 0.006), 0.0025, zc + s * 0.034],
        ],
        [0.0032, 0.0032],
        4,
        frame,
      );
  // The plank across it, its end out past the trestle where the saw cuts.
  b.box(x0, beam, z0, x1, top, z1, wood);
  const cut = -0.047;
  b.box(cut - 0.0012, top - 0.0005, z0 - 0.0004, cut + 0.0012, top + 0.0004, z1 + 0.0004, fixed(0x5a4530));
  // Sawdust on the ground under the cut.
  const dust = fixed(0xe8d4a8);
  b.ellipsoid([cut, 0.0008, zc], [0.024, 0.0015, 0.03], 8, 2, () => dust);
}

/**
 * A newspaper held open in front of the chest (sitting or standing with both hands forward).
 * Its foot a little under the hands where the read pose puts them (`READ_POSE`), its outer
 * edges in them.
 */
function paper(b: RigBuilder): void {
  const page = fixed(0xf1ead8);
  const print = fixed(0xbdb5a4);
  const [hx, hy, hz] = armPoint(-1, READ_POSE, PALM_R);
  const y0 = hy - 0.0095;
  const y1 = y0 + 0.05;
  const z = hz + 0.003;
  const w = -hx + 0.0025;
  const at = (k: number): number => y0 + (y1 - y0) * k;
  // Two leaves meeting at the fold, angled toward the reader.
  b.quad([-w, y0, z - 0.011], [0, y0, z], [0, y1, z + 0.005], [-w, y1, z - 0.006], page, [0, 0.2, 1]);
  b.quad([0, y0, z], [w, y0, z - 0.011], [w, y1, z - 0.006], [0, y1, z + 0.005], page, [0, 0.2, 1]);
  // The backs of the leaves, a shade darker: the reader's side.
  b.quad([0, y0, z], [-w, y0, z - 0.011], [-w, y1, z - 0.006], [0, y1, z + 0.005], print, [0, -0.2, -1]);
  b.quad([w, y0, z - 0.011], [0, y0, z], [0, y1, z + 0.005], [w, y1, z - 0.006], print, [0, -0.2, -1]);
  // A headline and columns, a shade darker, just off the page.
  const zz = (xx: number, k: number): number => z - (Math.abs(xx) / w) * 0.011 + 0.0011 + 0.005 * k;
  b.quad(
    [-w * 0.86, at(0.79), zz(-w * 0.86, 0.79)],
    [-w * 0.14, at(0.79), zz(-w * 0.14, 0.79)],
    [-w * 0.14, at(0.92), zz(-w * 0.14, 0.92)],
    [-w * 0.86, at(0.92), zz(-w * 0.86, 0.92)],
    fixed(0x4a4038),
    [0, 0.2, 1],
  );
  for (const x of [-w * 0.82, w * 0.16]) {
    const x1 = x + w * 0.66;
    b.quad(
      [x, at(0.11), zz(x, 0.11)],
      [x1, at(0.11), zz(x1, 0.11)],
      [x1, at(0.68), zz(x1, 0.68)],
      [x, at(0.68), zz(x, 0.68)],
      print,
      [0, 0.2, 1],
    );
  }
}

/**
 * A washing line on two props in front of the figure, a sheet being pegged out in the middle
 * (the hands up at it, MOTION.reach) and a shirt and a pair of socks already hung beside it.
 */
function laundry(b: RigBuilder): void {
  const wood: Channel = { ...fixed(0x8a6a48), surface: SURFACE.woodGrain };
  // The line a hair over the hands where the reach pose puts them (`REACH_POSE`), just beyond them.
  const reach = armPoint(-1, REACH_POSE, PALM_R);
  const lineY = reach[1] + 0.0018;
  const z = reach[2] + 0.0077;
  for (const x of [-0.3, 0.3])
    b.tube(
      [
        [x, 0, z],
        [x, lineY + 0.02, z],
      ],
      [0.0055, 0.0045],
      4,
      wood,
    );
  b.tube(
    [
      [-0.3, lineY, z],
      [0, lineY - 0.008, z],
      [0.3, lineY, z],
    ],
    [0.0016, 0.0016, 0.0016],
    3,
    fixed(0xe8e0d0),
  );
  // Cloth hanging from the line, both faces, gently rippled.
  const hang = (x0: number, x1: number, drop: number, hex: number, cols: number): void => {
    for (let i = 0; i < cols; i++) {
      const xa = x0 + ((x1 - x0) * i) / cols;
      const xb = x0 + ((x1 - x0) * (i + 1)) / cols;
      const za = z + Math.sin(i * 1.7) * 0.005;
      const zb = z + Math.sin((i + 1) * 1.7) * 0.005;
      const top = lineY - 0.004;
      const ch = fixed(hex);
      b.quad([xa, top - drop, za], [xb, top - drop, zb], [xb, top, zb], [xa, top, za], ch, [0, 0, 1]);
      b.quad([xb, top - drop, zb], [xa, top - drop, za], [xa, top, za], [xb, top, zb], ch, [0, 0, -1]);
    }
  };
  hang(-0.085, 0.085, 0.1, 0xf6f2e8, 6);
  hang(-0.085, 0.085, 0.008, 0x7fa7c4, 1);
  // A shirt: a body and two short sleeves.
  hang(0.14, 0.215, 0.075, 0xd48a86, 2);
  hang(0.12, 0.235, 0.022, 0xd48a86, 2);
  // A pair of socks.
  hang(-0.215, -0.2, 0.045, 0x5f8a6a, 1);
  hang(-0.185, -0.17, 0.045, 0x5f8a6a, 1);
  for (const x of [-0.07, 0.07, 0.15, 0.2, -0.207, -0.177])
    b.box(x - 0.003, lineY - 0.008, z - 0.003, x + 0.003, lineY + 0.006, z + 0.003, wood);
}

/** A wicker laundry basket on the ground beside the figure. */
function basket(b: RigBuilder): void {
  const wicker: Channel = { ...fixed(0xb88a50), surface: SURFACE.woodGrain };
  b.lathe({
    rows: [
      { y: 0.0, rx: 0.03, rz: 0.024 },
      { y: 0.031, rx: 0.038, rz: 0.03 },
      { y: 0.037, rx: 0.0395, rz: 0.0315 },
    ],
    seg: 10,
    cx: 0.1,
    cz: 0.04,
    face: () => wicker,
  });
  b.ellipsoid(
    [0.1, 0.035, 0.04],
    [0.034, 0.011, 0.026],
    8,
    2,
    () => fixed(0xece6d8),
    Math.PI / 8,
    0,
    Math.PI / 2,
  );
}

/** A ball, a unit across (scaled where it is drawn): red with a cream band. */
function ball(b: RigBuilder): void {
  b.ellipsoid([0, 0, 0], [0.5, 0.5, 0.5], 10, 5, (_x, y) =>
    Math.abs(y) < 0.3 ? fixed(0xf0e2c0) : fixed(0xc0523e),
  );
}

/** A snowball, a unit across. */
function snowball(b: RigBuilder): void {
  b.ellipsoid([0, 0, 0], [0.5, 0.47, 0.5], 8, 4, () => fixed(0xf4f6f8));
}

/** A skipping rope's loop (ROPE_SPAN): the ends at x -0.5 and 0.5, the belly at y -1. */
function rope(b: RigBuilder): void {
  const pts: V3[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    pts.push([u - 0.5, -Math.sin(u * Math.PI), 0]);
  }
  b.tube(
    pts,
    pts.map(() => 0.045),
    4,
    fixed(0xf0dca8),
  );
}

/** A hopscotch grid chalked on the ground, about 0.9 tiles long along +z, from z 0. */
function chalk(b: RigBuilder): void {
  const white = fixed(0xe9e6de);
  const w = 0.007;
  const y = 0.004;
  const line = (x0: number, z0: number, x1: number, z1: number): void => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * w;
    const nz = (dx / l) * w;
    b.quad(
      [x0 - nx, y, z0 - nz],
      [x1 - nx, y, z1 - nz],
      [x1 + nx, y, z1 + nz],
      [x0 + nx, y, z0 + nz],
      white,
      [0, 1, 0],
    );
  };
  const s = 0.15;
  // One, one, two, one, two, and the round home at the top.
  const rows: number[] = [1, 1, 2, 1, 2];
  rows.forEach((n, i) => {
    const z0 = i * s;
    const z1 = z0 + s;
    const half = (n * s) / 2;
    line(-half, z0, half, z0);
    line(-half, z1, half, z1);
    line(-half, z0, -half, z1);
    line(half, z0, half, z1);
    if (n === 2) line(0, z0, 0, z1);
  });
  const top = rows.length * s;
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI;
    const a1 = ((i + 1) / 8) * Math.PI;
    line(
      Math.cos(a0) * s * 0.75,
      top + Math.sin(a0) * s * 0.75,
      Math.cos(a1) * s * 0.75,
      top + Math.sin(a1) * s * 0.75,
    );
  }
}

/** A snowman about 0.32 tall: three balls, coal eyes, a carrot nose, twig arms and a knitted hat. */
function snowman(b: RigBuilder): void {
  const snow = fixed(0xf4f6f8);
  b.ellipsoid([0, 0.07, 0], [0.085, 0.075, 0.085], 10, 5, () => snow);
  b.ellipsoid([0, 0.175, 0], [0.062, 0.058, 0.062], 10, 5, () => snow);
  b.ellipsoid([0, 0.26, 0], [0.045, 0.045, 0.045], 10, 5, () => snow);
  const coal = fixed(0x2a221c);
  for (const s of [-1, 1]) b.nub([s * 0.016, 0.27, 0.04], [0.0065, 0.0065, 0.004], coal);
  for (const y of [0.15, 0.175, 0.2]) b.nub([0, y, 0.06], [0.006, 0.006, 0.004], coal);
  b.tube(
    [
      [0, 0.258, 0.04],
      [0, 0.256, 0.075],
    ],
    [0.008, 0.001],
    5,
    fixed(0xe0783a),
  );
  const twig = fixed(0x6b4a30);
  for (const s of [-1, 1])
    b.tube(
      [
        [s * 0.05, 0.19, 0],
        [s * 0.1, 0.22, 0.01],
        [s * 0.13, 0.25, 0.0],
      ],
      [0.005, 0.004, 0.003],
      3,
      twig,
    );
  b.lathe({
    rows: [
      { y: 0.285, rx: 0.044, rz: 0.044 },
      { y: 0.3, rx: 0.042, rz: 0.042 },
      { y: 0.318, rx: 0.026, rz: 0.026 },
      { y: 0.326, rx: 0, rz: 0 },
    ],
    seg: 10,
    face: () => fixed(0xc0523e),
  });
  b.nub([0, 0.33, 0], [0.012, 0.012, 0.012], fixed(0xf2ead8));
}

/** An umbrella held up over the head (the arm in HOLD_UP), its canopy in the instance color. */
function umbrella(b: RigBuilder): void {
  const [hx, hy, hz] = HAND_UP;
  // The shaft leans back from the hand, so the canopy sits over the head and shoulders.
  const top: V3 = [-0.004, 0.372, 0.032];
  b.tube([[hx, hy - 0.01, hz + 0.003], top], [0.0022, 0.002], 4, fixed(0x3b3229));
  b.tube(
    [
      [hx, hy - 0.006, hz + 0.002],
      [hx - 0.001, hy - 0.02, hz + 0.004],
      [hx + 0.004, hy - 0.025, hz + 0.008],
    ],
    [0.0028, 0.0028, 0.0028],
    3,
    fixed(0x8a5a3a),
  );
  // Eight panels from the crown down to a scalloped rim, a little domed.
  const n = 8;
  const r = 0.105;
  const rim = top[1] - 0.052;
  const mid = top[1] - 0.022;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const p = (a: number, rr: number, y: number): V3 => [
      top[0] + Math.sin(a) * rr,
      y,
      top[2] + Math.cos(a) * rr,
    ];
    const ch = i % 2 ? cloth : { ...cloth, shade: 0.8 };
    b.tri(top, p(a0, r * 0.6, mid), p(a1, r * 0.6, mid), ch, [Math.sin(am), 1, Math.cos(am)]);
    b.quad(p(a0, r * 0.6, mid), p(a0, r, rim), p(a1, r, rim), p(a1, r * 0.6, mid), ch, [
      Math.sin(am),
      0.6,
      Math.cos(am),
    ]);
    // The underside, darker, so it is not see-through from below.
    b.quad(
      p(a1, r * 0.6, mid - 0.002),
      p(a1, r, rim - 0.002),
      p(a0, r, rim - 0.002),
      p(a0, r * 0.6, mid - 0.002),
      { ...cloth, shade: 0.55 },
      [0, -1, 0],
    );
    b.tri(
      top,
      p(a1, r * 0.6, mid - 0.002),
      p(a0, r * 0.6, mid - 0.002),
      { ...cloth, shade: 0.55 },
      [0, -1, 0],
    );
  }
  b.nub([top[0], top[1] + 0.005, top[2]], [0.0036, 0.0065, 0.0036], fixed(0x3b3229));
}

/**
 * The seed bag's strap, from the bag at the right hip up across the chest and over the left
 * shoulder, lying on the body (the bag itself is the hand props' own).
 */
function seedbagStrap(b: RigBuilder): void {
  const lift = 0.0021;
  const top = onShoulder(0.0215, 0, lift);
  const pts = [SEEDBAG_TOP, ...sash(-0.0255, 0.1515, 0.02, top[1] - 0.0034, lift), top];
  b.tube(
    pts,
    pts.map(() => 0.0016),
    4,
    fixed(0x6b4a30),
  );
}

/** Geometry for a prop (PropKind). Free props come out at a unit or their own size; see each. */
export function propGeometry(kind: PropKind, near = false): BufferGeometry {
  const b = new RigBuilder();
  // The near level's make for what is held up close.
  if (near) b.fine = 2;
  if (kind === 'ball') ball(b);
  else if (kind === 'basket') basket(b);
  else if (kind === 'broom') broom(b);
  else if (kind === 'can') can(b);
  else if (kind === 'chalk') chalk(b);
  else if (kind === 'hammer') hammer(b);
  else if (kind === 'lantern') poleLantern(b);
  else if (kind === 'laundry') laundry(b);
  else if (kind === 'lute') heldLute(b);
  else if (kind === 'paper') paper(b);
  else if (kind === 'pipe') pipe(b);
  else if (kind === 'plank') plank(b);
  else if (kind === 'recorder') recorder(b);
  else if (kind === 'reedpipe') reedPipe(b);
  else if (kind === 'rope') rope(b);
  else if (kind === 'sawhorse') sawhorse(b);
  else if (kind === 'snowball') snowball(b);
  else if (kind === 'snowman') snowman(b);
  else if (isHandProp(kind)) handProp(b, kind);
  else umbrella(b);
  if (kind === 'seedbag') seedbagStrap(b);
  return b.build(0.3);
}
