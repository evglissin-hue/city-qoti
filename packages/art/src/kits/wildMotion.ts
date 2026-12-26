// How the wild ones move, and the matrices that pose their parts (kits/wildlife.ts). Pure sums
// on a few scratch objects, shared by the client's wildlife layer and the gallery's beasts page.
//
// Each kind has a pose (a few numbers and the feet's targets) made by its clips, blended between
// clips, then turned into instance matrices by its `pose*` call, written into a `WildFrame`: a list of
// (geometry, matrix, tint) the caller draws, one instanced draw per geometry. The legs are solved to
// their feet (two bones each) so a planted foot stays where it landed.
//
// - rabbit: `rabbitRest` (sit, nibble, up, wash, freeze), `rabbitHop` (hop and bolt: push, stretch,
//   land on the forefeet, gather the hind feet outside and ahead), `blendRabbit`, `poseRabbit`.
// - deer: quadGait.ts's walk, trot and bound and its rests; `poseDeer` (ears, antlers, a fawn's spots).
// - fox: quadGait.ts's walk and trot, `foxPaw` (a forepaw raised to look), `foxPounce`; `poseFox`.
// - heron: `heronStand` (hunched, alert), `heronStalk` (a slow step at a time), `heronStrike`,
//   `heronFly`; `poseHeron`.
import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import { clearFlex, newFlex, type Flex } from '../flex';
import type { V3 } from '../geometry';
import {
  newQuadPose,
  quadPivot,
  quadRest,
  quadSolve,
  type QV,
  type QuadLegs,
  type QuadPose,
} from '../quadGait';
import { newQuadMatrices, poseQuad, poseTail } from './limbs';
import { DEER, DEER_SPOTS, FOX, HERON, RABBIT, wildStick, type WildArt } from './wildlife';

// ---------------------------------------------------------------- the frame

/** What to draw this frame: per entry a geometry, its matrix (world), a tint and how it bends (flex.ts). */
export interface WildFrame {
  n: number;
  geo: BufferGeometry[];
  m: Matrix4[];
  tint: Color[];
  bend: Flex[];
}

export function newWildFrame(): WildFrame {
  return { n: 0, geo: [], m: [], tint: [], bend: [] };
}

/** Adds an entry and returns its matrix to fill. */
function emit(f: WildFrame, geo: BufferGeometry | undefined, tint: number | Color = 0xffffff): Matrix4 {
  const i = f.n;
  if (!geo) return scratchM;
  if (i >= f.m.length) {
    f.m.push(new Matrix4());
    f.tint.push(new Color());
    f.geo.push(geo);
    f.bend.push(newFlex());
  }
  f.geo[i] = geo;
  clearFlex(f.bend[i]!);
  if (typeof tint === 'number') f.tint[i]!.setHex(tint);
  else f.tint[i]!.copy(tint);
  f.n++;
  return f.m[i]!;
}

/** Bends the entry just added. */
function bendLast(f: WildFrame, x: Readonly<Flex>): void {
  const b = f.bend[f.n - 1];
  if (!b) return;
  for (let k = 0; k < 4; k++) {
    b.f[k] = x.f[k]!;
    b.at[k] = x.at[k]!;
  }
}

const scratchM = new Matrix4();
const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** 0 outside [a, b], rising to 1 at the middle and back: a soft hump. */
const bump = (x: number, a: number, b: number): number => {
  if (x <= a || x >= b) return 0;
  const s = Math.sin((Math.PI * (x - a)) / (b - a));
  return s * s;
};
const frac = (x: number): number => x - Math.floor(x);

// Scratch vectors and matrices.
const vA = new Vector3();
const vB = new Vector3();
const vC = new Vector3();
const vX = new Vector3();
const vY = new Vector3();
const vZ = new Vector3();
const vS = new Vector3();
const mBody = new Matrix4();
const mHead = new Matrix4();
const mT = new Matrix4();
const mR = new Matrix4();
const cTint = new Color();
const cTint2 = new Color();
/** The fox's forearm: its coat darkening into the stocking. */
const foxMid = new Color(FOX.thigh).lerp(new Color(FOX.stocking), 0.45);

/**
 * A stick's matrix: from `a` (its top) to `b` (its foot), radius `r` (and `rz` front to back), its
 * side along `side`: the stick's local -y runs from a to b.
 */
function stickM(out: Matrix4, a: Vector3, b: Vector3, r: number, side: Vector3, rz = r): Matrix4 {
  vY.subVectors(a, b);
  const len = vY.length() || 1e-6;
  vZ.copy(vY).divideScalar(len);
  vX.copy(side).addScaledVector(vZ, -side.dot(vZ));
  if (vX.lengthSq() < 1e-10) vX.set(1, 0, 0);
  vX.normalize();
  vS.crossVectors(vX, vZ);
  // x, y (the bone, full length), z (front to back).
  out.makeBasis(vX.multiplyScalar(r), vY, vS.multiplyScalar(rz));
  out.setPosition(a);
  return out;
}

/** A part whose local +z runs from `a` toward `b` (feet), its up as near `up` as it can be. */
function aimM(out: Matrix4, a: Vector3, b: Vector3, side: Vector3, scale = 1): Matrix4 {
  vZ.subVectors(b, a).normalize();
  vX.copy(side).addScaledVector(vZ, -side.dot(vZ));
  if (vX.lengthSq() < 1e-10) vX.set(1, 0, 0);
  vX.normalize();
  vY.crossVectors(vZ, vX);
  out.makeBasis(vX.multiplyScalar(scale), vY.multiplyScalar(scale), vZ.multiplyScalar(scale));
  out.setPosition(a);
  return out;
}

/**
 * Two bones from `p` (pivot) to reach `t`, in the plane of `p`, `t` and the body's `fwd` direction:
 * the joint goes `back` (true, behind the line, as a hock or an elbow) or forward. Writes the joint;
 * returns how far `t` lies past reach (0 when reached).
 */
function twoBone(
  p: Vector3,
  t: Vector3,
  l1: number,
  l2: number,
  fwd: Vector3,
  back: boolean,
  joint: Vector3,
): number {
  vA.subVectors(t, p);
  const d = vA.length();
  const reach = l1 + l2;
  if (d >= reach * 0.9999) {
    joint.copy(p).addScaledVector(vA, l1 / (d || 1));
    return d - reach;
  }
  const dd = Math.max(d, Math.abs(l1 - l2) + 1e-6);
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const u = vB.copy(vA).divideScalar(d || 1);
  // The bend's direction: the body's forward with the line's part taken out.
  const perp = vC.copy(fwd).addScaledVector(u, -fwd.dot(u));
  if (perp.lengthSq() < 1e-10) perp.set(0, 0, 1);
  perp.normalize();
  joint
    .copy(p)
    .addScaledVector(u, a)
    .addScaledVector(perp, back ? -h : h);
  return 0;
}

// ---------------------------------------------------------------- the rabbit

export type RabbitDo = 'sit' | 'nibble' | 'up' | 'wash' | 'freeze';

/** A rabbit's pose: the body, the head and ears, the feet's targets. */
export interface RabbitPose {
  /** The body's lift, its shift forward (tiles), its pitch (rad, + nose down) about `pivot` (y, z). */
  rise: number;
  ahead: number;
  pitch: number;
  pivot: [number, number];
  /** The head's pitch (+ down), yaw (+ to its left) and roll, about the neck. */
  head: [number, number, number];
  /** Each ear (left, right): laid back (rad from upright), turned out (rad) and splayed out (rad). */
  ears: [number, number, number, number, number, number];
  /** The forepaws' targets on the ground (travel frame), their targets on the body, and the share on the body. */
  foreGround: [QV, QV];
  foreBody: [QV, QV];
  tuck: number;
  /** The forepaws' targets at the face (the head's frame) and the share there (washing). */
  foreFace: [QV, QV];
  face: number;
  /** The hind toes' targets (travel frame). */
  hind: [QV, QV];
  /** The scut: 0 tucked down, 1 up and flashing white. */
  tail: number;
  /** Which feet bear weight (hind left, hind right, fore left, fore right): those must reach. */
  planted: [boolean, boolean, boolean, boolean];
}

export function newRabbitPose(): RabbitPose {
  const R = RABBIT;
  return {
    rise: 0,
    ahead: 0,
    pitch: 0,
    pivot: [R.seat[1], R.seat[2]],
    head: [0, 0, 0],
    ears: [0.25, 0.15, 0.08, 0.25, 0.15, 0.08],
    foreGround: [
      [R.paw[0], R.paw[1], R.paw[2]],
      [-R.paw[0], R.paw[1], R.paw[2]],
    ],
    foreBody: [
      [0.012, 0.022, 0.045],
      [-0.012, 0.022, 0.045],
    ],
    tuck: 0,
    foreFace: [
      [0.007, 0.056, 0.094],
      [-0.007, 0.056, 0.094],
    ],
    face: 0,
    hind: [
      [R.toe[0], R.toe[1], R.toe[2]],
      [-R.toe[0], R.toe[1], R.toe[2]],
    ],
    tail: 0,
    planted: [true, true, true, true],
  };
}

/** A seeded wobble: a smooth value in -1..1 that drifts over seconds (ears turning, a head looking about). */
function drift(t: number, seed: number, speed = 0.35): number {
  const a = t * speed + seed * 1.37;
  return (Math.sin(a) * 0.6 + Math.sin(a * 2.31 + 1.7) * 0.4) * 0.9;
}

/** The nose's work: quick bursts of twitching (a small pitch of the head), a few seconds apart. */
function twitch(t: number, seed: number): number {
  const burst = Math.max(0, Math.sin(t * 0.9 + seed * 2.1));
  return Math.sin(t * 31) * 0.012 * smooth(0.2, 0.6, burst);
}

/**
 * The rabbit at rest doing `what`, `t` seconds in (the breathing, the nose, the ears' turning and the
 * washing run on it), varied by `seed`.
 */
export function rabbitRest(
  what: RabbitDo,
  t: number,
  seed: number,
  out: RabbitPose = newRabbitPose(),
): RabbitPose {
  const R = RABBIT;
  const base = newRest(out);
  const breath = Math.sin(t * TAU * 1.1 + seed) * 0.0007;
  const look = drift(t, seed);
  const lookB = drift(t, seed + 3.3, 0.27);
  base.rise = breath;
  base.pivot[0] = R.seat[1];
  base.pivot[1] = R.seat[2];
  // Ears up and turning to listen, each its own way.
  setEars(base, 0.22 + 0.12 * lookB, 0.2 + 0.45 * look, 0.24 - 0.1 * lookB, 0.2 - 0.4 * lookB);
  base.head[0] = twitch(t, seed);
  base.head[1] = 0.25 * drift(t, seed + 7.1, 0.22);
  if (what === 'nibble') {
    // Head down to the grass, the front lowered, the ears back and easy; the jaw working.
    base.pitch = 0.1;
    base.rise = breath - 0.002;
    base.head[0] = 0.62 + Math.sin(t * 17) * 0.025 * smooth(-0.2, 0.3, Math.sin(t * 1.3 + seed));
    base.head[1] = 0.18 * look;
    setEars(base, 0.42 + 0.1 * lookB, 0.25, 0.55, 0.35);
    for (const s of [0, 1]) base.foreGround[s]![2] = R.paw[2] + 0.008;
  } else if (what === 'up') {
    // Up on the haunches, tall, the forepaws tucked to the chest, the ears high, the head level.
    base.pitch = -1.02;
    base.rise = breath + 0.003;
    base.head[0] = 0.78 + twitch(t, seed);
    base.head[1] = 0.45 * look;
    setEars(base, 0.02 + 0.05 * lookB, 0.1 + 0.5 * look, 0.05, 0.1 - 0.4 * look);
    base.tuck = 1;
  } else if (what === 'wash') {
    // Half up, the forepaws to the face in little circles, the head bowing to them.
    const w = t * TAU * 1.6;
    base.pitch = -0.78;
    base.rise = breath + 0.002;
    base.head[0] = 0.85 + 0.22 * Math.sin(w);
    base.head[1] = 0.1 * Math.sin(w * 0.5);
    setEars(base, 0.55 + 0.15 * Math.sin(w * 0.5), 0.35, 0.6 - 0.15 * Math.sin(w * 0.5), 0.35);
    base.tuck = 1;
    base.face = 1;
    for (const s of [0, 1]) {
      const sx = s === 0 ? 1 : -1;
      const ph = w + s * 0.6;
      const f = base.foreFace[s]!;
      f[0] = sx * (0.0085 + 0.002 * Math.cos(ph));
      f[1] = 0.058 + 0.008 * Math.sin(ph);
      f[2] = 0.09 + 0.006 * Math.cos(ph);
    }
  } else if (what === 'freeze') {
    // Flat and still, the head up a touch, one ear turned to the sound, the other back.
    base.pitch = 0.05;
    base.rise = -0.009;
    base.head[0] = -0.05;
    base.head[1] = 0.12;
    setEars(base, 0.08, 1.05, 0.55, 0.05);
  }
  return base;
}

function newRest(out: RabbitPose): RabbitPose {
  const R = RABBIT;
  out.rise = 0;
  out.ahead = 0;
  out.pitch = 0;
  out.head[0] = out.head[1] = out.head[2] = 0;
  out.tuck = 0;
  out.face = 0;
  out.tail = 0;
  out.planted.fill(true);
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    const g = out.foreGround[s]!;
    g[0] = sx * R.paw[0];
    g[1] = R.paw[1];
    g[2] = R.paw[2];
    const b = out.foreBody[s]!;
    b[0] = sx * 0.012;
    b[1] = 0.024;
    b[2] = 0.046;
    const h = out.hind[s]!;
    h[0] = sx * R.toe[0];
    h[1] = R.toe[1];
    h[2] = R.toe[2];
  }
  return out;
}

function setEars(p: RabbitPose, backL: number, turnL: number, backR: number, turnR: number): void {
  p.ears[0] = backL;
  p.ears[1] = turnL;
  p.ears[2] = 0.08;
  p.ears[3] = backR;
  p.ears[4] = turnR;
  p.ears[5] = 0.08;
}

/** The hop's body travel through a cycle (0 to 1 of the hop's length): fast in flight, slow in the gather. */
function hopTravel(ph: number, a: number): number {
  const c = 0.36;
  return ph + (a * (Math.sin(TAU * (ph - c)) + Math.sin(TAU * c))) / TAU;
}

/** A Hermite ease from 0 to 1 with no speed at either end. */
const ease = (u: number): number => u * u * (3 - 2 * u);

/**
 * The rabbit hopping (`bolt` false: an unhurried hop) or bolting (long low bounds, ears flat, the scut
 * up), at `ph` (0 to 1) of a hop that covers `len` tiles. The body runs ahead of the hop's even
 * travel in flight and falls behind in the gather: `ahead` says by how much (add it along the way),
 * so the planted feet stay put. A cycle: push off the hind feet (0 to 0.2), flight, the forefeet land
 * (0.5) and the body vaults over them, the hind feet swing through and land outside and ahead (0.8).
 */
export function rabbitHop(
  ph: number,
  len: number,
  bolt: boolean,
  out: RabbitPose = newRabbitPose(),
): RabbitPose {
  const R = RABBIT;
  newRest(out);
  const p = frac(ph);
  const A = bolt ? 0.45 : 0.65;
  const s = (x: number): number => len * hopTravel(x, A);
  const body = s(p);
  out.ahead = body - len * p;
  // The arc of the flight, the pitch (nose up as it pushes, down as it lands, back to level).
  const high = bolt ? Math.min(0.03, 0.18 * len) : Math.min(0.04, 0.12 + len * 0.1);
  out.rise = high * bump(p, 0.08, 0.62) - 0.004 * bump(p, 0.75, 1.05) - 0.004 * bump(p, -0.05, 0.12);
  out.pitch = (bolt ? -0.1 : -0.14) * bump(p, -0.02, 0.32) + (bolt ? 0.22 : 0.34) * bump(p, 0.42, 0.9);
  out.pivot[0] = 0.045;
  out.pivot[1] = -0.01;
  out.head[0] = -0.85 * out.pitch + (bolt ? -0.1 : 0.05);
  if (bolt) setEars(out, 1.25, 0.15, 1.25, 0.15);
  else setEars(out, 0.4 + 0.2 * bump(p, 0.1, 0.5), 0.15, 0.45 + 0.2 * bump(p, 0.1, 0.5), 0.15);
  out.tail = bolt ? 1 : 0.35 * bump(p, 0.05, 0.6);
  // The hind feet: planted from 0.8 to 1.2 (gathered ahead by `gather`, a little outside), then swung.
  const gather = bolt ? 0.05 : 0.026;
  const out_ = bolt ? 0.006 : 0.012;
  for (const sIdx of [0, 1]) {
    const sx = sIdx === 0 ? 1 : -1;
    const h = out.hind[sIdx]!;
    // A step's spot in the cycle: the cycle's start body at 0, so 0 + toe + gather this cycle, len more the next.
    const spot = R.toe[2] + gather;
    const off = sIdx === 0 ? 0 : bolt ? 0.03 : 0.012;
    let world: number;
    let y = R.toe[1];
    const lift = (bolt ? 0.2 : 0.24) + off;
    const land = 0.8 + off;
    out.planted[sIdx] = p < lift || p >= land;
    if (p < lift) world = spot;
    else if (p >= land) world = spot + len;
    else {
      const w = (p - lift) / (land - lift);
      world = spot + len * ease(w);
      y += (bolt ? 0.03 : 0.022) * Math.sin(Math.PI * w) * (1 - 0.3 * w);
    }
    h[0] = sx * (R.toe[0] + out_ * smooth(0.6, 0.85, p) * (1 - smooth(0.0, 0.25, p)));
    h[1] = y;
    h[2] = world - body;
  }
  // The forefeet: down from 0.5 (reaching ahead) to 0.78, one after the other, then swung forward.
  const reach = bolt ? 0.035 : 0.006;
  for (const sIdx of [0, 1]) {
    const sx = sIdx === 0 ? 1 : -1;
    const off = sIdx === 0 ? 0 : 0.035;
    const down = 0.5 + off;
    const up = (bolt ? 0.57 : 0.72) + off;
    // Set down where the shoulder can reach it across the whole stance: ahead of the stance's middle.
    const spot = (s(down) + s(up)) / 2 + R.paw[2] + reach;
    const g = out.foreGround[sIdx]!;
    let world: number;
    let y = R.paw[1];
    out.planted[2 + sIdx] = p >= down && p < up;
    if (p >= down && p < up) world = spot;
    else {
      // From last cycle's spot (or this one's, once up) to the next landing.
      const from = p >= up ? spot : spot - len;
      const t0 = p >= up ? up : up - 1;
      const w = (p - t0) / (down + 1 - up);
      world = from + len * ease(clamp(w, 0, 1));
      y += 0.02 * Math.sin(Math.PI * clamp(w, 0, 1));
    }
    g[0] = sx * R.paw[0] * 0.9;
    g[1] = y;
    g[2] = world - body;
  }
  return out;
}

/** `a` blended toward `b` by `w` (0 to 1) into `out` (which may be `a`). */
export function blendRabbit(
  a: RabbitPose,
  b: RabbitPose,
  w: number,
  out: RabbitPose = newRabbitPose(),
): RabbitPose {
  out.rise = lerp(a.rise, b.rise, w);
  out.ahead = lerp(a.ahead, b.ahead, w);
  out.pitch = lerp(a.pitch, b.pitch, w);
  out.pivot[0] = lerp(a.pivot[0], b.pivot[0], w);
  out.pivot[1] = lerp(a.pivot[1], b.pivot[1], w);
  for (let i = 0; i < 3; i++) out.head[i] = lerp(a.head[i]!, b.head[i]!, w);
  for (let i = 0; i < 6; i++) out.ears[i] = lerp(a.ears[i]!, b.ears[i]!, w);
  out.tuck = lerp(a.tuck, b.tuck, w);
  out.face = lerp(a.face, b.face, w);
  out.tail = lerp(a.tail, b.tail, w);
  for (let i = 0; i < 4; i++) out.planted[i] = w < 0.5 ? a.planted[i]! : b.planted[i]!;
  for (let s = 0; s < 2; s++)
    for (let k = 0; k < 3; k++) {
      out.foreGround[s]![k] = lerp(a.foreGround[s]![k]!, b.foreGround[s]![k]!, w);
      out.foreBody[s]![k] = lerp(a.foreBody[s]![k]!, b.foreBody[s]![k]!, w);
      out.foreFace[s]![k] = lerp(a.foreFace[s]![k]!, b.foreFace[s]![k]!, w);
      out.hind[s]![k] = lerp(a.hind[s]![k]!, b.hind[s]![k]!, w);
    }
  return out;
}

/** The body's matrix in the travel frame. */
function rabbitBody(p: RabbitPose, out: Matrix4): Matrix4 {
  const [py, pz] = p.pivot;
  out.makeTranslation(0, p.rise + py, p.ahead + pz);
  out.multiply(mR.makeRotationX(p.pitch));
  return out.multiply(mT.makeTranslation(0, -py, -pz));
}

const kneeV = new Vector3();
const hockV = new Vector3();
const toeV = new Vector3();
const shV = new Vector3();
const elV = new Vector3();
const pawV = new Vector3();
const fwdV = new Vector3();
const sideV = new Vector3();
const bodyW = new Matrix4();
const mFace = new Matrix4();

/** How far the rabbit's planted feet fell short of their spots in its last pose (tiles; a test reads it). */
export const rabbitMiss = { value: 0 };

/**
 * Writes a rabbit's parts into `frame`: `base` places it (the world, its heading, its scale), `coat`
 * one of RABBIT_COATS (a tint), the parts from `art` (wildArt('rabbit', level)).
 */
export function poseRabbit(art: WildArt, p: RabbitPose, base: Matrix4, coat: number, frame: WildFrame): void {
  const R = RABBIT;
  const parts = art.parts;
  rabbitBody(p, mBody);
  bodyW.multiplyMatrices(base, mBody);
  emit(frame, parts.body, coat).copy(bodyW);
  // The head about the neck; the ears on the head.
  const [nx, ny, nz] = R.neck;
  mHead
    .copy(bodyW)
    .multiply(mT.makeTranslation(nx, ny, nz))
    .multiply(mR.makeRotationY(p.head[1]))
    .multiply(mR.makeRotationX(p.head[0]))
    .multiply(mR.makeRotationZ(p.head[2]))
    .multiply(mT.makeTranslation(-nx, -ny, -nz));
  emit(frame, parts.head, coat).copy(mHead);
  mFace
    .copy(mBody)
    .multiply(mT.makeTranslation(nx, ny, nz))
    .multiply(mR.makeRotationY(p.head[1]))
    .multiply(mR.makeRotationX(p.head[0]))
    .multiply(mR.makeRotationZ(p.head[2]))
    .multiply(mT.makeTranslation(-nx, -ny, -nz));
  const fur = art.fur ?? R.fur;
  const long = art.ears ?? 1;
  cTint.setHex(fur).multiply(cTint2.setHex(coat));
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    const back = p.ears[s * 3]!;
    const turn = p.ears[s * 3 + 1]!;
    const splay = p.ears[s * 3 + 2]!;
    emit(frame, parts.ear, coat)
      .copy(mHead)
      .multiply(mT.makeTranslation(sx * R.ear[0], R.ear[1], R.ear[2]))
      .multiply(mR.makeRotationY(sx * turn))
      .multiply(mR.makeRotationZ(-sx * splay))
      .multiply(mR.makeRotationX(-back))
      .multiply(mT.makeScale(1.12, 1.2 * long, 1.1));
  }
  // The legs, solved in the travel frame (then placed by `base`).
  sideV.set(1, 0, 0).transformDirection(mBody);
  fwdV.set(0, 0, 1).transformDirection(mBody);
  let miss = 0;
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    // Hind: knee (in the haunch) to the hock to the toe; the foot lies flat when the hock would go under.
    kneeV.set(sx * R.knee[0], R.knee[1], R.knee[2]).applyMatrix4(mBody);
    const h = p.hind[s]!;
    toeV.set(h[0], h[1], h[2]);
    const reach = twoBone(kneeV, toeV, R.shank, R.foot, fwdV, true, hockV);
    if (p.planted[s]) miss = Math.max(miss, reach);
    if (hockV.y < R.heel) {
      const dy = toeV.y - R.heel;
      hockV.set(toeV.x, R.heel, toeV.z - Math.sqrt(Math.max(0, R.foot * R.foot - dy * dy)));
    }
    // The toe the foot ends at, its length kept.
    vA.subVectors(toeV, hockV).setLength(R.foot);
    toeV.copy(hockV).add(vA);
    // The shank: thick at the knee (inside the thigh), fine at the hock.
    emit(frame, parts.stick, cTint).multiplyMatrices(
      base,
      stickM(scratchM, kneeV, hockV, 0.0115, sideV, 0.0135),
    );
    emit(frame, parts.foot, cTint).multiplyMatrices(base, aimM(scratchM, hockV, toeV, sideV));
    // Fore: the shoulder, the elbow back, the paw on the ground or tucked to the chest.
    shV.set(sx * R.shoulder[0], R.shoulder[1], R.shoulder[2]).applyMatrix4(mBody);
    const g = p.foreGround[s]!;
    const b = p.foreBody[s]!;
    pawV.set(g[0], g[1], g[2]);
    if (p.tuck > 0) {
      vB.set(b[0], b[1], b[2]).applyMatrix4(mBody);
      pawV.lerp(vB, p.tuck);
    }
    if (p.face > 0) {
      // At the face: the head's frame in the travel frame is the body's times the head's turn.
      const f = p.foreFace[s]!;
      vB.set(f[0], f[1], f[2]).applyMatrix4(mFace);
      pawV.lerp(vB, p.face);
    }
    const short = twoBone(shV, pawV, R.arm, R.forearm, fwdV, true, elV);
    if (short > 0) {
      // Out of reach: the forearm reaches as far as it can along the line.
      vA.subVectors(pawV, elV).setLength(R.forearm);
      pawV.copy(elV).add(vA);
    }
    if (p.tuck < 0.5 && p.face < 0.5 && p.planted[2 + s]) miss = Math.max(miss, short);
    emit(frame, parts.stick, cTint).multiplyMatrices(base, stickM(scratchM, shV, elV, 0.0092, sideV, 0.0105));
    emit(frame, parts.stick, cTint).multiplyMatrices(
      base,
      stickM(scratchM, elV, pawV, 0.0066, sideV, 0.0072),
    );
    // The forepaw: the hind foot's shape, small, from the wrist forward (curled down when tucked).
    vA.subVectors(pawV, elV).normalize();
    vC.copy(fwdV)
      .addScaledVector(vA, 1.2 * Math.max(p.tuck, p.face))
      .normalize();
    vB.copy(pawV).addScaledVector(vC, 0.01);
    emit(frame, parts.foot, cTint)
      .multiplyMatrices(base, aimM(scratchM, pawV, vB, sideV))
      .multiply(mT.makeTranslation(0, 0, -0.003))
      .multiply(mR.makeScale(0.62, 0.75, 0.32));
  }
  rabbitMiss.value = miss;
  // The scut: tucked against the rump, or up and showing its white.
  const [tx, ty, tz] = R.tail;
  vA.set(tx, ty, tz).applyMatrix4(mBody);
  const up = p.tail;
  vB.set(0, lerp(0.75, 1, up), lerp(-0.75, -0.25, up))
    .normalize()
    .transformDirection(mBody);
  vC.copy(vA).addScaledVector(vB, 0.019);
  cTint2
    .setHex(fur)
    .multiply(cTint.setHex(coat))
    .lerp(cTint.setHex(0xffffff), 0.72 + 0.28 * up);
  emit(frame, parts.stick, cTint2).multiplyMatrices(base, stickM(scratchM, vA, vC, 0.0125, sideV, 0.011));
}

// ---------------------------------------------------------------- the deer

export interface DeerLook {
  /** The head's pitch (+ down: grazing near 0.9) and yaw, on top of the gait's nod. */
  headPitch: number;
  headYaw: number;
  /** Each ear's flick (0 at rest, 1 turned back sharp) and how far both are pricked (0 easy, 1 forward). */
  flick: [number, number];
  prick: number;
  /**
   * How far a buck's antlers are grown (0 none, 1 whole) and whether they are still in velvet
   * (`buckAntlers` says when); a fawn wears its spots (spring and summer).
   */
  antlers: number;
  velvet: boolean;
  spots: boolean;
  /** A tint over the coat (white: the coat of the season is in the art itself, `wildArt('deer', level, coat)`). */
  coat: Color;
}

export function newDeerLook(): DeerLook {
  return {
    headPitch: 0.1,
    headYaw: 0,
    flick: [0, 0],
    prick: 0.5,
    antlers: 0,
    velvet: false,
    spots: false,
    coat: new Color(1, 1, 1),
  };
}

/**
 * A roe buck's antlers by the season (0 spring to 3 winter) and the day of it (1 to 6): grown in velvet through
 * the winter, cleaned in spring, whole all summer, cast in late autumn.
 */
export function buckAntlers(season: number, day: number): { grown: number; velvet: boolean } {
  if (season === 0) return { grown: Math.min(1, 0.72 + day * 0.09), velvet: day < 3 };
  if (season === 1) return { grown: 1, velvet: false };
  if (season === 2) return { grown: day < 4 ? 1 : 0, velvet: false };
  return { grown: Math.min(0.75, day * 0.13), velvet: true };
}

/** The roe's coat: red from late spring, gray from the middle of autumn. */
export function deerCoat(season: number, day: number): 'summer' | 'winter' {
  return season === 1 || (season === 0 && day >= 4) || (season === 2 && day <= 3) ? 'summer' : 'winter';
}

const qm = newQuadMatrices();
const spotA = new Vector3();
const spotB = new Vector3();

/** Writes a deer's parts into `frame` from a quadGait.ts pose. */
export function poseDeer(art: WildArt, q: QuadPose, base: Matrix4, look: DeerLook, frame: WildFrame): void {
  const D = DEER;
  const parts = art.parts;
  poseQuad(art.legs!, art.limbs!, q, base, qm, D.neck, look.headPitch, look.headYaw);
  emit(frame, parts.body, look.coat).copy(qm.body);
  bendLast(frame, qm.bend.body);
  emit(frame, parts.head, look.coat).copy(qm.head);
  bendLast(frame, qm.bend.head);
  for (let i = 0; i < 4; i++) {
    emit(frame, i < 2 ? parts.upper : parts.upperHind, look.coat).copy(qm.upper[i]!);
    emit(frame, parts.lower, look.coat).copy(qm.lower[i]!);
    bendLast(frame, qm.bend.lower[i]!);
  }
  for (const s of parts.ear ? [0, 1] : []) {
    const sx = s === 0 ? 1 : -1;
    const f = look.flick[s]!;
    // A roe's big ears out to the side and a little back; pricked forward when it listens.
    emit(frame, parts.ear, look.coat)
      .copy(qm.head)
      .multiply(mT.makeTranslation(sx * D.ear[0], D.ear[1], D.ear[2]))
      .multiply(mR.makeRotationY(sx * (0.55 - 0.35 * look.prick + 1.1 * f)))
      .multiply(mR.makeRotationZ(-sx * (0.95 - 0.2 * look.prick + 0.25 * f)))
      .multiply(mR.makeRotationX(-(0.15 + 0.3 * f)))
      .multiply(mT.makeScale(2.6, 1.5, 1.8));
  }
  if (look.antlers > 0) {
    // A roe's: a rough burr, a beam with a kick back in it, a tine forward and one behind near the top. In velvet they
    // are short, thick and brown; cleaned, slim and dark with pale points. Sticks (the far make's, they are
    // small) on the head; far away the beam alone.
    const stick = wildStick('far');
    const g = look.antlers;
    const thick = look.velvet ? 1.75 : 1;
    const color = look.velvet ? 0x8d7862 : D.antlerColor;
    const [ax, ay, az] = D.antler;
    sideV.set(1, 0, 0).transformDirection(qm.head);
    for (const s of [0, 1]) {
      const sx = s === 0 ? 1 : -1;
      const at = (v: Vector3, x: number, y: number, z: number): Vector3 =>
        v.set(sx * (ax + x * g), ay + y * g, az + z * g).applyMatrix4(qm.head);
      at(vA, 0, 0, 0);
      at(vB, 0.008, 0.041, -0.001);
      at(vC, 0.013, 0.078, -0.013);
      emit(frame, stick, color).copy(stickM(scratchM, vA, art.near ? vB : vC, 0.0044 * thick, sideV));
      if (!art.near) continue;
      emit(frame, stick, color).copy(stickM(scratchM, vB, vC, 0.0032 * thick, sideV));
      if (g < 0.6) continue;
      const point = look.velvet ? color : 0xc9b591;
      emit(frame, stick, point).copy(
        stickM(scratchM, vB, at(vA, 0.009, 0.062, 0.021), 0.0026 * thick, sideV),
      );
      at(vB, 0.0115, 0.062, -0.0075);
      emit(frame, stick, point).copy(
        stickM(scratchM, vB, at(vA, 0.011, 0.076, -0.031), 0.0024 * thick, sideV),
      );
    }
  }
  if (look.spots && art.near) {
    // A fawn's white spots in rows along its back: flat stubs of the far stick on the coat.
    const far = wildStick('far');
    sideV.set(1, 0, 0).transformDirection(qm.body);
    for (const [pt, n] of DEER_SPOTS) {
      spotA.set(pt[0] + n[0] * 0.0012, pt[1] + n[1] * 0.0012, pt[2] + n[2] * 0.0012).applyMatrix4(qm.body);
      spotB.set(pt[0] - n[0] * 0.002, pt[1] - n[1] * 0.002, pt[2] - n[2] * 0.002).applyMatrix4(qm.body);
      emit(frame, far, 0xf4efe4).copy(stickM(scratchM, spotA, spotB, 0.0062, sideV, 0.0048));
    }
  }
}

/** Writes a beast built as the farm's are (the badger, `art.stock`) into `frame` from a pose, its head and tail turned. */
export function poseStock(
  art: WildArt,
  q: QuadPose,
  base: Matrix4,
  headPitch: number,
  headYaw: number,
  tailSwing: number,
  frame: WildFrame,
): void {
  const a = art.stock!;
  const limbs = a.quad!.limbs;
  poseQuad(a.quad!.legs, limbs, q, base, qm, a.neck, headPitch, headYaw);
  emit(frame, a.body).copy(qm.body);
  bendLast(frame, qm.bend.body);
  emit(frame, a.head).copy(qm.head);
  bendLast(frame, qm.bend.head);
  if (a.tail) poseTail(qm.body, a.tailRoot!, tailSwing, 0, emit(frame, a.tail), q.flex);
  for (let i = 0; i < 4; i++) {
    emit(frame, i < 2 ? limbs.upperFore : limbs.upperHind).copy(qm.upper[i]!);
    emit(frame, limbs.lower).copy(qm.lower[i]!);
    bendLast(frame, qm.bend.lower[i]!);
  }
}

/** One drawn whole (a hedgehog, a squirrel, an otter), doing the one thing or the `other`. */
export function poseWhole(art: WildArt, other: boolean, base: Matrix4, frame: WildFrame): void {
  emit(frame, other ? art.parts.other : art.parts.body).copy(base);
}

/**
 * The deer grazing (`down` 0 to 1 how far): its stand with the forehand lowered and the body tipped
 * nose-down a little, so the muzzle reaches the grass (add `DEER_GRAZE` times `down` to the head's pitch).
 */
export function deerGraze(legs: QuadLegs, down: number, t: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', t, out);
  out.pitch = 0.17 * down;
  out.rise -= 0.012 * down;
  return quadSolve(legs, out);
}

/** The head's pitch (+ down) that brings a grazing deer's muzzle to the grass. */
export const DEER_GRAZE = 1.38;

// ---------------------------------------------------------------- the fox

export interface FoxLook {
  headPitch: number;
  headYaw: number;
  /** The brush raised (rad, + up) and swung (rad, + to its left). */
  brushLift: number;
  brushSway: number;
}

export function newFoxLook(): FoxLook {
  return { headPitch: 0.05, headYaw: 0, brushLift: 0, brushSway: 0 };
}

const foxPiv: QV = [0, 0, 0];
const legW = new Matrix4();

/** Writes a fox's parts into `frame` from a quadGait.ts pose on `art.legs`. */
export function poseFox(art: WildArt, q: QuadPose, base: Matrix4, look: FoxLook, frame: WildFrame): void {
  const F = FOX;
  const parts = art.parts;
  const legs = art.legs!;
  quadBody(legs, q, base, bodyW);
  emit(frame, parts.body).copy(bodyW);
  bendLast(frame, q.flex);
  const [nx, ny, nz] = F.neck;
  mHead
    .copy(bodyW)
    .multiply(mT.makeTranslation(nx, ny, nz))
    .multiply(mR.makeRotationY(look.headYaw))
    .multiply(mR.makeRotationX(q.nod * 0.6 + look.headPitch))
    .multiply(mT.makeTranslation(-nx, -ny, -nz));
  emit(frame, parts.head).copy(mHead);
  const [tx, ty, tz] = F.tail;
  emit(frame, parts.brush)
    .copy(bodyW)
    .multiply(mT.makeTranslation(tx, ty, tz))
    .multiply(mR.makeRotationY(look.brushSway))
    .multiply(mR.makeRotationX(look.brushLift));
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    quadPivot(leg, q, i, foxPiv);
    legW
      .copy(bodyW)
      .multiply(mT.makeTranslation(foxPiv[0], foxPiv[1], foxPiv[2]))
      .multiply(mR.makeRotationZ(q.splay[i]!));
    const a = q.upper[i]!;
    const b = q.lower[i]!;
    vA.set(0, 0, 0).applyMatrix4(legW);
    elV.set(0, -leg.upper * Math.cos(a), leg.upper * Math.sin(a));
    pawV.set(0, elV.y - leg.lower * Math.cos(b), elV.z + leg.lower * Math.sin(b)).applyMatrix4(legW);
    elV.applyMatrix4(legW);
    sideV.set(1, 0, 0).transformDirection(legW);
    const hind = i >= 2;
    // Limbs with mass. The upper: the shoulder and arm, or the thigh, in the coat.
    stickM(scratchM, vA, elV, hind ? 0.0165 : 0.013, sideV, hind ? 0.024 : 0.017);
    emit(frame, parts.stick, hind ? F.thigh : F.fur).copy(scratchM);
    if (!art.near) {
      // Far away the lower leg is one bone, its color between the coat and the stocking.
      stickM(scratchM, elV, pawV, 0.0078, sideV, 0.0085);
      emit(frame, parts.stick, hind ? F.stocking : foxMid).copy(scratchM);
      continue;
    }
    if (hind) {
      // The hock down in the stocking.
      stickM(scratchM, elV, pawV, 0.0085, sideV, 0.0095);
      emit(frame, parts.stick, F.stocking).copy(scratchM);
    } else {
      // The elbow in the coat, and the stocking from just under it.
      vB.lerpVectors(elV, pawV, 0.3);
      stickM(scratchM, elV, vB, 0.0095, sideV, 0.0105);
      emit(frame, parts.stick, foxMid).copy(scratchM);
      stickM(scratchM, vB, pawV, 0.0068, sideV, 0.0074);
      emit(frame, parts.stick, F.stocking).copy(scratchM);
    }
    // A neat paw, forward from the foot.
    fwdV.set(0, 0, 1).transformDirection(bodyW).setY(0).normalize();
    vB.copy(pawV).addScaledVector(fwdV, 0.012);
    vB.y = pawV.y;
    stickM(scratchM, vB, pawV, 0.0062, sideV, 0.0046);
    emit(frame, parts.stick, F.stocking).copy(scratchM);
  }
}

/** The body's matrix as poseQuad's: T(sway, rise) T(c) Rx(pitch) Rz(roll) T(-c), on `base`. */
function quadBody(legs: QuadLegs, q: QuadPose, base: Matrix4, out: Matrix4): Matrix4 {
  let cy = 0;
  let cz = 0;
  for (const l of legs) {
    cy += l.pivot[1] / 4;
    cz += l.pivot[2] / 4;
  }
  return out
    .copy(base)
    .multiply(mT.makeTranslation(q.sway, q.rise + cy, cz))
    .multiply(mR.makeRotationX(q.pitch))
    .multiply(mR.makeRotationZ(q.roll))
    .multiply(mT.makeTranslation(0, -cy, -cz));
}

/**
 * The fox stopped to look, a forepaw raised (`t` 0 to 1 how far up): its stand with the front left
 * leg folded at the wrist and lifted, the weight on the other three.
 */
export function foxPaw(legs: QuadLegs, t: number, breath: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', breath, out);
  const leg = legs[0];
  const a = leg.rest[0] + 0.95 * t;
  out.upper[0] = a;
  out.lower[0] = a - leg.bend * (2.0 * t + (leg.rest[0] - leg.rest[1]) * (1 - t));
  out.planted[0] = t < 0.05;
  out.sway = -0.004 * t;
  out.roll = -0.03 * t;
  return out;
}

/**
 * The mouse-pounce, `u` 0 to 1: a crouch, a high arcing leap with the forelegs together and reaching
 * down, the landing on the forefeet with the nose in the grass.
 */
export function foxPounce(legs: QuadLegs, u: number, out: QuadPose = newQuadPose()): QuadPose {
  quadRest(legs, 'stand', 0, out);
  const h = (legs[0].pivot[1] + legs[2].pivot[1]) / 2;
  const crouch = bump(u, 0, 0.4) * (1 - smooth(0.3, 0.4, u));
  const air = bump(u, 0.32, 0.82);
  const fly = u > 0.34 && u < 0.8;
  out.rise = -0.28 * h * crouch + 1.1 * h * air;
  // Nose up as it springs, nose down to come down on it.
  out.pitch =
    -0.25 * crouch - 0.55 * bump(u, 0.3, 0.5) + 0.7 * smooth(0.45, 0.72, u) * (1 - smooth(0.85, 1, u));
  out.nod = 0.35 * smooth(0.5, 0.75, u) * (1 - smooth(0.9, 1, u));
  for (let i = 0; i < 4; i++) {
    const leg = legs[i]!;
    const fore = i < 2;
    if (fly) {
      // Forelegs stretched down and forward together, hind legs trailing.
      const a = fore ? 0.9 + 0.3 * smooth(0.5, 0.75, u) : -1.1;
      out.upper[i] = a;
      out.lower[i] = a - leg.bend * (fore ? 0.15 : 0.35);
      out.splay[i] = 0;
      out.planted[i] = false;
    } else if (crouch > 0) {
      const fold = 0.9 * crouch;
      out.upper[i] = leg.rest[0] + leg.bend * fold;
      out.lower[i] = leg.rest[1] - leg.bend * fold * 0.9;
    }
  }
  if (u >= 0.8) {
    // Down on the forefeet, the hind ones coming down after.
    const k = smooth(0.8, 1, u);
    for (let i = 0; i < 4; i++) {
      const leg = legs[i]!;
      const fore = i < 2;
      out.upper[i] = lerp(fore ? 0.6 : -1.0, leg.rest[0], k);
      out.lower[i] = lerp(fore ? 0.2 : -0.5, leg.rest[1], k);
      out.planted[i] = fore || k > 0.6;
    }
    out.rise = -0.12 * h * (1 - k);
  }
  return out;
}

// ---------------------------------------------------------------- the heron

/** A heron's pose (body frame, the bird facing +z). */
export interface HeronPose {
  /** The body's lift, its shift forward (tiles), its pitch (+ nose down) about the hips. */
  rise: number;
  ahead: number;
  pitch: number;
  /** The neck's three bones, each its angle from straight up (+ forward), and the head's pitch (+ down). */
  neck: [number, number, number];
  head: number;
  /** Each foot's target (travel frame), and its toes' curl (0 spread on the ground, 1 closed). */
  feet: [QV, QV];
  curl: [number, number];
  /** The wings: open (0 folded away, 1 out), the arm's beat (rad, + up) and the hand's (relative). */
  open: number;
  beat: number;
  hand: number;
}

export function newHeronPose(): HeronPose {
  const H = HERON;
  return {
    rise: 0,
    ahead: 0,
    pitch: 0,
    neck: [0.35, -0.25, 0.25],
    head: 0.1,
    feet: [
      [H.knee[0], 0, H.knee[2] + 0.01],
      [-H.knee[0], 0, H.knee[2] + 0.01],
    ],
    curl: [0, 0],
    open: 0,
    beat: 0,
    hand: 0,
  };
}

/** The neck's postures (bones from upright, + forward). */
const NECK = {
  hunched: [0.95, -1.95, 1.2] as const,
  alert: [0.3, -0.2, 0.2] as const,
  stalk: [0.95, -0.55, 1.35] as const,
  coil: [0.85, -1.45, 1.6] as const,
  strike: [1.25, 1.35, 1.55] as const,
  fly: [1.35, -2.55, 1.45] as const,
};

function setNeck(p: HeronPose, n: readonly number[], w = 1): void {
  for (let i = 0; i < 3; i++) p.neck[i] = lerp(p.neck[i]!, n[i]!, w);
}

function heronFeetRest(p: HeronPose): void {
  const H = HERON;
  for (const s of [0, 1]) {
    const f = p.feet[s]!;
    f[0] = (s === 0 ? 1 : -1) * H.knee[0];
    f[1] = 0;
    f[2] = H.knee[2] + 0.012;
    p.curl[s] = 0;
  }
}

/** Standing: `alert` 0 hunched (the head sunk on the shoulders) to 1 tall; breathing on `t` (seconds). */
export function heronStand(
  alert: number,
  t: number,
  seed: number,
  out: HeronPose = newHeronPose(),
): HeronPose {
  out.rise = Math.sin(t * 1.3 + seed) * 0.0008;
  out.ahead = 0;
  out.pitch = lerp(0.12, -0.05, alert);
  out.open = 0;
  out.beat = 0;
  out.hand = 0;
  for (let i = 0; i < 3; i++) out.neck[i] = lerp(NECK.hunched[i]!, NECK.alert[i]!, alert);
  out.neck[2] += 0.05 * drift(t, seed, 0.3);
  out.head = lerp(0.15, 0.05, alert) + 0.06 * drift(t, seed + 2, 0.4);
  heronFeetRest(out);
  return out;
}

/**
 * Stalking: two slow steps a cycle (`ph` 0 to 1, covering `len` tiles), each a lift of the foot with
 * the heel folding back, a reach and a careful plant, then a stillness; the neck in its hunting S.
 */
export function heronStalk(ph: number, len: number, out: HeronPose = newHeronPose()): HeronPose {
  const H = HERON;
  const p = frac(ph);
  const step = (x: number, a: number, b: number): number => ease(clamp((x - a) / (b - a), 0, 1));
  const travel = 0.5 * step(p, 0.02, 0.4) + 0.5 * step(p, 0.52, 0.9);
  out.ahead = len * (travel - p);
  out.rise = -0.004 + 0.003 * (bump(p, 0.05, 0.4) + bump(p, 0.55, 0.9));
  out.pitch = 0.18;
  out.open = 0;
  out.beat = 0;
  out.hand = 0;
  setNeck(out, NECK.stalk);
  out.neck[0] += 0.04 * Math.sin(TAU * p * 2);
  out.head = 0.32;
  const body = len * travel;
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    // Left: swings 0 to 0.4 to its spot half a stride ahead; right: 0.5 to 0.9 to a full stride ahead.
    const a = s === 0 ? 0 : 0.5;
    const b = s === 0 ? 0.42 : 0.92;
    const spot = H.knee[2] + 0.012 + (s === 0 ? 0.5 * len : len) - len * 0.25;
    const f = out.feet[s]!;
    let world: number;
    let y = 0;
    if (p < a) world = spot - len;
    else if (p >= b) world = spot;
    else {
      const w = (p - a) / (b - a);
      world = spot - len + len * ease(w);
      y = 0.07 * Math.sin(Math.PI * Math.pow(w, 0.8));
      out.curl[s] = Math.sin(Math.PI * w);
    }
    if (p < a || p >= b) out.curl[s] = 0;
    f[0] = sx * H.knee[0];
    f[1] = y;
    f[2] = world - body;
  }
  return out;
}

/** The strike, `u` 0 to 1: draw back, the neck shooting out and down, the bill in, and the slow recovery. */
export function heronStrike(u: number, out: HeronPose = newHeronPose()): HeronPose {
  out.rise = 0;
  out.ahead = 0;
  out.open = 0;
  out.beat = 0;
  out.hand = 0;
  heronFeetRest(out);
  const coil = smooth(0, 0.3, u);
  const shot = smooth(0.32, 0.42, u);
  const back = smooth(0.72, 1, u);
  for (let i = 0; i < 3; i++)
    out.neck[i] = lerp(
      lerp(lerp(NECK.stalk[i]!, NECK.coil[i]!, coil), NECK.strike[i]!, shot),
      NECK.stalk[i]!,
      back,
    );
  out.pitch = lerp(lerp(0.18, 0.12, coil), 0.5, shot * (1 - back)) + 0.18 * back * 0;
  out.head = lerp(lerp(0.32, 0.25, coil), 1.15, shot * (1 - back)) + 0.32 * back * 0;
  if (back > 0) out.head = lerp(out.head, 0.32, back);
  return out;
}

/**
 * Flying, `t` seconds after it lifted: the slow deep beats (`beats` a second), the neck drawn into
 * its pouch, the legs trailing; for the first `rise` seconds it springs and the wings open.
 */
export function heronFly(t: number, out: HeronPose = newHeronPose(), beats = 1.7): HeronPose {
  const H = HERON;
  const open = smooth(0, 0.45, t);
  const ph = t * beats;
  out.open = open;
  // The beat comes in as the wings open (a half-open wing raised, not swung).
  const beating = smooth(0.25, 0.7, t);
  out.beat = (0.55 * Math.sin(TAU * ph) + 0.05) * beating + 0.35 * (open - beating);
  out.hand = -0.4 * Math.sin(TAU * ph - 0.9) * beating;
  out.rise = 0.02 * Math.sin(TAU * ph + 1.2) * open;
  out.ahead = 0;
  out.pitch = lerp(0.1, -0.08, open);
  for (let i = 0; i < 3; i++) out.neck[i] = lerp(NECK.alert[i]!, NECK.fly[i]!, open);
  out.head = lerp(0.1, -0.05, open);
  const trail = smooth(0.15, 0.6, t);
  for (const s of [0, 1]) {
    const f = out.feet[s]!;
    f[0] = (s === 0 ? 1 : -1) * H.knee[0] * 0.8;
    f[1] = lerp(0, H.knee[1] - 0.02, trail);
    f[2] = lerp(H.knee[2] + 0.012, H.knee[2] - H.tibia - H.tarsus + 0.01, trail);
    out.curl[s] = trail;
  }
  return out;
}

const headJ = new Vector3();
const heelV = new Vector3();
const footV = new Vector3();
const neckP: Vector3[] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];

/** The heron's body matrix in the travel frame: it pitches about its hips. */
function heronBody(p: HeronPose, out: Matrix4): Matrix4 {
  const H = HERON;
  out.makeTranslation(0, p.rise + H.knee[1], p.ahead + H.knee[2]);
  out.multiply(mR.makeRotationX(p.pitch));
  return out.multiply(mT.makeTranslation(0, -H.knee[1], -H.knee[2]));
}

/** Writes a heron's parts into `frame`. In flight `p.feet` are on the body (they trail), not the ground. */
export function poseHeron(art: WildArt, p: HeronPose, base: Matrix4, frame: WildFrame, flying = false): void {
  const H = HERON;
  const parts = art.parts;
  heronBody(p, mBody);
  bodyW.multiplyMatrices(base, mBody);
  emit(frame, parts.body).copy(bodyW);
  sideV.set(1, 0, 0).transformDirection(mBody);
  fwdV.set(0, 0, 1).transformDirection(mBody);
  // The neck: three sticks up from the breast in the body's plane, then the head on its end.
  neckP[0]!.set(H.neckBase[0], H.neckBase[1], H.neckBase[2]);
  for (let i = 0; i < 3; i++) {
    const a = p.neck[i]!;
    const l = H.neckBones[i]!;
    neckP[i + 1]!.set(0, neckP[i]!.y + l * Math.cos(a), neckP[i]!.z + l * Math.sin(a));
  }
  const radii = [0.0165, 0.0125, 0.0105];
  for (let i = 0; i < 3; i++) {
    vA.copy(neckP[i]!).applyMatrix4(mBody);
    vB.copy(neckP[i + 1]!).applyMatrix4(mBody);
    emit(frame, parts.stick, i === 0 ? H.light : H.neckColor).multiplyMatrices(
      base,
      stickM(scratchM, vA, vB, radii[i]!, sideV, radii[i]! * 1.12),
    );
  }
  headJ.copy(neckP[3]!);
  // The head level in the world but for its own pitch.
  emit(frame, parts.head)
    .copy(bodyW)
    .multiply(mT.makeTranslation(headJ.x, headJ.y, headJ.z))
    .multiply(mR.makeRotationX(p.head - p.pitch));
  // The legs: knee (under the belly), the heel bending back, the foot; the toes on the ground.
  for (const s of [0, 1]) {
    const sx = s === 0 ? 1 : -1;
    kneeV.set(sx * H.knee[0], H.knee[1], H.knee[2]).applyMatrix4(mBody);
    const f = p.feet[s]!;
    footV.set(f[0], f[1], f[2]);
    if (flying) footV.applyMatrix4(mBody);
    const short = twoBone(kneeV, footV, H.tibia, H.tarsus, fwdV, true, heelV);
    if (short > 0) {
      vA.subVectors(footV, heelV).setLength(H.tarsus);
      footV.copy(heelV).add(vA);
    }
    emit(frame, parts.stick, H.gray).multiplyMatrices(
      base,
      stickM(scratchM, kneeV, vA.lerpVectors(kneeV, heelV, 0.45), 0.0105, sideV),
    );
    emit(frame, parts.stick, H.leg).multiplyMatrices(base, stickM(scratchM, kneeV, heelV, 0.0062, sideV));
    emit(frame, parts.stick, H.leg).multiplyMatrices(base, stickM(scratchM, heelV, footV, 0.0052, sideV));
    // Three toes forward and splayed, one back; curled shut as the foot lifts. Up close only.
    if (!art.near) continue;
    const curl = p.curl[s]!;
    for (const [yaw, len] of [
      [0.5, 1],
      [0, 1.1],
      [-0.5, 1],
      [Math.PI, 0.6],
    ] as const) {
      const l = H.toe * len;
      const dz = Math.cos(yaw) * l * (1 - 0.55 * curl);
      const dx = Math.sin(yaw) * l * (1 - 0.7 * curl) * sx;
      const dy = -l * 0.6 * curl;
      if (flying) {
        // Trailing: the toes point back past the feet.
        vB.copy(footV).addScaledVector(vC.subVectors(footV, heelV).normalize(), l * 0.8);
        vB.x += dx * 0.3;
      } else vB.set(footV.x + dx, footV.y + dy + 0.002, footV.z + dz);
      emit(frame, parts.stick, H.leg).multiplyMatrices(base, stickM(scratchM, footV, vB, 0.0032, sideV));
    }
  }
  // The wings, in flight: the arm out from the shoulder, the hand from the wrist; folded back along
  // the body as they open and close.
  if (p.open > 0.04 && parts.wing) {
    for (const s of [0, 1]) {
      const sx = s === 0 ? 1 : -1;
      const sweep = (1 - p.open) * 1.35;
      const chord = 0.145 * (0.55 + 0.45 * p.open);
      mHead
        .copy(bodyW)
        .multiply(mT.makeTranslation(sx * H.shoulder[0], H.shoulder[1], H.shoulder[2] + 0.03))
        .multiply(mR.makeRotationY(sx * sweep))
        .multiply(mR.makeRotationZ(sx * p.beat));
      const arm = H.arm * (0.6 + 0.4 * p.open);
      emit(frame, parts.wing, H.gray)
        .copy(mHead)
        .multiply(mT.makeTranslation(sx * arm, 0, 0))
        .multiply(mT.makeScale(-sx * arm * 1.04, 1, chord));
      emit(frame, parts.wing, 0x4a4d57)
        .copy(mHead)
        .multiply(mT.makeTranslation(sx * H.arm * (0.6 + 0.4 * p.open) * 0.94, 0, 0))
        .multiply(mR.makeRotationY(sx * (0.12 + sweep * 0.8)))
        .multiply(mR.makeRotationZ(sx * p.hand))
        .multiply(mT.makeScale(sx * H.hand * (0.4 + 0.6 * p.open), 1, chord * 0.9));
    }
  }
}

/** For tests: the head joint in the body frame of a heron pose (after `poseHeron`). */
export function heronHeadJoint(): V3 {
  return [headJ.x, headJ.y, headJ.z];
}
