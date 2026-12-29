// How a hand is made and how it moves. It is built hanging, turned in, with an easy curl in its fingers (the mesh is
// kits/figureHand.ts); the shader closes and opens it, tips it at the wrist and turns the forearm, before the elbow
// bends and the arm swings, so a pose of the arm keeps its place and only the hand answers. The hand's measures are said
// here once, for the mesh and for the GLSL that moves it.
import type { V3 } from './geometry';
import { FIGURE } from './rig';

/** A finger: where it leaves the palm (up, and across from the palm's middle toward the thumb), half its breadth, its three bones and how far each is bent (radians from straight down). */
export interface Finger {
  y: number;
  at: number;
  wide: number;
  bones: readonly [number, number, number];
  curl: readonly [number, number, number];
}
/** The four, from the thumb's side. */
export const FINGERS: readonly Finger[] = [
  { y: 0.1189, at: 0.0043, wide: 0.00156, bones: [0.0051, 0.0035, 0.0029], curl: [0.14, 0.4, 0.6] },
  { y: 0.1184, at: 0.0014, wide: 0.00158, bones: [0.0056, 0.0039, 0.0031], curl: [0.18, 0.5, 0.74] },
  { y: 0.1187, at: -0.0015, wide: 0.00153, bones: [0.0053, 0.0037, 0.003], curl: [0.24, 0.6, 0.88] },
  { y: 0.1198, at: -0.0042, wide: 0.00136, bones: [0.0044, 0.0028, 0.0026], curl: [0.3, 0.7, 1] },
];

export const HAND = {
  /** How far it is turned in as it hangs (`HAND_TURN` in kits/figureForm.ts is this). */
  turn: 0.44,
  /** Radians each of a finger's three joints bends further for a fist (a grip of 1), and what each opens for a grip of -1. */
  close: [1.2, 1.2, 0.55],
  open: [0.5, 0.85, 0.6],
  /** The thumb's bone from its root to its tip: height, across, out of the back, and its half breadth there. */
  thumb: [
    [0.1262, 0.0072, -0.0007, 0.0021],
    [0.1231, 0.0085, -0.0015, 0.00178],
    [0.1205, 0.009, -0.0022, 0.00162],
    [0.1183, 0.0089, -0.0028, 0.00132],
    [0.117, 0.0087, -0.0031, 0],
  ],
  /** Where the thumb turns (height, across, out of the back), and for a fist how far it lifts from its bone and swings over the fingers. */
  thumbRoot: [0.1274, 0.0056, -0.0008],
  thumbClose: [0.55, 1.4],
  /** How far a closing hand gives way to what it holds, which stands at the palm's middle: out of its back. */
  give: 0.0034,
} as const;

/** The middle of a finger's joints, hanging: its knuckle's height, then how far down and into the palm the two others lie. */
export function fingerJoints(k: Finger): { knuckle: number; joints: [y: number, v: number][] } {
  let [y, v] = [k.y, 0];
  const joints = [0, 1].map((b): [number, number] => {
    y -= k.bones[b]! * Math.cos(k.curl[b]!);
    v -= k.bones[b]! * Math.sin(k.curl[b]!);
    return [y, v];
  });
  return { knuckle: k.y, joints };
}

/** The middle of the arm by height below the elbow: a straight line to the palm. */
const armMiddleAt = (y: number): V3 => {
  const t = (FIGURE.wrist - y) / (FIGURE.wrist - FIGURE.palm);
  return [
    FIGURE.wristX + (FIGURE.palmX - FIGURE.wristX) * t,
    y,
    0.0009 + 0.0006 * Math.min(1.5, Math.max(0, t)),
  ];
};

/** The left hand's own ways: across it toward the thumb, and out of its back. */
export function handAxes(): { across: V3; back: V3 } {
  const [c, s] = [Math.cos(HAND.turn), Math.sin(HAND.turn)];
  return { across: [-s, 0, c], back: [c, 0, s] };
}

/** A point of the hanging left hand: a height, `u` toward the thumb and `v` out of the back from the hand's middle there. */
export function handPoint(y: number, u: number, v: number): V3 {
  const { across, back } = handAxes();
  const m = armMiddleAt(y);
  return [m[0] + across[0] * u + back[0] * v, y, m[2] + across[2] * u + back[2] * v];
}

/** A hand's pose: see `qGrip`, `qWrist` and `qTurnIn` in the rig. */
export interface HandPose {
  grip: number;
  wrist: readonly [number, number];
  turn: number;
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(6))));

/**
 * `qHand(p, y)`: a point of a forearm or a hand (`y` its height at rest) as its hand has it; `qHandN` a normal. (After
 * `shapeGlsl`, which says whose hand it is and what is only held in it.)
 */
export function handGlsl(): string {
  const [c, s] = [Math.cos(HAND.turn), Math.sin(HAND.turn)];
  const joints = FINGERS.map((k) => {
    const j = fingerJoints(k).joints;
    return `vec4(${[...j[0]!, ...j[1]!].map(f).join(', ')})`;
  });
  const between = [0, 1, 2].map((i) => f((FINGERS[i]!.at + FINGERS[i + 1]!.at) / 2));
  const [ty, tu, tv] = HAND.thumbRoot;
  const [first, last] = [HAND.thumb[0], HAND.thumb[HAND.thumb.length - 1]!];
  const [hu, hv] = [last[1] - first[1] * 0.9, last[2] - first[2]];
  const hl = Math.hypot(hu, hv);
  return /* glsl */ `
vec3 qAbout(vec3 p, vec3 o, vec3 axis, float a) {
  p -= o;
  float c = cos(a);
  return o + p * c + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1.0 - c);
}
// Turns what hangs down toward a level way.
vec3 qTip(vec3 p, vec3 o, vec3 way, float a) { return qAbout(p, o, vec3(-way.z, 0.0, way.x), a); }
// The middle of the arm at a height below the elbow (handPoint in hands.ts).
vec3 qHandMid(float side, float y) {
  float t = (${f(FIGURE.wrist)} - y) / ${f(FIGURE.wrist - FIGURE.palm)};
  return vec3(side * (${f(FIGURE.wristX)} + ${f(FIGURE.palmX - FIGURE.wristX)} * t + qShapeArm()), y, 0.0009 + 0.0006 * clamp(t, 0.0, 1.5));
}
// Turns in order, each about its own place on the hand as it hangs: a finger's three joints from the last, or the
// thumb at its root; the wrist; the forearm. \`here\` is 1 for a point and 0 for a way, which has no place. What is
// held turns with the wrist as one piece, and nothing of it closes.
vec3 qHandAt(vec3 p, float y, float here) {
  float side = qSideOf();
  bool held = qHeld();
  if (held) y = ${f(FIGURE.palm)};
  vec3 across = vec3(-side * ${f(s)}, 0.0, ${f(c)});
  vec3 back = vec3(side * ${f(c)}, 0.0, ${f(s)});
  float g = qGrip;
  if (g != 0.0 && !held && y < ${f(FIGURE.wrist)}) {
    // Where it lies across the hand at rest: past the first finger, below the wrist, is the thumb.
    float u = dot(position - qHandMid(side, y) + vec3(side * qShapeArm(), 0.0, 0.0), across);
    float thumb = smoothstep(0.0058, 0.0071, u) * (1.0 - smoothstep(0.1278, 0.1294, y));
    float shut = max(g, 0.0);
    if (thumb > 0.0) {
      vec3 o = here * (qHandMid(side, ${f(ty)}) + across * ${f(tu)} + back * ${f(tv)});
      p = qTip(p, o, across * ${f(hu / hl)} + back * ${f(hv / hl)}, thumb * (g > 0.0 ? g * ${f(HAND.thumbClose[0])} : -g * 0.5));
      p = qAbout(p, o, vec3(0.0, 1.0, 0.0), -side * thumb * (g > 0.0 ? g * ${f(HAND.thumbClose[1])} : g * 0.4));
    } else if (y < 0.1212) {
      vec3 turn = g > 0.0 ? g * vec3(${HAND.close.map(f).join(', ')}) : g * vec3(${HAND.open.map(f).join(', ')});
#ifdef Q_RESIDENT_NEAR
      vec4 j = u > ${between[0]} ? ${joints[0]} : u > ${between[1]} ? ${joints[1]} : u > ${between[2]} ? ${joints[2]} : ${joints[3]};
      float top = u > ${between[0]} ? ${f(FINGERS[0]!.y)} : u > ${between[1]} ? ${f(FINGERS[1]!.y)} : u > ${between[2]} ? ${f(FINGERS[2]!.y)} : ${f(FINGERS[3]!.y)};
#else
      vec4 j = ${joints[1]};
      float top = ${f(FINGERS[1]!.y)};
#endif
      p = qTip(p, here * (qHandMid(side, j.z) + back * j.w), -back, turn.z * (1.0 - smoothstep(j.z - 0.0011, j.z + 0.0011, y)));
      p = qTip(p, here * (qHandMid(side, j.x) + back * j.y), -back, turn.y * (1.0 - smoothstep(j.x - 0.0013, j.x + 0.0013, y)));
      p = qTip(p, here * qHandMid(side, top), -back, turn.x * (1.0 - smoothstep(top - 0.0016, top + 0.0012, y)));
    }
    p += here * back * shut * ${f(HAND.give)} * (1.0 - smoothstep(0.1262, ${f(FIGURE.wrist)}, y));
  }
  float w = 1.0 - smoothstep(${f(FIGURE.wrist - 0.004)}, ${f(FIGURE.wrist + 0.004)}, y);
  if (w > 0.0 && qWrist != vec2(0.0)) {
    vec3 at = here * qHandMid(side, ${f(FIGURE.wrist)});
    p = qTip(p, at, -back, qWrist.x * w);
    p = qTip(p, at, across, qWrist.y * w);
  }
  if (qTurnIn != 0.0)
    p = qAbout(p, here * qHandMid(side, ${f(FIGURE.wrist)}), vec3(0.0, 1.0, 0.0), -side * qTurnIn * (1.0 - smoothstep(${f(FIGURE.wrist + 0.002)}, ${f(FIGURE.elbow - 0.006)}, y)));
  return p;
}
vec3 qHand(vec3 p, float y) { return qHandAt(p, y, 1.0); }
vec3 qHandN(vec3 n, float y) { return qHandAt(n, y, 0.0); }
`;
}

/** Whether a rest point is of a hand (below the wrist). */
export const ofHand = (p: Readonly<V3>): boolean => p[1] < FIGURE.wrist;
