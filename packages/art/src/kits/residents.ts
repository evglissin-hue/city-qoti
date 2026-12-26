// Residents: the villagers, people from one parametric body (docs/spec/17-presentation.md,
// "Residents on screen"). A person in miniature, about 0.27 tall and six and a half heads high:
// a head with a brow, a nose and a jaw under hair in locks, a neck, sloping shoulders, a chest and a
// waist, arms that bend at the elbow and end in hands with a thumb, legs that bend at the knee and
// stand in shoes that turn at the ankle. Skin, hair and clothes are tinted per
// instance (see rig.ts paint channels), so one body and six heads of hair serve the whole town at
// each level of detail. Hats, aprons, coats and scarves are separate meshes worn on top, by job,
// tier and weather. Who looks like what is `personLook` (people.ts).
import { Matrix4, type BufferGeometry } from 'three';
import { seeded, type V3 } from '../geometry';
import { palette } from '../palette';
import {
  ELBOW_BAND,
  ELBOW_Y,
  FACE,
  FIGURE,
  GROW,
  HAT_SEAT_AT,
  HEAD_CZ,
  HEM_Y as RIG_HEM_Y,
  JOINTS,
  jointRing,
  KNEE_BAND,
  KNEE_Y,
  PAINT,
  PALM_L,
  PALM_R,
  refine,
  RIG,
  RIG_PIVOTS,
  RigBuilder,
  type Channel,
  type LatheRow,
  type Rig,
} from '../rig';
import { SURFACE } from '../surface';
import { handProp, isHandProp, SEEDBAG_TOP } from './handProps';
import { HAND_UP, lantern as poleLantern, lute as heldLute, recorder, reedPipe } from './instruments';
import { FOLK_COLORS, personLook, type Beard, type Build, type HairStyle } from './people';
import { faceRelief, FEATURES, headMesh, lipEdges, NECK_SLICE, type HeadMesh } from './headForm';
import type { Kit } from './types';
import { ARM_FULL, armPoint, type ArmPose } from '../walk';

export type SpeciesId = 'badger' | 'fox' | 'hedgehog' | 'mouse' | 'otter' | 'rabbit' | 'squirrel';
/** `near` is the full figure at a finer make, with the small things only a close look earns. */
export type ResidentDetail = 'full' | 'near' | 'simple' | 'dot';
export type HatKind =
  | 'baker'
  | 'beret'
  | 'boater'
  | 'bonnet'
  | 'bowler'
  | 'cap'
  | 'captain'
  | 'felt'
  | 'knit'
  | 'souwester'
  | 'straw'
  | 'top'
  | 'wide';
/**
 * Story characters' signature pieces (a satchel, a long scarf, goggles, a lute, a shawl) and
 * the sling a parent carries a baby in. A coat's skirts (the body wears its sleeves).
 */
export type ExtraKind =
  | 'apron'
  | 'bouquet'
  | 'bow'
  | 'buttonhole'
  | 'cloak'
  | 'coat'
  | 'crown'
  | 'goggles'
  | 'hood'
  | 'kerchief'
  | 'lantern'
  | 'longscarf'
  | 'lute'
  | 'overalls'
  | 'pole'
  | 'sack'
  | 'satchel'
  | 'scarf'
  | 'shawl'
  | 'skirt'
  | 'sling'
  | 'staff'
  | `hat:${HatKind}`;

/**
 * The sim's seven species ids. P9 (owner, 2026-12-09): the villagers are people and the ids name
 * the seven folk (Hillfolk, Marketfolk, ...); a folk shows only as a neckerchief in its color.
 */
export const SPECIES_IDS: readonly SpeciesId[] = [
  'badger',
  'fox',
  'hedgehog',
  'mouse',
  'otter',
  'rabbit',
  'squirrel',
];
export const HAT_KINDS: readonly HatKind[] = [
  'baker',
  'beret',
  'boater',
  'bonnet',
  'bowler',
  'cap',
  'captain',
  'felt',
  'knit',
  'souwester',
  'straw',
  'top',
  'wide',
];
export const EXTRA_KINDS: readonly ExtraKind[] = [
  'apron',
  'bouquet',
  'bow',
  'buttonhole',
  'cloak',
  'coat',
  'crown',
  'goggles',
  'hood',
  'kerchief',
  'lantern',
  'longscarf',
  'lute',
  'overalls',
  'pole',
  'sack',
  'satchel',
  'scarf',
  'shawl',
  'skirt',
  'sling',
  'staff',
  ...HAT_KINDS.map((h) => `hat:${h}` as const),
];

interface SpeciesArt {
  /** The folk's color (people.ts FOLK_COLORS): the neckerchief or scarf one of them wears. */
  folk: number;
  /** The head of hair and the beard of the whole figure `residentGeometry` gives this id (stills, tests). */
  style: HairStyle;
  beard: Beard;
}

const INK = 0x2a221c;

/**
 * What is left of the species tables: each folk's color, and a head for the whole figure that
 * `residentGeometry(id)` returns, so the seven ids between them show every head of hair.
 */
export const SPECIES_ART: Record<SpeciesId, SpeciesArt> = {
  badger: { folk: FOLK_COLORS.badger!, style: 'part', beard: 'beard' },
  fox: { folk: FOLK_COLORS.fox!, style: 'bob', beard: 'none' },
  hedgehog: { folk: FOLK_COLORS.hedgehog!, style: 'curls', beard: 'none' },
  mouse: { folk: FOLK_COLORS.mouse!, style: 'bun', beard: 'none' },
  otter: { folk: FOLK_COLORS.otter!, style: 'crop', beard: 'mustache' },
  rabbit: { folk: FOLK_COLORS.rabbit!, style: 'braid', beard: 'none' },
  squirrel: { folk: FOLK_COLORS.squirrel!, style: 'crop', beard: 'none' },
};

export function isSpecies(id: string): id is SpeciesId {
  return (SPECIES_IDS as readonly string[]).includes(id);
}

// The paints. Skin is the first tint; the second is hair on a head and the legs' cloth on a body.
const skin: Channel = { hex: 0xffffff, paint: PAINT.fur };
const hair: Channel = { hex: 0xffffff, paint: PAINT.furLight };
const hairTint = hair;
// Clothes carry the cloth surface id (the resident material reads it later).
const cloth: Channel = { hex: 0xffffff, paint: PAINT.cloth, surface: SURFACE.cloth };
const fixed = (hex: number, rig?: Rig): Channel => ({ hex, ...(rig !== undefined ? { rig } : {}) });
const onRig = (ch: Channel, rig: Rig): Channel => ({ ...ch, rig });
const shaded = (ch: Channel, shade: number): Channel => ({ ...ch, shade: (ch.shade ?? 1) * shade });

const SHOE = 0x4a3627;
const BELT = 0x5a3f2a;
const BRASS = 0xc9a24a;
const BONE = 0xefe6d2;

// ------------------------------------------------------------------------ The human figure
// Figure space: feet at y 0, facing +z, +x the figure's left. An adult stands 0.2685 to the crown of
// the skull (as the folk always did, so doors, benches and props keep their fit) and is about six and
// a half heads tall: chin 0.227, shoulders 0.214, elbows 0.172, wrists 0.134, hips 0.138, knees
// 0.074. The landmarks are `FIGURE` and the joints `RIG_PIVOTS` (rig.ts); the shader's copies are
// written from the same constants.

const HIP_X = FIGURE.hipX;
/** The crown of the skull (hair and hats sit on it) and the underside of the chin. */
const CROWN_Y = FIGURE.crown;
const CHIN_Y = FIGURE.chin;

/**
 * A form: the rings of a sculpted part from the top down, each its height, its half width, how far
 * it reaches in front of its middle and behind it, the power of its outline (2 an ellipse, more a
 * squarer one: a chest flat in front and round at the sides) and its middle's x and z. `formAt` reads
 * a form at any height on a smooth curve through its rings, so the full level's few rings and the
 * near level's many lie on one surface, and what is worn or painted on a part can ask where it is.
 */
type FormRow = [y: number, rx: number, zf: number, zb: number, n: number, cx: number, cz: number];
interface Form {
  rows: FormRow[];
  fine: number[][];
}

function form(rows: FormRow[]): Form {
  return { rows, fine: refine(rows, 4) };
}

/** A form's ring at a height: [y, rx, zf, zb, n, cx, cz]. Above its top or below its foot, the end ring. */
function formAt(f: Form, y: number): number[] {
  const t = f.fine;
  if (y >= t[0]![0]!) return t[0]!;
  for (let i = 0; i < t.length - 1; i++) {
    const hi = t[i]!;
    const lo = t[i + 1]!;
    if (y >= lo[0]!) {
      const u = (y - lo[0]!) / Math.max(hi[0]! - lo[0]!, 1e-9);
      return lo.map((v, c) => v + (hi[c]! - v) * u);
    }
  }
  return t[t.length - 1]!;
}

const power = (v: number, n: number): number => Math.sign(v) * Math.abs(v) ** (2 / n);

/** The point of a form's ring at an angle from the front: `m` of the way out from its middle, `lift` outside it. */
function ringPoint(r: readonly number[], a: number, m = 1, lift = 0): V3 {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const x = (r[1]! + lift) * power(s, r[4]!);
  const z = ((c >= 0 ? r[2]! : r[3]!) + lift) * power(c, r[4]!);
  return [r[5]! + x * m, r[0]!, r[6]! + z * m];
}

/** A lathe's rows for a form: unit rings at the form's heights, which `sculpt` lays on the form. */
const formRows = (f: Form, from = 0, to = f.rows.length - 1): LatheRow[] =>
  f.rows.slice(from, to + 1).map((r) => ({ y: r[0], rx: 1, rz: 1 }));
const apex = (y: number): LatheRow => ({ y, rx: 0, rz: 0 });

/**
 * A lathe's `warp` that lays its unit rings on a form (a pole on the form's middle), then `more`, a
 * sculpt of the part's own by place (given the point and its angle from the front). `out` sets the
 * rings that far out from the form's middle (see `coarse`).
 */
const sculpt =
  (f: Form, more?: (p: V3, a: number) => V3, out = 1) =>
  (p: V3): V3 => {
    const a = Math.atan2(p[0], p[2]);
    const r = formAt(f, p[1]);
    const q = ringPoint(r, a, Math.hypot(p[0], p[2]) * out);
    q[1] = p[1];
    return more ? more(q, a) : q;
  };

/**
 * How far out a ring of few sides is set so that it is as thick as the round it stands for (its
 * corners outside the round as far as its flats are inside): a limb of six sides at the full level
 * would otherwise be an eighth thinner across its flats than the same limb at the near level.
 */
const coarse = (seg: number): number => 2 / (1 + Math.cos(Math.PI / seg));

const bump = (d: number): number => Math.exp(-d * d);
const ease = (a: number, b: number, x: number): number => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** The torso's slices (a face square to the front, as what is worn on it has). */
const TORSO_SEG = 10;
/**
 * The torso from under the jaw to the fork: a neck, shoulders that slope to the joints, a chest
 * flatter in front and behind than at the sides, a waist, hips and a seat. The arms' caps sit on the
 * joints at its upper corners; the thighs come out from under the seat, flush with the hips.
 */
const TORSO: Form = form([
  [0.2305, 0.0074, 0.0062, 0.009, 2, 0, 0],
  [0.2215, 0.0082, 0.0064, 0.0096, 2, 0, 0],
  [0.2202, 0.014, 0.0086, 0.0112, 2.1, 0, 0],
  [0.2184, 0.0228, 0.0114, 0.0128, 2.3, 0, 0],
  [0.2166, 0.0284, 0.0144, 0.014, 2.5, 0, 0],
  [0.2, 0.031, 0.018, 0.015, 2.6, 0, 0],
  [0.188, 0.0286, 0.0172, 0.0136, 2.5, 0, 0],
  [0.176, 0.0258, 0.0158, 0.012, 2.3, 0, 0],
  [0.1665, 0.025, 0.015, 0.0114, 2.2, 0, 0],
  [0.1605, 0.0254, 0.015, 0.0122, 2.2, 0, 0],
  [0.15, 0.028, 0.015, 0.0158, 2.3, 0, 0],
  [0.14, 0.0298, 0.0152, 0.018, 2.5, 0, 0],
  // The seat ends at the fork, open (`body` closes it with a flat underside): the thighs come out
  // from under it, so the join is one level line and not a rim round each leg.
  [FIGURE.fork, 0.0296, 0.015, 0.0172, 2.6, 0, 0],
]);
/**
 * The seat's relief: toward the fork its front and back draw in at the middle, where the two thighs
 * part under it, so the seat's edge follows them instead of standing proud between them.
 */
function seatSculpt(p: V3): V3 {
  const low = 1 - ease(FIGURE.fork, 0.147, p[1]);
  if (low <= 0) return p;
  const mid = bump(p[0] / 0.0075) * low;
  return [p[0], p[1], p[2] > 0 ? p[2] - 0.0052 * mid : p[2] + 0.0036 * mid];
}
/** The torso's rings by what they are (indices into `TORSO.rows`): the belt lies between the last two. */
const TORSO_BELT = 8;
/** The waist: shirts end and trousers, skirts and aprons begin. */
export const WAIST_Y = FIGURE.waist;

/** A point on the body's trunk at an angle from the front and a height, `lift` outside it. */
function onBody(ang: number, y: number, lift = 0): V3 {
  const p = ringPoint(formAt(TORSO, y), ang, 1, lift);
  p[1] = y;
  return p;
}

/** The trunk's outward normal at a point on or just off it. */
function bodyNormal(p: V3): V3 {
  const r = formAt(TORSO, p[1]);
  const a = Math.atan2(p[0] / r[1]!, p[2] / (p[2] >= 0 ? r[2]! : r[3]!));
  const e = 0.001;
  const u0 = onBody(a - 0.05, p[1]);
  const u1 = onBody(a + 0.05, p[1]);
  const v0 = onBody(a, p[1] - e);
  const v1 = onBody(a, p[1] + e);
  const n = cross([v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]], [u1[0] - u0[0], 0, u1[2] - u0[2]]);
  const l = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) || 1;
  return [-n[0] / l, -n[1] / l, -n[2] / l];
}

/**
 * How far outside the trunk a point is at its height, along the line from the trunk's middle
 * (0 on it, negative inside). Tests ask it where a strap or a bundle lies against the body.
 */
export function trunkLift(p: Readonly<V3>): number {
  const r = formAt(TORSO, Math.min(TORSO.rows[0]![0], Math.max(FIGURE.fork, p[1])));
  const x = p[0] - r[5]!;
  const z = p[2] - r[6]!;
  const d = Math.hypot(x, z);
  if (d < 1e-9) return -Math.min(r[1]!, r[2]!, r[3]!);
  const n = r[4]!;
  const ring = (Math.abs(x / d / r[1]!) ** n + Math.abs(z / d / (z >= 0 ? r[2]! : r[3]!)) ** n) ** (-1 / n);
  return d - ring;
}

/** The middle of the left arm as it hangs, by height: a little out from the shoulder and forward at the hand. */
const ARM_LINE: [number, number, number][] = [
  [FIGURE.shoulderY, FIGURE.shoulderX, 0.0004],
  [FIGURE.elbow, FIGURE.elbowX, 0.0002],
  [FIGURE.wrist, FIGURE.wristX, 0.0009],
  [FIGURE.palm, FIGURE.palmX, 0.0015],
  [FIGURE.fingertips, FIGURE.palmX - 0.0002, 0.002],
];
function armLine(y: number): [number, number] {
  const t = ARM_LINE;
  if (y >= t[0]![0]) return [t[0]![1], t[0]![2]];
  for (let i = 0; i < t.length - 1; i++) {
    const [y0, x0, z0] = t[i]!;
    const [y1, x1, z1] = t[i + 1]!;
    if (y >= y1) {
      const u = (y0 - y) / (y0 - y1);
      return [x0 + (x1 - x0) * u, z0 + (z1 - z0) * u];
    }
  }
  const e = t[t.length - 1]!;
  return [e[1], e[2]];
}
/** The top of the shoulder's cap and the fingertips. */
const ARM_TOP = 0.2152;
const ARM_TIP = FIGURE.fingertips;
/**
 * The arm's rings: [y, half width, half depth, power]. A cap rounded over the joint, the upper arm,
 * three rings through the elbow (`ELBOW_BAND`), a forearm that tapers to the wrist, and the hand: a
 * palm broad front to back and thin, turned to the thigh, the fingers one mitt.
 */
const ARM_RINGS: [number, number, number, number][] = [
  [0.2139, 0.0058, 0.0062, 2],
  [0.2104, 0.0072, 0.0079, 2],
  [0.19, 0.0068, 0.0076, 2],
  [ELBOW_Y + ELBOW_BAND / 2, 0.0064, 0.0068, 2],
  [ELBOW_Y, 0.0062, 0.0065, 2],
  [ELBOW_Y - ELBOW_BAND / 2, 0.0062, 0.0066, 2],
  [0.156, 0.006, 0.0066, 2],
  [0.141, 0.0051, 0.0054, 2],
  [FIGURE.wrist, 0.0048, 0.0051, 2],
  [0.1215, 0.0035, 0.0066, 2.4],
  [0.1135, 0.0032, 0.0059, 2.4],
  [0.108, 0.0026, 0.0044, 2.2],
];
/** The arm's rings by what they are: the sleeve ends at the elbow's lowest ring, the hand begins at the wrist. */
const ARM_SLEEVE = 5;
const ARM_WRIST = 8;
const armForm = (s: number): Form =>
  form(
    ARM_RINGS.map(([y, rx, rz, n]) => {
      const [x, z] = armLine(y);
      return [y, rx, rz, rz, n, s * x, z];
    }),
  );
const ARMS: Record<1 | -1, Form> = { 1: armForm(1), [-1]: armForm(-1) };

/**
 * The leg's rings: [y, half width, front, back, power]. The top is a ball inside the seat (the thigh
 * turns in it like a ball in a socket, and no swing opens it), a step out at the fork (`LEG_STEP`),
 * then a thigh fuller in front, three
 * rings through the knee (`KNEE_BAND`), a calf behind the shin's line, an ankle, and the trouser hem.
 */
const LEG_TOP = 0.1495;
/**
 * The thigh is cut at the fork: it comes to the seat's edge there at its full size, and what is of it
 * above (the ball it turns on) is drawn in by a step this high, well clear of the seat's walls. A
 * thigh that ran on up at its full size lay against those walls from inside and broke through them in
 * teeth, the more as a leg eased forward.
 */
const LEG_STEP = 0.0008;
const LEG_HEM = 0.019;
const LEG_RINGS: [number, number, number, number, number][] = [
  [0.1465, 0.0066, 0.0066, 0.0072, 2],
  [FIGURE.hipY, 0.0098, 0.0092, 0.0104, 2],
  [FIGURE.fork + LEG_STEP, 0.0102, 0.0096, 0.011, 2.2],
  [FIGURE.fork, 0.0128, 0.0125, 0.0138, 2.2],
  [0.106, 0.0118, 0.0128, 0.013, 2.1],
  [KNEE_Y + KNEE_BAND / 2, 0.0102, 0.0112, 0.0106, 2],
  [KNEE_Y, 0.0098, 0.011, 0.0102, 2],
  [KNEE_Y - KNEE_BAND / 2, 0.0096, 0.0106, 0.0104, 2],
  [0.05, 0.0093, 0.0094, 0.0118, 2],
  [0.03, 0.0084, 0.0088, 0.0094, 2],
  [LEG_HEM, 0.0086, 0.0092, 0.0096, 2],
];
const legForm = (s: number): Form =>
  form(LEG_RINGS.map(([y, rx, zf, zb, n]) => [y, rx, zf, zb, n, s * HIP_X, 0]));
const LEGS: Record<1 | -1, Form> = { 1: legForm(1), [-1]: legForm(-1) };

/**
 * The shoe: a collar up inside the trouser hem, an instep that slopes to a toe box, a heel, and a
 * welt standing a little proud of a dark sole. `FIGURE` has its heel, ball and toe.
 */
const SHOE_RINGS: [number, number, number, number, number][] = [
  [0.0205, 0.006, 0.0055, 0.0085, 2],
  [0.014, 0.0066, 0.0095, 0.0088, 2],
  [0.0085, 0.0074, 0.0195, 0.0108, 2.2],
  [0.0028, 0.0082, FIGURE.toeZ, -FIGURE.heelZ, 2.3],
  [0, 0.0078, FIGURE.toeZ - 0.0006, -FIGURE.heelZ - 0.0005, 2.3],
];
const shoeForm = (s: number): Form =>
  form(SHOE_RINGS.map(([y, rx, zf, zb, n]) => [y, rx, zf, zb, n, s * HIP_X, 0]));
const SHOES: Record<1 | -1, Form> = { 1: shoeForm(1), [-1]: shoeForm(-1) };
const SOLE = 0x2f241b;

/** Set while a near piece is built (a sleeping baby's shut eyes are little boxes this close). */
let nearMake = false;

/**
 * The head: its slices (a vertex at the middle of the face, so the nose has a ridge to sit on) and
 * the skull's rings from under the crown to the jaw: [y, half width, half depth, and how far that
 * depth is drawn out at the face and at the back]. A cranium round behind, a face flatter in front,
 * a jaw that narrows to a chin and draws in at the nape; the features are sculpted on it by place
 * (`faceSculpt`). About 0.0415 high, 0.031 wide and 0.036 deep.
 */
const HEAD_SEG = 12;
const skullRing = (y: number, rx: number, rz: number, front: number, back: number): FormRow => [
  y,
  rx,
  rz * front,
  rz * back,
  2,
  0,
  HEAD_CZ,
];
const SKULL: Form = form([
  skullRing(0.2662, 0.0083, 0.0104, 1, 1),
  skullRing(0.2612, 0.0128, 0.0155, 0.98, 1.01),
  skullRing(0.2558, 0.0147, 0.0173, 0.99, 1.03),
  skullRing(0.2512, 0.0152, 0.0178, 1, 1.04),
  skullRing(0.2466, 0.0152, 0.018, 1, 1.035),
  skullRing(0.2412, 0.0144, 0.0173, 1.005, 0.99),
  skullRing(0.2338, 0.0121, 0.0155, 1.06, 0.86),
  // (Behind, the last two close over the top of the neck, which stands 0.009 behind its middle.)
  skullRing(0.2296, 0.0088, 0.0126, 1.18, 0.82),
  skullRing(0.2277, 0.0056, 0.0084, 1.4, 1.12),
]);
/** The skull's lathe: a pole at the crown, the rings (1 to 9), a pole under the chin. */
const SKULL_ROWS: LatheRow[] = [apex(CROWN_Y), ...formRows(SKULL), apex(CHIN_Y)];

// The face's landmarks (figure units): the eyes at the middle of the head's height, as a grown face has them.
const EYE_X = FACE.eyeX;
const EYE_Y = FACE.eyeY;
const BROW_Y = FACE.browY;
const NOSE_Y = FACE.noseY;
const MOUTH_Y = FACE.mouthY;
const EAR_Y = 0.2438;

/** The jaw's edge climbs from the chin back to its corner under the ear, and lies down again into the nape. */
function jawLine(p: V3): V3 {
  const low = ease(0.2365, 0.2285, p[1]);
  if (low <= 0) return p;
  const back = ease(0.011, -0.001, p[2]) * (1 - ease(-0.003, -0.009, p[2]));
  // (Its edge alone: what lies further in goes down into the neck.)
  const edge = ease(0.0062, 0.0092, Math.hypot(p[0], p[2] - HEAD_CZ));
  return [p[0], p[1] + 0.0026 * low * back * edge, p[2]];
}

/**
 * The face's relief on the skull's front: sockets for the eyes under a brow's ridge, cheekbones, the
 * swell about the mouth, and a chin.
 */
function faceSculpt(q: V3, a: number): V3 {
  const p = jawLine(q);
  const front = ease(0.1, 0.75, Math.cos(a));
  if (front <= 0) return p;
  const ax = Math.abs(p[0]);
  let dz = -0.0013 * bump((ax - EYE_X) / 0.0042) * bump((p[1] - EYE_Y + 0.0004) / 0.003);
  dz += 0.0008 * bump((p[1] - BROW_Y) / 0.0026) * bump(ax / 0.013);
  dz += 0.0006 * bump((ax - 0.0098) / 0.004) * bump((p[1] - 0.2408) / 0.004);
  dz += 0.0006 * bump(ax / 0.0055) * bump((p[1] - 0.2362) / 0.0045);
  dz += 0.001 * bump(ax / 0.005) * bump((p[1] - 0.2296) / 0.003);
  return [p[0], p[1], p[2] + dz * front];
}
const skullWarp = sculpt(SKULL, faceSculpt);
/** The same skull under the near level's face, whose relief is its own (kits/headForm.ts). */
const nearWarp = sculpt(SKULL, (p, a) => {
  const q = jawLine(p);
  return [q[0], q[1], q[2] + faceRelief(p[0], p[1], a)];
});
/** The bare skull at a height and an angle, its caps rounded over to the crown and under the chin. */
function bareSkull(y: number, a: number): V3 {
  const top = SKULL.rows[0]![0];
  const foot = SKULL.rows[SKULL.rows.length - 1]![0];
  const cap = y > top ? (y - top) / (CROWN_Y - top) : y < foot ? (foot - y) / (foot - CHIN_Y) : 0;
  const p = ringPoint(formAt(SKULL, y), a, Math.sqrt(Math.max(0, 1 - cap)));
  p[1] = y;
  return jawLine(p);
}
/** Which ring of the skull's lathe a height is at, and between which two. */
function ringOf(y: number): number {
  for (let i = 1; i < SKULL_ROWS.length; i++) {
    const [hi, lo] = [SKULL_ROWS[i - 1]!.y, SKULL_ROWS[i]!.y];
    if (y >= lo) return i - Math.min(1, (y - lo) / (hi - lo));
  }
  return SKULL_ROWS.length - 1;
}
/** And the height of a ring, or of a place between two. */
const heightOf = (i: number): number =>
  lerpAt(
    SKULL_ROWS.map((r) => r.y),
    i,
  );
/**
 * How far a place on the skull (ring, slice) is in from the edge of a cut of hair (below 0: outside it), figure
 * units along the skin.
 */
function inHair(c: HairCut, i: number, j: number): number {
  const slope = (heightOf(hairLine(c, j + 0.25)) - heightOf(hairLine(c, j - 0.25))) / (0.5 * 0.0078);
  return (heightOf(i) - heightOf(hairLine(c, j))) / Math.sqrt(1 + slope * slope);
}
let nearSkin: HeadMesh | null = null;

/** A point of the skull at a height and an angle from the front, `lift` out from the head's axis. */
function skullAt(y: number, a: number, lift = 0): V3 {
  const p = skullWarp([Math.sin(a), y, Math.cos(a)]);
  return [p[0] + Math.sin(a) * lift, p[1], p[2] + Math.cos(a) * lift];
}

/** The skull's rings as they are made, `k` times finer than its own: [y, rx, rz] of the lathe's unit rings. */
const skullRows = (k: number): number[][] =>
  refine(
    SKULL_ROWS.map((r) => [r.y, r.rx, r.rz]),
    k,
    [1, 2],
    (r) => r[1] === 0 && r[2] === 0,
  );

/** The skull as it is made (the full level's rings and slices, or the near level's): its vertices. */
const skullGrids = new Map<boolean, V3[][]>();
function skullGrid(): V3[][] {
  let g = skullGrids.get(nearMake);
  if (!g) {
    const k = nearMake ? 2 : 1;
    const rows = skullRows(k);
    const seg = HEAD_SEG * k;
    g = rows.map((r) =>
      Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2;
        return (nearMake ? nearWarp : skullWarp)([r[1]! * Math.sin(a), r[0]!, r[2]! * Math.cos(a)]);
      }),
    );
    skullGrids.set(nearMake, g);
  }
  return g;
}

/**
 * A point on the face at (x, y), `lift` in front of it. It lies on the head as it is made (the flat
 * of the face it falls in, not the round it stands for), so a painted feature hugs the face.
 */
function onHead(x: number, y: number, lift = 0, tries = 6): V3 {
  const g = skullGrid();
  const seg = g[0]!.length;
  let z = -Infinity;
  const hit = (a: V3, b: V3, c: V3): void => {
    const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(d) < 1e-14) return;
    const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d;
    const v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) return;
    z = Math.max(z, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v);
  };
  for (let i = 0; i < g.length - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = g[i]![j]!;
      const b = g[i]![(j + 1) % seg]!;
      const c = g[i + 1]![(j + 1) % seg]!;
      const d = g[i + 1]![j]!;
      if (Math.max(a[2], b[2], c[2], d[2]) < HEAD_CZ) continue;
      hit(a, b, c);
      hit(a, c, d);
    }
  if (z === -Infinity) {
    // Off the head's outline: as deep as the nearest point in toward its middle.
    if (tries <= 0) return [x, y, HEAD_CZ + lift];
    return [x, y, onHead(x * 0.9, 0.2478 + (y - 0.2478) * 0.9, lift, tries - 1)[2]];
  }
  return [x, y, z + lift];
}

/** The head's outward unit normal near a point on it (the ellipsoid it nearly is). */
function headNormal(p: V3): V3 {
  const x = p[0] / (0.0154 * 0.0154);
  const y = (p[1] - 0.2478) / (0.0208 * 0.0208);
  const z = (p[2] - HEAD_CZ) / (0.0182 * 0.0182);
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / l, y / l, z / l];
}

const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** A thin painted stroke through points (x, y) laid on a surface; `w` its width, or its width at each point. */
function stroke(
  b: RigBuilder,
  on: (x: number, y: number) => V3,
  pts: [number, number][],
  w: number | readonly number[],
  ch: Channel,
): void {
  const wide = (k: number): number => (typeof w === 'number' ? w : w[k]!);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]!;
    const [x1, y1] = pts[i + 1]!;
    const side = (k: number): [number, number] => {
      const a = pts[Math.max(0, k - 1)]!;
      const c = pts[Math.min(pts.length - 1, k + 1)]!;
      const dx = c[0] - a[0];
      const dy = c[1] - a[1];
      const l = Math.sqrt(dx * dx + dy * dy) || 1;
      return [(-dy / l) * wide(k) * 0.5, (dx / l) * wide(k) * 0.5];
    };
    const [ax, ay] = side(i);
    const [bx, by] = side(i + 1);
    b.quad(
      on(x0 - ax, y0 - ay),
      on(x1 - bx, y1 - by),
      on(x1 + bx, y1 + by),
      on(x0 + ax, y0 + ay),
      ch,
      [0, 0, 1],
    );
  }
}

/** A flat ellipse that hugs the face at (x, y): a painted eye. */
function disc(
  b: RigBuilder,
  x: number,
  y: number,
  rx: number,
  ry: number,
  n: number,
  lift: number,
  ch: Channel,
): void {
  const c = onHead(x, y, lift);
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2;
    const a1 = ((k + 1) / n) * Math.PI * 2;
    b.tri(
      c,
      onHead(x + Math.cos(a0) * rx, y + Math.sin(a0) * ry, lift),
      onHead(x + Math.cos(a1) * rx, y + Math.sin(a1) * ry, lift),
      ch,
      [x * 6, 0, 1],
    );
  }
}

/** How a figure is made: at the near level's finer make, and as the game's parts or one whole figure. */
interface Make {
  near: boolean;
  /**
   * The game's body and heads: the legs in the second tint, the switched paints (a sleeve, a
   * waistcoat; a beard, a mustache, the crown's hair). False for one whole figure, whose second tint
   * is its hair: its legs are its shirt's cloth a good deal darker, its sleeves are rolled, and it
   * wears what `beard` and `bald` say.
   */
  parts: boolean;
  beard: Beard;
  bald: boolean;
  /** One whole figure with its tints baked in, for a material that moves nothing. */
  still?: boolean;
}

/**
 * The trousers light as one cloth from the belt to the hem. The seat and the thighs are two
 * lathes whose smooth normals tip apart at the fork (the seat draws in under, the thigh's top ring
 * takes the ledge it steps out on), which read as a darker band over the hips ending in a hard
 * line, shorts over trousers. Below `TROUSER_TOP` both keep only a little of their tilt.
 */
const TROUSER_TOP = 0.1606;
function trouserNormal(n: V3): V3 {
  const y = n[1] * 0.15;
  const l = Math.sqrt(n[0] * n[0] + y * y + n[2] * n[2]) || 1;
  return [n[0] / l, y / l, n[2] / l];
}
/**
 * Toward the fork the seat is the two thighs' tops joined, so it lights as they do: its normal
 * turns from the trunk's to the nearer thigh's own (out from that leg's line), all of it at the fork.
 */
function seatNormal(p: V3, n: V3): V3 {
  const t = 1 - ease(FIGURE.fork, 0.153, p[1]);
  if (t <= 0) return n;
  const cx = p[0] >= 0 ? HIP_X : -HIP_X;
  const lx = (p[0] - cx) / 0.0128 ** 2;
  const lz = p[2] / (p[2] >= 0 ? 0.0125 : 0.0138) ** 2;
  const ll = Math.sqrt(lx * lx + lz * lz) || 1;
  const m: V3 = [n[0] * (1 - t) + (lx / ll) * t, n[1] * (1 - t), n[2] * (1 - t) + (lz / ll) * t];
  const l = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]) || 1;
  return [m[0] / l, m[1] / l, m[2] / l];
}
/**
 * A pressed crease down the front of each trouser leg, in the shading alone: either side of
 * the leg's front line the normal turns a little away from it, so the light parts there softly.
 */
function crease(s: number, p: V3, n: V3): V3 {
  const a = Math.atan2(p[0] - s * HIP_X, p[2]);
  const along = ease(0.024, 0.04, p[1]) * (1 - ease(0.1, FIGURE.fork, p[1]));
  const d = 0.3 * along * Math.max(-1, Math.min(1, a / 0.25)) * Math.max(0, 1 - Math.abs(a) / 1.2);
  if (d === 0) return n;
  const c = Math.cos(d);
  const si = Math.sin(d);
  return [n[0] * c + n[2] * si, n[1], n[2] * c - n[0] * si];
}

/**
 * The cap of the arm runs on down the shoulder's slope: its outer side drops, so the shoulder
 * seam lies on the slope and no round puff stands above the line from the neck (a cap cut level
 * read as a puffed sleeve, the more under a coat).
 */
function shoulderSlope(s: number, p: V3): V3 {
  if (p[1] <= 0.2) return p;
  const out = (p[0] - s * FIGURE.shoulderX) * s;
  const k = Math.max(-0.2, Math.min(1, out / 0.0074));
  return [p[0], p[1] - 0.0042 * ease(0.2, ARM_TOP, p[1]) * k, p[2]];
}

/** The fingers' curl in toward the thigh, below the palm's widest ring. */
const HAND_CURL_Y = 0.1215;
function handCurl(s: number, q: V3): V3 {
  if (q[1] >= HAND_CURL_Y) return q;
  const t = (HAND_CURL_Y - q[1]) / (HAND_CURL_Y - ARM_TIP);
  return [q[0] - s * 0.002 * t * t, q[1], q[2] + 0.0006 * t];
}

/**
 * The body below the head: a neck, a shirt with sleeves to the elbow, trousers on a belt, shoes with
 * a sole, hands with a thumb. Every part is a lathe laid on its form (see `Form`).
 */
function body(b: RigBuilder, mk: Make): void {
  const legs: Channel = mk.parts ? { ...hair, surface: SURFACE.cloth } : { ...cloth, shade: 0.5 };
  const sleeve: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.sleeve } : skin;
  const vest: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.vest, surface: SURFACE.cloth } : cloth;
  // The limbs' six sides at the full level are set out to their rounds' thickness (`coarse`).
  const limb = mk.near ? 1 : coarse(6);
  const round =
    (r: readonly number[], k = 1) =>
    (p: V3): V3 => {
      const q = ringPoint(r, Math.atan2(p[0], p[2]), Math.hypot(p[0], p[2]) * k);
      q[1] = p[1];
      return q;
    };
  // The seat's flat underside, a piece of its own so the seat's edge stays crisp.
  const fork = TORSO.rows[TORSO.rows.length - 1]!;
  b.lathe({
    rows: [{ y: fork[0] + 0.0004, rx: 1, rz: 1 }, apex(fork[0] + 0.0004)],
    seg: TORSO_SEG,
    phase: -Math.PI / TORSO_SEG,
    plainCaps: true,
    warp: (p) => seatSculpt(round(fork, 0.985)(p)),
    face: () => shaded(legs, 0.8),
  });
  b.lathe({
    rows: formRows(TORSO),
    seg: TORSO_SEG,
    phase: -Math.PI / TORSO_SEG,
    warp: sculpt(TORSO, seatSculpt),
    normal: (p, n) => (p[1] <= TROUSER_TOP ? seatNormal(p, trouserNormal(n)) : n),
    face: (i, j) => {
      const front = j === 0;
      // The neck, and the shirt's open collar below it.
      if (i === 0) return skin;
      if (i <= 2) return front ? shaded(skin, 0.97) : shaded(cloth, i === 1 ? 0.9 : 1);
      // The shirt to the waist; a waistcoat (when worn) covers it but for the shirt front.
      if (i < TORSO_BELT) return front && i <= 5 ? cloth : i === TORSO_BELT - 1 ? shaded(vest, 0.94) : vest;
      if (i === TORSO_BELT) return fixed(BELT);
      return legs;
    },
  });
  for (const s of [1, -1] as const) {
    const arm = s > 0 ? RIG.armL : RIG.armR;
    const leg = s > 0 ? RIG.legL : RIG.legR;
    const forearm = s > 0 ? RIG.forearmL : RIG.forearmR;
    const shin = s > 0 ? RIG.shinL : RIG.shinR;
    const shoe = s > 0 ? RIG.shoeL : RIG.shoeR;
    // Every vertex of a limb takes its share of the joint it is near by its height (`jointRing`).
    b.rigAt = jointRing(s > 0 ? JOINTS.elbowL : JOINTS.elbowR, s > 0 ? JOINTS.kneeL : JOINTS.kneeR);
    // The arm: a cap rounded over the shoulder joint, the sleeve to the elbow, the forearm (cloth when
    // the sleeves are long), and the hand, its palm to the thigh and its fingers curled a little in.
    const A = ARMS[s];
    b.lathe({
      rows: [apex(ARM_TOP), ...formRows(A), apex(ARM_TIP)],
      seg: 6,
      rig: arm,
      warp: sculpt(A, (p) => shoulderSlope(s, handCurl(s, p)), limb),
      face: (i) =>
        i <= ARM_SLEEVE
          ? { ...cloth, shade: i === ARM_SLEEVE ? 0.93 : 1 }
          : i <= ARM_WRIST
            ? sleeve
            : { ...skin, shade: i >= ARM_WRIST + 3 ? 0.95 : 1 },
    });
    // The thumb, from the heel of the hand forward and down.
    const [hx, hz] = armLine(0.126);
    b.tube(
      [
        [s * (hx - 0.0006), 0.131, hz + 0.004],
        [s * (hx - 0.0012), 0.1262, hz + 0.0066],
        [s * (hx - 0.0018), 0.1214, hz + 0.0074],
        [s * (hx - 0.002), 0.1196, hz + 0.0072],
      ],
      [0.002, 0.002, 0.0015, 0.0001],
      3,
      { ...skin, shade: 0.97, rig: forearm },
    );
    // The leg: a trouser leg from a ball inside the seat, thigh, knee, calf, to the hem over the shoe.
    const L = LEGS[s];
    b.lathe({
      rows: [apex(LEG_TOP), ...formRows(L)],
      seg: 6,
      rig: leg,
      warp: sculpt(
        L,
        (p) => {
          // Fuller on the inside toward the fork, so the thighs meet under the seat (and a little past
          // the middle there, so no light shows between them).
          const dx = p[0] - s * HIP_X;
          if (dx * s >= 0) return p;
          const k = 1 + 0.45 * ease(0.09, FIGURE.fork, p[1]) * (1 - ease(FIGURE.fork + 0.002, 0.14, p[1]));
          return [s * HIP_X + dx * k, p[1], p[2]];
        },
        limb,
      ),
      normal: (p, n) => (p[1] <= FIGURE.fork + 0.0001 ? crease(s, p, trouserNormal(n)) : n),
      face: (i) => ({ ...legs, shade: (legs.shade ?? 1) * (i === LEG_RINGS.length - 1 ? 0.92 : 1) }),
    });
    // The hem's underside, in to the shoe.
    b.lathe({
      rows: [
        { y: LEG_HEM, rx: 1, rz: 1 },
        { y: LEG_HEM + 0.0006, rx: 0.72, rz: 0.72 },
      ],
      seg: 6,
      rig: shin,
      plainCaps: true,
      warp: round(L.rows[L.rows.length - 1]!, limb),
      face: () => ({ ...legs, shade: (legs.shade ?? 1) * 0.55 }),
    });
    // The shoe: its collar rides the shin inside the hem, the rest turns at the ankle.
    const S = SHOES[s];
    b.rigAt = (p) => (p[1] > 0.0185 ? shin : shoe);
    b.lathe({
      rows: [...formRows(S), apex(0)],
      seg: 6,
      phase: Math.PI / 6,
      rig: shoe,
      plainCaps: true,
      warp: sculpt(
        S,
        (p) => {
          // Narrow at the heel and broad at the ball of the foot.
          const t = Math.min(1, Math.max(0, (p[2] - FIGURE.heelZ) / (FIGURE.ballZ - FIGURE.heelZ)));
          const k = 1 + (0.86 + 0.26 * t - 1) * (1 - ease(0.012, 0.02, p[1]));
          return [s * HIP_X + (p[0] - s * HIP_X) * k, p[1], p[2]];
        },
        limb,
      ),
      face: (i) => fixed(i >= 3 ? SOLE : SHOE),
    });
    b.rigAt = null;
  }
}

/** The cut of each head of hair: its thickness over the skull, and where it ends round the head. */
interface HairCut {
  /** Thickness at the crown, and what is left of it near the hair's edge (as a part of `top`). */
  top: number;
  edge: number;
  /**
   * The hairline (P11A round two): how far down the skull's rings the hair comes, every half slice
   * (15 degrees) from the middle of the brow round the head's left side to the middle of the nape.
   * Ring 2 is a high forehead, 4 the brow's height, 5 the eyes' (a sideburn before the ear), 7 the
   * mouth's (the nape), 8 the jaw. It may fall between rings: the hair's shell is cut along the line,
   * not by whole faces. `right` when the two sides differ (a parting, a sweep).
   */
  line: number[];
  right?: number[];
  /** Soft lumps (curls) instead of locks. */
  lumps?: number;
  /** Whether a thinning crown can show (the crown and the front are the switched crown paint). */
  thins: boolean;
  /**
   * Hair that hangs clear of the head at its edge and covers the ears (a bob). Other cuts lie down
   * onto the skin at the hairline, so no edge floats.
   */
  loose: boolean;
  /** A parting: the slice of the head (30 degrees each, from the front round the left) it runs down. */
  part?: number;
}

const NAPE = [5.5, 6.6, 7.0, 7.25, 7.35, 7.4];
const HAIR: Record<HairStyle, HairCut> = {
  crop: {
    top: 0.0022,
    edge: 0.55,
    line: [2.3, 2.32, 2.45, 2.85, 3.7, 5.2, 4.75, ...NAPE],
    thins: true,
    loose: false,
  },
  // Parted on the left and swept across the brow to the right.
  part: {
    top: 0.0036,
    edge: 0.45,
    line: [2.75, 2.3, 2.4, 2.85, 3.7, 5.2, 4.75, ...NAPE],
    right: [2.75, 3.05, 3.25, 3.4, 3.9, 5.2, 4.75, ...NAPE],
    thins: true,
    loose: false,
    part: 1,
  },
  // A fringe on the brow and the sides hanging to the jaw.
  bob: {
    top: 0.0032,
    edge: 1.3,
    line: [3.1, 3.15, 3.5, 5.2, 7.3, 7.9, 8, 8, 8, 8, 8, 8, 8],
    thins: false,
    loose: true,
  },
  // Drawn back off the brow and up off the nape.
  bun: {
    top: 0.0022,
    edge: 0.55,
    line: [2.3, 2.32, 2.45, 2.8, 3.5, 5, 4.75, 5.4, 6.2, 6.6, 6.8, 6.9, 6.9],
    thins: false,
    loose: false,
  },
  braid: {
    top: 0.0026,
    edge: 0.55,
    line: [2.45, 2.42, 2.55, 2.95, 3.7, 5.2, 4.75, ...NAPE],
    thins: false,
    loose: false,
  },
  curls: {
    top: 0.0054,
    edge: 0.75,
    line: [2.85, 2.9, 3.0, 3.3, 3.95, 5.2, 4.75, ...NAPE],
    lumps: 0.38,
    thins: true,
    loose: false,
  },
};
/**
 * How much of a ring's hair thickness stands up (the crown) and how much stands out (the sides), by
 * ring. Only the crown's rings are raised: a hairline lies on a ring from the second down.
 */
const HAIR_UP = [1, 0.85, 0.35, 0.1, 0, 0, 0, 0, 0, 0, 0];
const HAIR_OUT = [0, 0.55, 0.9, 1, 1, 1, 1, 1, 1, 1, 1];
/**
 * How far hair that lies down at its edge still stands off the skin there; up close it all but touches it (where the
 * skin comes through, there is hardly a hair: facePaint.ts thins it to nothing at its edge).
 */
const HAIR_SEAM = 0.0003;
const HAIR_SEAM_NEAR = 0.00005;
/** How many rings in from its line hair that lies on the head comes to its full thickness. */
const HAIR_LIE = 0.9;
/** How deep the groove between two locks is, as a part of the hair's thickness there. */
const HAIR_GROOVE = 0.34;
/** The skull's widest ring: loose hair hangs from it instead of following the jaw in. */
const HAIR_HANG = 5;

/** How far down the hair comes (rings) at an angle round the head, in slices from the front (0 to `HEAD_SEG`). */
function hairLine(c: HairCut, j: number): number {
  const u = ((j % HEAD_SEG) + HEAD_SEG) % HEAD_SEG;
  return u <= HEAD_SEG / 2 ? lerpAt(c.line, u * 2) : lerpAt(c.right ?? c.line, (HEAD_SEG - u) * 2);
}
/** Whether a face of the skull lies wholly under the hair. */
function hairCovers(c: HairCut, i: number, j: number): boolean {
  return Math.min(hairLine(c, j), hairLine(c, j + 0.5), hairLine(c, j + 1)) >= i + 1;
}

const lerpAt = (t: readonly number[], i: number): number => {
  const i0 = Math.min(t.length - 1, Math.max(0, Math.floor(i)));
  const i1 = Math.min(t.length - 1, i0 + 1);
  return t[i0]! + (t[i1]! - t[i0]!) * (i - i0);
};

/**
 * The head: the skull and face in skin, the hair as a shell of locks over it, and what grows on a
 * chin.
 */
/** What the blood does under the skin of a cheek, a nose and a lip, over whatever tone it has. */
const FLUSH = 0xffbfae;

function head(b: RigBuilder, style: HairStyle, mk: Make): void {
  const H = RIG.head;
  const cut = HAIR[style];
  const thin = cut.thins && (mk.parts || mk.bald);
  const skinH = onRig(skin, H);
  const hairH = onRig(hair, H);
  const side = (j: number): number => (j < HEAD_SEG / 2 ? j : HEAD_SEG - 1 - j);
  /** A thinning head loses its crown and its front together (the hair of the sides and the back stays). */
  const thins = (i: number, j: number): boolean => cut.thins && (i < 2 || side(j) <= 1);
  // The skull, bare where no hair hides it (and under hair that can thin, and under loose hair where
  // a look in at its open edge would find it: beside the face and at the nape).
  // A flush on the cheeks is painted into the skin itself, strongest at the middle of a cheek.
  const flushed: Channel = { ...skinH, over: FLUSH };
  b.washAt = (p) => {
    if (p[2] < HEAD_CZ) return 0;
    const r = Math.hypot((Math.abs(p[0]) - 0.0094) / 0.0062, (p[1] - 0.2394) / 0.0052);
    return Math.max(0, 1 - r * r);
  };
  if (mk.near) {
    const skinMesh = (nearSkin ??= headMesh(bareSkull, ringOf));
    const { points, rings, slices } = skinMesh;
    const fine = b.fine;
    b.fine = 1;
    // How far each vertex lies below the hair's edge, for the shade the hair throws.
    const under = new Map<V3, number>();
    points.forEach((row, i) => row.forEach((p, j) => under.set(p, -inHair(cut, rings[i]!, slices[j]!))));
    // (A whole figure's material paints no face: its flush and its lips are in the skin's own colors.)
    if (mk.parts) b.grow((p) => [under.get(p) ?? 0.06, 0.06, 0], GROW.edge);
    else
      b.washAt = (p) => {
        const [x, y] = [Math.abs(p[0]) * 1000, p[1] * 1000];
        const { top, low } = lipEdges(x);
        if (p[2] > 0.008 && x < FEATURES.mouthW && y < top + 0.02 && y > low - 0.02) return 1.6;
        return (
          0.55 * bump(Math.hypot((x - 8.4) / 3.8, (y - 240.4) / 2.8)) +
          0.4 * bump(Math.hypot(x / 2.6, (y - 240.6) / 1.8))
        );
      };
    b.lathe({
      rows: points.map((r) => ({ y: r[0]![1], rx: 1, rz: 1 })),
      seg: slices.length,
      rig: H,
      warp: (_p, i, j) => points[i]![j]!,
      face: (i, j) => {
        // Under the hair there is none, but for a little way in from its edge.
        const j0 = slices[j]!;
        const j1 = j + 1 < slices.length ? slices[j + 1]! : HEAD_SEG;
        const edge = Math.min(hairLine(cut, j0), hairLine(cut, (j0 + j1) / 2), hairLine(cut, j1));
        const bare = edge < rings[i + 1]! + (cut.loose ? 0.4 : cut.lumps ? 1.4 : 1.1);
        // Nor behind, where the neck comes up into it.
        if (i === points.length - 2 && Math.min(j0, HEAD_SEG - j1) > NECK_SLICE) return null;
        const mid = (j0 + j1) / 2;
        const thinned = thin && (rings[i]! < 2.4 || Math.min(mid, HEAD_SEG - mid) < 2.3);
        return bare || thinned ? (mk.parts ? skinH : flushed) : null;
      },
    });
    b.grow(null);
    b.washAt = null;
    b.fine = fine;
  } else
    b.lathe({
      rows: SKULL_ROWS,
      seg: HEAD_SEG,
      rig: H,
      warp: skullWarp,
      face: (i, j) => (!hairCovers(cut, i, j) || (thin && thins(i, j)) ? flushed : null),
    });
  b.washAt = null;
  // The hair: the skull's rings a little way up and out, cut along the hairline (each face of the
  // grid cut where the line crosses its edges, so the line curves round the brow, the ear and the
  // nape instead of stepping or pointing). Hair that lies on the head thins down onto the skin along
  // the line, so it has no rim; loose hair keeps its thickness and is closed underneath. It is combed
  // in locks: every other slice is a groove between two of them.
  const deepest = Math.min(SKULL_ROWS.length - 2, Math.ceil(Math.max(...cut.line, ...(cut.right ?? []))));
  const crown: Channel = mk.parts && cut.thins ? { hex: 0xffffff, paint: PAINT.crown, rig: H } : hairH;
  /** The hair's own thickness at a vertex of the skull's own rings and slices. */
  const thick = (i: number, j: number): number => {
    if (i === 0) return cut.top;
    const end = Math.max(1, hairLine(cut, j));
    let th = cut.top * (1 + (cut.edge - 1) * Math.min(1, i / end) ** 1.6);
    if (cut.lumps) th *= mk.near ? 1 : 1 + cut.lumps * ((i + j) % 2 === 0 ? 1 : -1);
    else if (j % 2 === 1) th *= 1 - HAIR_GROOVE;
    if (cut.part === j) th *= 0.4;
    return Math.max(HAIR_SEAM, th);
  };
  // At the near level twice the rings, and half as many slices again as that, for a rounder outline.
  const g = skullGrid();
  const k = mk.near ? 2 : 1;
  const kj = mk.near ? 2.5 : 1;
  const seg = HEAD_SEG * kj;
  const raw = skullRows(k);
  const lerp3 = (a: V3, c: V3, t: number): V3 => [
    a[0] + (c[0] - a[0]) * t,
    a[1] + (c[1] - a[1]) * t,
    a[2] + (c[2] - a[2]) * t,
  ];
  /** Where the hair's shell starts from at a vertex of the grid: the skull, or for loose hair below the head's widest ring, a fall from it. */
  const root = (I: number, J: number): V3 => {
    const r = raw[I]!;
    const a = (J / seg) * Math.PI * 2;
    const pt: V3 = [r[1]! * Math.sin(a), r[0]!, r[2]! * Math.cos(a)];
    const i = I / k;
    if (cut.loose && i > HAIR_HANG) {
      const q = ringPoint(
        SKULL.rows[HAIR_HANG - 1]!,
        a,
        Math.hypot(pt[0], pt[2]) * (1 - (mk.near ? 0.07 : 0.05) * (i - HAIR_HANG)),
      );
      q[1] = pt[1];
      return q;
    }
    return (mk.near ? nearWarp : skullWarp)(pt);
  };
  /** A point between the grid's vertices along an edge of a face: of the hair's roots, or of the skin. */
  const between = (of: (I: number, J: number) => V3, I: number, J: number): V3 => {
    const i0 = Math.floor(I + 1e-9);
    const j0 = Math.floor(J + 1e-9);
    if (I - i0 > 1e-9) return lerp3(of(i0, j0), of(i0 + 1, j0), I - i0);
    if (J - j0 > 1e-9) return lerp3(of(i0, j0), of(i0, j0 + 1), J - j0);
    return of(i0, j0);
  };
  const skinAt = (I: number, J: number): V3 => {
    if (!mk.near) return g[I]![J % seg]!;
    const a = (J / seg) * Math.PI * 2;
    return nearWarp([raw[I]![1]! * Math.sin(a), raw[I]![0]!, raw[I]![2]! * Math.cos(a)]);
  };
  const under = (I: number, J: number): number => hairLine(cut, J / kj) - I / k;
  /** The hair's thickness at a place between the skull's own rings and slices, before it thins to its edge. */
  const thickAt = (i: number, j: number): number => {
    const i0 = Math.floor(i);
    const j0 = Math.floor(j) % HEAD_SEG;
    const i1 = Math.min(deepest, i0 + 1);
    const j1 = (j0 + 1) % HEAD_SEG;
    const u = i - i0;
    const v = ease(0, 1, j - Math.floor(j));
    const th =
      (thick(i0, j0) * (1 - v) + thick(i0, j1) * v) * (1 - u) +
      (thick(i1, j0) * (1 - v) + thick(i1, j1) * v) * u;
    // Curls up close: many small lumps, one over and one under at every vertex, and no two alike.
    if (!cut.lumps || !mk.near) return th;
    const curl = Math.cos(Math.PI * i * k) * Math.cos(Math.PI * j * kj);
    const wave = Math.sin(i * 2.7 + 1) * Math.sin(j * ((Math.PI * 2) / 3) + i);
    return th * (1 + cut.lumps * Math.min(1, i) * (0.42 * curl + 0.3 * wave));
  };
  const seam = mk.near ? HAIR_SEAM_NEAR : HAIR_SEAM;
  const lie = mk.near && cut.lumps ? 1.7 : HAIR_LIE;
  const hairAt = (I: number, J: number): V3 => {
    const i = I / k;
    let th = thickAt(i, J / kj);
    if (!cut.loose)
      th = seam + (th - seam) * Math.min(1, Math.max(0, under(I, J)) / lie) ** (mk.near ? 1.6 : 1);
    const q = between(root, I, J);
    const a = (J / seg) * Math.PI * 2;
    const up = lerpAt(HAIR_UP, i);
    const out = lerpAt(HAIR_OUT, i);
    return [q[0] + Math.sin(a) * th * out, q[1] + th * up, q[2] + Math.cos(a) * th * out];
  };
  /** A face's paint: the switched crown where the head can thin, and every other lock a shade darker. */
  const lock = (i: number, j: number): Channel | null => {
    const base = thins(i, j) ? crown : hairH;
    if (thins(i, j) && !mk.parts && mk.bald) return null;
    if (mk.near && mk.parts) return base;
    return Math.floor(((j + 1) % HEAD_SEG) / 2) % 2 && !cut.lumps ? shaded(base, 0.89) : base;
  };
  /** How far a place is outside the crown that can be bald (below 0: in it). */
  const pastCrown = (i: number, j: number): number => {
    const at = Math.min(j, HEAD_SEG - j);
    return Math.min((i - 2) * 0.0052, (at - 2) * 0.0078, 0.06);
  };
  // (Hair that hangs clear of the skin has an edge of its own: it does not thin.)
  const edges = new Map<V3, V3>();
  if (mk.near && mk.parts) b.grow((p) => edges.get(p) ?? [0.06, 0.06, 0], cut.lumps ? GROW.curl : GROW.edge);
  b.shadeAs((q) => headNormal(q));
  for (let I = 0; I < deepest * k; I++)
    for (let J = 0; J < seg; J++) {
      const corners: [number, number][] = [
        [I, J],
        [I, J + 1],
        [I + 1, J + 1],
        [I + 1, J],
      ];
      const poly: [number, number][] = [];
      const edge: boolean[] = [];
      for (let c = 0; c < 4; c++) {
        const p0 = corners[c]!;
        const p1 = corners[(c + 1) % 4]!;
        const d0 = under(p0[0], p0[1]);
        const d1 = under(p1[0], p1[1]);
        if (d0 >= 0) {
          poly.push(p0);
          edge.push(d0 < 1e-9);
        }
        if (d0 >= 0 !== d1 >= 0) {
          const t = d0 / (d0 - d1);
          if (t > 0.03 && t < 0.97) {
            poly.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
            edge.push(true);
          } else if (d0 >= 0 && t <= 0.03) edge[edge.length - 1] = true;
          else {
            // (Where the line all but meets a corner of the face, the corner itself.)
            poly.push(t < 0.5 ? p0 : p1);
            edge.push(true);
          }
        }
      }
      if (poly.length < 3) continue;
      const ci = Math.floor(I / k);
      const cj = Math.floor((J + 0.5) / kj);
      let ch = lock(ci, cj);
      if (!ch) continue;
      // Toward its edge a shade darker, where the hair turns under or meets the skin.
      if (!(mk.near && mk.parts) && ci >= 3 && under(I + 0.5, J + 0.5) < 1) ch = shaded(ch, 0.9);
      const am = ((J + 0.5) / seg) * Math.PI * 2;
      const n: V3 = [Math.sin(am), 0.2, Math.cos(am)];
      const pts = poly.map(([pi, pj]) => hairAt(pi, pj));
      if (mk.near)
        poly.forEach(([pi, pj], c) =>
          edges.set(pts[c]!, [
            cut.loose ? 0.06 : inHair(cut, pi / k, pj / kj),
            cut.thins ? pastCrown(pi / k, pj / kj) : 0.06,
            thickAt(pi / k, pj / kj) * lerpAt(HAIR_OUT, pi / k),
          ]),
        );
      for (let c = 1; c < pts.length - 1; c++) b.tri(pts[0]!, pts[c]!, pts[c + 1]!, ch, n);
      // Loose hair is closed along its edge, from the hair in to the skin, so no look in under it
      // finds its inside.
      if (cut.loose)
        for (let c = 0; c < poly.length; c++) {
          const d = (c + 1) % poly.length;
          if (!edge[c] || !edge[d]) continue;
          if (Math.abs(poly[c]![0] - poly[d]![0]) < 1e-9 && under(I + 0.5, J + 0.5) > 0.5) continue;
          // (Up close it lights as the hair it is the ends of; by its own turn, down and in, it was black.)
          if (!mk.near) b.shadeAs(null);
          b.quad(
            pts[c]!,
            pts[d]!,
            between(skinAt, poly[d]![0], poly[d]![1]),
            between(skinAt, poly[c]![0], poly[c]![1]),
            shaded(ch, 0.6),
            [n[0] * 0.3, -1, n[2] * 0.3],
          );
          b.shadeAs((q) => headNormal(q));
        }
    }
  b.shadeAs(null);
  b.grow(null);
  if (style === 'bun') {
    // Drawn back to a knot on the back of the head, low enough that a hat's brim clears it.
    b.ellipsoid([0, 0.2502, HEAD_CZ - 0.0205], [0.0072, 0.0066, 0.0062], 6, 3, () => shaded(hairH, 0.92));
  } else if (style === 'braid') {
    // One long plait from the nape down between the shoulders, tied near its end. It sways on the
    // head (the ears' old group), hanging a little clear of the back.
    const E = RIG.ears;
    const plait = onRig(hair, E);
    b.tube(
      [
        [0, 0.2405, -0.0168],
        [0, 0.229, -0.0196],
        [0, 0.213, -0.0212],
        [0, 0.197, -0.0204],
      ],
      [0.0036, 0.0044, 0.004, 0.0028],
      4,
      (i) => (i % 2 ? shaded(plait, 0.86) : plait),
    );
    b.nub([0, 0.2015, -0.0206], [0.0044, 0.002, 0.0044], fixed(0xd9cdb4, E));
    b.tube(
      [
        [0, 0.197, -0.0204],
        [0, 0.19, -0.0208],
      ],
      [0.0032, 0.0009],
      4,
      plait,
    );
  }
  // Ears, where the hair leaves them out: flat to the head, a little behind its middle.
  if (!cut.loose) {
    for (const s of [1, -1] as const) {
      if (mk.near) {
        ear(b, s, skinH);
        continue;
      }
      const at = skullAt(EAR_Y, (s * Math.PI) / 2);
      b.ellipsoid([at[0] + s * 0.0002, EAR_Y, HEAD_CZ - 0.0028], [0.0013, 0.004, 0.0024], 5, 2, () =>
        shaded(skinH, 0.93),
      );
    }
  }
  if (mk.near) {
    if (!mk.parts) faceNear(b, mk.still === true);
  } else face(b);
  whiskers(b, mk);
}

/**
 * An ear at the near level: a leaf that stands off the head behind and lies on it before, leaning back a little, its
 * rim turned in round a hollow, and a lobe.
 */
function ear(b: RigBuilder, s: 1 | -1, ch: Channel): void {
  const N = 12;
  const mid: readonly [number, number] = [0.2443, HEAD_CZ - 0.0032];
  // From where it leaves the head behind, over the edge and the rim, into the hollow: how far out from the ear's
  // middle, how far off the head, and its shade.
  const rings: readonly (readonly [r: number, off: number, shade: number])[] = [
    [0.7, -0.0006, 0.86],
    [1, 0.0016, 0.98],
    [0.86, 0.0023, 1],
    [0.56, 0.001, 0.8],
    [0, 0.0005, 0.62],
  ];
  const at = (k: number, j: number): V3 => {
    const [r, off] = rings[k]!;
    const a = (j / N) * Math.PI * 2;
    const up = Math.cos(a);
    const fore = Math.sin(a);
    const y = mid[0] + up * r * (up > 0 ? 0.0044 : 0.0046);
    // Broad at the top, narrow at the lobe, the whole of it leaning back.
    const wide = 0.0025 - 0.0008 * ease(0.2, -1, up);
    const z = mid[1] + fore * r * wide - (y - mid[0]) * 0.22;
    const ring = formAt(SKULL, y);
    const t = (z - ring[6]!) / (z >= ring[6]! ? ring[2]! : ring[3]!);
    const x = ring[1]! * Math.sqrt(Math.max(0, 1 - t * t));
    return [s * (x + off * (0.22 + 0.78 * ease(0.9, -0.5, fore))), y, z];
  };
  // One smooth skin: every point's normal is its faces' together.
  const grid = rings.map((_, k) => Array.from({ length: N }, (_v, j) => at(k, j)));
  const sums = new Map<V3, V3>(grid.flat().map((p) => [p, [0, 0, 0]]));
  const hub = grid[rings.length - 1]![0]!;
  const faces: [V3, V3, V3, V3 | null, number][] = [];
  for (let k = 0; k < rings.length - 1; k++)
    for (let j = 0; j < N; j++) {
      const last = k === rings.length - 2;
      const [p, q, r] = [grid[k]![j]!, grid[k]![(j + 1) % N]!, last ? hub : grid[k + 1]![(j + 1) % N]!];
      const o = last ? null : grid[k + 1]![j]!;
      const n = cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]);
      for (const v of o ? [p, q, r, o] : [p, q, r]) {
        const sum = sums.get(v)!;
        for (let c = 0; c < 3; c++) sum[c] = sum[c]! + n[c]! * s;
      }
      faces.push([p, q, r, o, (rings[k]![2] + rings[k + 1]![2]) / 2]);
    }
  b.shadeAs((p) => {
    const n = sums.get(p);
    if (!n) return null;
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  });
  for (const [p, q, r, o, shade] of faces) {
    const n = cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]);
    const out: V3 = [n[0] * s, n[1] * s, n[2] * s];
    if (o) b.quad(p, q, r, o, shaded(ch, shade), out);
    else b.tri(p, q, r, shaded(ch, shade), out);
  }
  b.shadeAs(null);
}

/** The brow's line on one side (s is 1 or -1): a low arch, its outer end a little down. */
const browLine = (s: number): [number, number][] => [
  [s * 0.0031, BROW_Y - 0.0012],
  [s * 0.0064, BROW_Y - 0.0004],
  [s * 0.009, BROW_Y - 0.0003],
  [s * 0.011, BROW_Y - 0.0012],
];

/**
 * The face at game size: two dark eyes in their sockets, brows in the hair's color, a nose with a
 * bridge that catches the light, the line of the mouth and the lower lip's shade under it.
 */
function face(b: RigBuilder): void {
  const H = RIG.head;
  nose(b);
  stroke(
    b,
    (x, y) => onHead(x, y, 0.0005),
    [
      [-0.0042, MOUTH_Y + 0.0003],
      [0, MOUTH_Y - 0.0001],
      [0.0042, MOUTH_Y + 0.0003],
    ],
    0.0013,
    { ...skin, shade: 0.5, rig: H },
  );
  stroke(
    b,
    (x, y) => onHead(x, y, 0.0004),
    [
      [-0.0024, MOUTH_Y - 0.0015],
      [0.0024, MOUTH_Y - 0.0015],
    ],
    0.0012,
    { ...skin, shade: 0.87, rig: H },
  );
  for (const s of [1, -1]) {
    disc(b, EYE_X * s, EYE_Y, 0.002, 0.002, 6, 0.0006, fixed(INK, H));
    stroke(b, (x, y) => onHead(x, y, 0.0007), browLine(s), [0.001, 0.0012, 0.001, 0.0005], {
      ...hair,
      shade: 0.66,
      rig: H,
    });
  }
}

/**
 * The nose: from between the brows down a bridge to its tip, the two sides to the light and the
 * underside in shade.
 */
function nose(b: RigBuilder): void {
  const H = RIG.head;
  const top = onHead(0, 0.2492, 0.0003);
  const bridge: V3 = [0, 0.2452, onHead(0, 0.2452)[2] + 0.0024];
  const tip: V3 = [0, NOSE_Y, onHead(0, NOSE_Y)[2] + 0.0046];
  const under = onHead(0, 0.2386, 0.0003);
  for (const s of [1, -1]) {
    const wing = onHead(s * 0.0027, 0.2396, 0.0002);
    const cheek = onHead(s * 0.0019, 0.2452, 0.0002);
    b.tri(top, cheek, bridge, { ...skin, shade: 1.02, rig: H }, [s, 0.2, 0.6]);
    b.quad(bridge, cheek, wing, tip, { ...skin, shade: 1.02, rig: H }, [s, 0.2, 0.6]);
    b.tri(tip, wing, under, { ...skin, shade: 0.8, rig: H }, [s * 0.3, -1, 0.4]);
  }
}

/** The beard: the ring of the skull its sideburn starts from (the eyes' height), and the slices from the front it covers. */
const BEARD_TOP = 5;
const BEARD_SLICES = 3;
/**
 * The beard's upper line: the ring of the skull it lies on (and between rings), every half slice
 * from the front round to the ear: under the lower lip, by the mouth's corner, across the cheek in a
 * hollow curve, up to the sideburn at the eyes' height.
 */
const BEARD_LINE = [7.58, 7.42, 7.04, 6.6, 6.12, 5.55, 5];

/**
 * A beard (down the cheeks from the ears, round the jaw and under the mouth, a little below the
 * chin) and a mustache. On the game's heads both are switched paints, there or folded away by the
 * head's instance color.
 */
function whiskers(b: RigBuilder, mk: Make): void {
  const H = RIG.head;
  const beardCh: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.beard, rig: H } : onRig(hair, H);
  const stacheCh: Channel = mk.parts ? { hex: 0xffffff, paint: PAINT.mustache, rig: H } : onRig(hair, H);
  if (mk.parts || mk.beard === 'beard') {
    // A form on the skull's own vertices (so it never dips under the skin's flats),
    // not a patch of whole faces. Its upper edge runs in one line from the sideburn before the ear
    // down across the cheek to the corner of the mouth and on to the chin under the lower lip; it
    // lies down onto the skin along that line and thickens toward the jaw, and ends below the chin
    // in a blunt point.
    const g = skullGrid();
    const k = g[0]!.length / HEAD_SEG;
    const seg = HEAD_SEG * k;
    const jawRow = SKULL_ROWS.length - 2;
    const full = [0.0008, 0.0012, 0.0019, 0.0027, 0.003];
    /** How far under the beard's line a point of the skull's grid is, in rings. */
    const under = (I: number, J: number): number => I / k - lerpAt(BEARD_LINE, (J / k) * 2);
    const thick = (I: number, J: number): number => {
      const d = Math.min(1, Math.max(0, under(I, J)) / 1.2);
      // It thins again toward the ear along the jaw, so no edge stands open under the lobe.
      const back = Math.min(1, (BEARD_SLICES - J / k) / 0.75);
      return (mk.near ? HAIR_SEAM_NEAR : HAIR_SEAM) + lerpAt(full, I / k - BEARD_TOP) * d * Math.max(0, back);
    };
    /** A point of the beard over the skull's grid (between its vertices along an edge of a face). */
    const at = (s: number, I: number, J: number): V3 => {
      const i0 = Math.min(g.length - 1, Math.floor(I + 1e-9));
      const j0 = Math.floor(J + 1e-9);
      const fi = I - i0;
      const fj = J - j0;
      const col = (j: number): V3 => {
        const lo = g[i0]![(s > 0 ? j : seg - j) % seg]!;
        if (fi < 1e-9) return lo;
        const hi = g[i0 + 1]![(s > 0 ? j : seg - j) % seg]!;
        return [lo[0] + (hi[0] - lo[0]) * fi, lo[1] + (hi[1] - lo[1]) * fi, lo[2] + (hi[2] - lo[2]) * fi];
      };
      let q = col(j0);
      if (fj > 1e-9) {
        const r = col(j0 + 1);
        q = [q[0] + (r[0] - q[0]) * fj, q[1] + (r[1] - q[1]) * fj, q[2] + (r[2] - q[2]) * fj];
      }
      const ang = ((s * J) / seg) * Math.PI * 2;
      const th = thick(I, J);
      if (mk.near && Math.abs(ang) < 1.15) q = onFace(q[0], q[1], 0);
      return [q[0] + Math.sin(ang) * th, q[1], q[2] + Math.cos(ang) * th];
    };
    // Under the jaw: a ring drawn in and down from the jaw's, and the point.
    const point: V3 = [0, 0.2242, HEAD_CZ + 0.0072];
    const tuck = (s: number, J: number): V3 => {
      const q = at(s, jawRow * k, J);
      return [q[0] * 0.6, 0.2259, point[2] + (q[2] - point[2]) * 0.6];
    };
    b.shadeAs((q) => headNormal(q));
    const edges = new Map<V3, V3>();
    if (mk.near && mk.parts) b.grow((p) => edges.get(p) ?? [0.06, 0.06, 0], GROW.edge);
    for (const s of [1, -1]) {
      for (let I = BEARD_TOP * k; I < jawRow * k; I++)
        for (let J = 0; J < BEARD_SLICES * k; J++) {
          // The face of the skull's grid, cut along the beard's line (its edges cut where the line crosses them).
          const corners: [number, number][] = [
            [I, J],
            [I, J + 1],
            [I + 1, J + 1],
            [I + 1, J],
          ];
          const poly: [number, number][] = [];
          for (let c = 0; c < 4; c++) {
            const p0 = corners[c]!;
            const p1 = corners[(c + 1) % 4]!;
            const d0 = under(p0[0], p0[1]);
            const d1 = under(p1[0], p1[1]);
            if (d0 >= 0) poly.push(p0);
            if (d0 >= 0 !== d1 >= 0) {
              const t = d0 / (d0 - d1);
              if (t > 0.02 && t < 0.98) poly.push([p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t]);
              else if (d0 < 0 || t > 0.5) poly.push(t < 0.5 ? p0 : p1);
            }
          }
          if (poly.length < 3) continue;
          const ch = !mk.near && I / k >= BEARD_TOP + 2 ? shaded(beardCh, 0.93) : beardCh;
          const am = ((J + 0.5) / seg) * Math.PI * 2;
          const n: V3 = [s * Math.sin(am), 0, Math.cos(am)];
          const pts = poly.map(([pi, pj]) => at(s, pi, pj));
          poly.forEach(([pi, pj], c) =>
            edges.set(pts[c]!, [Math.min(under(pi, pj) * 0.0032, (BEARD_SLICES - pj / k) * 0.005), 0.06, 0]),
          );
          for (let c = 1; c < pts.length - 1; c++) b.tri(pts[0]!, pts[c]!, pts[c + 1]!, ch, n);
        }
      for (let J = 0; J < BEARD_SLICES * k; J++) {
        const n: V3 = [
          s * Math.sin(((J + 0.5) / seg) * Math.PI * 2),
          -1,
          Math.cos(((J + 0.5) / seg) * Math.PI * 2),
        ];
        const ch = shaded(beardCh, mk.near ? 0.94 : 0.86);
        b.quad(at(s, jawRow * k, J), at(s, jawRow * k, J + 1), tuck(s, J + 1), tuck(s, J), ch, n);
        b.tri(tuck(s, J), tuck(s, J + 1), point, ch, n);
      }
    }
    b.shadeAs(null);
    b.grow(null);
  }
  if (mk.parts || mk.beard !== 'none') {
    // The mustache under the nose: fullest either side of the middle, drooping to the mouth's corners
    // (where a beard's line meets it).
    if (mk.near) {
      mustache(b, stacheCh, mk.parts);
      return;
    }
    const at = (x: number, y: number): V3 => onHead(x, y, 0.0009);
    b.tube([at(-0.0061, 0.2347), at(0, 0.2372), at(0.0061, 0.2347)], [0.0004, 0.0013, 0.0004], 4, stacheCh);
  }
}

/** A point on the near level's face at a place across and up, `lift` in front of it. */
function onFace(x: number, y: number, lift: number): V3 {
  let lo = 0;
  let hi = Math.PI / 2;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (bareSkull(y, m)[0] < Math.abs(x)) lo = m;
    else hi = m;
  }
  const p = bareSkull(y, hi);
  return [x, y, p[2] + faceRelief(x, y, hi) + lift];
}

/** A mustache at the near level: two wings from under the nose, full by the middle and fine at their tips. */
function mustache(b: RigBuilder, ch: Channel, painted: boolean): void {
  const across = [-1, -0.78, -0.52, -0.24, 0, 0.24, 0.52, 0.78, 1];
  const edges = new Map<V3, V3>();
  const normals = new Map<V3, V3>();
  /** At a place across it (-1 to 1): its upper edge (0), its ridge (1), its lower edge (2). */
  const rows = [0, 1, 2].map((k) =>
    across.map((u) => {
      const a = Math.abs(u);
      const tall = 0.00125 * (1 - a ** 2.4) ** 0.7 * (1 - 0.18 * bump(u / 0.12));
      const y = 0.23725 - 0.0029 * a ** 1.7 + (k === 0 ? tall * 0.8 : k === 2 ? -tall : 0);
      const full = 0.0013 * (1 - a * a) ** 0.6 * (1 - 0.45 * bump(u / 0.14)) + 0.0003;
      const p = onFace(u * 0.0062, y, k === 1 ? full : 0.00015);
      edges.set(p, [k === 1 ? 0.004 : k === 0 ? 0.0002 : 0.0008, 0.06, 0]);
      const n: V3 = [u * 0.45, k === 0 ? 0.75 : k === 1 ? 0.1 : -0.5, 1];
      const l = Math.hypot(n[0], n[1], n[2]);
      normals.set(p, [n[0] / l, n[1] / l, n[2] / l]);
      return p;
    }),
  );
  if (painted) b.grow((p) => edges.get(p) ?? [0.06, 0.06, 0], GROW.edge);
  b.shadeAs((p) => normals.get(p) ?? null);
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < across.length - 1; i++)
      b.quad(rows[k]![i]!, rows[k]![i + 1]!, rows[k + 1]![i + 1]!, rows[k + 1]![i]!, ch, [0, 0, 1]);
  b.shadeAs(null);
  b.grow(null);
}

// ------------------------------------------------------------------------------ The near level
// The full figure at a finer make (twice the rows and slices on the same forms, so the silhouette and
// the painted regions are the same), with the small things only a close look earns: eyes with a white,
// a dark iris and a lid that blinks, a rounded tip to the nose, the lips, the lines of the fingers,
// and what a tailor would put on a shirt and trousers. Each small thing is a `grow` detail: it grows
// out of the figure as the camera comes in, never a switch.

/**
 * The features of a whole figure's face at the near level (a still, a carter), whose material paints none: brows,
 * eyes and the line of the mouth as thin pieces that hug the skin's own form. The game's heads have them painted
 * (facePaint.ts). `still` leaves out the lids, which only the residents' material can lift.
 */
function faceNear(b: RigBuilder, still: boolean): void {
  const H = RIG.head;
  const on =
    (lift: number) =>
    (x: number, y: number): V3 =>
      onFace(x, y, lift);
  const [ex, ey, ew] = [FEATURES.eyeX / 1000, FEATURES.eyeY / 1000, FEATURES.eyeW / 1000];
  const mw = FEATURES.mouthW / 1000;
  stroke(
    b,
    on(0.0002),
    [-1.05, -0.6, -0.2, 0, 0.2, 0.6, 1.05].map((u) => [u * mw, FEATURES.mouthY / 1000 + 0.00012 * u * u]),
    [0.0001, 0.00034, 0.00042, 0.00036, 0.00042, 0.00034, 0.0001],
    { ...skin, shade: 0.42, rig: H },
  );
  /** A fan of points about a place, on the skin. */
  const patch = (cx: number, cy: number, pts: [number, number][], lift: number, ch: Channel): void => {
    const c = onFace(cx, cy, lift);
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length]!;
      b.tri(c, onFace(p[0], p[1], lift), onFace(q[0], q[1], lift), ch, [0, 0, 1]);
    });
  };
  const ring = (cx: number, cy: number, r: number, n: number, top = Infinity): [number, number][] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [cx + Math.sin(a) * r, Math.min(top, cy + Math.cos(a) * r)];
    });
  for (const s of [1, -1]) {
    const x = (t: number): number => s * (ex + t * ew);
    const upper = (t: number): number => ey + 0.00125 * (1 - t * t) * (1 - 0.16 * t) + 0.00014 * t;
    const lower = (t: number): number => ey - 0.00104 * (1 - t * t) * (1 + 0.2 * t) + 0.00014 * t;
    const ts = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1];
    const arc = [0, 0.18, 0.4, 0.62, 0.82, 1].map((u): [number, number] => [
      s * (FEATURES.browX + FEATURES.browLong * u) * 0.001,
      (FEATURES.browY + Math.sin(Math.PI * (u * 0.72 + 0.06)) - u * u) / 1000,
    ]);
    stroke(b, on(0.0003), arc, [0.0008, 0.00115, 0.001, 0.0008, 0.0005, 0.0002], {
      ...hair,
      shade: 0.62,
      rig: H,
    });
    const almond = [
      ...ts.map((t): [number, number] => [x(t), upper(t)]),
      ...ts
        .slice(1, -1)
        .reverse()
        .map((t): [number, number] => [x(t), lower(t)]),
    ];
    patch(x(0), ey, almond, 0.00016, fixed(0xd9d0c2, H));
    patch(x(0), ey, ring(x(0), ey + 0.0001, 0.0013, 12, upper(0)), 0.00028, fixed(0x3a261a, H));
    patch(x(0), ey, ring(x(0), ey + 0.0001, 0.0006, 8), 0.00036, fixed(INK, H));
    patch(
      x(0) + 0.0004,
      ey + 0.0005,
      ring(x(0) + 0.0004, ey + 0.0005, 0.00026, 5),
      0.00044,
      fixed(0xf1ece2, H),
    );
    stroke(
      b,
      on(0.0004),
      ts.map((t) => [x(t * 1.04), upper(t) + 0.0001]),
      [0.00016, 0.0003, 0.00036, 0.0004, 0.00042, 0.0004, 0.00016],
      fixed(0x3a2a22, H),
    );
    stroke(
      b,
      on(0.0002),
      ts.slice(0, -1).map((t) => [x(t), upper(t) + 0.0009 - 0.0002 * t * t]),
      0.00024,
      { ...skin, shade: 0.72, rig: H },
    );
    if (still) continue;
    // The lid itself: folded on the upper rim, it closes over the eye on a blink.
    const lid: Channel = { ...skin, shade: 0.94, rig: RIG.lid };
    const folded = new Map<V3, V3>();
    const lidAt = (t: number, k: number): V3 => {
      const p = onFace(x(t), upper(t) + (lower(t) - upper(t)) * k, 0.0006);
      folded.set(p, onFace(x(t), upper(t), 0.0003));
      return p;
    };
    b.grow((p) => folded.get(p) ?? p, GROW.blink);
    for (let i = 0; i < ts.length - 1; i++)
      for (const k of [0, 0.5])
        b.quad(
          lidAt(ts[i]!, k),
          lidAt(ts[i + 1]!, k),
          lidAt(ts[i + 1]!, k + 0.5),
          lidAt(ts[i]!, k + 0.5),
          lid,
          [0, 0, 1],
        );
    b.grow(null);
  }
}

/**
 * What a tailor would put on: a collar, a placket with buttons, a buckle, a cuff where the sleeve is
 * rolled, and the lines of the fingers on the back of the hand.
 */
function tailoring(b: RigBuilder): void {
  const trim: Channel = { ...cloth, shade: 0.82 };
  const cuff: Channel = { ...cloth, shade: 0.92 };
  const neck = TORSO.rows[1]![0];
  for (const s of [1, -1] as const) {
    // A leaf of collar lying on each side of the open neck.
    b.grow(onBody(s * 0.5, neck - 0.001));
    b.shadeAs(bodyNormal);
    const N = 6;
    for (let i = 0; i < N; i++) {
      const row = (u: number): [V3, V3] => {
        const a = s * (0.3 + 0.95 * u);
        const wide = Math.sin(Math.PI * Math.min(1, u * 1.1 + 0.08));
        return [
          onBody(a, neck + 0.0004 - 0.0004 * u, 0.0016),
          onBody(a - s * 0.05 * u, neck - 0.0004 - 0.0029 * wide, 0.002),
        ];
      };
      const [i0, o0] = row(i / N);
      const [i1, o1] = row((i + 1) / N);
      b.quad(i0, i1, o1, o0, trim, [0, 0.3, 1]);
    }
    b.shadeAs(null);
    b.grow(null);
    // The sleeve's turned cuff at the elbow: it takes the elbow's bend by its height, as the arm does.
    const arm = s > 0 ? RIG.armL : RIG.armR;
    const forearm = s > 0 ? RIG.forearmL : RIG.forearmR;
    const A = ARMS[s];
    const sleeveEnd = ARM_RINGS[ARM_SLEEVE]![0];
    b.rigAt = jointRing(s > 0 ? JOINTS.elbowL : JOINTS.elbowR);
    b.grow([s * FIGURE.elbowX, sleeveEnd + 0.002, 0]);
    // A soft roll (a hard ring read as a band clamped on the arm), its top easing out of the sleeve.
    const proud = [0, 0.0003, 0.0004, 0];
    b.lathe({
      rows: [0.005, 0.003, 0.0008, -0.0011].map((dy) => ({ y: sleeveEnd + dy, rx: 1, rz: 1 })),
      seg: 6,
      rig: arm,
      warp: (p, i) => {
        const q = ringPoint(
          formAt(A, p[1]),
          Math.atan2(p[0], p[2]),
          Math.hypot(p[0], p[2]),
          lerpAt(proud, i),
        );
        q[1] = p[1];
        return q;
      },
      face: () => cuff,
    });
    b.grow(null);
    // The fingers: three lines down the back of the hand, where the mitt would part.
    const back = (y: number, z: number): V3 => {
      const r = formAt(A, y);
      const t = Math.min(0.97, Math.abs(z - r[6]!) / r[2]!);
      const p: V3 = [r[5]! + s * (r[1]! * (1 - t ** r[4]!) ** (1 / r[4]!) + 0.0003), y, z];
      return handCurl(s, p);
    };
    b.grow(back(0.116, 0.001));
    for (const z of [-0.0024, 0.0006, 0.0034])
      b.quad(
        back(0.1182, z - 0.00045),
        back(0.1182, z + 0.00045),
        back(0.1088, z * 0.72 + 0.0004),
        back(0.1088, z * 0.72 - 0.0004),
        { ...skin, shade: 0.62, rig: forearm },
        [s, 0, 0],
      );
    b.grow(null);
    b.rigAt = null;
  }
  // The placket's buttons.
  for (const y of [0.2075, 0.196, 0.1845, 0.173]) {
    const c = onBody(0, y, 0.0005);
    b.grow(c);
    b.dome(c, [0, 0.05, 1], [1, 0, 0], 0.0013, 0.0013, 0.0008, 6, 2, (r) => fixed(r === 0 ? BONE : 0xd6c9ad));
  }
  b.grow(null);
  // The belt's buckle.
  const bk = onBody(0, (TORSO.rows[TORSO_BELT]![0] + TORSO.rows[TORSO_BELT + 1]![0]) / 2, 0.0006);
  b.grow(bk);
  b.box(
    bk[0] - 0.003,
    bk[1] - 0.0022,
    bk[2] - 0.0006,
    bk[0] + 0.003,
    bk[1] + 0.0022,
    bk[2] + 0.0007,
    fixed(BRASS),
  );
  b.grow(null);
}

/** The whole body and head at the full level or the near one. */
function buildFigure(b: RigBuilder, style: HairStyle | null, mk: Make, withBody = true): void {
  if (withBody) {
    body(b, mk);
    if (mk.near) tailoring(b);
  }
  if (style) head(b, style, mk);
}

/** Hair that hangs below the ears, for the far figure's two heads. */
export function longHair(style: HairStyle): boolean {
  return style === 'bob' || style === 'braid';
}

/** The far figure's hair and legs when its second tint holds both (the game's), see `packFurPair`. */
const hairFar: Channel = { hex: 0xffffff, paint: PAINT.hairFar };
const legsFar: Channel = { hex: 0xffffff, paint: PAINT.legsFar, surface: SURFACE.cloth };

/**
 * The far figure: a person in under two hundred triangles, rigid limbs, a little stouter in the arm
 * and the leg than the close one so they hold at a few pixels. A head with hair over the top and
 * back, a body in its clothes' color, arms that end in hands, legs, shoes. With `pair` (the game's)
 * its second tint is its hair and its legs' cloth together; without (a still, an old caller) it is
 * the hair, and the legs are the shirt's cloth a good deal darker.
 */
function buildSimple(b: RigBuilder, long: boolean, pair = false, child = false): void {
  const legs: Channel = pair ? legsFar : { ...cloth, shade: 0.5 };
  const hair: Channel = pair ? hairFar : hairTint;
  b.lathe({
    rows: [
      { y: 0.227, rx: 0.0082, rz: 0.0082 },
      { y: 0.2165, rx: 0.027, rz: 0.0145 },
      { y: FIGURE.chest, rx: 0.0315, rz: 0.017 },
      { y: FIGURE.waist, rx: 0.0255, rz: 0.014 },
      { y: 0.14, rx: 0.03, rz: 0.0168 },
      { y: 0.124, rx: 0, rz: 0 },
    ],
    seg: 6,
    face: (i) => (i <= 2 ? cloth : legs),
  });
  for (const s of [1, -1]) {
    const arm = s > 0 ? RIG.armL : RIG.armR;
    const leg = s > 0 ? RIG.legL : RIG.legR;
    b.lathe({
      rows: [
        apex(ARM_TOP),
        { y: FIGURE.shoulderY, rx: 0.0098, rz: 0.01 },
        { y: FIGURE.elbow, rx: 0.0078, rz: 0.008 },
        { y: FIGURE.wrist, rx: 0.006, rz: 0.0064 },
        { y: 0.108, rx: 0.0044, rz: 0.0064 },
      ],
      seg: 4,
      rig: arm,
      // The arm hangs a little out from the shoulder, as the close one does.
      warp: (p) => [p[0] + s * armLine(p[1])[0], p[1], p[2]],
      face: (i) => (i <= 1 ? { ...cloth, rig: arm } : { ...skin, rig: arm }),
    });
    b.lathe({
      rows: [
        { y: 0.142, rx: 0.0126, rz: 0.0136 },
        { y: FIGURE.knee, rx: 0.0106, rz: 0.0112 },
        { y: LEG_HEM, rx: 0.0094, rz: 0.01 },
      ],
      seg: 4,
      cx: HIP_X * s,
      rig: leg,
      face: () => ({ ...legs, rig: leg }),
    });
    b.nub([HIP_X * s, 0.0085, 0.0065], [0.0086, 0.0085, 0.019], fixed(SHOE, leg));
  }
  // The head: skin at the face, hair over the top and the back. A child's is bigger for its body,
  // about the neck, as `residentLook`'s headScale makes the close one.
  const kxz = child ? CHILD_HEAD * CHILD_HEAD_ROUND : 1;
  const ky = child ? CHILD_HEAD : 1;
  const [px, py, pz] = RIG_PIVOTS[RIG.head];
  const at = (c: V3): V3 => [px + (c[0] - px) * kxz, py + (c[1] - py) * ky, pz + (c[2] - pz) * kxz];
  const size = (r: V3): V3 => [r[0] * kxz, r[1] * ky, r[2] * kxz];
  b.ellipsoid(at([0, 0.2478, HEAD_CZ]), size([0.0158, 0.0212, 0.0186]), 6, 3, (_x, ny, nz) =>
    ny > 0.45 || nz < (long ? 0.35 : -0.05) ? onRig(hair, RIG.head) : onRig(skin, RIG.head),
  );
  if (long)
    b.ellipsoid(at([0, 0.2335, -0.0075]), size([0.0152, 0.013, 0.0128]), 5, 2, (_x, _y, nz) =>
      nz < 0.2 ? onRig(hair, RIG.head) : null,
    );
}

/**
 * A small soft dot for far folk: a head over cloth over legs, 16 triangles, never scaled up with
 * distance. The head's front face is skin and its other three are its hair, so from above (where the
 * player looks from) a dot's top is the color the close head's is; a bald head is drawn with its
 * skin for hair.
 */
function buildDot(b: RigBuilder, pair = false): void {
  const hair: Channel = pair ? hairFar : hairTint;
  b.lathe({
    rows: [
      { y: 0.295, rx: 0, rz: 0 },
      { y: 0.218, rx: 0.04, rz: 0.04 },
      { y: 0.125, rx: 0.062, rz: 0.062 },
      { y: 0.0, rx: 0, rz: 0 },
    ],
    seg: 4,
    // One face square to the front.
    phase: -Math.PI / 4,
    face: (i, j) =>
      i === 0 ? (j === 0 ? skin : hair) : i === 1 ? cloth : pair ? legsFar : { ...cloth, shade: 0.5 },
  });
}

function builder(detail: ResidentDetail): RigBuilder {
  const b = new RigBuilder();
  if (detail === 'near') b.fine = 2;
  return b;
}

/** Tints to bake into a still figure (see RigBuilder.build). */
type Tints = { cloth: number; fur: number; furLight: number };

function made(detail: ResidentDetail, make: (b: RigBuilder) => void, tints?: Tints): BufferGeometry {
  const b = builder(detail);
  nearMake = detail === 'near';
  try {
    make(b);
  } finally {
    nearMake = false;
  }
  return b.build(0.3, tints);
}

/**
 * The body the game draws under a head: at the full and near levels the figure below the chin
 * (its second tint the legs' cloth, its sleeve and waistcoat switched, see PAINT); at the simple
 * level and as a dot the whole far figure (`long` for hair below the ears, `child` for a child's
 * bigger head), whose second tint is its hair and its legs' cloth together (`packFurPair`).
 */
export function bodyGeometry(detail: ResidentDetail = 'full', long = false, child = false): BufferGeometry {
  if (detail === 'dot') return made(detail, (b) => buildDot(b, true));
  if (detail === 'simple') return made(detail, (b) => buildSimple(b, long, true, child));
  return made(detail, (b) =>
    buildFigure(b, null, { near: detail === 'near', parts: true, beard: 'none', bald: false }),
  );
}

/**
 * A head with its hair for the game (rig group head, so it turns and nods on the body's neck).
 * Its tints are skin and hair; its instance color switches the beard (r), the mustache (g) and the
 * crown's hair (b) on at 1 and off at 0 (see `headSwitches`).
 */
export function headGeometry(style: HairStyle, detail: 'full' | 'near' = 'full'): BufferGeometry {
  return made(detail, (b) =>
    buildFigure(b, style, { near: detail === 'near', parts: true, beard: 'none', bald: false }, false),
  );
}

/**
 * A head's instance color for a beard and a thinning crown (r, g, b as `headGeometry` reads them: worn from a half
 * up). Two more things ride in what a half leaves room for: a woman's bare lip is a quarter instead of nothing, which
 * is how the near level knows to draw her a woman's face (facePaint.ts), and a crown of hair under a hat is three
 * quarters instead of one, and lies flat there (`underHat` in headForm.ts).
 */
export function headSwitches(beard: Beard, bald: boolean, woman = false, hatted = false): V3 {
  return [beard === 'beard' ? 1 : 0, beard !== 'none' ? 1 : woman ? 0.25 : 0, bald ? 0 : hatted ? 0.75 : 1];
}

/** `headSwitches` for a look as it is dressed. */
export function headTint(look: Pick<ResidentLook, 'bald' | 'beard' | 'extras' | 'woman'>): V3 {
  const hatted = look.extras.some((e) => e.kind.startsWith('hat:') || e.kind === 'hood');
  return headSwitches(look.beard, look.bald, look.woman, hatted);
}

/**
 * The color of a look's hair from afar (the far figure's and the dot's hair tint). A thinning
 * crown is skin from above, which is where the players look from, so a bald head is bald at every
 * level and not a dark cap of hair once the camera pulls back.
 */
export function farHair(look: Pick<ResidentLook, 'bald' | 'skin' | 'hair'>): number {
  return look.bald ? look.skin : look.hair;
}

/**
 * One whole figure with a head of hair, for stills, the gallery and tests: tints skin and hair,
 * the instance color its shirt, its trousers that cloth a good deal darker, sleeves rolled. With
 * `tints` they are baked in, for a figure drawn with a plain material.
 */
export function figureGeometry(
  style: HairStyle,
  detail: ResidentDetail = 'full',
  opts: { beard?: Beard; bald?: boolean; tints?: Tints } = {},
): BufferGeometry {
  if (detail === 'dot') return made(detail, buildDot, opts.tints);
  if (detail === 'simple') return made(detail, (b) => buildSimple(b, longHair(style)), opts.tints);
  return made(
    detail,
    (b) =>
      buildFigure(b, style, {
        near: detail === 'near',
        parts: false,
        beard: opts.beard ?? 'none',
        bald: opts.bald ?? false,
        still: opts.tints !== undefined,
      }),
    opts.tints,
  );
}

/**
 * Geometry for a whole figure by the sim's species id (a folk), with `paint` and `rig` attributes for
 * the resident material. Every id is a person; the id picks one of the heads of hair (see
 * SPECIES_ART), so old callers keep a whole figure. The game draws `bodyGeometry` and `headGeometry`.
 */
export function residentGeometry(species: string, detail: ResidentDetail = 'full'): BufferGeometry {
  const art = SPECIES_ART[isSpecies(species) ? species : 'rabbit'];
  return figureGeometry(art.style, detail, { beard: art.beard });
}

// ------------------------------------------------------------ The wardrobe, cut for the figure
// Every garment is cut on the figure's own forms: what wraps the trunk is laid on `TORSO` (its ring
// at a height, so far outside it), a skirt hangs from a waistband and flares, what rides the head is
// cut round the skull and its hair at the hat's band, and what a hand holds is built from the hand's
// own place in its pose (`armPoint`, `HAND_R`, `HAND_UP`).

/** The rig's poses for reading a paper, holding a thing on both palms and reaching up to a line (materials.ts). */
// The right arm's mirror of `HELD.read` (armPoses.ts): elbows by the ribs, the paper before the chest.
const READ_POSE: ArmPose = { ax: -0.154, ay: -0.176, az: 0.06, elbow: 1.502 };
const HOLD_POSE: ArmPose = { ax: -0.49, ay: 0.07, az: 0, elbow: 0.71 };
const REACH_POSE: ArmPose = { ax: -2.17, ay: 0.25, az: -0.1, elbow: 0.35 };

// --- Clothes worn on top: each its own instanced mesh in its own color, over the body. ------------
// What wraps the trunk is a lathe with the torso's own slices (a face square to the front; the far
// figure's six), its rings laid on `TORSO` grown by the garment's own allowance, so a shell never
// dips inside the body or the shell under it: the body, then, each a little further out, a skirt, a
// coat, an apron or a bib, a shawl. A hem hangs on the tail group, which sways it with the walk.

const FRONTED = -Math.PI / TORSO_SEG;

/** The trunk's ring at a height, `off` outside it all round: a row of a garment's form. */
function trunkRow(y: number, off: number, n?: number): FormRow {
  const r = formAt(TORSO, Math.min(TORSO.rows[0]![0], Math.max(FIGURE.fork, y)));
  return [y, r[1]! + off, r[2]! + off, r[3]! + off, n ?? r[4]!, r[5]!, r[6]!];
}

/**
 * A garment round the trunk: a lathe with the torso's slices laid on the form through `rows` (top
 * down), `face` by ring and by the face's angle from the front (-pi to pi), `more` a sculpt by place
 * (the folds of a skirt).
 */
function garment(
  b: RigBuilder,
  rows: FormRow[],
  face: (i: number, front: number) => Channel | null,
  more?: (p: V3, a: number) => V3,
  /** More slices round (an apron's front, cut finer for its folds); the far figure keeps six. */
  slices = TORSO_SEG,
): void {
  // The far figure's torso has six slices, a vertex at the front (asked for as twelve: it halves them).
  const far = b.segScale < 1;
  const seg = far ? 6 : slices;
  const f = form(rows);
  b.lathe({
    rows: formRows(f),
    seg: far ? 12 : slices,
    ...(far ? {} : { phase: -Math.PI / slices }),
    warp: sculpt(f, more),
    face: (i, j) => {
      const a = ((j + (far ? 0.5 : 0)) / seg) * Math.PI * 2;
      return face(i, a > Math.PI ? a - Math.PI * 2 : a);
    },
  });
}

/**
 * Broad folds in hanging cloth, `n` round, as geometry at the near level: the cloth swells and
 * draws in by `amp` of its reach at a height (0 where it is gathered). The full level shades them
 * instead (`foldShade`); far folk go without.
 */
const folds =
  (b: RigBuilder, n: number, amp: (y: number) => number) =>
  (p: V3, a: number): V3 => {
    if (b.fine < 2) return p;
    const k = 1 + amp(p[1]) * Math.cos(n * a);
    return [p[0] * k, p[1], p[2] * k];
  };
/** The full level's folds: every other slice a shade darker, below the gathers. */
const foldShade = (b: RigBuilder, ch: Channel, front: number): Channel =>
  b.fine === 1 && b.segScale >= 1 && Math.round((front * TORSO_SEG) / (Math.PI * 2)) % 2 !== 0
    ? shaded(ch, 0.92)
    : ch;

/** Below this a hem hangs free of the hips: the tail group sways it (rig.ts, the shader's line). */
const hemRig = (p: V3, rig: Rig): Rig => (rig === RIG.none && p[1] < RIG_HEM_Y ? RIG.tail : rig);

/**
 * A skirt's form: a waistband on the waist, close over the hips (the hands hang just outside them),
 * then full from the thigh to the ankle and turned in at the hem. `SKIRT_BAND` is the band's rings.
 */
const SKIRT_ROWS: FormRow[] = [
  [0.168, 0.0271, 0.0168, 0.0134, 2.2, 0, 0],
  [0.1625, 0.0279, 0.0174, 0.0144, 2.2, 0, 0],
  [0.159, 0.0278, 0.0172, 0.0148, 2.2, 0, 0],
  [0.148, 0.03, 0.0184, 0.019, 2.2, 0, 0],
  [0.138, 0.0312, 0.0198, 0.0214, 2.1, 0, 0],
  [0.122, 0.0318, 0.0224, 0.0238, 2.05, 0, 0],
  [0.104, 0.033, 0.025, 0.0262, 2, 0, 0],
  [0.08, 0.035, 0.0278, 0.0286, 2, 0, 0],
  [0.037, 0.0378, 0.0314, 0.0316, 2, 0, 0],
  [0.0362, 0.0354, 0.029, 0.0292, 2, 0, 0],
];
const SKIRT_FORM = form(SKIRT_ROWS);
/** Where a skirt's folds begin: they deepen from the hips to the knee. */
/**
 * A skirt's own folds, five round so each has four vertices at the near level (seven aliased
 * into ripples too fine to read): broad and deep from the hip down.
 */
const SKIRT_FOLDS = 5;
const skirtFoldDepth = (y: number): number => 0.12 * (1 - ease(0.06, 0.15, y));
/**
 * The skirt's folds in shade too: its ten slices fall alternately on a fold's crest and in its
 * hollow (five folds), so every other slice is a shade darker from the band down; at the near
 * level that lays the shadow in the hollows the geometry makes, at the full level it is the folds.
 */
function skirtFoldShade(b: RigBuilder, a: number): Channel {
  if (b.segScale < 1 || Math.round((a * TORSO_SEG) / (Math.PI * 2)) % 2 === 0) return cloth;
  return shaded(cloth, 0.89);
}
/**
 * A ring `off` outside the skirt at a height. What hangs over a skirt (an apron, a coat's skirts) is
 * made of these at the skirt's own heights, so it is a shell on the skirt and nothing comes through.
 */
function overSkirt(y: number, off: number): FormRow {
  const r = formAt(SKIRT_FORM, y);
  return [y, r[1]! + off, r[2]! + off, r[3]! + off, r[4]!, 0, 0];
}

/** A point on the chest (or the back) at x and a height, `lift` outside the trunk. */
function onChest(x: number, y: number, lift: number, back = false): V3 {
  const r = formAt(TORSO, y);
  const rx = r[1]! + lift;
  const rz = (back ? r[3]! : r[2]!) + lift;
  const u = Math.min(0.98, Math.abs(x - r[5]!) / rx);
  return [x, y, r[6]! + (back ? -1 : 1) * rz * (1 - u ** r[4]!) ** (1 / r[4]!)];
}

/**
 * A point on the shoulder's slope over x and z, `lift` outside the trunk: the height at which the
 * trunk's ring (grown by `lift`) passes through there, so it meets `onChest` at a strap's ends.
 */
function onShoulder(x: number, z: number, lift: number): V3 {
  let lo: number = FIGURE.chest;
  let hi = TORSO.rows[2]![0];
  for (let i = 0; i < 24; i++) {
    const y = (lo + hi) / 2;
    const r = formAt(TORSO, y);
    const n = r[4]!;
    const v = Math.abs(x / (r[1]! + lift)) ** n + Math.abs(z / ((z >= 0 ? r[2]! : r[3]!) + lift)) ** n;
    if (v < 1) lo = y;
    else hi = y;
  }
  return [x, (lo + hi) / 2, z];
}

/** Points along a band lying on the chest or the back from (x0, y0) to (x1, y1): a strap's run. */
function sash(x0: number, y0: number, x1: number, y1: number, lift: number, back = false, n = 6): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return onChest(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, lift, back);
  });
}

/** A panel laid on the chest, `half` radians either side of the front, between two heights: a bib. */
function panel(
  b: RigBuilder,
  y0: number,
  y1: number,
  half: number,
  lift: number,
  ch: Channel,
  rows = 3,
): void {
  b.shadeAs(bodyNormal);
  const cols = b.fine > 1 ? 3 : 1;
  for (let i = 0; i < rows; i++) {
    const ya = y0 + ((y1 - y0) * i) / rows;
    const yb = y0 + ((y1 - y0) * (i + 1)) / rows;
    for (const s of [1, -1])
      for (let c = 0; c < cols; c++) {
        const a0 = (s * half * c) / cols;
        const a1 = (s * half * (c + 1)) / cols;
        b.quad(onBody(a0, ya, lift), onBody(a1, ya, lift), onBody(a1, yb, lift), onBody(a0, yb, lift), ch, [
          s * 0.3,
          0,
          1,
        ]);
      }
  }
  b.shadeAs(null);
}

/** A ribbon lying on the chest or the back, down through `pts` (x, y), `w` wide: a scarf's end, a strap. */
function ribbon(
  b: RigBuilder,
  pts: [number, number][],
  w: number,
  lift: number,
  ch: (i: number) => Channel,
  back = false,
): void {
  const at = (k: number, s: number): V3 => onChest(pts[k]![0] + (s * w) / 2, pts[k]![1], lift, back);
  for (let i = 0; i < pts.length - 1; i++)
    b.quad(at(i, -1), at(i, 1), at(i + 1, 1), at(i + 1, -1), ch(i), [0, 0.1, back ? -1 : 1]);
}

/** The neck's foot, where a collar, a kerchief and a scarf's roll lie (`TORSO`'s third ring). */
const NECK_FOOT = TORSO.rows[2]![0];

/**
 * An apron: a bib on the chest, a skirt that hangs from the waist over the thighs or the skirt in a
 * few soft folds, ties round the waist in a bow behind, and a loop round the neck.
 */
function apron(b: RigBuilder): void {
  const edge = shaded(cloth, 0.88);
  const top = 0.2045;
  // The bib lies over a coat's waist (0.0026 off the body) when a baker wraps up for winter.
  panel(b, top, 0.1735, 0.52, 0.0029, cloth, 4);
  b.rigAt = hemRig;
  const ys = [0.174, 0.166, 0.159, 0.148, 0.138, 0.122, 0.104, 0.086, 0.076];
  // Cut finer round than the trunk (twenty slices) so its front carries three soft folds at the
  // near level (and their shade at the full), and its lower corners round up off the hem.
  // Its folds only stand out from where it hangs (never in toward a coat under it).
  const depth = (y: number): number => 0.09 * (1 - ease(0.08, 0.15, y));
  const rounded = (p: V3, a: number): V3 => {
    const k = b.fine > 1 ? 1 + depth(p[1]) * 0.5 * (1 + Math.cos(9 * a)) : 1;
    const q: V3 = [p[0] * k, p[1], p[2] * k];
    const t = Math.max(0, Math.min(1, (Math.abs(a) - 0.5) / 0.6));
    return [q[0], q[1] + 0.013 * t * t * (1 - ease(0.076, 0.1, q[1])), q[2]];
  };
  garment(
    b,
    // Outside a coat's skirts by a fold's depth, so a baker in a winter coat keeps it under: the coat
    // stands forward toward its hem (`coat`), so the apron does too, a little more.
    ys.map((y, i) => {
      const r = overSkirt(y, 0.0038);
      r[2] = r[2]! + [0, 0, 0, 0.0002, 0.001, 0.003, 0.0044, 0.004, 0.0034][i]!;
      return r;
    }),
    (i, a) => (Math.abs(a) < 1.1 ? (i === ys.length - 2 ? edge : foldShade(b, cloth, a)) : null),
    rounded,
    20,
  );
  b.rigAt = null;
  // The ties round the waist, with their bow at the back and its two ends hanging.
  garment(b, [trunkRow(0.1676, 0.0022), trunkRow(0.1638, 0.0022)], (_i, a) =>
    Math.abs(a) < 1.05 ? null : edge,
  );
  const back = formAt(TORSO, 0.1655)[3]! + 0.0042;
  for (const s of [1, -1]) b.nub([s * 0.0042, 0.1662, -back], [0.0042, 0.0024, 0.0017], edge);
  b.nub([0, 0.1658, -back - 0.0004], [0.0018, 0.0021, 0.0016], shaded(cloth, 0.8));
  if (b.segScale >= 1)
    for (const s of [1, -1])
      ribbon(
        b,
        [
          [s * 0.0012, 0.1645],
          [s * 0.0036, 0.156],
          [s * 0.0052, 0.1505],
        ],
        0.0026,
        0.0024,
        () => edge,
        true,
      );
  // The loop round the neck: a strap lying up the chest from each corner of the bib, to where it
  // goes under the neckerchief or the scarf (everyone wears one; nothing pokes through it). Far folk
  // go without: the bib and the skirt are the apron from there.
  if (b.segScale < 1) return;
  const corner = onBody(0.52, top, 0.0029)[0];
  for (const s of [1, -1])
    ribbon(
      b,
      [
        [s * 0.0118, 0.2192],
        [s * 0.0128, 0.2165],
        [s * 0.0146, 0.2115],
        [s * 0.0168, 0.2075],
        [s * (corner - 0.0018), top],
      ],
      0.0032,
      0.0017,
      () => edge,
    );
}

/**
 * The folk's neckerchief: a rolled band low on the neck, lying on the collarbones, its point down the
 * chest under a knot at the throat (the folk's color reads there from afar), its back on the upper back.
 */
function kerchief(b: RigBuilder): void {
  garment(
    b,
    [trunkRow(0.2234, 0.0013), trunkRow(0.2216, 0.0021), trunkRow(NECK_FOOT - 0.0004, 0.0016)],
    (i) => (i === 1 ? shaded(cloth, 0.93) : cloth),
  );
  // Its point down the back, and the one in front over the collar's leaves, each laid on the body in strips
  // (one flat triangle over a round back came through it in teeth).
  b.shadeAs(bodyNormal);
  const n = b.fine > 1 ? 5 : 1;
  const point = (back: boolean, half: number, top: number, tip: V3, lift: number): void => {
    const out: V3 = [0, 0.2, back ? -1 : 1];
    const at = (t: number, k: number): V3 => {
      const x = tip[0] * t + k * half * (1 - t);
      const y = top - 0.0006 * k * k + (tip[1] - top) * t;
      return onChest(x, y, lift, back);
    };
    for (let i = 0; i < n; i++)
      for (const s of [1, -1]) {
        const [t0, t1] = [i / n, (i + 1) / n];
        const ch = shaded(cloth, back ? 0.9 : s > 0 ? 1 : 0.94);
        b.quad(at(t0, 0), at(t0, s * 0.5), at(t1, s * 0.5), at(t1, 0), ch, out);
        b.quad(at(t0, s * 0.5), at(t0, s), at(t1, s), at(t1, s * 0.5), ch, out);
      }
  };
  point(true, 0.0128, NECK_FOOT - 0.0009, [0, 0.2085, 0], 0.0022);
  point(false, 0.0118, NECK_FOOT - 0.0009, [0.0006, 0.2062, 0], 0.0028);
  b.shadeAs(null);
  b.nub(onChest(0.0012, NECK_FOOT - 0.0019, 0.0036), [0.0026, 0.0022, 0.0018], shaded(cloth, 0.86));
}

/** The roll of a scarf wound round the neck, low on it and down onto the collarbones. */
function scarfRoll(b: RigBuilder): void {
  garment(
    b,
    [
      trunkRow(0.2244, 0.0016),
      trunkRow(0.2232, 0.0036),
      trunkRow(0.2214, 0.0044),
      trunkRow(NECK_FOOT - 0.0002, 0.0034),
      trunkRow(NECK_FOOT - 0.0014, 0.0013),
    ],
    (i) => (i === 2 ? shaded(cloth, 0.9) : i === 0 ? shaded(cloth, 0.95) : cloth),
  );
}

/** A scarf: wound round the neck, one end down the chest (on the tail group, so it stirs). */
function scarf(b: RigBuilder): void {
  scarfRoll(b);
  const end = onRig(cloth, RIG.tail);
  ribbon(
    b,
    [
      [0.0072, NECK_FOOT - 0.0016],
      [0.0082, 0.212],
      [0.0086, 0.2015],
      [0.0086, 0.1965],
      [0.0086, 0.1935],
    ],
    0.0078,
    0.0036,
    (i) => (i === 3 ? shaded(end, 0.82) : end),
  );
}

/** A long knitted scarf: wound at the neck, one long end in front and one thrown over the shoulder, striped at the ends. */
function longScarf(b: RigBuilder): void {
  scarfRoll(b);
  const end = onRig(cloth, RIG.tail);
  const stripe: Channel = { ...fixed(0xf1ead8, RIG.tail), surface: SURFACE.cloth };
  ribbon(
    b,
    [
      [0.0072, NECK_FOOT - 0.0016],
      [0.0082, 0.212],
      [0.009, 0.195],
      [0.0094, 0.178],
      [0.0094, 0.1725],
      [0.0094, 0.167],
      [0.0094, 0.1615],
    ],
    0.0084,
    0.0036,
    (i) => (i === 3 || i === 5 ? stripe : end),
  );
  ribbon(
    b,
    [
      [-0.0085, NECK_FOOT - 0.0012],
      [-0.0094, 0.2125],
      [-0.0102, 0.195],
      [-0.0106, 0.177],
      [-0.0106, 0.1715],
      [-0.0106, 0.166],
      [-0.0106, 0.1605],
    ],
    0.0084,
    0.0034,
    (i) => (i === 3 || i === 5 ? stripe : end),
    true,
  );
}

/**
 * The shoulders' allowance: a mantle's rings from the neck's foot over the slope and the arms' caps
 * (the caps stand out to 0.039 from the middle), so a shawl or a cloak falls from them.
 */
const MANTLE: FormRow[] = [
  [NECK_FOOT - 0.0004, 0.0162, 0.011, 0.0136, 2.1, 0, 0],
  [0.2184, 0.0252, 0.0142, 0.0156, 2.2, 0, 0],
  [0.2166, 0.0334, 0.017, 0.0168, 2.3, 0, 0],
  [0.2136, 0.0393, 0.0196, 0.0182, 2.3, 0, 0],
  [0.2078, 0.0412, 0.0218, 0.019, 2.2, 0, 0],
];

/** A knitted shawl over the shoulders, pinned at the chest, its point down the back. */
function shawl(b: RigBuilder): void {
  const low: FormRow = [0.1885, 0.0416, 0.0236, 0.0202, 2.1, 0, 0];
  garment(b, [...MANTLE, [0.197, 0.0416, 0.023, 0.0198, 2.15, 0, 0], low], (i) =>
    i === 5 ? shaded(cloth, 0.84) : i === 2 ? shaded(cloth, 0.93) : cloth,
  );
  // The point down the back and the crossed ends in front, from the lowest ring.
  const edge = shaded(cloth, 0.84);
  const ring = (a: number): V3 => {
    const p = ringPoint(low, a);
    p[1] = low[0];
    return p;
  };
  const backTip = onChest(0, 0.168, 0.0024, true);
  const frontTip = onChest(0, 0.1795, 0.0034);
  for (const s of [1, -1]) {
    b.tri(ring(Math.PI), ring(Math.PI - s * 0.63), backTip, edge, [s * 0.2, 0, -1]);
    b.tri(ring(0), ring(s * 0.34), frontTip, edge, [s * 0.2, 0, 1]);
  }
  b.nub(onChest(0, 0.1845, 0.0042), [0.0026, 0.0026, 0.0015], fixed(palette.mustard));
}

/**
 * The raiders' storybook cloak: a mantle over the shoulders and a cape behind them to the knee,
 * clear of the arms and open in front. Its hem is on the tail group.
 */
function cloak(b: RigBuilder): void {
  const rows: FormRow[] = [
    ...MANTLE,
    [0.19, 0.0418, 0.0232, 0.0202, 2.15, 0, -0.0008],
    [0.15, 0.0428, 0.0262, 0.0272, 2.1, 0, -0.0015],
    [0.11, 0.0434, 0.0288, 0.0336, 2, 0, -0.0015],
    [0.074, 0.0436, 0.03, 0.0366, 2, 0, -0.0015],
  ];
  const behind = (a: number): boolean => Math.abs(a) > 1.5;
  b.rigAt = hemRig;
  garment(b, rows, (i, a) => (i < 4 || behind(a) ? (i === 6 ? shaded(cloth, 0.86) : cloth) : null));
  // Its lining, seen from the front past the arms.
  if (b.segScale >= 1) {
    const lining = shaded(cloth, 0.55);
    const at = (i: number, j: number): V3 => {
      const p = ringPoint(rows[i]!, (j / TORSO_SEG) * Math.PI * 2 + FRONTED);
      p[1] = rows[i]![0];
      return p;
    };
    for (let i = 4; i < rows.length - 1; i++)
      for (let j = 0; j < TORSO_SEG; j++) {
        const a = (j / TORSO_SEG) * Math.PI * 2;
        if (!behind(a > Math.PI ? a - Math.PI * 2 : a)) continue;
        const mid = at(i, j);
        b.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), lining, [-mid[0], 0, -mid[2]]);
      }
  }
  b.rigAt = null;
  b.nub(onChest(0, 0.2165, 0.004), [0.0026, 0.0026, 0.0016], fixed(BRASS));
}

/**
 * A deep hood (it rides the head): over the hair and down to the shoulders, open at the face
 * under a brow that overhangs it, a soft point at the back.
 */
function hood(b: RigBuilder): void {
  // Deep enough behind for a knot of hair.
  const c: V3 = [0, 0.2488, -0.0016];
  const r: V3 = [0.0198, 0.0236, 0.0236];
  // Its slices as they are made (far folk get half), a face square to the front.
  const n = b.segScale < 1 ? 6 : 12;
  b.ellipsoid(
    c,
    r,
    12,
    4,
    (_x, ny, nz) => (ny < 0.45 && nz > 0.5 ? null : ny < 0.8 && nz > 0.5 ? shaded(cloth, 0.86) : cloth),
    Math.PI / n,
    0,
    2.1,
  );
  // The cowl, from the cheeks down onto the shoulders.
  const y = c[1] + r[1] * Math.cos(2.1);
  const k = Math.sin(2.1);
  b.lathe({
    rows: [
      { y, rx: r[0] * k, rz: r[2] * k },
      { y: 0.2205, rx: 0.0208, rz: 0.0196 },
      { y: 0.2168, rx: 0.0306, rz: 0.0198 },
    ],
    seg: 12,
    cz: c[2],
    phase: -Math.PI / n,
    face: (i, j) => {
      const a = (j / n) * Math.PI * 2;
      return i === 0 && Math.abs(a > Math.PI ? a - Math.PI * 2 : a) < 0.8 ? null : cloth;
    },
  });
  b.tube(
    [
      [0, 0.2675, -0.0145],
      [0, 0.2625, -0.0262],
      [0, 0.2535, -0.0305],
    ],
    [0.0056, 0.0036, 0],
    4,
    cloth,
  );
}

/** A lumpy burlap sack of loot on the back, its neck tied, a rope over the shoulder. */
function sack(b: RigBuilder): void {
  const burlap: Channel = { ...fixed(0xb89c6c), surface: SURFACE.cloth };
  const rope = fixed(0x8a7048);
  const back = (y: number): number => formAt(TORSO, y)[3]!;
  b.ellipsoid([0.006, 0.188, -back(0.188) - 0.0175], [0.02, 0.024, 0.0165], 8, 3, () => burlap);
  b.ellipsoid([0.014, 0.17, -back(0.17) - 0.0152], [0.014, 0.014, 0.013], 6, 2, () => burlap);
  const neck: V3 = [0.007, 0.2125, -back(0.2125) - 0.0102];
  b.nub(neck, [0.0045, 0.004, 0.004], rope);
  const over = onShoulder(0.02, 0, 0.0022);
  b.tube(
    [
      neck,
      onChest(0.0175, 0.211, 0.0024, true),
      [over[0], over[1] + 0.0002, 0],
      onShoulder(0.0196, 0.0075, 0.0026),
      onChest(0.019, 0.207, 0.0022),
    ],
    [0.0016, 0.0016, 0.0016, 0.0016, 0.0016],
    3,
    rope,
  );
}

/** The Watch's lantern, hanging from the right hand (bound to that forearm), its glass warm. */
function lantern(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const iron: Channel = { ...fixed(0x3b3229, arm), surface: SURFACE.wroughtIron };
  const x = HAND_R[0] - 0.003;
  const y = HAND_R[1];
  const z = HAND_R[2] + 0.001;
  b.tube(
    [
      [x, y - 0.006, z],
      [x, y - 0.021, z],
    ],
    [0.0016, 0.0016],
    3,
    iron,
  );
  b.box(x - 0.0092, y - 0.0245, z - 0.0092, x + 0.0092, y - 0.0205, z + 0.0092, iron);
  b.ellipsoid([x, y - 0.0365, z], [0.0078, 0.0125, 0.0078], 6, 2, () => fixed(0xffe08a, arm));
  b.box(x - 0.0092, y - 0.0525, z - 0.0092, x + 0.0092, y - 0.0485, z + 0.0092, iron);
}

/** A walking staff in the left hand (bound to that forearm), a head taller than its bearer. */
function staff(b: RigBuilder): void {
  const x = -HAND_R[0] + 0.001;
  const z = HAND_R[2] + 0.002;
  b.tube(
    [
      [x, 0.004, z],
      [x, 0.15, z],
      [x, 0.305, z],
    ],
    [0.004, 0.0042, 0.005],
    5,
    { ...fixed(0x8a5a3a, RIG.forearmL), surface: SURFACE.woodGrain },
  );
}

/**
 * The lamplighter's pole (docs/spec/17-presentation.md, Residents on screen), in a frame of its
 * own: the grip (his left hand) at the origin, the pole along +y. The agents layer places it from
 * the hand (`POLE_GRIP`) and tips it forward (`POLE_CARRY`) or up to the lamp (`POLE_REACH`), and
 * draws the small light at `POLE_TIP` itself, so lighting a lamp is a matrix, not a pose of the rig.
 * A long ash pole with a brass hook and a little wick cup at the top.
 */
function pole(b: RigBuilder): void {
  const wood: Channel = { ...fixed(0x9a7448), surface: SURFACE.woodGrain };
  const brass: Channel = { ...fixed(0xc9a24a), surface: SURFACE.wroughtIron };
  b.tube(
    [
      [0, -0.095, 0],
      [0, 0.12, 0],
      [0, POLE_TIP[1] - 0.03, 0],
    ],
    [0.0052, 0.0048, 0.0042],
    4,
    wood,
  );
  // The brass ferrule and cup that holds the wick, and the hook beside it for the lamp's door.
  b.tube(
    [
      [0, POLE_TIP[1] - 0.035, 0],
      [0, POLE_TIP[1] - 0.01, 0],
    ],
    [0.005, 0.0064],
    5,
    brass,
  );
  b.tube(
    [
      [0, POLE_TIP[1] - 0.02, 0],
      [0, POLE_TIP[1] + 0.02, 0.01],
      [0, POLE_TIP[1] + 0.025, 0.024],
      [0, POLE_TIP[1] + 0.013, 0.028],
    ],
    [0.0024, 0.0024, 0.0024, 0.002],
    3,
    brass,
  );
}

/**
 * Where the lamplighter's hand holds the pole, in the figure's frame. His left hand, where
 * it hangs while he walks with it (the motion keeps that arm still). The rig's own answer for
 * that arm (`ARM_FULL` in walk.ts), so it follows the arm.
 */
export const POLE_GRIP: V3 = armPoint(1, ARM_FULL, PALM_L);
/** The pole's light, in the pole's frame (above the grip along +y). */
export const POLE_TIP: V3 = [0, 0.41, 0];
/** How far the pole tips forward (radians about x) as he walks his round, and as he lights a lamp. */
export const POLE_CARRY = 0.62;
export const POLE_REACH = 0.22;
/** How far his hand rises (figure units) as he reaches the pole up to a lamp. */
export const POLE_LIFT = 0.07;

/** The carry pose's left arm (the rig shader's `carry`), to find where its hands are. */
const CARRY_POSE: ArmPose = { ax: -0.6, ay: -0.72, az: 0, elbow: 0.68 };
const CARRY_HAND = armPoint(1, CARRY_POSE, PALM_L);
/**
 * Where a carried bundle rides in the figure's frame, and its scale against the kit's: its
 * foot on the two hands of the carry pose, its back against the chest. From where the rig puts
 * the hands (about 0.167 up and 0.057 forward on this figure), a hair above and before them as it
 * was. An armful drawn smaller again (from 0.85) for the slimmer figure, so a bundle is as
 * wide as the shoulders and not wider.
 */
export const CARRY_AT: V3 = [0, CARRY_HAND[1] + 0.001, CARRY_HAND[2] + 0.006];
export const CARRY_SCALE = 0.74;

/**
 * Where a hat sits: the middle of its band, at the top of the brow. What is worn on the head is
 * drawn with the head's matrix and scaled about this point by `ResidentLook.hatScale`, so a hat is
 * roomier over a thick head of hair.
 */
export const HAT_SEAT: V3 = HAT_SEAT_AT;
/**
 * Where a hat's band lies on this head: a little under the seat, over the forehead and the
 * tops of the ears, as a hat is worn (a band at the seat sat a hat high), and its radii there: the
 * skull with a short crop of hair on it (0.031 across and 0.036 deep; thicker hair is the look's
 * `hatScale`), the band's middle a hair behind the head's.
 */
const HAT_Y = 0.2565;
const HAT_CZ = HEAD_CZ - 0.001;
const HAT_RX = 0.0162;
const HAT_RZ = 0.0192;

function hat(b: RigBuilder, kind: HatKind): void {
  const y = HAT_Y;
  const cz = HAT_CZ;
  const far = b.segScale < 1;
  /** A crown that is the top half of a ball on the band, `ry` high. */
  const dome = (ry: number, ch: Channel, grow = 0, at = y, dz = 0): void => {
    b.ellipsoid(
      [0, at, cz + dz],
      [HAT_RX + grow, ry, HAT_RZ + grow],
      12,
      3,
      () => ch,
      Math.PI / 12,
      0,
      Math.PI / 2,
    );
  };
  /**
   * A brim out to (rx, rz), its edge `droop` below the band (a negative droop turns it up), with a
   * thickness at the edge (`edge`) and an underside, for a look up from the street (far folk are
   * only seen from above, and their brim is a single sheet).
   */
  const brim = (rx: number, rz: number, ch: Channel, droop = 0, dz = 0, edge = 0.0011): void => {
    const inner = { rx: HAT_RX - 0.0004, rz: HAT_RZ - 0.0004 };
    const rows: LatheRow[] = [
      { y: y + 0.0012, ...inner },
      { y: y - droop + edge * 0.5, rx, rz },
    ];
    if (!far) rows.push({ y: y - droop - edge * 0.5, rx, rz }, { y: y - 0.0006 - droop * 0.35, ...inner });
    b.lathe({ rows, seg: 12, cz: cz + dz, face: (i) => (i === 0 ? ch : shaded(ch, i === 1 ? 0.82 : 0.66)) });
  };
  /** A ribbon round a dome crown `ry` high, just above the brim. */
  const band = (ry: number, ch: Channel): void => {
    b.ellipsoid(
      [0, y, cz],
      [HAT_RX + 0.0005, ry + 0.0004, HAT_RZ + 0.0005],
      12,
      1,
      () => ch,
      Math.PI / 12,
      1.2,
      1.5,
    );
  };
  /** Straight sides from the band up to `top`, the rings a little wider by `flare`, closed flat. */
  const drum = (top: number, flare: number, ch: Channel, lid: Channel = ch, from = y): void => {
    b.lathe({
      rows: [
        { y: top, rx: 0, rz: 0 },
        { y: top, rx: HAT_RX + flare, rz: HAT_RZ + flare },
        { y: from, rx: HAT_RX, rz: HAT_RZ },
      ],
      seg: 12,
      cz,
      plainCaps: true,
      face: (i) => (i === 0 ? lid : ch),
    });
  };
  /** A feather in the band at the side, up and back. */
  const feather = (len: number, ch: Channel): void => {
    b.tube(
      [
        [HAT_RX * 0.94, y + 0.0032, cz - 0.0052],
        [HAT_RX + 0.0042 * len, y + 0.0125 * len, cz - 0.0105 * len],
        [HAT_RX + 0.0062 * len, y + 0.0205 * len, cz - 0.0165 * len],
      ],
      [0.0017, 0.0022, 0],
      4,
      ch,
    );
  };
  const red = fixed(palette.accentRed);
  switch (kind) {
    case 'knit': {
      // A knitted winter hat pulled down over the ears' tops, a turned-up band and a bobble.
      dome(0.0176, cloth, 0.0005, y - 0.002);
      b.lathe({
        rows: [
          { y: y + 0.0024, rx: HAT_RX + 0.0013, rz: HAT_RZ + 0.0013 },
          { y: y - 0.0036, rx: HAT_RX + 0.0016, rz: HAT_RZ + 0.0016 },
          { y: y - 0.0043, rx: HAT_RX + 0.0003, rz: HAT_RZ + 0.0003 },
        ],
        seg: 12,
        cz,
        face: () => shaded(cloth, 0.86),
      });
      b.nub([0, y + 0.0172, cz - 0.0008], [0.0041, 0.0041, 0.0041], fixed(0xf7f4ec));
      break;
    }
    case 'cap':
      // A flat cap: a low soft crown that falls forward over the peak, and a short stiff peak.
      dome(0.0148, cloth, 0.0007, y, 0.0012);
      b.ellipsoid([0, y + 0.0006, cz + 0.0204], [0.0128, 0.0017, 0.0096], 8, 2, () => shaded(cloth, 0.8));
      b.nub([0, y + 0.0148, cz + 0.0012], [0.0015, 0.0009, 0.0015], shaded(cloth, 0.9));
      break;
    case 'straw':
      brim(0.0355, 0.0365, cloth, 0.0011);
      dome(0.0158, cloth);
      band(0.0158, red);
      break;
    case 'souwester':
      // A fisher's oilskin hat: the brim slopes, short over the brow and long over the nape.
      brim(0.0252, 0.0296, cloth, 0.0042, -0.0048);
      dome(0.0164, cloth);
      break;
    case 'felt':
      // A forester's felt hat: a soft crown drawn up to a blunt top with a dent down the middle of
      // it, a feather at the side.
      brim(0.0262, 0.0278, cloth, 0.0005);
      b.lathe({
        rows: [
          { y: y + 0.0168, rx: 0, rz: 0 },
          { y: y + 0.0184, rx: 0.0046, rz: 0.0074 },
          { y: y + 0.0166, rx: 0.0098, rz: 0.0118 },
          { y: y + 0.009, rx: 0.0148, rz: 0.0172 },
          { y, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        face: (i) => (i === 0 ? shaded(cloth, 0.8) : cloth),
      });
      band(0.0062, shaded(cloth, 0.7));
      feather(1, red);
      break;
    case 'boater': {
      // A stiff straw hat of the Age of Steam: a flat brim, a low flat crown, a dark ribbon round it.
      brim(0.0282, 0.0298, cloth, 0, 0, 0.0015);
      drum(y + 0.0142, 0.0003, cloth);
      b.lathe({
        rows: [
          { y: y + 0.0062, rx: HAT_RX + 0.0008, rz: HAT_RZ + 0.0008 },
          { y: y + 0.0014, rx: HAT_RX + 0.0006, rz: HAT_RZ + 0.0006 },
        ],
        seg: 12,
        cz,
        face: () => fixed(BOATER_RIBBON),
      });
      break;
    }
    case 'bonnet': {
      // A cloth bonnet: a soft crown over the back of the head, a brim turned up round the face,
      // a ribbon over the crown and its bow at the nape.
      const ribbon = shaded(cloth, 0.7);
      brim(0.0214, 0.0258, cloth, -0.0024, 0.0056, 0.0012);
      dome(0.0172, cloth, 0.0009, y - 0.0018, -0.0018);
      band(0.0172, ribbon);
      if (!far) {
        for (const sx of [-1, 1])
          b.nub([sx * 0.0034, y - 0.0012, cz - HAT_RZ - 0.0022], [0.0034, 0.0022, 0.0014], ribbon);
      }
      break;
    }
    case 'bowler':
      // A round hard crown down to the brows, the brim curled up at the sides.
      brim(0.0228, 0.0252, cloth, -0.0012, 0, 0.0014);
      dome(0.0168, cloth);
      band(0.0168, fixed(INK));
      break;
    case 'top':
      brim(0.0232, 0.0256, cloth, -0.0008, 0, 0.0013);
      drum(y + 0.0275, 0.0012, cloth);
      b.lathe({
        rows: [
          { y: y + 0.0066, rx: HAT_RX + 0.0009, rz: HAT_RZ + 0.0009 },
          { y: y + 0.0014, rx: HAT_RX + 0.0006, rz: HAT_RZ + 0.0006 },
        ],
        seg: 12,
        cz,
        face: () => fixed(INK),
      });
      break;
    case 'wide':
      // A wide-brimmed traveling hat with a pheasant feather in the band.
      brim(0.0385, 0.0385, cloth, 0.0013);
      dome(0.0158, cloth);
      band(0.0158, fixed(INK));
      feather(1.5, fixed(0xb8693a));
      break;
    case 'beret':
      // A band at the brow and a soft crown gathered into it, slouched to one side, a stalk on top.
      b.lathe({
        rows: [
          { y: y + 0.0036, rx: HAT_RX + 0.0005, rz: HAT_RZ + 0.0005 },
          { y: y - 0.0004, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        face: () => shaded(cloth, 0.9),
      });
      b.lathe({
        rows: [
          { y: y + 0.0162, rx: 0, rz: 0 },
          { y: y + 0.0154, rx: 0.0118, rz: 0.0124 },
          { y: y + 0.0122, rx: 0.0218, rz: 0.0228 },
          { y: y + 0.0086, rx: 0.0208, rz: 0.0218 },
          { y: y + 0.0032, rx: HAT_RX - 0.0006, rz: HAT_RZ - 0.0006 },
        ],
        seg: 12,
        cx: 0.0032,
        cz: cz - 0.0006,
        face: (i) => (i === 3 ? shaded(cloth, 0.84) : cloth),
      });
      b.nub([0.0032, y + 0.0168, cz - 0.0006], [0.0014, 0.0018, 0.0014], cloth);
      break;
    case 'captain': {
      // A peaked cap: a dark band, a white top wider than the band, a black peak and a badge.
      const white = fixed(0xf7f4ec);
      b.lathe({
        rows: [
          { y: y + 0.0162, rx: 0, rz: 0 },
          { y: y + 0.0152, rx: 0.0194, rz: 0.0214 },
          { y: y + 0.0128, rx: 0.0204, rz: 0.0226 },
          { y: y + 0.0078, rx: HAT_RX + 0.0003, rz: HAT_RZ + 0.0003 },
          { y: y - 0.0004, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        plainCaps: true,
        face: (i) => (i === 3 ? cloth : white),
      });
      b.ellipsoid([0, y + 0.0003, cz + 0.0198], [0.0126, 0.0014, 0.0079], 8, 2, () => fixed(INK));
      b.nub([0, y + 0.0042, cz + HAT_RZ + 0.0006], [0.0027, 0.0024, 0.001], fixed(palette.mustard));
      break;
    }
    case 'baker':
      // A toque: a band, and a soft puff gathered into the top of it, a head's height and no more.
      b.lathe({
        rows: [
          { y: y + 0.0228, rx: 0, rz: 0 },
          { y: y + 0.0214, rx: 0.0118, rz: 0.0128 },
          { y: y + 0.0172, rx: 0.0192, rz: 0.021 },
          { y: y + 0.0122, rx: 0.0196, rz: 0.0216 },
          { y: y + 0.0084, rx: HAT_RX + 0.0008, rz: HAT_RZ + 0.0008 },
          { y: y - 0.0004, rx: HAT_RX, rz: HAT_RZ },
        ],
        seg: 12,
        cz,
        face: (i) => (i === 4 ? shaded(cloth, 0.94) : cloth),
      });
      break;
  }
}

const LEATHER_DARK = 0x6b4a30;
/** The ribbon round a boater's crown: navy. */
const BOATER_RIBBON = 0x34435a;

/**
 * A band across the body from the left shoulder: up the chest from (x, y) and down the back to
 * (bx, by), over the shoulder's slope, as points `lift` off the body (a strap's or a sling's line).
 */
function overLeftShoulder(x: number, y: number, bx: number, by: number, lift: number, n = 4): [V3[], V3[]] {
  const top = onShoulder(0.0215, 0, lift);
  const front = sash(x, y, 0.02, top[1] - 0.0034, lift, false, n);
  const back = sash(0.02, top[1] - 0.0034, bx, by, lift, true, n);
  front.push(top);
  return [front, [top, ...back]];
}

/** A bag on a strap across the body: the strap from the left shoulder, the bag behind the right hip. */
function satchel(b: RigBuilder): void {
  const strap = fixed(LEATHER_DARK);
  const lift = 0.0021;
  const [front, back] = overLeftShoulder(-0.0262, 0.152, -0.017, 0.15, lift);
  const side = trunkRow(0.146, lift + 0.0026);
  front.unshift([-side[1], 0.146, 0.004], [-side[1] + 0.0004, 0.142, -0.008]);
  front.reverse();
  const r = (pts: V3[]): number[] => pts.map(() => 0.0016);
  b.tube(front, r(front), 4, strap);
  b.tube(back, r(back), 4, strap);
  const z = -formAt(TORSO, 0.13)[3]! - 0.0012;
  b.box(-0.031, 0.112, z - 0.0105, -0.0105, 0.14, z, cloth);
  b.box(-0.0318, 0.131, z - 0.0115, -0.0097, 0.1408, z + 0.0004, strap);
  b.nub([-0.0208, 0.1302, z - 0.0118], [0.0019, 0.0019, 0.0009], fixed(BRASS));
}

/** Brass goggles pushed up on a cap, an inventor's badge of office (they ride the head). */
function goggles(b: RigBuilder): void {
  const y = HAT_Y + 0.0058;
  const cz = HAT_CZ + 0.0012;
  // The strap round the cap's crown, and two brass cups with pale glass on its front.
  b.lathe({
    rows: [
      { y: y + 0.0018, rx: 0.0156, rz: 0.0184 },
      { y: y - 0.0018, rx: 0.0167, rz: 0.0196 },
    ],
    seg: 12,
    cz,
    face: () => fixed(LEATHER_DARK),
  });
  for (const s of [-1, 1]) {
    const x = s * 0.0061;
    const z = cz + 0.0182;
    b.tube(
      [
        [x, y, z],
        [x, y + 0.0008, z + 0.0038],
      ],
      [0.0045, 0.0042],
      8,
      fixed(BRASS),
    );
    b.ellipsoid([x, y + 0.0009, z + 0.004], [0.0034, 0.0034, 0.0008], 8, 1, () => fixed(0x9fd0d8));
  }
}

/** A lute slung on the back, its neck up past the left shoulder, on a strap across the chest. */
function lute(b: RigBuilder): void {
  const bz = -formAt(TORSO, 0.18)[3]! - 0.0094;
  b.ellipsoid([0.002, 0.18, bz], [0.0165, 0.0222, 0.0086], 8, 3, () => ({
    ...fixed(0xb98a5a),
    surface: SURFACE.woodGrain,
  }));
  b.ellipsoid([0.002, 0.18, bz - 0.0085], [0.0046, 0.0046, 0.0008], 6, 1, () => fixed(INK));
  b.tube(
    [
      [0.005, 0.2, bz + 0.0005],
      [0.0205, 0.2345, bz + 0.0012],
      [0.0245, 0.2445, bz - 0.0022],
    ],
    [0.003, 0.0026, 0.0034],
    4,
    { ...fixed(0x8a5a3a), surface: SURFACE.woodGrain },
  );
  const [front] = overLeftShoulder(-0.0262, 0.152, 0, 0, 0.0021);
  b.tube(
    front,
    front.map(() => 0.0015),
    3,
    cloth,
  );
}

/**
 * A sling across the chest with a baby snug in it: a band over the left shoulder and round under the
 * right arm, a pouch in front, and a small head in a bonnet (the carrier's own skin: it is theirs).
 */
function sling(b: RigBuilder): void {
  const lift = 0.0036;
  const [front, back] = overLeftShoulder(0.0105, 0.1905, -0.0215, 0.158, lift);
  const side = trunkRow(0.158, lift + 0.0012);
  const under: V3[] = [
    back[back.length - 1]!,
    [-side[1], 0.158, -0.003],
    ...sash(-0.0235, 0.1625, -0.0135, 0.1745, lift, false, 3),
  ];
  for (const pts of [front, back, under])
    b.tube(
      pts,
      pts.map(() => 0.0032),
      4,
      cloth,
    );
  const pz = formAt(TORSO, 0.181)[2]! + 0.0118;
  b.ellipsoid([-0.002, 0.181, pz], [0.0165, 0.0135, 0.0112], 8, 3, () => cloth);
  // The small head, out of the top of the pouch against the chest: a face under a cream bonnet.
  const hc: V3 = [0.0062, 0.1968, formAt(TORSO, 0.1968)[2]! + 0.0098];
  const hr = 0.0082;
  b.ellipsoid(hc, [hr, hr, hr], 8, 4, (_x, ny, nz) => (ny > 0.5 || nz < 0.2 ? fixed(0xf3ead8) : skin));
  // Two eyes shut in sleep: a line each (a little box this close, which grows out of the face).
  for (const s of [1, -1]) {
    const p: V3 = [hc[0] + s * 0.0029, hc[1] - 0.0006, hc[2] + hr * 0.93];
    if (nearMake) {
      b.grow(p);
      b.box(
        p[0] - 0.001,
        p[1] - 0.0003,
        p[2] - 0.0004,
        p[0] + 0.001,
        p[1] + 0.0003,
        p[2] + 0.0005,
        fixed(INK),
      );
      b.grow(null);
    } else if (b.segScale >= 1) {
      b.quad(
        [p[0] - 0.0011, p[1] + 0.0004, p[2]],
        [p[0] + 0.0011, p[1] + 0.0004, p[2]],
        [p[0] + 0.0011, p[1] - 0.0004, p[2]],
        [p[0] - 0.0011, p[1] - 0.0004, p[2]],
        fixed(INK),
        [0, 0, 1],
      );
    }
  }
}

/**
 * A skirt. It hangs from a waistband on the waist, lies close over the hips and flares
 * from the thigh to the ankle in a few broad folds (geometry at the near level, shade at the full),
 * turned in at the hem. Its wearer's legs take its color (`ResidentLook.legs`), so a knee that
 * comes through the hem on a stride reads as the cloth moving.
 */
function skirt(b: RigBuilder): void {
  b.rigAt = hemRig;
  garment(
    b,
    SKIRT_ROWS,
    (i, a) =>
      i <= 1
        ? shaded(cloth, i === 0 ? 0.9 : 0.84)
        : i >= SKIRT_ROWS.length - 2
          ? shaded(cloth, 0.6)
          : skirtFoldShade(b, a),
    folds(b, SKIRT_FOLDS, skirtFoldDepth),
  );
  b.rigAt = null;
}

/**
 * overalls. The body's own legs are the trousers (their cloth is the legs' tint), so this
 * is what goes over the shirt: a bib with a pocket, a band over the belt, straps that cross behind.
 */
function overalls(b: RigBuilder): void {
  const top = 0.2035;
  const lift = 0.0018;
  panel(b, top, 0.1665, 0.5, lift, cloth, 4);
  // The pocket, in the middle of the bib, of its own cloth a shade darker, its hem a shade more.
  panel(b, 0.1935, 0.1815, 0.24, lift + 0.0006, shaded(cloth, 0.88), 1);
  panel(b, 0.1935, 0.1925, 0.24, lift + 0.0007, shaded(cloth, 0.78), 1);
  garment(b, [trunkRow(0.1676, 0.0022), trunkRow(0.1588, 0.0022)], () => shaded(cloth, 0.9));
  // The straps: up the chest from the bib's corners, over the shoulders and crossed down the back
  // to the waistband. They lie on the body all the way (a straight run would cut through the chest
  // and show only its two ends), one a hair's breadth over the other where they cross.
  const corner = onBody(0.5, top, lift)[0];
  const over = onShoulder(0.0198, 0, lift)[1];
  for (const s of [1, -1]) {
    const backLift = 0.0016 + (s > 0 ? 0 : 0.0006);
    const ys = [over - 0.0026, over - 0.0068, over - 0.0112];
    ribbon(
      b,
      [
        [s * 0.0198, ys[0]!],
        [s * 0.0196, ys[1]!],
        [s * 0.0188, ys[2]!],
        [s * (corner - 0.0012), top],
      ],
      0.0036,
      lift,
      () => cloth,
    );
    // Closer on the back than on the chest: seen from the side, a strap that stands off shows air.
    ribbon(
      b,
      [
        [s * 0.0198, ys[0]!],
        [s * 0.0192, ys[1]!],
        [s * 0.017, 0.205],
        [s * 0.0086, 0.19],
        [s * 0.001, 0.178],
        [-s * 0.0078, 0.166],
      ],
      0.0036,
      backLift,
      () => cloth,
      true,
    );
    // Over the shoulder, from the one to the other: flat on the slope (a round strap stood up off
    // it like a horn either side of the neck).
    const at = (k: number, e: number): V3 => {
      const t = k / 3;
      const x = s * 0.0198 + e * 0.0018;
      const zf = onChest(x, ys[0]!, lift)[2];
      const zb = onChest(x, ys[0]!, backLift, true)[2];
      return onShoulder(x, zf + (zb - zf) * t, lift + (backLift - lift) * t);
    };
    for (let k = 0; k < 3; k++) b.quad(at(k, -1), at(k, 1), at(k + 1, 1), at(k + 1, -1), cloth, [0, 1, 0]);
    b.nub(onBody(s * 0.48, top - 0.003, lift + 0.0008), [0.0017, 0.0017, 0.001], fixed(BRASS));
  }
}

/**
 * A coat. The body wears its sleeves and its front (the look gives the body the coat's color
 * and long sleeves); this is the rest of it: skirts from above the belt to the thigh (the hem on
 * the tail group), a stand collar, lapels and three dark buttons. The skirts lie close over the
 * hips (a coat over a skirt is a shell on it) and fall straight to the hem; the lapels open down to
 * the top button.
 */
function coat(b: RigBuilder): void {
  const trim = shaded(cloth, 0.8);
  b.rigAt = hemRig;
  // Out of the body's own front (the shirt is the coat's color) with no lip at its top, close
  // over the waist, then the skirts over the hips to the hem.
  // The skirts stand off more toward the hem, room for a knee coming forward on a stride.
  // [height, off all round, more in front]
  const skirts: [number, number, number][] = [
    [0.148, 0.0016, 0],
    [0.138, 0.0018, 0.001],
    [0.122, 0.0022, 0.003],
    [0.104, 0.0026, 0.0042],
    [0.095, 0.0027, 0.0044],
  ];
  const rows = [
    trunkRow(0.186, 0.0003),
    trunkRow(0.168, 0.0027),
    trunkRow(0.159, 0.0028),
    ...skirts.map(([y, off, fore]): FormRow => {
      const r = overSkirt(y, off);
      r[2] = r[2]! + fore;
      return r;
    }),
  ];
  // The fronts meet down to the waist and part below it in a narrow inverted V (`coatFronts`), so a
  // stride shows a little of the legs and the lining between them and never a knee through the cloth.
  const OPEN = 3;
  const fine = b.segScale >= 1;
  const parted = (i: number, a: number): boolean => fine && i >= OPEN && Math.abs(a) < 0.4;
  garment(b, rows, (i, a) => (parted(i, a) ? null : i === rows.length - 2 ? shaded(cloth, 0.86) : cloth));
  if (fine) {
    const lining = shaded(cloth, 0.5);
    const f = form(rows);
    const at = (i: number, j: number): V3 => {
      const y = rows[i]![0];
      const p = ringPoint(formAt(f, y), (j / TORSO_SEG) * Math.PI * 2 + FRONTED, 1, -0.0003);
      p[1] = y;
      return p;
    };
    // At the full level only the hem's band is lined: that is all of the inside the play camera sees.
    for (let i = b.fine > 1 ? OPEN : rows.length - 2; i < rows.length - 1; i++)
      for (let j = 0; j < TORSO_SEG; j++) {
        const a = (j / TORSO_SEG) * Math.PI * 2;
        if (parted(i, a > Math.PI ? a - Math.PI * 2 : a)) continue;
        const mid = at(i, j);
        b.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), lining, [-mid[0], 0, -mid[2]]);
      }
    coatFronts(b, f, rows[OPEN]![0], rows[rows.length - 1]![0], lining);
  }
  b.rigAt = null;
  garment(
    b,
    [trunkRow(0.2238, 0.0021), trunkRow(0.2216, 0.0024), trunkRow(NECK_FOOT - 0.0004, 0.0016)],
    (i, a) => (Math.abs(a) < 0.45 ? null : i === 0 ? shaded(trim, 0.9) : trim),
  );
  b.shadeAs(bodyNormal);
  const lift = 0.0016;
  for (const s of [1, -1]) {
    b.quad(
      onBody(s * 0.2, NECK_FOOT - 0.0012, lift),
      onBody(s * 0.72, 0.2178, lift),
      onBody(s * 0.46, 0.2035, lift),
      onBody(s * 0.1, 0.2025, lift),
      trim,
      [s * 0.3, 0.2, 1],
    );
    b.tri(
      onBody(s * 0.1, 0.2025, lift),
      onBody(s * 0.46, 0.2035, lift),
      onBody(s * 0.06, 0.1875, lift),
      trim,
      [s * 0.3, 0, 1],
    );
  }
  b.shadeAs(null);
  const button = fixed(0x2f2a26);
  for (const y of [0.1855, 0.177]) b.nub(onBody(0, y, 0.0018), [0.0017, 0.0017, 0.001], button);
  const sk = trunkRow(0.163, 0.0028);
  b.nub([0, 0.163, sk[2]! + 0.0006], [0.0017, 0.0017, 0.001], button);
}

/**
 * A coat's two fronts below the waist, over the slice the skirts leave open: each from under
 * the cloth beside it to an edge that crosses the middle a little at the top (the wearer's left over
 * the right) and stands off it at the hem, so the parting is a narrow inverted V with the lining
 * just showing, and the hem stays level.
 */
function coatFronts(b: RigBuilder, f: Form, top: number, hem: number, lining: Channel): void {
  const rowsN = b.fine > 1 ? 6 : 2;
  const cols = b.fine > 1 ? 3 : 2;
  const under = Math.PI / TORSO_SEG + 0.06;
  for (const s of [1, -1] as const) {
    const lift = s > 0 ? 0.0004 : 0.0001;
    const inner = lining;
    const at = (i: number, k: number, inside: boolean): V3 => {
      const u = i / rowsN;
      const y = top + (hem - top) * u;
      const edge = s * (-0.05 + 0.2 * u);
      const v = k / cols;
      const a = s * under + (edge - s * under) * v;
      const l = inside ? lift * v - 0.0003 : -0.0002 + (lift + 0.0002) * v;
      const p = ringPoint(formAt(f, y), a, 1, l);
      p[1] = y;
      return p;
    };
    for (let i = 0; i < rowsN; i++)
      for (let k = 0; k < cols; k++) {
        const out = at(i, k, false);
        const face = i === rowsN - 1 ? shaded(cloth, 0.86) : cloth;
        b.quad(at(i, k, false), at(i, k + 1, false), at(i + 1, k + 1, false), at(i + 1, k, false), face, [
          out[0],
          0,
          out[2],
        ]);
        b.quad(at(i, k, true), at(i, k + 1, true), at(i + 1, k + 1, true), at(i + 1, k, true), inner, [
          -out[0],
          0,
          -out[2],
        ]);
      }
    // The front's edge, a sliver of lining turned to the middle.
    for (let i = 0; i < rowsN; i++) {
      const o0 = at(i, cols, false);
      const o1 = at(i + 1, cols, false);
      const n0 = at(i, cols, true);
      const n1 = at(i + 1, cols, true);
      b.quad(o0, o1, n1, n0, inner, [-s, 0, 0.3]);
    }
  }
}

/** A ribbon tied in the hair, above the brow and a little to one side (it rides the head). */
function bow(b: RigBuilder): void {
  const c: V3 = [-0.0104, 0.2632, 0.0066];
  for (const s of [1, -1])
    b.nub([c[0] + 0.0037 * s, c[1] + 0.0008 - 0.0007 * s, c[2]], [0.0037, 0.0028, 0.0021], cloth);
  b.nub(c, [0.0017, 0.002, 0.0023], shaded(cloth, 0.85));
}

/** The wedding's flowers, in their own colors (never the cloth's tint). */
const BRIDAL = [0xf7f1e6, 0xf2b8c6, 0xf6d36b, 0xe98fa6, 0xffffff];
const flower = (i: number, rig?: Rig): Channel => ({
  ...fixed(BRIDAL[i % BRIDAL.length]!, rig),
  surface: SURFACE.flowers,
});
const sprig = (rig?: Rig): Channel => ({ ...fixed(0x6f9a4a, rig), surface: SURFACE.leaf });

/** A crown of little flowers and leaves round the head, at the hat's band. */
function crown(b: RigBuilder): void {
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const c: V3 = [
      Math.sin(a) * (HAT_RX + 0.0008),
      HAT_Y + 0.0012 + Math.cos(a) * 0.0014,
      HAT_CZ + Math.cos(a) * (HAT_RZ + 0.0008),
    ];
    if (i % 3 === 2) b.nub(c, [0.0031, 0.002, 0.0031], sprig());
    else b.nub(c, [0.0039, 0.0032, 0.0039], flower(i));
  }
}

/** A posy held in the right hand: a twist of stems out of the fist and a dome of flowers. */
function bouquet(b: RigBuilder): void {
  const arm = RIG.forearmR;
  const [hx, hy, hz] = HAND_R;
  const top: V3 = [hx + 0.001, hy + 0.012, hz + 0.026];
  b.tube([[hx, hy - 0.004, hz - 0.002], top], [0.003, 0.0058], 5, sprig(arm));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    b.nub(
      [
        top[0] + Math.sin(a) * 0.0075,
        top[1] + 0.003 + Math.cos(a) * 0.004,
        top[2] + 0.003 - Math.cos(a) * 0.004,
      ],
      [0.0058, 0.005, 0.0058],
      flower(i, arm),
    );
  }
  b.nub([top[0], top[1] + 0.0062, top[2] + 0.0052], [0.0062, 0.0054, 0.0062], flower(1, arm));
}

/** A flower in the buttonhole, high on the left of the chest. */
function buttonhole(b: RigBuilder): void {
  b.nub(onBody(0.56, 0.2035, 0.0032), [0.0034, 0.0034, 0.0024], flower(3));
  b.nub(onBody(0.5, 0.1995, 0.0026), [0.0022, 0.0015, 0.0014], sprig());
}

/**
 * Whether something is worn on the head (a hat, a bow, goggles, a hood, a crown of flowers). It
 * turns with the head, and it is drawn with the head's matrix (`ResidentLook.headScale`, then
 * `hatScale` about `HAT_SEAT`), so it sits on a child's bigger head as it does on a grown one.
 */
export function ridesHead(kind: ExtraKind): boolean {
  return (
    kind.startsWith('hat:') || kind === 'bow' || kind === 'goggles' || kind === 'hood' || kind === 'crown'
  );
}

/**
 * A look's head in its body's frame, written to `out`: the head's own scale about the neck
 * (`RIG_PIVOTS[RIG.head]`). The game draws a head with the body's matrix times this.
 */
export function headMatrix(look: Pick<ResidentLook, 'headScale'>, out = new Matrix4()): Matrix4 {
  const [px, py, pz] = RIG_PIVOTS[RIG.head];
  const [sx, sy, sz] = look.headScale;
  // T(p) S T(-p), written out.
  return out.set(sx, 0, 0, px - sx * px, 0, sy, 0, py - sy * py, 0, 0, sz, pz - sz * pz, 0, 0, 0, 1);
}

/**
 * What a look wears on its head (`ridesHead`) in its body's frame, written to `out`: the head's
 * matrix, and the hat's room over the hair about `HAT_SEAT`.
 */
export function hatMatrix(look: Pick<ResidentLook, 'headScale' | 'hatScale'>, out = new Matrix4()): Matrix4 {
  const [hx, hy, hz] = HAT_SEAT;
  const [sx, sy, sz] = look.hatScale;
  headMatrix(look, out);
  return out.multiply(
    HAT_ROOM_AT.set(sx, 0, 0, hx - sx * hx, 0, sy, 0, hy - sy * hy, 0, 0, sz, hz - sz * hz, 0, 0, 0, 1),
  );
}
const HAT_ROOM_AT = new Matrix4();

/** Geometry for something worn on top of the body (an apron, a scarf, a hat, a satchel...). */
export function extraGeometry(kind: ExtraKind, detail: ResidentDetail = 'full'): BufferGeometry {
  const b = new RigBuilder();
  // Hats, goggles, bows and hoods ride the head and turn with it.
  if (ridesHead(kind)) b.baseRig = RIG.head;
  // The simple level of detail (far folk) keeps the silhouette with half the slices.
  if (detail === 'near') {
    // The near level's make, wrapping the near torso.
    b.fine = 2;
    nearMake = true;
  } else if (detail !== 'full') {
    b.segScale = 0.5;
    // P9E0: far folk have rigid limbs, so what they hold or wear on a forearm or shin rides the whole limb.
    b.rigidJoints = true;
  }
  try {
    wear(b, kind);
  } finally {
    nearMake = false;
  }
  return b.build(0.3);
}

function wear(b: RigBuilder, kind: ExtraKind): void {
  if (kind === 'apron') apron(b);
  else if (kind === 'bow') bow(b);
  else if (kind === 'coat') coat(b);
  else if (kind === 'kerchief') kerchief(b);
  else if (kind === 'overalls') overalls(b);
  else if (kind === 'skirt') skirt(b);
  else if (kind === 'scarf') scarf(b);
  else if (kind === 'satchel') satchel(b);
  else if (kind === 'longscarf') longScarf(b);
  else if (kind === 'goggles') goggles(b);
  else if (kind === 'lute') lute(b);
  else if (kind === 'shawl') shawl(b);
  else if (kind === 'sling') sling(b);
  else if (kind === 'cloak') cloak(b);
  else if (kind === 'hood') hood(b);
  else if (kind === 'sack') sack(b);
  else if (kind === 'lantern') lantern(b);
  else if (kind === 'staff') staff(b);
  else if (kind === 'pole') pole(b);
  else if (kind === 'crown') crown(b);
  else if (kind === 'bouquet') bouquet(b);
  else if (kind === 'buttonhole') buttonhole(b);
  else hat(b, kind.slice(4) as HatKind);
}

/**
 * The signature outfit of a story character by species (docs/spec/11-residents.md, Story
 * characters), so they can be picked out of a crowd: Pippa Quill the inventor (mouse) in goggles
 * with a satchel of tools, Odette Fenwick the merchant (fox) in a wide hat with a ledger bag,
 * Juniper Reed the musician (rabbit) in a beret and a long scarf with a lute, and the later cast.
 */
export function storyOutfit(species: string, arc?: string): { kind: ExtraKind; color: number }[] {
  // Two characters share a species with an earlier one, so their arcs dress them: Ansel Pendle
  // the clockmaker (a mouse, as Pippa is) in a bowler and a workbench apron, and Myrtle
  // Applewhite the beekeeper (a squirrel) in a straw hat, a pale smock apron and a honey kerchief.
  if (arc === 'clockmaker')
    return [
      { kind: 'hat:bowler', color: 0x2f2b2a },
      { kind: 'apron', color: 0x7a5a3c },
    ];
  if (arc === 'beekeeper')
    return [
      { kind: 'hat:straw', color: 0xd9b96a },
      { kind: 'apron', color: 0xf3ead8 },
      { kind: 'kerchief', color: 0xd9952b },
    ];
  switch (species) {
    case 'mouse':
      return [
        { kind: 'hat:cap', color: palette.teal },
        { kind: 'goggles', color: BRASS },
        { kind: 'satchel', color: 0xb68c64 },
      ];
    case 'fox':
      return [
        { kind: 'hat:wide', color: palette.roofPlum },
        { kind: 'longscarf', color: palette.mustard },
        { kind: 'satchel', color: 0x34506b },
      ];
    case 'rabbit':
      return [
        { kind: 'hat:beret', color: palette.accentRed },
        { kind: 'longscarf', color: 0x7fa7c4 },
        { kind: 'lute', color: 0x86a56c },
      ];
    case 'otter':
      return [
        { kind: 'hat:captain', color: palette.navy },
        { kind: 'longscarf', color: palette.accentRed },
      ];
    case 'hedgehog':
      return [
        { kind: 'shawl', color: 0x8fa37a },
        { kind: 'satchel', color: 0x86a56c },
      ];
    default:
      return [
        { kind: 'hat:wide', color: 0x6b4f3a },
        { kind: 'longscarf', color: palette.teal },
        { kind: 'satchel', color: 0xb68c64 },
      ];
  }
}

// --- Looks: who they are (people.ts) and what they wear, from the look seed, job and tier. --------

/**
 * What the valley's dyer has in her vats, picked by the look seed: the shirt, blouse or dress. Clear
 * and light, since folk are a few pixels tall in the wide view and stand on grass, earth and stone:
 * a dark coat there is a smudge and a yellow one is somebody.
 */
export const CLOTH_COLORS: readonly number[] = [
  0x2fa196, // teal
  0xd8503f, // madder red
  0xf0b541, // weld yellow
  0x3f69b4, // indigo
  0x9cbf74, // sage green
  0xec958f, // dusty rose
  0x9862a4, // plum
  0x86bce8, // sky
  0xdf7d3c, // rust
  0xb79fe2, // lilac
  0xf6ead0, // undyed linen
  0x5f94da, // cornflower
];

const STRAW = 0xd9b96a;
const CREAM = 0xf3ead8;
const LEATHER = 0xa56a42;
/** Trousers as a weaver and a dyer make them: browns, a slate, a blue, an olive, a fawn. */
const TROUSERS = [0x7d6048, 0x936f4e, 0x66718c, 0x4a6190, 0x7c8450, 0xb0946a, 0x6a5240] as const;
/** Coats of the better off: slate, tobacco, blue, bottle green, oxblood. */
const COATS = [0x5c5a70, 0x855f42, 0x41598c, 0x3f7259, 0x984850] as const;

export interface ResidentLookInput {
  species: string;
  look: number;
  /** Life stage: children are smaller, elders a little shorter and grey. */
  stage?: string;
  /** Tier id: craftsfolk and up wear a little more. */
  tier?: string;
  /** Building def id of the workplace, for work clothes. */
  job?: string;
  /** A story character, dressed in their signature outfit. Their arc id, when it is known. */
  story?: boolean | string;
  /**
   * Who they are (the resident's id, the household's family name, their given name), so kin look
   * alike and a name is dressed as itself (`personLook`). Without them the look seed stands in.
   */
  id?: number;
  family?: string;
  given?: string;
  /**
   * The era their household dresses in (content's `Era`; absent, the Old Age). The Age of Steam
   * puts most men in a waistcoat, many women in a bonnet and some men in a boater; the Bright Age
   * keeps the Age of Steam's clothes until it has its own.
   */
  era?: string;
}

export interface ResidentLook {
  /** The folk (the sim's species id). */
  species: SpeciesId;
  /** Skin, the first tint (named from the days of fur). The same as `skin`. */
  fur: number;
  /** Hair, the second tint of a head or of a whole figure. The same as `hair`. */
  furLight: number;
  /** The shirt, blouse or dress: the body's cloth (a coat's color when one is worn over it). */
  cloth: number;
  /** The body's scale: its build across and deep, its height (a child's 0.7). */
  scale: V3;
  extras: { kind: ExtraKind; color: number }[];
  /** The work motion for their trade (see `workMotion`). */
  work: WorkMotion;
  /** Who they look like (`personLook`). */
  skin: number;
  hair: number;
  hairStyle: HairStyle;
  beard: Beard;
  bald: boolean;
  build: Build;
  woman: boolean;
  /** A child (the far figure has a bigger head for one, `bodyGeometry`). */
  child: boolean;
  /** Trousers, or a skirt's own cloth under it: the body's second tint. */
  legs: number;
  /** Sleeves to the wrist (else rolled to the elbow). */
  sleeves: boolean;
  /** A waistcoat cut from the trousers' cloth, over the shirt. */
  vest: boolean;
  /**
   * The head's scale against the body's, about the neck (RIG_PIVOTS[RIG.head]): a child's head
   * is bigger for its body and a little rounder; a stout body does not widen the head as far.
   */
  headScale: V3;
  /** The folk's color, worn as a neckerchief or a scarf. */
  folk: number;
  /**
   * The scale of what is worn on the head (a hat, a hood, a crown of flowers) against the head,
   * about `HAT_SEAT`: roomier over a thick head of hair.
   */
  hatScale: V3;
}

/** How a working resident moves: 0 hammer or chop, 1 dig or rake, 2 stir or knead, 3 sweep or tidy. */
export type WorkMotion = 0 | 1 | 2 | 3;

/** The work motion for a workplace (a building def id), so the trades do not all chop alike. */
export function workMotion(job?: string): WorkMotion {
  if (!job) return 3;
  if (/(yard|quarry|saw|wood|forest|smith|hall|mason|stone)/.test(job)) return 0;
  if (/(farm|field|plot|garden|orchard|clay|herb|pasture|pen|vegetable)/.test(job)) return 1;
  if (/(bak|dairy|mill|kitchen|granary|brew|cheese)/.test(job)) return 2;
  return 3;
}

/** A child's body against an adult's, and its head against that body (so it stands about five heads tall; P11A: 1.3 on the smaller head, from 1.234). */
const CHILD_SCALE = 0.7;
const CHILD_HEAD = 1.3;
/** A child's head is a little rounder: wider and deeper for its height. */
const CHILD_HEAD_ROUND = 1.08;
/** An elder's height against an adult's. */
const ELDER_HEIGHT = 0.96;
/** A build's width and depth against the middling one. */
const BUILD_SCALE: Record<Build, readonly [number, number]> = {
  slight: [0.92, 0.93],
  middling: [1, 1],
  stout: [1.12, 1.17],
};

const DENIMS = [0x4f7db4, 0x6a97c6, 0x94683f] as const;
const BOWS = [0xe0503f, 0xec958f, 0xf0b541, 0xf7f4ec] as const;
/** Workplaces whose hands mostly wear overalls (fields, pens and yards). */
const OVERALLS_JOBS: ReadonlySet<string> = new Set([
  'builders-yard',
  'clay-pit',
  'dairy',
  'farmhouse',
  'farmstead',
  'herb-garden',
  'orchard',
  'sheep-pasture',
  'vegetable-plot',
]);

/** Bonnets: cream, oat, a washed blue, a dusty lilac, a soft sage. */
const BONNETS = [CREAM, 0xd8c7b0, 0xb4c2d0, 0xc9b6c6, 0xbcc7ae] as const;
/** The share of bare-headed women in a bonnet, and of bare-headed men in a boater, in the Age of Steam. */
const BONNET_SHARE = 0.5;
const BOATER_SHARE = 0.3;

const frac = (x: number): number => x - Math.floor(x);
const isNeckwear = (k: ExtraKind): boolean =>
  k === 'kerchief' || k === 'scarf' || k === 'longscarf' || k === 'shawl';

/**
 * Who a resident looks like and what they wear, the same every time for the same input. The person
 * (skin, hair, build, a beard) is `personLook`; the clothes come from the look seed: a shirt or a
 * blouse, trousers or a skirt, a waistcoat for some, and work clothes by the job: bakers in white
 * aprons and toques, farmers in straw hats, fishers in sou'westers. Everyone wears their folk's color
 * at the neck, as a neckerchief or a scarf.
 */
export function residentLook(input: ResidentLookInput): ResidentLook {
  const sp: SpeciesId = isSpecies(input.species) ? input.species : 'rabbit';
  const folk = SPECIES_ART[sp].folk;
  const stage = input.stage ?? 'adult';
  const child = stage === 'child';
  const person = personLook(
    input.id ?? input.look,
    input.family ?? `${sp} ${input.look % 9}`,
    stage,
    input.given,
  );
  const rnd = seeded(input.look * 7919 + 13);
  // The first roll once picked a fur; it now picks among the smaller things below, and the rolls
  // after it stay where they were, so the shirt and the work clothes are what they were for a seed.
  const spare = rnd();
  const cloth = CLOTH_COLORS[Math.floor(rnd() * CLOTH_COLORS.length)]!;
  const other =
    CLOTH_COLORS[(CLOTH_COLORS.indexOf(cloth) + 3 + Math.floor(rnd() * 6)) % CLOTH_COLORS.length]!;
  const extras: { kind: ExtraKind; color: number }[] = [];
  const roll = rnd();
  const outfit = rnd();
  const accent = rnd();
  let second = CLOTH_COLORS[Math.floor(rnd() * CLOTH_COLORS.length)]!;
  if (second === cloth) second = CLOTH_COLORS[(CLOTH_COLORS.indexOf(cloth) + 5) % CLOTH_COLORS.length]!;
  if (!child) {
    switch (input.job) {
      case 'bakery':
        extras.push({ kind: 'apron', color: CREAM }, { kind: 'hat:baker', color: 0xfbf8f2 });
        break;
      case 'farmhouse':
      case 'vegetable-plot':
        extras.push({ kind: 'hat:straw', color: STRAW });
        if (roll < 0.5) extras.push({ kind: 'scarf', color: folk });
        break;
      case 'fishers-hut':
        extras.push({ kind: 'hat:souwester', color: palette.mustard });
        break;
      case 'foresters-lodge':
      case 'woodcutter':
        extras.push({ kind: 'hat:felt', color: roll < 0.5 ? 0x4f6a3e : 0x6b4f3a });
        break;
      case 'quarry':
      case 'sawpit':
        extras.push({ kind: 'apron', color: LEATHER }, { kind: 'hat:cap', color: other });
        break;
      case 'builders-yard':
      case 'town-hall':
        extras.push({ kind: 'hat:cap', color: other });
        if (roll < 0.4) extras.push({ kind: 'apron', color: LEATHER });
        break;
      case 'windmill':
        extras.push({ kind: 'apron', color: CREAM }, { kind: 'hat:cap', color: 0xe9e1d2 });
        break;
      case 'market-stall':
        extras.push({ kind: 'apron', color: 0xe9eef2 });
        if (roll < 0.5) extras.push({ kind: 'scarf', color: folk });
        break;
      case 'storehouse':
        extras.push(roll < 0.5 ? { kind: 'hat:cap', color: other } : { kind: 'scarf', color: folk });
        break;
      default:
        if (roll < 0.3) extras.push({ kind: 'scarf', color: folk });
        else if (roll < 0.45) extras.push({ kind: 'hat:cap', color: other });
    }
    // Tier details: the better off dress up a little.
    const hasHat = extras.some((e) => e.kind.startsWith('hat:'));
    if (input.tier === 'merchant' && !hasHat) extras.push({ kind: 'hat:bowler', color: 0x3b3229 });
    if (input.tier === 'patron') {
      for (let i = extras.length - 1; i >= 0; i--)
        if (extras[i]!.kind.startsWith('hat:')) extras.splice(i, 1);
      extras.push({ kind: 'hat:top', color: 0x2f2a33 });
    }
    if (input.tier === 'craftsfolk' && !extras.some((e) => e.kind === 'scarf') && roll > 0.5)
      extras.push({ kind: 'scarf', color: folk });
  } else if (roll < 0.35) {
    extras.push({ kind: 'scarf', color: folk });
  }
  // The Age of Steam's hats, for the bare-headed: a bonnet for many women, a boater for some men.
  // Their own rolls, so an Old Age look is what it always was for a seed.
  const steam = input.era === 'steam' || input.era === 'bright';
  if (steam && !child && !extras.some((e) => e.kind.startsWith('hat:'))) {
    const pick = frac(spare * 29);
    if (person.woman && pick < BONNET_SHARE)
      extras.push({ kind: 'hat:bonnet', color: BONNETS[Math.floor(frac(spare * 31) * BONNETS.length)]! });
    else if (!person.woman && pick < BOATER_SHARE) extras.push({ kind: 'hat:boater', color: STRAW });
  }
  // A story character wears their signature outfit instead (a child is not one yet).
  const story = !!input.story && !child;
  if (story) {
    extras.length = 0;
    extras.push(...storyOutfit(sp, typeof input.story === 'string' ? input.story : undefined));
  }
  const has = (k: (kind: ExtraKind) => boolean): boolean => extras.some((e) => k(e.kind));
  const hat = has((k) => k.startsWith('hat:'));
  // Below the waist: trousers; overalls for field and yard hands; a skirt for most women and girls
  // (a dress when it is cut from the blouse's cloth).
  let legs: number = TROUSERS[Math.floor(outfit * 997) % TROUSERS.length]!;
  const fieldHand = !!input.job && OVERALLS_JOBS.has(input.job);
  const inOveralls =
    !story &&
    !child &&
    !has((k) => k === 'apron') &&
    (fieldHand ? outfit < 0.65 : outfit >= 0.32 && outfit < 0.42);
  const inSkirt = !inOveralls && person.woman && spare < (child ? 0.82 : 0.88);
  if (inOveralls) {
    legs = DENIMS[Math.floor(outfit * 997) % DENIMS.length]!;
    extras.push({ kind: 'overalls', color: legs });
  } else if (inSkirt) {
    // The legs take the skirt's color: on a stride a knee through the hem reads as the cloth moving.
    legs = frac(spare * 7) < 0.35 ? cloth : second;
    extras.push({ kind: 'skirt', color: legs });
  }
  if (person.woman && !hat && !story && accent > (child ? 0.72 : 0.88))
    extras.push({ kind: 'bow', color: BOWS[Math.floor(outfit * 97) % BOWS.length]! });
  // A waistcoat from the trousers' cloth, more often on those who have come up in the world.
  const dressy = input.tier === 'craftsfolk' || input.tier === 'merchant' || input.tier === 'patron';
  // In the Age of Steam a waistcoat is what one wears: three in four, and nearly all the better off.
  const vestShare = steam ? (child ? 0.3 : dressy ? 0.95 : 0.75) : child ? 0.15 : dressy ? 0.7 : 0.38;
  const vest = !inOveralls && !inSkirt && frac(spare * 13) < vestShare;
  const sleeves =
    stage === 'elder' ||
    input.tier === 'merchant' ||
    input.tier === 'patron' ||
    frac(spare * 17) < (child ? 0.4 : 0.3);
  // The folk's color at the neck: whatever is worn there takes it, and a neckerchief if nothing is.
  // A story character's own scarf keeps its color (it is how they are picked out of a crowd).
  if (!story) for (const e of extras) if (isNeckwear(e.kind)) e.color = folk;
  if (!has(isNeckwear)) extras.push({ kind: 'kerchief', color: folk });
  const [wide, deep] = BUILD_SCALE[person.build];
  const k = child ? CHILD_SCALE : 1;
  const scale: V3 = [k * wide, k * person.height * (stage === 'elder' ? ELDER_HEIGHT : 1), k * deep];
  const hk = CHILD_SCALE * CHILD_HEAD;
  const headWorld: V3 = child
    ? [hk * CHILD_HEAD_ROUND, hk, hk * CHILD_HEAD_ROUND]
    : [wide ** 0.3, 1, deep ** 0.3];
  const look: ResidentLook = {
    species: sp,
    fur: person.skin,
    furLight: person.hair,
    cloth,
    scale,
    extras,
    work: workMotion(input.job),
    skin: person.skin,
    hair: person.hair,
    hairStyle: person.style,
    beard: person.beard,
    bald: person.bald,
    build: person.build,
    woman: person.woman,
    child,
    legs,
    sleeves,
    vest,
    headScale: [headWorld[0] / scale[0], headWorld[1] / scale[1], headWorld[2] / scale[2]],
    folk,
    hatScale: HAT_ROOM[person.style],
  };
  // Merchants and patrons go about in a coat.
  if (!child && !story && (input.tier === 'merchant' || input.tier === 'patron'))
    wearCoat(look, COATS[Math.floor(frac(spare * 23) * COATS.length)]!);
  return look;
}

/** How much roomier a hat is over each head of hair (across, up, deep), about `HAT_SEAT`. */
export const HAT_ROOM: Readonly<Record<HairStyle, V3>> = {
  bob: [1.08, 1.05, 1.11],
  braid: [1, 1, 1],
  bun: [1, 1, 1],
  crop: [1, 1, 1],
  curls: [1.17, 1.12, 1.17],
  part: [1.04, 1.04, 1.05],
};

/**
 * Puts a look in a coat of a color (a merchant's, or anyone's in winter): the body takes the
 * coat's color and long sleeves, and the coat's skirts, collar and buttons go on top (`coat`).
 * Someone in a cloak or a shawl keeps that instead.
 */
export function wearCoat(look: ResidentLook, color: number): void {
  if (look.extras.some((e) => e.kind === 'coat' || e.kind === 'cloak' || e.kind === 'shawl')) return;
  look.cloth = color;
  look.sleeves = true;
  look.vest = false;
  look.extras.push({ kind: 'coat', color });
}

/**
 * The `resident` kit (content species name it in `art.kit`): one figure with its tints baked in,
 * for the gallery and anything that wants a single still resident. Params: species, look.
 */
export const resident: Kit = {
  id: 'resident',
  kind: 'decor',
  build(opts) {
    const species = String(opts?.params?.species ?? 'rabbit');
    const lookSeed = Number(opts?.params?.look ?? opts?.seed ?? 1);
    const look = residentLook({ species, look: lookSeed });
    // `params.level: 'near'` gives the near figure, its small things all there (a carter up close).
    const detail: ResidentDetail =
      opts?.lod === 'low' ? 'simple' : opts?.params?.level === 'near' ? 'near' : 'full';
    const g = figureGeometry(look.hairStyle, detail, {
      beard: look.beard,
      bald: look.bald,
      tints: { cloth: look.cloth, fur: look.skin, furLight: look.hair },
    });
    return g.scale(look.scale[0], look.scale[1], look.scale[2]);
  },
};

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

/**
 * Where the right hand holds things at rest, in the figure's frame: the middle of the mitten's
 * palm as the arm hangs.
 */
export const HAND_R: V3 = PALM_R;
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

export { HAND_UP };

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
