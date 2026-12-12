// P9J: the things people hold for what they do out of doors: a rod with its line and float, a
// bucket, an axe, a saw, a scythe, a hoe, shears, a seed bag at the hip, a sheaf, a market basket, a
// bunch of flowers, a cup, a crust, and the picnic player's fiddle and concertina. Built in the
// figure's frame (feet at y 0, facing +z, the right hand on -x) and drawn by the agents layer with
// the resident material, one pool a kind, like the residents' own props.
//
// A tool is built in the pose it is used in: `on(pose)` takes a point of the figure's frame, as the
// right hand holds it in that arm pose (a `TASKS` pose from tasks.ts), back to the hanging arm, and
// the faces ride the right forearm, so the rig carries the tool through the whole stroke and the
// grip stays on the handle. `TOOL_GRIPS` names where the left hand holds each two-handed tool;
// tasks.test.ts holds the left hand there in both poses of the stroke.
import type { Channel, Rig } from '../rig';
import { FIDDLE_CHIN, HELD } from '../armPoses';
import { PALM_R as RIG_PALM_R, RIG, RigBuilder } from '../rig';
import { SURFACE } from '../surface';
import { armRest, TASK, TASKS } from '../tasks';
import { armPoint, type ArmPose } from '../walk';

type V3 = [number, number, number];

/** The kinds this kit draws (each a `PropKind` too). */
export type HandPropKind =
  | 'axe'
  | 'bucket'
  | 'concertina'
  | 'crust'
  | 'cup'
  | 'fiddle'
  | 'flowers'
  | 'hoe'
  | 'marketbasket'
  | 'rod'
  | 'saw'
  | 'scythe'
  | 'seedbag'
  | 'shears'
  | 'sheaf';

export const HAND_PROPS: readonly HandPropKind[] = [
  'axe',
  'bucket',
  'concertina',
  'crust',
  'cup',
  'fiddle',
  'flowers',
  'hoe',
  'marketbasket',
  'rod',
  'saw',
  'scythe',
  'seedbag',
  'shears',
  'sheaf',
];

const HAND_SET = new Set<string>(HAND_PROPS);

/** Whether a prop kind is one of this kit's. */
export function isHandProp(kind: string): kind is HandPropKind {
  return HAND_SET.has(kind);
}

/** The right palm as the arm hangs (the residents kit's `HAND_R`; a test holds the two together). */
export const PALM_R: V3 = RIG_PALM_R;
const PALM_L: V3 = [-PALM_R[0], PALM_R[1], PALM_R[2]];

/**
 * P9J: the seated hand's rest for a cup or a crust (`SIT_MOUTH`): the pipe's low pose in the rig, the
 * forearm forward. A cup is built upright in it, so the hand coming up to the mouth tips it there.
 */
export const MOUTH_REST: ArmPose = { ax: -0.5, ay: 0.35, az: 0, elbow: 0.5 };

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** The right hand's palm in a pose. */
export function palmAt(pose: Readonly<ArmPose>, side: 1 | -1 = -1): V3 {
  return armPoint(side, pose, side > 0 ? PALM_L : PALM_R);
}

/** The directions each tool is built along (figure frame, in its build pose). */
const AXE_ALONG = norm([0.03, -0.5, 0.866]);
const HOE_ALONG = norm([0.25, -0.6, 0.75]);
const SCYTHE_UP = norm([0.08, 0.069, -0.02]);

/**
 * P9J: where the left hand holds each two-handed tool: the task, the right arm's pose the tool is
 * built in, and the grip in the figure's frame in that pose.
 */
export const TOOL_GRIPS: Readonly<
  Record<'axe' | 'hoe' | 'scythe', { task: number; build: ArmPose; grip: V3 }>
> = {
  axe: {
    task: TASK.chop,
    build: TASKS[TASK.chop].right[0],
    grip: add(palmAt(TASKS[TASK.chop].right[0]), AXE_ALONG, -0.026),
  },
  hoe: {
    task: TASK.hoe,
    build: TASKS[TASK.hoe].right[1],
    grip: add(palmAt(TASKS[TASK.hoe].right[1]), HOE_ALONG, -0.03),
  },
  scythe: {
    task: TASK.scythe,
    build: TASKS[TASK.scythe].right[0],
    grip: add(palmAt(TASKS[TASK.scythe].right[0]), SCYTHE_UP, 0.06),
  },
};

/** What a hand-held tool is used for: the task whose pose it is built in, or null for a thing carried. */
export function handPropTool(kind: string): number | null {
  if (kind === 'rod') return TASK.cast;
  if (kind === 'axe') return TASK.chop;
  if (kind === 'saw') return TASK.saw;
  if (kind === 'hoe') return TASK.hoe;
  if (kind === 'scythe') return TASK.scythe;
  if (kind === 'shears') return TASK.snip;
  return null;
}

const ARM = RIG.forearmR;
const on =
  (pose: Readonly<ArmPose>) =>
  (p: V3): V3 =>
    armRest(-1, pose, p);
const REST = on({ ax: 0, ay: 0, az: 0, elbow: 0 });
const ch = (hex: number, rig?: Rig, surface?: number): Channel => ({
  hex,
  ...(rig !== undefined ? { rig } : {}),
  ...(surface !== undefined ? { surface } : {}),
});
const wood = (hex: number, rig?: Rig): Channel => ch(hex, rig, SURFACE.woodGrain);

/** A rod or a handle: a tube through points of the pose, mapped back to the hanging arm. */
function stick(b: RigBuilder, map: (p: V3) => V3, pts: V3[], radii: number[], c: Channel, n = 4): void {
  b.tube(pts.map(map), radii, n, c);
}

/** A thin box from its center and three half-axes in the pose (a blade, an axe's head, a handle). */
function slab(b: RigBuilder, map: (p: V3) => V3, c: V3, u: V3, v: V3, w: V3, chan: Channel): void {
  const corner = (su: number, sv: number, sw: number): V3 =>
    map([
      c[0] + u[0] * su + v[0] * sv + w[0] * sw,
      c[1] + u[1] * su + v[1] * sv + w[1] * sw,
      c[2] + u[2] * su + v[2] * sv + w[2] * sw,
    ]);
  const o = map(c);
  const dir = (a: V3): V3 => {
    const p = map(add(c, a));
    return [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  };
  const faces: [V3, [number, number, number][]][] = [
    [
      u,
      [
        [1, -1, -1],
        [1, 1, -1],
        [1, 1, 1],
        [1, -1, 1],
      ],
    ],
    [
      [-u[0], -u[1], -u[2]],
      [
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, 1],
        [-1, 1, -1],
      ],
    ],
    [
      v,
      [
        [-1, 1, -1],
        [-1, 1, 1],
        [1, 1, 1],
        [1, 1, -1],
      ],
    ],
    [
      [-v[0], -v[1], -v[2]],
      [
        [-1, -1, -1],
        [1, -1, -1],
        [1, -1, 1],
        [-1, -1, 1],
      ],
    ],
    [
      w,
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 1, 1],
        [-1, 1, 1],
      ],
    ],
    [
      [-w[0], -w[1], -w[2]],
      [
        [-1, -1, -1],
        [-1, 1, -1],
        [1, 1, -1],
        [1, -1, -1],
      ],
    ],
  ];
  for (const [out, k] of faces) {
    const [a, bb, cc, d] = k.map(([su, sv, sw]) => corner(su, sv, sw)) as [V3, V3, V3, V3];
    b.quad(a, bb, cc, d, chan, dir(out));
  }
}

/** A flat blade seen from both sides: a quad of the pose (a saw's plate, a scythe's blade). */
function plate(b: RigBuilder, map: (p: V3) => V3, pts: [V3, V3, V3, V3], chan: Channel): void {
  const [a, bb, c, d] = pts.map(map) as [V3, V3, V3, V3];
  const n = norm(cross([bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]));
  b.quad(a, bb, c, d, chan, n);
  b.quad(a, d, c, bb, chan, [-n[0], -n[1], -n[2]]);
}

/** A fishing rod held low over the water, its line out to a red float on the water ahead. */
function rod(b: RigBuilder): void {
  const pose = TASKS[TASK.cast].right[0];
  const map = on(pose);
  const h = palmAt(pose);
  const d = norm([-0.08, 0.42, 0.9]);
  const tip = add(h, d, 0.33);
  stick(b, map, [add(h, d, -0.018), add(h, d, 0.024)], [0.0034, 0.0032], ch(0xc9a46a, ARM));
  stick(b, map, [add(h, d, -0.02), add(h, d, 0.15), tip], [0.0024, 0.0017, 0.0008], wood(0x5a3d28, ARM));
  b.nub(map(add(add(h, d, 0.03), [0, -0.007, 0])), [0.005, 0.005, 0.005], ch(0x6a6e72, ARM));
  // The line to the float, on the water about a tile ahead and a little below the bank.
  const float: V3 = [h[0] - 0.03, -0.045, 0.56];
  stick(b, map, [tip, float], [0.0008, 0.0008], ch(0xe8e4d8, ARM), 3);
  b.nub(map(add(float, [0, 0.004, 0])), [0.0045, 0.004, 0.0045], ch(0xd2463a, ARM));
  b.nub(map(add(float, [0, -0.002, 0])), [0.004, 0.003, 0.004], ch(0xf2efe6, ARM));
}

/** A wooden pail with two iron bands on a bail, hanging from the right hand, a little out from the leg. */
function bucket(b: RigBuilder, water = true): void {
  const [hx, hy, hz] = PALM_R;
  const cx = hx - 0.014;
  const cz = hz + 0.004;
  const top = hy - 0.028;
  const bottom = hy - 0.066;
  const staves = wood(0x8a6a48, ARM);
  const iron = ch(0x4a4642, ARM);
  stick(
    b,
    REST,
    [
      [cx, bottom, cz],
      [cx, top, cz],
    ],
    [0.015, 0.018],
    staves,
    8,
  );
  stick(
    b,
    REST,
    [
      [cx, top - 0.007, cz],
      [cx, top - 0.004, cz],
    ],
    [0.0178, 0.0182],
    iron,
    8,
  );
  stick(
    b,
    REST,
    [
      [cx, bottom + 0.004, cz],
      [cx, bottom + 0.007, cz],
    ],
    [0.0153, 0.0157],
    iron,
    8,
  );
  b.nub([cx, bottom, cz], [0.015, 0.002, 0.015], staves);
  if (water) b.nub([cx, top - 0.005, cz], [0.0165, 0.0015, 0.0165], ch(0x5d7f95, ARM));
  stick(
    b,
    REST,
    [
      [cx + 0.0175, top, cz],
      [hx, hy + 0.004, hz],
      [cx - 0.0175, top, cz],
    ],
    [0.0011, 0.0011, 0.0011],
    iron,
    3,
  );
}

/** An axe: the handle from the fist forward and down to the block, the head's edge toward it. */
function axe(b: RigBuilder): void {
  const pose = TASKS[TASK.chop].right[0];
  const map = on(pose);
  const h = palmAt(pose);
  const d = AXE_ALONG;
  const e = norm([0, -0.866, -0.5]);
  const x: V3 = [1, 0, 0];
  stick(
    b,
    map,
    [add(h, d, -0.035), add(h, d, 0.05), add(h, d, 0.135)],
    [0.0029, 0.0026, 0.0026],
    wood(0xa5784a, ARM),
  );
  const head = add(h, d, 0.125);
  slab(
    b,
    map,
    add(head, e, 0.011),
    [e[0] * 0.015, e[1] * 0.015, e[2] * 0.015],
    [d[0] * 0.0065, d[1] * 0.0065, d[2] * 0.0065],
    [x[0] * 0.003, 0, 0],
    ch(0x5a5e64, ARM),
  );
  slab(
    b,
    map,
    add(head, e, 0.027),
    [e[0] * 0.003, e[1] * 0.003, e[2] * 0.003],
    [d[0] * 0.009, d[1] * 0.009, d[2] * 0.009],
    [0.0016, 0, 0],
    ch(0xc8ccd0, ARM),
  );
}

/** A handsaw: a wooden grip in the fist and the blade on forward and down, its teeth below. */
function saw(b: RigBuilder): void {
  const pose = TASKS[TASK.saw].right[0];
  const map = on(pose);
  const h = palmAt(pose);
  const d = norm([0, -0.4, 0.92]);
  const e = norm([0, -0.92, -0.4]);
  slab(
    b,
    map,
    add(h, e, 0.004),
    [d[0] * 0.009, d[1] * 0.009, d[2] * 0.009],
    [e[0] * 0.011, e[1] * 0.011, e[2] * 0.011],
    [0.0032, 0, 0],
    wood(0x8a5a34, ARM),
  );
  plate(
    b,
    map,
    [add(h, d, 0.01), add(h, d, 0.13), add(add(h, d, 0.13), e, 0.013), add(add(h, d, 0.01), e, 0.026)],
    ch(0xb8bcc0, ARM),
  );
}

/** A scythe: the long snath from the left hand's nib past the right's down to the blade by the ground. */
function scythe(b: RigBuilder): void {
  const pose = TASKS[TASK.scythe].right[0];
  const map = on(pose);
  const h = palmAt(pose);
  const u = SCYTHE_UP;
  const foot = add(h, u, -0.16);
  stick(b, map, [add(h, u, 0.08), h, foot], [0.0026, 0.0026, 0.0028], wood(0x8a6a48, ARM));
  b.nub(map(add(h, u, 0.06)), [0.004, 0.004, 0.004], wood(0x6b4a30, ARM));
  b.nub(map(h), [0.0038, 0.0038, 0.0038], wood(0x6b4a30, ARM));
  // The blade, along the ground to the left and ahead, tapering to its point and curving back like
  // a crescent. P9J: long, broad and a light bright steel, so it reads from the play camera above.
  const along = norm([0.85, 0.1, 0.5]);
  const wide = norm(cross(along, [0, 1, 0]));
  const steel = ch(0xe2e6ea, ARM);
  // Out along the blade, the edge bending back toward `wide`, the lift off the grass (the swing
  // tips the long blade down), and the blade's depth there.
  const spine: [number, number, number, number][] = [
    [0, 0, 0, 0.022],
    [0.06, 0.004, 0.003, 0.02],
    [0.12, 0.013, 0.008, 0.016],
    [0.17, 0.027, 0.015, 0.01],
    [0.205, 0.045, 0.022, 0.002],
  ];
  const pts = spine.map(([a, w, y]) => add(add(add(foot, along, a), wide, w), [0, 1, 0], y));
  for (let i = 0; i + 1 < spine.length; i++) {
    const p = pts[i]!;
    const n = pts[i + 1]!;
    plate(b, map, [p, n, add(n, wide, spine[i + 1]![3]), add(p, wide, spine[i]![3])], steel);
  }
}

/** A hoe: the handle from the hands forward and down, the blade at its foot turned back toward them. */
function hoe(b: RigBuilder): void {
  const pose = TASKS[TASK.hoe].right[1];
  const map = on(pose);
  const h = palmAt(pose);
  const d = HOE_ALONG;
  const end = add(h, d, 0.135);
  stick(b, map, [add(h, d, -0.038), add(h, d, 0.08), end], [0.0026, 0.0026, 0.0026], wood(0x9a7448, ARM));
  const w = norm(cross(d, [0, 1, 0]));
  const back = norm([0, -0.5, -0.86]);
  plate(
    b,
    map,
    [
      add(end, w, -0.014),
      add(end, w, 0.014),
      add(add(end, w, 0.014), back, 0.018),
      add(add(end, w, -0.014), back, 0.018),
    ],
    ch(0x5a5e64, ARM),
  );
}

/** Shears: a handle in each hand, meeting before the chest, the blades on ahead. */
function shears(b: RigBuilder): void {
  const def = TASKS[TASK.snip];
  const map = on(def.right[0]);
  const hr = palmAt(def.right[0]);
  const hl = palmAt(def.left[0], 1);
  // P11B: the pivot just before the two fists, the blades on ahead from it.
  const mid: V3 = [(hr[0] + hl[0]) / 2, (hr[1] + hl[1]) / 2 + 0.002, Math.max(hr[2], hl[2]) + 0.014];
  const grip = wood(0x7a4a2c, ARM);
  stick(b, map, [hr, mid], [0.0022, 0.0018], grip);
  stick(b, map, [hl, mid], [0.0022, 0.0018], grip);
  const steel = ch(0xc0c4c8, ARM);
  for (const s of [-1, 1]) {
    const tip: V3 = [mid[0] + s * 0.002, mid[1] + 0.012, mid[2] + 0.05];
    plate(b, map, [mid, add(mid, [s * 0.002, 0.005, 0]), add(tip, [0, 0.001, 0]), tip], steel);
  }
}

/**
 * P11B: where the seed bag's strap meets its neck: the bag hangs at the right hip, in front of the
 * hand, and the strap runs up over the left shoulder (the residents kit lays it on the body).
 */
export const SEEDBAG_TOP: V3 = [-0.0285, 0.1385, 0.0305];

/** A seed bag of sacking at the right hip on a strap over the left shoulder, a handful of seed showing. */
function seedbag(b: RigBuilder): void {
  const sack = ch(0xb39a6c, undefined, SURFACE.woodGrain);
  const [x, y, z] = SEEDBAG_TOP;
  b.ellipsoid([x - 0.0035, y - 0.0145, z - 0.002], [0.0135, 0.0152, 0.0118], 8, 4, () => sack);
  b.nub([x - 0.0035, y - 0.0012, z - 0.002], [0.0085, 0.0022, 0.0072], ch(0x6b5a3a));
}

/** A sheaf of wheat held up before the body in both arms, tied about its middle, the ears at the top. */
function sheaf(b: RigBuilder): void {
  const x = 0;
  const z = 0.086;
  b.tube(
    [
      [x, 0.08, z],
      [x, 0.125, z],
      [x, 0.165, z],
    ],
    [0.013, 0.01, 0.016],
    7,
    ch(0xd9b45a),
  );
  b.nub([x, 0.176, z], [0.019, 0.012, 0.019], ch(0xe6c66e));
  b.tube(
    [
      [x, 0.12, z],
      [x, 0.127, z],
    ],
    [0.0118, 0.0118],
    7,
    ch(0x9a7238),
  );
}

/** A market basket of wicker on the right hand, with apples, greens and a loaf on top. */
function marketbasket(b: RigBuilder): void {
  const [hx, hy, hz] = PALM_R;
  const c: V3 = [hx - 0.016, hy - 0.04, hz + 0.004];
  const wicker = wood(0xb88a50, ARM);
  b.ellipsoid(c, [0.02, 0.017, 0.028], 8, 3, () => wicker, Math.PI / 8, Math.PI / 2, Math.PI);
  b.tube(
    [
      [c[0], c[1] - 0.0015, c[2]],
      [c[0], c[1] + 0.0015, c[2]],
    ],
    [0.021, 0.021],
    8,
    wood(0x9a6c3a, ARM),
  );
  b.nub([c[0] + 0.006, c[1] + 0.004, c[2] - 0.01], [0.0065, 0.0065, 0.0065], ch(0xc0392b, ARM));
  b.nub([c[0] - 0.006, c[1] + 0.004, c[2] - 0.004], [0.006, 0.006, 0.006], ch(0xd3a23a, ARM));
  b.nub([c[0], c[1] + 0.005, c[2] + 0.012], [0.009, 0.005, 0.012], ch(0x6a8f3a, ARM));
  b.tube(
    [
      [c[0], c[1], c[2] - 0.026],
      [hx, hy + 0.003, hz],
      [c[0], c[1], c[2] + 0.026],
    ],
    [0.0016, 0.0016, 0.0016],
    3,
    wicker,
  );
}

/** A bunch of flowers carried home, the stems in the fist and the blooms ahead, in a paper twist. */
function flowers(b: RigBuilder): void {
  const [hx, hy, hz] = PALM_R;
  const base: V3 = [hx, hy - 0.003, hz + 0.004];
  stick(
    b,
    REST,
    [add(base, [0, 0, -0.012]), add(base, [0, -0.004, 0.02])],
    [0.004, 0.0085],
    ch(0xe8dcc0, ARM),
    6,
  );
  const blooms = [0xe9b44c, 0xd94f6b, 0xf2efe6, 0xb07ad1, 0xe07a3a];
  blooms.forEach((hex, i) => {
    const a = (i / blooms.length) * Math.PI * 2;
    const tip = add(base, [Math.cos(a) * 0.008, -0.006 + Math.sin(a) * 0.008, 0.045 + (i % 2) * 0.006]);
    stick(b, REST, [base, tip], [0.0011, 0.0011], ch(0x4f7a3a, ARM), 3);
    b.nub(tip, [0.0055, 0.0055, 0.004], ch(hex, ARM));
  });
}

/** A cup of tea, upright in the seated hand's rest (`MOUTH_REST`), so it tips to the lips. */
function cup(b: RigBuilder): void {
  const map = on(MOUTH_REST);
  const c = add(palmAt(MOUTH_REST), [0.004, 0.006, 0.008]);
  const china = ch(0xf1ead8, ARM);
  const tea = ch(0x7a4a2a, ARM);
  b.tube(
    [add(c, [0, -0.0085, 0]), add(c, [0, -0.0075, 0]), add(c, [0, 0.007, 0]), add(c, [0, 0.0055, 0])].map(
      map,
    ),
    [0, 0.006, 0.0075, 0],
    6,
    (i) => (i === 2 ? tea : china),
  );
  stick(
    b,
    map,
    [add(c, [-0.007, 0.004, 0]), add(c, [-0.012, 0, 0]), add(c, [-0.007, -0.004, 0])],
    [0.0013, 0.0013, 0.0013],
    china,
    3,
  );
}

/** A crust of bread in the right hand. */
function crust(b: RigBuilder): void {
  const [hx, hy, hz] = PALM_R;
  b.nub([hx, hy - 0.006, hz + 0.009], [0.008, 0.006, 0.011], ch(0xc58a4e, ARM));
  b.nub([hx + 0.003, hy - 0.006, hz + 0.017], [0.005, 0.0045, 0.004], ch(0xeed9b0, ARM));
}

/**
 * A fiddle under the chin on the left shoulder, its neck out to the left hand (the rig's play kind 0
 * puts it there), and the bow in the right hand across the strings.
 */
function fiddle(b: RigBuilder): void {
  // P11C round two: from the held poses the rig draws (`HELD.fiddle`, `HELD.bow`), so the neck is in
  // the left hand and the bow in the right on the new arm.
  const nut = palmAt(HELD.fiddle.pose, 1);
  const chin: V3 = [FIDDLE_CHIN[0], FIDDLE_CHIN[1], FIDDLE_CHIN[2]];
  const mid = add(chin, [nut[0] - chin[0], nut[1] - chin[1], nut[2] - chin[2]], 0.3);
  const varnish = wood(0x9a5a2a);
  b.ellipsoid(mid, [0.012, 0.005, 0.017], 8, 3, () => varnish);
  b.tube([add(mid, [0, 0.002, 0.014]), add(nut, [0, 0.002, 0])], [0.0025, 0.002], 4, ch(0x3b3229));
  b.nub(add(nut, [0, 0.002, 0.004]), [0.003, 0.003, 0.004], ch(0x3b3229));
  // The bow rides the right forearm, built where the play pose's bow hand is at the middle of a stroke.
  const bowPose: ArmPose = HELD.bow.pose;
  const hb = palmAt(bowPose);
  const bowAlong = norm([0.9, -0.12, -0.25]);
  stick(
    b,
    on(bowPose),
    [add(hb, bowAlong, -0.01), add(hb, bowAlong, 0.1)],
    [0.0012, 0.001],
    wood(0x5a3d28, ARM),
    3,
  );
}

/** A concertina between the hands (the rig's play kind 1), red ends and a pale pleated bellows. */
function concertina(b: RigBuilder): void {
  // P11B: its ends in the two palms of the play pose, the bellows between them. P11C round two: at
  // the belly (`HELD.concertina`), each end riding its own forearm, so the hands draw it open and
  // shut; the bellows reach a little into the ends, so the gap never shows.
  const left = HELD.concertina.pose;
  const right: ArmPose = { ax: left.ax, ay: -left.ay, az: -left.az, elbow: left.elbow };
  const r = palmAt(right);
  const x = Math.abs(r[0]) - 0.002;
  const y = r[1];
  const z = r[2];
  const e = 0.01;
  for (const side of [-1, 1] as const) {
    const pose = side > 0 ? left : right;
    const map = (p: V3): V3 => armRest(side, pose, p);
    const cx = side * (x - e / 2);
    slab(
      b,
      map,
      [cx, y, z],
      [e / 2, 0, 0],
      [0, 0.013, 0],
      [0, 0, 0.01],
      ch(0x8c2f2f, side > 0 ? RIG.forearmL : RIG.forearmR),
    );
  }
  const inner = x - e + 0.003;
  const w = 2 * inner;
  for (let i = 0; i < 6; i++) {
    const x0 = -inner + (i * w) / 6;
    b.box(x0, y - 0.0105, z - 0.008, x0 + w / 6, y + 0.0105, z + 0.008, ch(i % 2 ? 0xe8dcc0 : 0xcfc0a0));
  }
}

/** P9J: build a hand prop into a resident prop's builder (`propGeometry` calls this for these kinds). */
export function handProp(b: RigBuilder, kind: HandPropKind): void {
  if (kind === 'axe') axe(b);
  else if (kind === 'bucket') bucket(b);
  else if (kind === 'concertina') concertina(b);
  else if (kind === 'crust') crust(b);
  else if (kind === 'cup') cup(b);
  else if (kind === 'fiddle') fiddle(b);
  else if (kind === 'flowers') flowers(b);
  else if (kind === 'hoe') hoe(b);
  else if (kind === 'marketbasket') marketbasket(b);
  else if (kind === 'rod') rod(b);
  else if (kind === 'saw') saw(b);
  else if (kind === 'scythe') scythe(b);
  else if (kind === 'seedbag') seedbag(b);
  else if (kind === 'shears') shears(b);
  else sheaf(b);
}

/** For tests: a builder with one hand prop in it. */
export function handPropBuilder(kind: HandPropKind): RigBuilder {
  const b = new RigBuilder();
  handProp(b, kind);
  return b;
}
