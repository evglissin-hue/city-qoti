// A villager's body below the head: the trunk in its shirt, arms, hands, legs and shoes, at every level of detail.
import { type V3 } from '../geometry';
import {
  type Channel,
  FIGURE,
  HEAD_CZ,
  jointRing,
  JOINTS,
  PAINT,
  RIG,
  RIG_PIVOTS,
  type RigBuilder,
} from '../rig';
import { SURFACE } from '../surface';
import {
  apex,
  ARM_RINGS,
  ARM_SLEEVE,
  ARM_TIP,
  ARM_TOP,
  ARM_WRIST,
  armLine,
  ARMS,
  BELT,
  bodyNormal,
  BONE,
  BRASS,
  CHILD_HEAD,
  CHILD_HEAD_ROUND,
  cloth,
  coarse,
  ease,
  fixed,
  formAt,
  formRows,
  hair,
  hairTint,
  HIP_X,
  LEG_HEM,
  LEG_RINGS,
  LEG_TOP,
  LEGS,
  lerpAt,
  type Make,
  onBody,
  onRig,
  ringPoint,
  sculpt,
  seatSculpt,
  shaded,
  SHOE,
  SHOES,
  skin,
  SOLE,
  TORSO,
  TORSO_BELT,
  TORSO_SEG,
} from './figureForm';
import { type HairStyle } from './people';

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
export function body(b: RigBuilder, mk: Make): void {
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

/**
 * What a tailor would put on: a collar, a placket with buttons, a buckle, a cuff where the sleeve is
 * rolled, and the lines of the fingers on the back of the hand.
 */
export function tailoring(b: RigBuilder): void {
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
export function buildSimple(b: RigBuilder, long: boolean, pair = false, child = false): void {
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
export function buildDot(b: RigBuilder, pair = false): void {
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
