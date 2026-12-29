// A villager's head: the skull and the face, the heads of hair, beards.
import { type V3 } from '../geometry';
import {
  type Channel,
  FACE,
  GROW,
  HEAD_CZ,
  type LatheRow,
  PAINT,
  refine,
  RIG,
  type RigBuilder,
} from '../rig';
import {
  apex,
  bump,
  CHIN_Y,
  cross,
  CROWN_Y,
  ease,
  fixed,
  type Form,
  form,
  formAt,
  type FormRow,
  formRows,
  hair,
  INK,
  lerpAt,
  type Make,
  making,
  onRig,
  ringPoint,
  sculpt,
  shaded,
  skin,
} from './figureForm';
import { faceRelief, FEATURES, headMesh, type HeadMesh, lipEdges, NECK_SLICE } from './headForm';
import { type HairStyle } from './people';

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
  let g = skullGrids.get(making.near);
  if (!g) {
    const k = making.near ? 2 : 1;
    const rows = skullRows(k);
    const seg = HEAD_SEG * k;
    g = rows.map((r) =>
      Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2;
        return (making.near ? nearWarp : skullWarp)([r[1]! * Math.sin(a), r[0]!, r[2]! * Math.cos(a)]);
      }),
    );
    skullGrids.set(making.near, g);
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

/**
 * The head: the skull and face in skin, the hair as a shell of locks over it, and what grows on a
 * chin.
 */
/** What the blood does under the skin of a cheek, a nose and a lip, over whatever tone it has. */
const FLUSH = 0xffbfae;

export function head(b: RigBuilder, style: HairStyle, mk: Make): void {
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
        const bare = edge < rings[i + 1]! + (cut.loose ? 0.4 : cut.lumps ? 1.2 : 1.1);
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
export function face(b: RigBuilder): void {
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
