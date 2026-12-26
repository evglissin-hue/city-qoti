// How a hand moves: it closes and opens, tips at the wrist, and the forearm turns. The hand is built hanging with an easy
// curl in it (kits/figureBody.ts); these turn it further, before the elbow bends and the arm swings, so a pose of
// the arm keeps its place and only the hand answers. GLSL for the rig (materials.ts) and the same sums for tests.
import type { V3 } from './geometry';
import { FIGURE } from './rig';

export const HAND = {
  /** Where the fingers bend: at the knuckles, and again at their middle. */
  knuckle: 0.1195,
  middle: 0.1128,
  /** Radians at each for a fist. */
  close: [1.25, 1.15],
} as const;

/** A hand's pose: see `qGrip`, `qWrist` and `qTurnIn` in the rig. */
export interface HandPose {
  grip: number;
  wrist: readonly [number, number];
  turn: number;
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(Number(n.toFixed(6))));

/** `qHand(p, y)`: a point of a forearm or a hand (`y` its height at rest) as its hand has it; `qHandN` a normal. */
export function handGlsl(): string {
  const x = `(${f(FIGURE.wristX)} + (${f(FIGURE.wrist)} - y0) * 0.0595 + qShapeArm())`;
  return /* glsl */ `
vec3 qAbout(vec3 p, vec3 o, vec3 axis, float a) {
  p -= o;
  float c = cos(a);
  return o + p * c + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1.0 - c);
}
// Turns in order: the fingers' two joints, the wrist, the forearm. (On the right hand every turn but the wrist's first is mirrored.)
vec3 qHandAt(vec3 p, float y, float here) {
  float side = position.x < 0.0 ? -1.0 : 1.0;
  float g = qGrip;
  if (g != 0.0 && y < ${f(HAND.knuckle + 0.002)}) {
    float y0 = ${f(HAND.middle)};
    p = qAbout(p, here * vec3(side * ${x}, y0, 0.001), vec3(0.0, 0.0, 1.0), -side * g * ${f(HAND.close[1])} * (1.0 - smoothstep(y0 - 0.0015, y0 + 0.0015, y)));
    y0 = ${f(HAND.knuckle)};
    p = qAbout(p, here * vec3(side * ${x}, y0, 0.001), vec3(0.0, 0.0, 1.0), -side * g * ${f(HAND.close[0])} * (1.0 - smoothstep(y0 - 0.002, y0 + 0.002, y)));
  }
  float y0 = ${f(FIGURE.wrist)};
  float w = 1.0 - smoothstep(y0 - 0.004, y0 + 0.004, y);
  if (w > 0.0 && qWrist != vec2(0.0)) {
    vec3 at = here * vec3(side * ${x}, y0, 0.0009);
    p = qAbout(p, at, vec3(0.0, 0.0, 1.0), -side * qWrist.x * w);
    p = qAbout(p, at, vec3(1.0, 0.0, 0.0), -qWrist.y * w);
  }
  if (qTurnIn != 0.0) {
    vec3 at = here * vec3(side * ${x}, 0.0, 0.0009);
    p = qAbout(p, at, vec3(0.0, 1.0, 0.0), -side * qTurnIn * (1.0 - smoothstep(${f(FIGURE.wrist + 0.002)}, ${f(FIGURE.elbow - 0.006)}, y)));
  }
  return p;
}
vec3 qHand(vec3 p, float y) { return qHandAt(p, y, 1.0); }
vec3 qHandN(vec3 n, float y) { return qHandAt(n, y, 0.0); }
`;
}

/** Whether a rest point is of a hand (below the wrist). */
export const ofHand = (p: Readonly<V3>): boolean => p[1] < FIGURE.wrist;
