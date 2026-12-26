// A villager's hands, grown out of the forearm's last ring as part of the one skin (oneSkin.ts): up close a palm, four
// fingers in an easy curl and a thumb; at the full level a mitten with a thumb, in the same pose. They hang turned in
// (`HAND_TURN`), and the shader closes, opens, tips and turns them (hands.ts, where the fingers' joints are).
import { type V3 } from '../geometry';
import { type Rig } from '../rig';
import { FINGERS, HAND, handAxes, handPoint } from '../hands';
import { ease, shaded, skin } from './figureForm';
import { knot, type Knot, type OneSkin } from './oneSkin';

/** Rings of a palm: [height, half its breadth to the thumb's side and to the little finger's, half its thickness at the back and in the palm]. */
type PalmRing = readonly [y: number, thumb: number, little: number, back: number, palm: number];
const PALM: Readonly<Record<'heel' | 'ball' | 'middle' | 'knuckles', PalmRing>> = {
  heel: [0.1306, 0.0046, 0.0046, 0.0027, 0.003],
  ball: [0.1262, 0.0055, 0.0056, 0.0023, 0.0029],
  middle: [0.122, 0.006, 0.0059, 0.0021, 0.0024],
  knuckles: [0.1188, 0.0061, 0.0058, 0.0021, 0.0019],
};

const mirror = (p: V3, side: number): V3 => (side > 0 ? p : [-p[0], p[1], p[2]]);

/** A palm's ring by twelfths: 0 the thumb's side, 3 the back, 6 the little finger's side, 9 the palm. */
function palmPoint([y, thumb, little, back, palm]: PalmRing, slot: number, thick = 1): V3 {
  const a = (slot * Math.PI) / 6;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const bend = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.85;
  return handPoint(y, bend(c) * (c > 0 ? thumb : little) * thick, bend(s) * (s > 0 ? back : palm) * thick);
}

/** A round of six about a finger's bone at a point of it: toward the thumb by the back, and round by the palm. */
function round(
  at: V3,
  dir: Readonly<V3>,
  flat: Readonly<V3>,
  wide: number,
  deep: number,
  from: number,
): V3[] {
  // `flat` runs across the finger; the other way, out of its back, is square to it and to the bone.
  const out: V3 = [
    flat[1] * dir[2] - flat[2] * dir[1],
    flat[2] * dir[0] - flat[0] * dir[2],
    flat[0] * dir[1] - flat[1] * dir[0],
  ];
  return Array.from({ length: 6 }, (_, i) => {
    const a = from + (i * Math.PI) / 3;
    const [c, s] = [Math.cos(a) * wide, Math.sin(a) * deep];
    return [0, 1, 2].map((k) => at[k]! + flat[k]! * c + out[k]! * s) as V3;
  });
}

/** The near hand, from the wrist's ring of twelve. */
export function nearHand(s: OneSkin, wrist: readonly Knot[], side: 1 | -1, rig: Rig): void {
  const { across, back } = handAxes();
  const ring = (r: PalmRing): Knot[] => wrist.map((_, i) => knot(mirror(palmPoint(r, i), side), rig));
  const heel = ring(PALM.heel);
  const ball = ring(PALM.ball);
  const middle = ring(PALM.middle);
  s.band(wrist, heel, skin);
  // The thumb's root is a hole in the hand's near side, two faces wide.
  s.band(heel, ball, (j) => (j === 0 || j === 11 ? null : skin));
  s.band(ball, middle, skin);

  // The knuckles: five posts across the back and five across the palm with a corner between each two, a corner at
  // either side.
  const [y, , , thickBack, thickPalm] = PALM.knuckles;
  const edge = (f: number): number =>
    f === 0
      ? FINGERS[0]!.at + FINGERS[0]!.wide
      : f === 4
        ? FINGERS[3]!.at - FINGERS[3]!.wide
        : (FINGERS[f - 1]!.at + FINGERS[f]!.at) / 2;
  const web = (f: number): number =>
    f === 0 ? FINGERS[0]!.y : f === 4 ? FINGERS[3]!.y : (FINGERS[f - 1]!.y + FINGERS[f]!.y) / 2 - 0.0004;
  const k = (h: number, u: number, v: number): Knot => knot(mirror(handPoint(h, u, v), side), rig);
  const posts = [0, 1, 2, 3, 4].map((f) => ({
    back: k(web(f), edge(f), thickBack * (f === 0 || f === 4 ? 0.62 : 0.72)),
    palm: k(web(f), edge(f), -thickPalm * (f === 0 || f === 4 ? 0.62 : 0.8)),
  }));
  const mids = FINGERS.map((f) => ({
    back: k(f.y + 0.0003, f.at, thickBack),
    palm: k(f.y - 0.0004, f.at, -thickPalm),
  }));
  const ends = [k(FINGERS[0]!.y, edge(0) + 0.0003, 0), k(FINGERS[3]!.y, edge(4) - 0.0003, 0)] as const;
  void y;
  const over = posts.flatMap((p, f) => (f < 4 ? [p.back, mids[f]!.back] : [p.back]));
  const under = posts.flatMap((p, f) => (f < 4 ? [p.palm, mids[f]!.palm] : [p.palm])).reverse();
  s.zip(middle, [ends[0], ...over, ends[1], ...under], skin);

  FINGERS.forEach((f, i) => {
    const [a, c] = [posts[i]!, posts[i + 1]!];
    const root = [a.back, mids[i]!.back, c.back, c.palm, mids[i]!.palm, a.palm];
    // Along its three bones, each bent further toward the palm than the last.
    let at = handPoint(f.y, f.at, 0);
    let last: Knot[] | null = null;
    f.bones.forEach((long, b) => {
      const bend = f.curl[b]!;
      const dir: V3 = [-back[0] * Math.sin(bend), -Math.cos(bend), -back[2] * Math.sin(bend)];
      const next: V3 = [at[0] + dir[0] * long, at[1] + dir[1] * long, at[2] + dir[2] * long];
      const lay = (t: number, thin: number, tilt: V3): void => {
        const p: V3 = [at[0] + dir[0] * long * t, at[1] + dir[1] * long * t, at[2] + dir[2] * long * t];
        const now = round(p, tilt, across, f.wide * thin, f.wide * thin * 1.04, Math.PI / 6).map((q) =>
          knot(mirror(q, side), rig),
        );
        if (last) s.band(last, now, skin);
        else if (i === 0) s.zip([ends[0], ...root], now, skin);
        else if (i === 3)
          s.zip([root[0]!, root[1]!, root[2]!, ends[1], root[3]!, root[4]!, root[5]!], now, skin);
        else s.band(root, now, skin);
        last = now;
      };
      if (b === 0) lay(0.22, 1, dir);
      // At a joint the ring lies halfway between the two bones' own.
      const after = b < 2 ? (bend + f.curl[b + 1]!) / 2 : bend;
      const tilt: V3 = [-back[0] * Math.sin(after), -Math.cos(after), -back[2] * Math.sin(after)];
      if (b < 2) lay(1, b === 0 ? 1 : 0.94, tilt);
      else {
        lay(0.72, 0.8, dir);
        s.cap(last!, knot(mirror(next, side), rig), shaded(skin, 0.98));
      }
      at = next;
    });
  });
  thumb(s, [heel[11]!, heel[0]!, heel[1]!, ball[1]!, ball[0]!, ball[11]!], side, rig, HAND.thumb, 6);
}

/** A thumb out of a hole in the hand's near side: its corners from the palm over the top, round by the back and under. */
function thumb(
  s: OneSkin,
  hole: readonly Knot[],
  side: 1 | -1,
  rig: Rig,
  bones: readonly (readonly [y: number, u: number, v: number, r: number])[],
  sides: 4 | 6,
): void {
  const { back } = handAxes();
  let last = hole;
  bones.forEach(([y, u, v, r], i) => {
    const p = handPoint(y, u, v);
    if (i === bones.length - 1) {
      s.cap(last, knot(mirror(p, side), rig), skin);
      return;
    }
    const [q, o] = [bones[i + 1]!, bones[Math.max(0, i - 1)]!];
    const [a, c] = [handPoint(o[0], o[1], o[2]), handPoint(q[0], q[1], q[2])];
    const d: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const l = Math.hypot(...d);
    const dir: V3 = [d[0] / l, d[1] / l, d[2] / l];
    // Out of the thumb's back edge: square to its bone, in the plane of the hand.
    const n = back;
    const up: V3 = [
      dir[1] * n[2] - dir[2] * n[1],
      dir[2] * n[0] - dir[0] * n[2],
      dir[0] * n[1] - dir[1] * n[0],
    ];
    const m = Math.hypot(...up);
    const ring = Array.from({ length: sides }, (_, j) => {
      const t = sides === 6 ? ((j - 1) * Math.PI) / 3 : ((j - 0.5) * Math.PI) / 2;
      const [cu, cn] = [(Math.cos(t) * r) / m, Math.sin(t) * r * 0.92];
      return knot(
        mirror(
          [p[0] + up[0] * cu + n[0] * cn, p[1] + up[1] * cu + n[1] * cn, p[2] + up[2] * cu + n[2] * cn],
          side,
        ),
        rig,
      );
    });
    s.band(last, ring, skin);
    last = ring;
  });
}

/** The full level's hand from the wrist's ring of six: a mitten bent as the near fingers are, and a thumb. */
export function farHand(s: OneSkin, wrist: readonly Knot[], side: 1 | -1, rig: Rig, thick: number): void {
  const { back } = handAxes();
  const slots = wrist.map((_, i) => 2 * i + 1);
  /** How far the fingers have bent into the palm at a height. */
  const bend = (y: number): number => 0.0052 * ease(0.1205, 0.1035, y) ** 1.2;
  const ring = (r: PalmRing): Knot[] =>
    slots.map((slot) => {
      const p = palmPoint(r, slot, thick);
      return knot(mirror([p[0] - back[0] * bend(r[0]), p[1], p[2] - back[2] * bend(r[0])], side), rig);
    });
  const ball = ring([0.1268, 0.0055, 0.0055, 0.0025, 0.003]);
  const knuckles = ring([0.1185, 0.0061, 0.0058, 0.0023, 0.0024]);
  const middle = ring([0.1125, 0.0054, 0.0047, 0.0019, 0.0019]);
  s.band(wrist, ball, (j) => (j === 5 ? null : skin));
  s.band(ball, knuckles, skin);
  s.band(knuckles, middle, shaded(skin, 0.98));
  // The fingers' ends are an edge across the hand and not a point: the first finger's side of it, and the little one's.
  const tip = (y: number, u: number): Knot => knot(mirror(handPoint(y, u, -bend(y)), side), rig);
  const [first, little] = [tip(0.1073, 0.0029), tip(0.1083, -0.0027)];
  middle.forEach((k, j) => {
    const [a, b] = [j, (j + 1) % 6].map((i) => (i < 2 || i > 4 ? first : little)) as [Knot, Knot];
    s.quad(k, a, b, middle[(j + 1) % 6]!, shaded(skin, 0.95));
  });
  const [, second, third, fourth, end] = HAND.thumb;
  thumb(
    s,
    [wrist[5]!, wrist[0]!, ball[0]!, ball[5]!],
    side,
    rig,
    [
      [(second[0] + third[0]) / 2, second[1], second[2], second[3] * 1.15],
      [fourth[0], fourth[1], fourth[2], fourth[3]],
      [end[0], end[1], end[2], 0],
    ],
    4,
  );
}
