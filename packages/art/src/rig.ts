// A small flat-shaded builder for rigged, tinted figures (residents and what they carry). Like
// ShapeBuilder, but every face also records a paint channel and a rig group, written as the
// `paint` and `rig` vertex attributes that the resident material reads:
//
// - paint 0 keeps the vertex color, 1 takes the instance color (clothes), 2 and 3 take the two
//   per-instance tints (skin, and hair on a head or the legs' cloth on a body). Tinted faces
//   store a white shade, so baked occlusion still darkens them. 4 to 8 are switched paints (a
//   beard, a mustache, the crown's hair, a sleeve, a waistcoat), see PAINT.
// - rig 0 is rigid; the others swing in the vertex shader (see RIG and resident shader hooks).
import { BufferGeometry, Color, Float32BufferAttribute, Uint8BufferAttribute, Vector3 } from 'three';
import type { V3 } from './geometry';

/**
 * `fur` is the skin and `furLight` the second tint: hair on a head, the legs' cloth on a body
 * (the names stay, other code reads them). The switched paints, read by the resident material: a head's
 * `beard`, `mustache` and `crown` hair are there when its instance color's r, g and b say so (hair
 * tint, folded away otherwise); a body's `sleeve` (the forearm) is the instance color when the first
 * tint is flagged and skin otherwise (a rolled sleeve), and its `vest` is the second tint when that one
 * is flagged (a waistcoat cut from the trousers' cloth) and the instance color otherwise (the shirt).
 * The far figure is one mesh, head and all: its second tint holds its hair and its legs' cloth, twelve
 * bits each (`packFurPair`), read by `hairFar` and `legsFar`.
 */
export const PAINT = {
  fixed: 0,
  cloth: 1,
  fur: 2,
  furLight: 3,
  beard: 4,
  mustache: 5,
  crown: 6,
  sleeve: 7,
  vest: 8,
  hairFar: 9,
  legsFar: 10,
} as const;
export type Paint = (typeof PAINT)[keyof typeof PAINT];

/** Rig groups and their pivots; the shader swings each group about its pivot. */
export const RIG = {
  none: 0,
  armL: 1,
  armR: 2,
  legL: 3,
  legR: 4,
  /**
   * Rides the head and sways on it (the shader nests the two). A braid or a ponytail at the back
   * of the head (the name is from the folk's first bodies).
   */
  ears: 5,
  /** Cloth that hangs: a coat's tails, a skirt, an apron (laid round the legs, hem.ts), a scarf's ends. */
  tail: 6,
  /** The head (and what is worn on it) turns and nods about the neck. */
  head: 7,
  /** An eyelid (near level): rides the head and closes over the eye on a blink (see `grow`). */
  lid: 8,
  /**
   * P9E0: below the elbow (the forearm, the paw, what the hand holds): bends about the elbow, then
   * follows its arm about the shoulder.
   */
  forearmL: 9,
  forearmR: 10,
  /** P9E0: below the knee (the shin and the shoe): bends about the knee, then follows its leg about the hip. */
  shinL: 11,
  shinR: 12,
  /**
   * P9E0: the ring at the elbow or the knee itself (and what sits on it, a cuff): bends half as far
   * as the forearm or shin below it, so the joint closes smoothly instead of opening a crack.
   */
  elbowL: 13,
  elbowR: 14,
  kneeL: 15,
  kneeR: 16,
  /**
   * Below the ankle (the shoe): bends about the ankle, then follows its shin about the knee and
   * its leg about the hip, so a foot can lie level under a leaning shin and roll from heel to toe.
   * A value a quarter below (`SHOE_COLLAR`) takes half of the ankle's bend.
   */
  shoeL: 17,
  shoeR: 18,
  /** The old names of the legs (a foot was the whole leg before P4F; the foot itself is `shoeL`, `shoeR`). */
  footL: 3,
  footR: 4,
} as const;
export type Rig = (typeof RIG)[keyof typeof RIG];

/**
 * The figure's landmarks (figure units, feet at y 0, facing +z, +x the figure's left; a
 * grown-up), from the table in docs/build/cycle-p11-finer-figures.md. About six and a half heads to
 * the crown, which stays where P9E had it. The rig's pivots below, the body (kits/residents.ts) and
 * the shader's copies (materials.ts) are all written from these.
 */
export const FIGURE = {
  crown: 0.2685,
  chin: 0.227,
  /** The neck's pivot: the head turns and nods here. */
  neck: 0.224,
  neckZ: 0.0005,
  /** The shoulder joints, and the widest of the chest under them. */
  shoulderX: 0.031,
  shoulderY: 0.214,
  chest: 0.2,
  waist: 0.165,
  /** The hip joints, and the fork of the legs under them. */
  hipX: 0.017,
  hipY: 0.138,
  fork: 0.128,
  /**
   * The arm hangs a little out from the shoulder (a person's does: the hands clear the hips), so the
   * elbow, the wrist and the palm are each further from the middle than the joint above.
   */
  elbow: 0.172,
  elbowX: 0.0335,
  wrist: 0.134,
  wristX: 0.0358,
  /** The middle of the palm and the fingertips as the arm hangs. */
  palm: 0.1225,
  palmX: 0.0365,
  fingertips: 0.106,
  knee: 0.074,
  /** The ankle joint: its height, and how far behind the leg's line it lies. */
  ankle: 0.013,
  ankleZ: -0.0015,
  /** The foot, heel to toe, from the leg's line: the ball of the foot is where it rolls at the push. */
  heelZ: -0.0125,
  ballZ: 0.0165,
  toeZ: 0.0255,
} as const;

/**
 * The spine: everything above the waist turns about this point at the small of the back (a
 * bow, a lean, a twist; `qSpine` in the resident shader). Arms, the head and what rides it take the
 * whole turn, legs none, and the trunk and what is worn on it a share by rest height through the
 * band `SPINE_BAND` about the waist, so a bow curves the back instead of tipping a plank.
 */
export const SPINE_PIVOT: V3 = [0, 0.16, -0.004];
export const SPINE_BAND: readonly [number, number] = [0.145, 0.19];

/**
 * Below `HEM_LINE` the cloth on the tail's group hangs from the waist and goes round the legs (hem.ts; the wardrobe's
 * `HEM_Y` is a hair under it); above it is a scarf's end on the chest.
 */
export const HEM_Y = 0.1497;
export const HEM_LINE = HEM_Y + 0.0005;

/**
 * Where a hat sits (the middle of its band, at the top of the brow), four fifths of the way up
 * the head. The residents kit's `HAT_SEAT`; here so the shader can read it.
 */
export const HEAD_CZ = 0.001;
/**
 * The face's landmarks on the head (figure units): the eyes at the middle of the
 * head's height, as a grown face has them. The head's kit builds on them and the resident shader's
 * child's face (materials.ts) reads them.
 */
export const FACE = { eyeX: 0.0066, eyeY: 0.2466, browY: 0.2512, noseY: 0.2404, mouthY: 0.2338 } as const;
export const HAT_SEAT_AT: V3 = [0, FIGURE.chin + (FIGURE.crown - FIGURE.chin) * 0.8, HEAD_CZ];
/** The point inside the head a switched-off beard, mustache or crown of hair folds away to. */
export const HEAD_FOLD: V3 = [0, 0.248, HEAD_CZ];

/** A vertex's share of the spine's turn by its rig group and rest height (the shader's own sum). */
export function spineShare(rig: number, y: number): number {
  const g = Math.floor(rig + 0.5);
  if (g === RIG.none || g === RIG.tail) {
    const u = Math.min(1, Math.max(0, (y - SPINE_BAND[0]) / (SPINE_BAND[1] - SPINE_BAND[0])));
    return u * u * (3 - 2 * u);
  }
  const limb = rigidLimb(g as Rig);
  return limb === RIG.legL || limb === RIG.legR ? 0 : 1;
}

/**
 * Pivots in figure space (feet at y 0, facing +z). Written from `FIGURE`, and the shader's
 * copies are written from these (materials.ts), so the two cannot part.
 */
export const RIG_PIVOTS: Record<Rig, V3> = {
  0: [0, 0, 0],
  // The shoulders, the hips, the back of the head (a braid, a ponytail), the waist (a coat's tails, a
  // skirt's hem, a scarf's ends) and the neck.
  1: [FIGURE.shoulderX, FIGURE.shoulderY, 0],
  2: [-FIGURE.shoulderX, FIGURE.shoulderY, 0],
  3: [FIGURE.hipX, FIGURE.hipY, 0],
  4: [-FIGURE.hipX, FIGURE.hipY, 0],
  5: [0, 0.2445, -0.0165],
  6: [0, FIGURE.waist, 0],
  7: [0, FIGURE.neck, FIGURE.neckZ],
  8: [0, FIGURE.neck, FIGURE.neckZ],
  // P9E0: the elbows and knees (a joint's rings bend about the same pivot as the part below it).
  9: [FIGURE.elbowX, FIGURE.elbow, 0],
  10: [-FIGURE.elbowX, FIGURE.elbow, 0],
  11: [FIGURE.hipX, FIGURE.knee, 0],
  12: [-FIGURE.hipX, FIGURE.knee, 0],
  13: [FIGURE.elbowX, FIGURE.elbow, 0],
  14: [-FIGURE.elbowX, FIGURE.elbow, 0],
  15: [FIGURE.hipX, FIGURE.knee, 0],
  16: [-FIGURE.hipX, FIGURE.knee, 0],
  // The ankles.
  17: [FIGURE.hipX, FIGURE.ankle, FIGURE.ankleZ],
  18: [-FIGURE.hipX, FIGURE.ankle, FIGURE.ankleZ],
};

/**
 * P9E0: the joints of a limb: the group above it (an arm or a leg), the group below it (a forearm or
 * a shin) and the rings between them. The heights are where the body bends. `band` is half the
 * height of the run of rings through the joint: a vertex's share of the bend runs from 0 at its top
 * to 1 at its foot (`jointShare`), so a bent elbow or knee is a curve and not a corner.
 */
export const ELBOW_Y = FIGURE.elbow;
export const KNEE_Y = FIGURE.knee;
export const ELBOW_BAND = 0.01;
export const KNEE_BAND = 0.014;
export const JOINTS = {
  elbowL: { y: ELBOW_Y, band: ELBOW_BAND, upper: RIG.armL, lower: RIG.forearmL, ring: RIG.elbowL },
  elbowR: { y: ELBOW_Y, band: ELBOW_BAND, upper: RIG.armR, lower: RIG.forearmR, ring: RIG.elbowR },
  kneeL: { y: KNEE_Y, band: KNEE_BAND, upper: RIG.legL, lower: RIG.shinL, ring: RIG.kneeL },
  kneeR: { y: KNEE_Y, band: KNEE_BAND, upper: RIG.legR, lower: RIG.shinR, ring: RIG.kneeR },
} as const;
export type Joint = (typeof JOINTS)[keyof typeof JOINTS];

/**
 * P9E0: the limb a group below a joint (or on its rings) belongs to, for rigid limbs; other groups as
 * they are. A foot is its leg's, and a ring's share (`ringShare`) is dropped.
 */
export function rigidLimb(rig: Rig): Rig {
  const g = Math.floor(rig + 0.5);
  for (const j of Object.values(JOINTS)) if (g === j.lower || g === j.ring) return j.upper;
  if (g === RIG.shoeL) return RIG.legL;
  if (g === RIG.shoeR) return RIG.legR;
  return g as Rig;
}

/**
 * How a graded joint is written with no new attribute: a ring vertex's `rig` value is its
 * ring's id plus its share of the bend less a half (kept within `RING_SPAN` of the id, so the id is
 * the value rounded). A plain ring id is a share of a half, as P9E0's single ring was.
 */
export const RING_SPAN = 0.45;
export function ringValue(ring: Rig, share: number): Rig {
  return (ring + Math.min(RING_SPAN, Math.max(-RING_SPAN, share - 0.5))) as Rig;
}
/**
 * How a limb grows out of the trunk: a vertex about a shoulder or a hip that turns with its arm or its leg by a `share`
 * (0 the trunk's, 1 all of it), so the one skin runs from the chest into the sleeve and from the seat into the thigh
 * and bends there instead of opening. Written in `rig` as the limb's group (1 to 4) less up to `LIMB_SPAN`; the group
 * is still the value rounded.
 */
export const LIMB_SPAN = 0.45;
export function limbValue(limb: Rig, share: number): Rig {
  return (limb - LIMB_SPAN * (1 - Math.min(1, Math.max(0, share)))) as Rig;
}
/** A `rig` value's share of its limb's turn (1 for everything of a limb that is not where it grows out). */
export function limbShare(value: number): number {
  const g = rigGroup(value);
  return g >= RIG.armL && g <= RIG.legR ? 1 - (g - value) / LIMB_SPAN : 1;
}
/** Taken off a shoe's value for its collar: that goes halfway between the foot and the shin. */
export const SHOE_COLLAR = 0.25;
/** The middle of the left palm as the arm hangs (the right is its mirror): where a hand holds a thing. */
export const PALM_L: V3 = [FIGURE.palmX, FIGURE.palm, 0.0015];
export const PALM_R: V3 = [-FIGURE.palmX, FIGURE.palm, 0.0015];

/** A `rig` value's group id, and its share of its joint's bend (0 above a joint, 1 below it). */
export function rigGroup(value: number): Rig {
  return Math.floor(value + 0.5) as Rig;
}
export function ringShare(value: number): number {
  const g = rigGroup(value);
  if (g >= RIG.elbowL && g <= RIG.kneeR) return 0.5 + (value - g);
  return (g >= RIG.forearmL && g <= RIG.shinR) || g >= RIG.shoeL ? 1 : 0;
}

/** A height's share of a joint's bend: 0 at the top of its band, 1 at its foot, eased. */
export function jointShare(j: Joint, y: number): number {
  const u = Math.min(1, Math.max(0, (j.y + j.band - y) / (2 * j.band)));
  return u * u * (3 - 2 * u);
}

/**
 * P9E0: a `RigBuilder.rigAt` that puts the vertices at a joint (of the groups either side of it) on
 * the joint's rings, so the two parts meet there whatever the bend. Every vertex within the
 * joint's band, with its share of the bend by its height; above the band it is the upper part's and
 * below it the lower's, whichever the face was given.
 */
export function jointRing(...joints: Joint[]): (p: V3, rig: Rig) => Rig {
  return (p, rig) => {
    for (const j of joints) {
      if (rig !== j.upper && rig !== j.lower) continue;
      const share = jointShare(j, p[1]);
      if (share <= 0.02) return j.upper;
      if (share >= 0.98) return j.lower;
      return ringValue(j.ring, share);
    }
    return rig;
  };
}

export interface Channel {
  hex: number;
  paint?: Paint;
  rig?: Rig;
  /** Darkens a tinted face (a hem, a cuff) by this factor; fixed faces ignore it. */
  shade?: number;
  /** The surface id (surface.ts) written for the face; 0 (plain) when absent. */
  surface?: number;
  /** A fur face whose paint and shade come per vertex from a lathe's tint (soft markings). */
  soft?: boolean;
  /** A tinted face takes this over its tint (a flush on the skin, a lip): white leaves the tint alone. */
  over?: number;
}

/** One ring of a lathed body: height and the two radii (x and z) about the axis. */
export interface LatheRow {
  y: number;
  rx: number;
  rz: number;
}

/** The fur markings at a vertex: `t` blends the main fur (0) to the light fur (1); `shade` darkens. */
export interface SoftPaint {
  t: number;
  shade?: number;
}

export interface LatheOptions {
  /** Rings from top to bottom; a ring with both radii 0 is a pole. */
  rows: LatheRow[];
  seg: number;
  cx?: number;
  cz?: number;
  rig?: Rig;
  /** Slice 0 sits on +z at phase 0. */
  phase?: number;
  /** At the finer make a pole's cap keeps the coarse line (a shoulder's slope) instead of rounding out. */
  plainCaps?: boolean;
  /** Per vertex radius factor (soft bumps, spines). */
  radial?: (i: number, j: number) => number;
  /** Crisp color regions per face (a vest, a hem): a channel, null to skip the face, undefined for soft fur. */
  face?: (i: number, j: number, ang: number) => Channel | null | undefined;
  /**
   * A face cut corner to corner, keeping the half that hangs from its top edge: 1 keeps the
   * half beside the slice before (j - 1), 2 the half beside the slice after (j + 1); 0 the whole
   * face. A hairline that slants from one slice to the next instead of stepping.
   */
  slant?: (i: number, j: number) => 0 | 1 | 2;
  /** Soft fur markings per vertex from its smooth normal and position. */
  tint?: (n: V3, p: V3) => SoftPaint;
  /**
   * Moves each vertex once it is on its ring (a chest flatter in front than at the sides, a
   * calf behind the shin's line, a brow over an eye): a sculpt by place, so the finer make follows
   * the same form on its own rings. A pole stays one point (give every point of a ring at a pole the
   * same place).
   */
  warp?: (p: V3, i: number, j: number) => V3;
  /**
   * Turns a vertex's smooth normal once it is summed (cloth that should light as one piece
   * across two lathes, a crease down a trouser leg). Gets the place and the normal, gives a normal.
   */
  normal?: (p: V3, n: V3) => V3;
}

/** One ring of a lofted skin: its middle on the spine and its half sizes to the side and up. */
export interface LoftRing {
  p: V3;
  rx: number;
  ry: number;
}

export interface LoftOptions {
  rings: LoftRing[];
  seg: number;
  /** The direction every ring's `rx` runs along (unit); +x by default (a spine in the yz plane). */
  side?: V3;
  rig?: Rig;
  /** Radius factor at `u` along the spine (0 to 1) and the angle round it from the top (soft lumps, a flat belly). */
  radial?: (u: number, ang: number) => number;
  /** Crisp regions per face, as a lathe's (ring, slice, the slice's angle from the top). */
  face?: (i: number, j: number, ang: number) => Channel | null | undefined;
  /** Soft markings per vertex from its smooth normal and position. */
  tint?: (n: V3, p: V3) => SoftPaint;
}

/** The angle (radians from the front, -pi to pi) at the middle of a lathe slice. */
function sliceAngle(j: number, seg: number): number {
  const a = ((j + 0.5) / seg) * Math.PI * 2;
  return a > Math.PI ? a - Math.PI * 2 : a;
}

/**
 * How a vertex grows (the `grow` attribute's w): not at all, in with nearness, or shut on a blink; the dark of an eye
 * looks. `edge` (and `curl`, the same on a head of curls) stays where it is and says how the hair lies there: x how
 * far a vertex of the head is from the edge of its hair, y how far from the crown that can be bald, z how thick the
 * hair is (figure units), by which the paint thins the hair and shades the skin under it (facePaint.ts).
 */
export const GROW = { none: 0, near: 1, blink: 2, look: 3, edge: 4, curl: 5 } as const;

/** A Catmull-Rom point between b and c (a and d their neighbors) at u. */
function cr(a: number, b: number, c: number, d: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (3 * b - a - 3 * c + d) * u3);
}

/**
 * A list of numeric tuples made `k` times finer with a smooth curve through the given ones (the
 * originals stay in the list, every k-th; no value overshoots the two it lies between). `pole(i)` says an end tuple is a pole whose radii (the
 * indices in `radii`) mirror through it, so a cap comes out round instead of pointed.
 */
export function refine(
  rows: number[][],
  k: number,
  radii: number[] = [],
  pole?: (row: number[]) => boolean,
): number[][] {
  if (k <= 1 || rows.length < 2) return rows;
  const n = rows.length;
  const ghost = (end: number[], next: number[]): number[] =>
    pole?.(end) ? next.map((v, c) => (radii.includes(c) ? -v : v)) : end.map((v, c) => 2 * v - next[c]!);
  const at = (i: number): number[] =>
    i < 0 ? ghost(rows[0]!, rows[1]!) : i >= n ? ghost(rows[n - 1]!, rows[n - 2]!) : rows[i]!;
  const out: number[][] = [];
  for (let i = 0; i < n - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let m = 0; m < k; m++) {
      if (m === 0) out.push(b);
      else
        out.push(
          b.map((_, x) => {
            // Never past the two points it runs between: a corner of the coarse line (a shoulder)
            // stays where it was instead of swelling out.
            const v = cr(a[x]!, b[x]!, c[x]!, d[x]!, m / k);
            return Math.min(Math.max(b[x]!, c[x]!), Math.max(Math.min(b[x]!, c[x]!), v));
          }),
        );
    }
  }
  out.push(rows[n - 1]!);
  return out;
}

const ta = new Vector3();
const tb = new Vector3();
const tn = new Vector3();
const tmp = new Color();
const over = new Color();

export class RigBuilder {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly paint: number[] = [];
  private readonly rig: number[] = [];
  private readonly surfaces: number[] = [];
  private readonly grows: number[] = [];
  private growNow: [V3 | ((p: V3) => V3), number] | null = null;
  private grew = false;
  private surfaceValue = 0;
  /**
   * The near level's make: lathes, ellipsoids and tubes added while it is 2 (or 3) come out
   * with that many times the rows and slices, on a smooth curve through the coarse ones, so the
   * silhouette and every painted region stay the full level's.
   */
  fine = 1;
  /** The rig group for faces whose channel names none (a hat builds on the head). */
  baseRig: Rig = RIG.none;
  /** P9E0: while set, each vertex's rig group passes through it (a joint's ring, see `jointRing`). */
  rigAt: ((p: V3, rig: Rig) => Rig) | null = null;
  /** P9E0: when set, the parts below a joint are written as the limb above it (rigid limbs, far folk). */
  rigidJoints = false;
  /** Scales the slices (and rings) of the lathes, ellipsoids and tubes added after it set, for far folk. */
  segScale = 1;
  private paintAt: ((p: V3) => SoftPaint | null) | null = null;

  /** While set, vertex normals come from this function (smooth shading) instead of the face. */
  private normalAt: ((p: V3) => V3 | null) | null = null;

  /** The surface id (surface.ts) written for vertices added after this call; 0 is plain. */
  surface(id: number): this {
    this.surfaceValue = id;
    return this;
  }

  /**
   * Vertices added after this call are a small detail of the near level that grows out of
   * `anchor` as the camera comes in (GROW.near), or an eyelid that lies folded at `anchor` and
   * closes on a blink (GROW.blink); null ends it. A function gives each vertex its own anchor. Written as the `grow` attribute (anchor, mode),
   * which the near resident material reads; a geometry with no such vertex carries no attribute.
   */
  grow(anchor: V3 | ((p: V3) => V3) | null, mode: number = GROW.near): this {
    this.growNow = anchor ? [anchor, mode] : null;
    if (anchor) this.grew = true;
    return this;
  }

  /**
   * Moves every vertex added so far (and where each grown detail grows from) through `map`,
   * given its place and its rig group; the normals follow the map (a stretch tilts them). The refit
   * of the wardrobe onto a new body is one of these (kits/residents.ts).
   */
  move(map: (p: V3, rig: number) => V3): this {
    const e = 2e-4;
    for (let v = 0; v < this.rig.length; v++) {
      const rig = this.rig[v]!;
      const p: V3 = [this.pos[v * 3]!, this.pos[v * 3 + 1]!, this.pos[v * 3 + 2]!];
      const q = map(p, rig);
      // Two directions in the surface, mapped: the new normal is square to both.
      tn.set(this.nor[v * 3]!, this.nor[v * 3 + 1]!, this.nor[v * 3 + 2]!);
      ta.set(Math.abs(tn.y) < 0.9 ? 0 : 1, Math.abs(tn.y) < 0.9 ? 1 : 0, 0);
      ta.crossVectors(tn, ta).normalize();
      tb.crossVectors(tn, ta);
      const qa = map([p[0] + ta.x * e, p[1] + ta.y * e, p[2] + ta.z * e], rig);
      const qb = map([p[0] + tb.x * e, p[1] + tb.y * e, p[2] + tb.z * e], rig);
      ta.set(qa[0] - q[0], qa[1] - q[1], qa[2] - q[2]);
      tb.set(qb[0] - q[0], qb[1] - q[1], qb[2] - q[2]);
      ta.cross(tb);
      if (ta.lengthSq() > 0) {
        ta.normalize();
        this.nor[v * 3] = ta.x;
        this.nor[v * 3 + 1] = ta.y;
        this.nor[v * 3 + 2] = ta.z;
      }
      this.pos[v * 3] = q[0];
      this.pos[v * 3 + 1] = q[1];
      this.pos[v * 3 + 2] = q[2];
      const g = map([this.grows[v * 4]!, this.grows[v * 4 + 1]!, this.grows[v * 4 + 2]!], rig);
      this.grows[v * 4] = g[0];
      this.grows[v * 4 + 1] = g[1];
      this.grows[v * 4 + 2] = g[2];
    }
    return this;
  }

  /**
   * While set, vertices take their normal from this function (a patch laid on a smooth body
   * shades with it, so no seam shows); null goes back to each face's own normal.
   */
  shadeAs(normal: ((p: V3) => V3 | null) | null): this {
    this.normalAt = normal;
    return this;
  }

  /** How strong a channel's `over` is at a point (0 none, 1 whole); whole everywhere when null. */
  washAt: ((p: V3) => number) | null = null;

  get triangles(): number {
    return this.pos.length / 9;
  }

  tri(a: V3, b: V3, c: V3, ch: Channel, outward?: V3): this {
    ta.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    tb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    tn.crossVectors(ta, tb);
    if (tn.lengthSq() === 0) return this;
    if (outward && tn.x * outward[0] + tn.y * outward[1] + tn.z * outward[2] < 0) {
      [b, c] = [c, b];
      tn.negate();
    }
    tn.normalize();
    for (const p of [a, b, c]) {
      let paint: number = ch.paint ?? PAINT.fixed;
      let shade = ch.shade;
      if (ch.soft && this.paintAt) {
        const sp = this.paintAt(p);
        if (sp) {
          paint = PAINT.fur + sp.t;
          shade = sp.shade;
        }
      }
      tmp.setHex(paint === PAINT.fixed ? ch.hex : 0xffffff);
      if (paint !== PAINT.fixed && shade !== undefined) tmp.multiplyScalar(shade);
      if (paint !== PAINT.fixed && ch.over !== undefined) {
        // A wash over the tint, thinning to nothing at the rim where the builder says so (`washAt`).
        const k = this.washAt ? this.washAt(p) : 1;
        over.setHex(ch.over);
        tmp.r *= 1 + (over.r - 1) * k;
        tmp.g *= 1 + (over.g - 1) * k;
        tmp.b *= 1 + (over.b - 1) * k;
      }
      this.pos.push(p[0], p[1], p[2]);
      if (this.growNow) {
        const from = typeof this.growNow[0] === 'function' ? this.growNow[0](p) : this.growNow[0];
        this.grows.push(from[0], from[1], from[2], this.growNow[1]);
      } else this.grows.push(p[0], p[1], p[2], 0);
      const n = this.normalAt?.(p);
      if (n) this.nor.push(n[0], n[1], n[2]);
      else this.nor.push(tn.x, tn.y, tn.z);
      this.col.push(tmp.r, tmp.g, tmp.b);
      this.paint.push(paint);
      const rig = ch.rig ?? this.baseRig;
      const at = this.rigAt ? this.rigAt(p, rig) : rig;
      // (Of the trunk and of what hangs, the fraction says what is worn: it stays.)
      const loose = at < RIG.armL - 0.5 || (at > RIG.tail - 0.5 && at < RIG.tail + 0.5);
      this.rig.push(this.rigidJoints && !loose ? rigidLimb(at) : at);
      this.surfaces.push(ch.surface ?? this.surfaceValue);
    }
    return this;
  }

  quad(a: V3, b: V3, c: V3, d: V3, ch: Channel, outward?: V3): this {
    return this.tri(a, b, c, ch, outward).tri(a, c, d, ch, outward);
  }

  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, ch: Channel): this {
    this.quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1], ch, [0, 1, 0]);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], ch, [0, -1, 0]);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], ch, [0, 0, 1]);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], ch, [0, 0, -1]);
    this.quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], ch, [1, 0, 0]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], ch, [-1, 0, 0]);
    return this;
  }

  /**
   * A lathed ellipsoid: `seg` slices around y (slice 0 centered on +z when `phase` is 0) and
   * `rings` bands from top to bottom. `pick` chooses the channel per face from its mean direction,
   * so one body can carry a vest band, a light belly and a dark cap (null skips the face).
   */
  ellipsoid(
    c: V3,
    r: V3,
    seg: number,
    rings: number,
    pick: (nx: number, ny: number, nz: number, ring: number) => Channel | null,
    phase = Math.PI / seg,
    top = 0,
    bottom = Math.PI,
  ): this {
    const fine = this.fine;
    seg = this.slices(seg) * fine;
    rings = this.slices(rings, 1, true) * fine;
    this.normalAt = (p) => {
      const x = (p[0] - c[0]) / (r[0] * r[0]);
      const y = (p[1] - c[1]) / (r[1] * r[1]);
      const z = (p[2] - c[2]) / (r[2] * r[2]);
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      return [x / l, y / l, z / l];
    };
    const at = (t: number, p: number): V3 => [
      c[0] + r[0] * Math.sin(t) * Math.sin(p),
      c[1] + r[1] * Math.cos(t),
      c[2] + r[2] * Math.sin(t) * Math.cos(p),
    ];
    for (let i = 0; i < rings; i++) {
      const t0 = top + ((bottom - top) * i) / rings;
      const t1 = top + ((bottom - top) * (i + 1)) / rings;
      const tm = (t0 + t1) / 2;
      for (let j = 0; j < seg; j++) {
        const p0 = (j / seg) * Math.PI * 2 + phase;
        const p1 = ((j + 1) / seg) * Math.PI * 2 + phase;
        const pm = (p0 + p1) / 2;
        const out: V3 = [Math.sin(tm) * Math.sin(pm), Math.cos(tm), Math.sin(tm) * Math.cos(pm)];
        const ch = pick(out[0], out[1], out[2], Math.floor(i / fine));
        if (!ch) continue;
        const a = at(t0, p0);
        const b = at(t0, p1);
        const cc = at(t1, p1);
        const d = at(t1, p0);
        if (t0 <= 0.0001) this.tri(a, cc, d, ch, out);
        else if (t1 >= Math.PI - 0.0001) this.tri(a, b, cc, ch, out);
        else this.quad(a, b, cc, d, ch, out);
      }
    }
    this.normalAt = null;
    return this;
  }

  /** A floor for the slices of everything added after it is set (rounder hats and hems). */
  segMin = 0;

  private slices(n: number, min = 3, ring = false): number {
    if (this.segScale >= 1) return ring ? n : Math.max(n, this.segMin);
    return Math.max(min, Math.round(n * this.segScale));
  }

  /**
   * A smooth lathed body from rings of elliptical radii (a torso, a head, a limb, a hat). Normals
   * are averaged over the faces that share a vertex, so no facet shows; markings come per vertex
   * (`tint`, blended in the shader between the fur tints) and crisp regions per face (`face`).
   */
  lathe(o: LatheOptions): this {
    const k = this.fine;
    const seg0 = this.slices(o.seg);
    const seg = seg0 * k;
    const rows: LatheRow[] =
      k > 1
        ? refine(
            o.rows.map((r) => [r.y, r.rx, r.rz]),
            k,
            [1, 2],
            o.plainCaps ? undefined : (r) => r[1] === 0 && r[2] === 0,
          ).map(([y, rx, rz]) => ({ y: y!, rx: rx!, rz: rz! }))
        : o.rows;
    // The coarse grid's bump at a fine vertex (between its corners), so soft bumps stay where they were.
    const radial = (i: number, j: number): number => {
      if (!o.radial) return 1;
      if (k === 1) return o.radial(i, j);
      const i0 = Math.floor(i / k);
      const j0 = Math.floor(j / k);
      const i1 = Math.min(o.rows.length - 1, i0 + 1);
      const j1 = (j0 + 1) % seg0;
      const u = i / k - i0;
      const v = j / k - j0;
      const top = o.radial(i0, j0) * (1 - v) + o.radial(i0, j1) * v;
      const low = o.radial(i1, j0) * (1 - v) + o.radial(i1, j1) * v;
      return top * (1 - u) + low * u;
    };
    const cx = o.cx ?? 0;
    const cz = o.cz ?? 0;
    const phase = o.phase ?? 0;
    const rig = o.rig ?? this.baseRig;
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const grid: V3[][] = rows.map((r, i) =>
      Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2 + phase;
        const f = radial(i, j);
        const p: V3 = [cx + r.rx * f * Math.sin(a), r.y, cz + r.rz * f * Math.cos(a)];
        return o.warp ? o.warp(p, i / k, j / k) : p;
      }),
    );
    const sums = new Map<string, Vector3>();
    const faces: { a: V3; b: V3; c: V3; d: V3; i: number; j: number; n: V3 }[] = [];
    const add = (p: V3, n: Vector3): void => {
      const k = key(p);
      const v = sums.get(k);
      if (v) v.add(n);
      else sums.set(k, n.clone());
    };
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a = grid[i]![j]!;
        const b = grid[i]![j1]!;
        const c = grid[i + 1]![j1]!;
        const d = grid[i + 1]![j]!;
        const n = new Vector3().crossVectors(
          new Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]),
          new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
        );
        n.add(
          new Vector3().crossVectors(
            new Vector3(b[0] - c[0], b[1] - c[1], b[2] - c[2]),
            new Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2]),
          ),
        );
        for (const p of [a, b, c, d]) add(p, n);
        faces.push({ a, b, c, d, i, j, n: [n.x, n.y, n.z] });
      }
    }
    const normals = new Map<string, V3>();
    for (const [k, v] of sums) {
      v.normalize();
      normals.set(k, [v.x, v.y, v.z]);
    }
    const turn = o.normal;
    this.normalAt = turn
      ? (p) => {
          const n = normals.get(key(p));
          return n ? turn(p, n) : null;
        }
      : (p) => normals.get(key(p)) ?? null;
    const tint = o.tint;
    if (tint) {
      const tints = new Map<string, SoftPaint>();
      for (const row of grid)
        for (const p of row) {
          const k = key(p);
          const n = normals.get(k);
          if (n && !tints.has(k)) tints.set(k, tint(n, p));
        }
      this.paintAt = (p) => tints.get(key(p)) ?? null;
    }
    const soft: Channel = { hex: 0xffffff, paint: PAINT.fur, soft: true, rig };
    for (const f of faces) {
      const fi = Math.floor(f.i / k);
      const fj = Math.floor(f.j / k);
      let ch: Channel | null | undefined = o.face ? o.face(fi, fj, sliceAngle(fj, seg0)) : undefined;
      if (ch === null) continue;
      ch = ch ? { ...ch, rig: ch.rig ?? rig } : soft;
      const cut = o.slant ? o.slant(fi, fj) : 0;
      if (cut) {
        // Where this (finer) face lies in the cut one: whole above the slant, halved on it, gone below.
        const along = f.j - fj * k;
        const down = f.i - fi * k + (cut === 1 ? along : k - 1 - along);
        if (down > k - 1) continue;
        if (down === k - 1) {
          this.tri(f.a, f.b, cut === 1 ? f.d : f.c, ch, f.n);
          continue;
        }
      }
      const same = (p: V3, q: V3): boolean => key(p) === key(q);
      if (same(f.a, f.b)) this.tri(f.a, f.c, f.d, ch, f.n);
      else if (same(f.c, f.d)) this.tri(f.a, f.b, f.c, ch, f.n);
      else this.quad(f.a, f.b, f.c, f.d, ch, f.n);
    }
    this.normalAt = null;
    this.paintAt = null;
    return this;
  }

  /**
   * A smooth low dome sitting on a surface: its middle `c`, the surface's unit normal `n`, a
   * unit direction `u` across it, the half sizes along `u` and across it, and its height along `n`.
   * A bead of an eye, a button, a cheek. `rings` bands from the top to the rim (not scaled by `fine`).
   */
  dome(
    c: V3,
    n: V3,
    u: V3,
    ru: number,
    rv: number,
    h: number,
    seg: number,
    rings: number,
    chs: Channel | ((ring: number) => Channel),
  ): this {
    const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const normals = new Map<string, V3>();
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const at = (r: number, j: number): V3 => {
      const t = (r / rings) * (Math.PI / 2);
      const a = (j / seg) * Math.PI * 2;
      const [su, sv, sn] = [Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a), Math.cos(t)];
      const p: V3 = [
        c[0] + u[0] * ru * su + v[0] * rv * sv + n[0] * h * sn,
        c[1] + u[1] * ru * su + v[1] * rv * sv + n[1] * h * sn,
        c[2] + u[2] * ru * su + v[2] * rv * sv + n[2] * h * sn,
      ];
      const [ku, kv, kn] = [su / ru, sv / rv, sn / Math.max(h, 1e-5)];
      const nn: V3 = [
        u[0] * ku + v[0] * kv + n[0] * kn,
        u[1] * ku + v[1] * kv + n[1] * kn,
        u[2] * ku + v[2] * kv + n[2] * kn,
      ];
      const l = Math.sqrt(nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2]) || 1;
      normals.set(key(p), [nn[0] / l, nn[1] / l, nn[2] / l]);
      return p;
    };
    this.normalAt = (p) => normals.get(key(p)) ?? null;
    for (let r = 0; r < rings; r++) {
      const ch = typeof chs === 'function' ? chs(r) : chs;
      for (let j = 0; j < seg; j++) {
        const a = at(r, j);
        const b = at(r, j + 1);
        const cc = at(r + 1, j + 1);
        const d = at(r + 1, j);
        if (r === 0) this.tri(a, cc, d, ch, n);
        else this.quad(a, b, cc, d, ch, n);
      }
    }
    this.normalAt = null;
    return this;
  }

  /**
   * A smooth skin over rings along a spine (an animal's barrel, a neck, a leaf of an ear): each
   * ring an ellipse about its point, `ry` along the spine's own up and `rx` to the side. The spine
   * lies in a plane (the animal's middle, by default), so `side` is the same for every ring. Slice 0
   * is at the top; a ring with both radii 0 is a pole. Normals, markings and regions as `lathe`.
   */
  loft(o: LoftOptions): this {
    const k = this.fine;
    const seg0 = this.slices(o.seg);
    const seg = seg0 * k;
    const rings: LoftRing[] =
      k > 1
        ? refine(
            o.rings.map((r) => [r.p[0], r.p[1], r.p[2], r.rx, r.ry]),
            k,
            [3, 4],
            (r) => r[3] === 0 && r[4] === 0,
          ).map((r) => ({ p: [r[0]!, r[1]!, r[2]!], rx: r[3]!, ry: r[4]! }))
        : o.rings;
    const side = o.side ?? [1, 0, 0];
    const n = rings.length;
    const radial = (i: number, a: number): number => o.radial?.(i / (n - 1 || 1), a) ?? 1;
    const grid: V3[][] = rings.map((r, i) => {
      const q = rings[Math.min(n - 1, i + 1)]!.p;
      const b = rings[Math.max(0, i - 1)]!.p;
      const t = new Vector3(q[0] - b[0], q[1] - b[1], q[2] - b[2]).normalize();
      const up = new Vector3().crossVectors(t, new Vector3(side[0], side[1], side[2])).normalize();
      return Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2;
        const f = radial(i, a);
        const cu = Math.cos(a) * r.ry * f;
        const cs = Math.sin(a) * r.rx * f;
        return [
          r.p[0] + up.x * cu + side[0] * cs,
          r.p[1] + up.y * cu + side[1] * cs,
          r.p[2] + up.z * cu + side[2] * cs,
        ] as V3;
      });
    });
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    const sums = new Map<string, Vector3>();
    const faces: { a: V3; b: V3; c: V3; d: V3; i: number; j: number; n: V3 }[] = [];
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const j1 = (j + 1) % seg;
        const a = grid[i]![j]!;
        const b = grid[i]![j1]!;
        const c = grid[i + 1]![j1]!;
        const d = grid[i + 1]![j]!;
        const fn = new Vector3().crossVectors(
          new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]),
          new Vector3(d[0] - b[0], d[1] - b[1], d[2] - b[2]),
        );
        // Outward: away from the spine between the two rings.
        const m0 = rings[i]!.p;
        const m1 = rings[i + 1]!.p;
        const out = new Vector3(
          (a[0] + b[0] + c[0] + d[0]) / 4 - (m0[0] + m1[0]) / 2,
          (a[1] + b[1] + c[1] + d[1]) / 4 - (m0[1] + m1[1]) / 2,
          (a[2] + b[2] + c[2] + d[2]) / 4 - (m0[2] + m1[2]) / 2,
        );
        if (fn.dot(out) < 0) fn.negate();
        for (const p of [a, b, c, d]) {
          const v = sums.get(key(p));
          if (v) v.add(fn);
          else sums.set(key(p), fn.clone());
        }
        faces.push({ a, b, c, d, i, j, n: [fn.x, fn.y, fn.z] });
      }
    }
    const normals = new Map<string, V3>();
    for (const [kk, v] of sums) {
      v.normalize();
      normals.set(kk, [v.x, v.y, v.z]);
    }
    this.normalAt = (p) => normals.get(key(p)) ?? null;
    if (o.tint) {
      const tint = o.tint;
      const tints = new Map<string, SoftPaint>();
      for (const row of grid)
        for (const p of row) {
          const kk = key(p);
          const nn = normals.get(kk);
          if (nn && !tints.has(kk)) tints.set(kk, tint(nn, p));
        }
      this.paintAt = (p) => tints.get(key(p)) ?? null;
    }
    const rig = o.rig ?? RIG.none;
    const soft: Channel = { hex: 0xffffff, paint: PAINT.fur, soft: true, rig };
    for (const f of faces) {
      const fi = Math.floor(f.i / k);
      const fj = Math.floor(f.j / k);
      let ch: Channel | null | undefined = o.face
        ? o.face(fi, fj, ((fj + 0.5) / seg0) * Math.PI * 2)
        : undefined;
      if (ch === null) continue;
      ch = ch ? { ...ch, rig: ch.rig ?? rig } : soft;
      const same = (p: V3, q: V3): boolean => key(p) === key(q);
      if (same(f.a, f.b)) this.tri(f.a, f.c, f.d, ch, f.n);
      else if (same(f.c, f.d)) this.tri(f.a, f.b, f.c, ch, f.n);
      else this.quad(f.a, f.b, f.c, f.d, ch, f.n);
    }
    this.normalAt = null;
    this.paintAt = null;
    return this;
  }

  /** An octahedron stretched to radii r: the cheapest rounded nub (8 faces). */
  nub(c: V3, r: V3, ch: Channel): this {
    // At the near make a nub is the round thing it stands for (a bobble, a clasp, a knot).
    if (this.fine > 1) return this.ellipsoid(c, r, 4, 2, () => ch);
    const px: V3 = [c[0] + r[0], c[1], c[2]];
    const nx: V3 = [c[0] - r[0], c[1], c[2]];
    const py: V3 = [c[0], c[1] + r[1], c[2]];
    const ny: V3 = [c[0], c[1] - r[1], c[2]];
    const pz: V3 = [c[0], c[1], c[2] + r[2]];
    const nz: V3 = [c[0], c[1], c[2] - r[2]];
    for (const [a, b, y] of [
      [px, pz, py],
      [pz, nx, py],
      [nx, nz, py],
      [nz, px, py],
      [px, pz, ny],
      [pz, nx, ny],
      [nx, nz, ny],
      [nz, px, ny],
    ] as const) {
      const out: V3 = [
        a[0] + b[0] + y[0] - 3 * c[0],
        a[1] + b[1] + y[1] - 3 * c[1],
        a[2] + b[2] + y[2] - 3 * c[2],
      ];
      this.tri(a, b, y, ch, out);
    }
    return this;
  }

  /**
   * A tapered tube along a polyline (for tails and ear tips): `n` sides, radius per point.
   * Cheap and good for curls.
   */
  tube(points: V3[], radii: number[], n: number, chs: Channel | ((i: number) => Channel)): this {
    n = this.slices(n) * this.fine;
    // A bent or tapering tube takes the finer make along its length too.
    const along = this.fine > 1 && (points.length > 2 || radii.some((r) => r <= 0.0001)) ? this.fine : 1;
    if (along > 1) {
      const fineRows = refine(
        points.map((p, i) => [p[0], p[1], p[2], radii[i]!]),
        along,
        [3],
        (r) => r[3]! <= 0.0001,
      );
      // A pole's mirror is for the radius alone: the path runs straight on through the tip.
      const path = refine(
        points.map((p) => [p[0], p[1], p[2]]),
        along,
      );
      points = path.map((p) => [p[0]!, p[1]!, p[2]!] as V3);
      radii = fineRows.map((r) => r[3]!);
    }
    const frames: { p: V3; u: V3; v: V3 }[] = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i]!;
      const q = points[Math.min(points.length - 1, i + 1)]!;
      const o = points[Math.max(0, i - 1)]!;
      const t = new Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize();
      const ref = Math.abs(t.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      const u = new Vector3().crossVectors(t, ref).normalize();
      const v = new Vector3().crossVectors(t, u).normalize();
      frames.push({ p, u: [u.x, u.y, u.z], v: [v.x, v.y, v.z] });
    }
    const ring = (i: number, k: number): V3 => {
      const f = frames[i]!;
      const a = (k / n) * Math.PI * 2;
      const r = radii[i]!;
      return [
        f.p[0] + (f.u[0] * Math.cos(a) + f.v[0] * Math.sin(a)) * r,
        f.p[1] + (f.u[1] * Math.cos(a) + f.v[1] * Math.sin(a)) * r,
        f.p[2] + (f.u[2] * Math.cos(a) + f.v[2] * Math.sin(a)) * r,
      ];
    };
    const normals = new Map<string, V3>();
    const key = (p: V3): string => `${p[0].toFixed(5)},${p[1].toFixed(5)},${p[2].toFixed(5)}`;
    for (let i = 0; i < points.length; i++) {
      for (let k = 0; k <= n; k++) {
        const p = ring(i, k);
        const f = frames[i]!;
        const d: V3 = [p[0] - f.p[0], p[1] - f.p[1], p[2] - f.p[2]];
        const l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        if (l > 1e-6) normals.set(key(p), [d[0] / l, d[1] / l, d[2] / l]);
      }
    }
    this.normalAt = (p) => normals.get(key(p)) ?? null;
    for (let i = 0; i < points.length - 1; i++) {
      const ch = typeof chs === 'function' ? chs(Math.floor(i / along)) : chs;
      for (let k = 0; k < n; k++) {
        const a = ring(i, k);
        const b = ring(i, k + 1);
        const c = ring(i + 1, k + 1);
        const d = ring(i + 1, k);
        const m = frames[i]!.p;
        const mid: V3 = [(a[0] + c[0]) / 2 - m[0], (a[1] + c[1]) / 2 - m[1], (a[2] + c[2]) / 2 - m[2]];
        if (radii[i + 1]! <= 0.0001) this.tri(a, b, c, ch, mid);
        else if (radii[i]! <= 0.0001) this.tri(a, c, d, ch, mid);
        else this.quad(a, b, c, d, ch, mid);
      }
    }
    this.normalAt = null;
    return this;
  }

  /**
   * Emits the geometry with baked occlusion (darker toward the feet and on undersides) and the
   * `paint`, `rig` and `glow` attributes. `height` is the figure height the occlusion fades over.
   * With `tints`, the paint channels are baked into the vertex colors (and paint reads 0), for
   * still figures drawn with the plain kit material.
   */
  build(height = 0.3, tints?: { cloth: number; fur: number; furLight: number }): BufferGeometry {
    const colors = this.col.slice();
    const paint = this.paint.slice();
    if (tints) {
      const by = [0xffffff, tints.cloth, tints.fur, tints.furLight];
      const mix = new Color();
      for (let v = 0; v < paint.length; v++) {
        if (paint[v] === PAINT.fixed) continue;
        const pv = paint[v]!;
        if (pv > PAINT.fur && pv < PAINT.furLight)
          tmp.setHex(by[2]!).lerp(mix.setHex(by[3]!), pv - PAINT.fur);
        // A still figure wears its switched hair, a rolled sleeve and no waistcoat; a far one's
        // legs are its shirt's cloth a good deal darker.
        else if (pv === PAINT.legsFar) tmp.setHex(by[1]!).multiplyScalar(0.5);
        else if (pv >= PAINT.beard)
          tmp.setHex(pv === PAINT.vest ? by[1]! : pv === PAINT.sleeve ? by[2]! : by[3]!);
        else tmp.setHex(by[pv]!);
        colors[v * 3] = colors[v * 3]! * tmp.r;
        colors[v * 3 + 1] = colors[v * 3 + 1]! * tmp.g;
        colors[v * 3 + 2] = colors[v * 3 + 2]! * tmp.b;
        paint[v] = PAINT.fixed;
      }
    }
    for (let v = 0; v < this.paint.length; v++) {
      const y = this.pos[v * 3 + 1]!;
      const ny = this.nor[v * 3 + 1]!;
      let k = 0.8 + 0.2 * Math.min(1, Math.max(0, y / (height * 0.45)));
      if (ny > 0.5) k *= 1.04;
      if (ny < -0.5) k *= 0.8;
      for (let c = 0; c < 3; c++) colors[v * 3 + c] = Math.min(1, colors[v * 3 + c]! * k);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new Float32BufferAttribute(colors, 3));
    g.setAttribute('paint', new Float32BufferAttribute(paint, 1));
    g.setAttribute('rig', new Float32BufferAttribute(this.rig, 1));
    g.setAttribute('glow', new Float32BufferAttribute(new Float32Array(this.paint.length), 1));
    // The surface attribute, so rigged pieces merge and batch with kit geometry (geometry.ts).
    // Each channel's id (0, plain, unless set); V2A: `surface(id)` sets the default for later parts.
    g.setAttribute('surface', new Uint8BufferAttribute(Uint8Array.from(this.surfaces), 1));
    // The near level's small details (where each grows from, and how).
    if (this.grew) g.setAttribute('grow', new Float32BufferAttribute(this.grows, 4));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}
