// The near-detail rule: the ground grows richer as the eye comes close, and never costs more for
// it. Detail is earned by the distance from the eye to the thing itself (not the zoom alone), on a
// curve of how large it stands on screen, so a daisy at the camera's feet is drawn and the same daisy
// across the green is not; and the detail in play lives in one disc of ground ahead of the camera
// whose area is bounded, so coming in buys finer detail over less ground. Pure (the camera's pose
// in, numbers out): the same on both laptops for the same view, and nothing here is game state.
//
// Layers opt in: `nearAmount` (and `NEAR_GLSL`'s `qNearAmount`, the same sum in a shader) scales a
// thing in, `nearDisc` says which ground to fill, `nearShare` how much of a ranked set can show at
// all from this camera. At the opening camera, and from about 35 tiles out, all three are nothing.

/** A preset's near detail (`QualityPreset.nearDetail`): 0 none (Low), 1 Medium, more is wider and denser. */
export type NearLevel = number;

/** Within this distance of the eye (tiles) near detail stands in full. */
export const NEAR_FULL = 6;
/** Past this distance of the eye (tiles, at level 1) there is none. */
export const NEAR_END = 18;
/** The farthest any level reaches: nothing new is drawn from a camera this far out. */
export const NEAR_MAX_END = 26;
/**
 * The disc of near ground: its radius, and how far ahead of the camera's feet its middle lies, as
 * shares of the reach. The feet stay inside the part that does not fade (DISC_RIM of the radius):
 * the ground nearest the eye is the ground that most needs it.
 */
export const DISC_RADIUS = 0.5;
export const DISC_AHEAD = 0.36;
/** From this share of the radius out, detail fades to nothing at the disc's rim. */
export const DISC_RIM = 0.78;
/** The share of a ranked set (blades, props) that Medium draws at most; a higher level draws it all. */
export const MEDIUM_SHARE = 0.72;

/** Where near detail ends for a level (tiles from the eye); 0 when the level has none. */
export function nearEnd(level: NearLevel): number {
  if (level <= 0) return 0;
  return Math.min(NEAR_MAX_END, NEAR_END * Math.sqrt(level));
}

/** The densest share of a ranked set a level shows (rank below it), at the eye's feet. */
export function nearDensity(level: NearLevel): number {
  if (level <= 0) return 0;
  return Math.min(1, MEDIUM_SHARE + (1 - MEDIUM_SHARE) * (level - 1) * 2);
}

function smooth(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/**
 * How much near detail a point `eye` tiles from the camera carries: 0 from the level's end out, 1
 * within NEAR_FULL, smooth and monotone between, on the inverse of the distance (a thing's size on
 * screen), so detail arrives as it becomes large enough to read.
 */
export function nearAmount(eye: number, level: NearLevel = 1): number {
  const end = nearEnd(level);
  if (end <= 0 || eye >= end) return 0;
  if (eye <= NEAR_FULL) return 1;
  return smooth((1 / eye - 1 / end) / (1 / NEAR_FULL - 1 / end));
}

/**
 * How far a ranked thing has grown in (0 none, 1 whole) at an amount: things of low rank come first
 * and each grows over a short stretch, so the ground thickens one blade at a time and nothing pops.
 * `density` is the level's (`nearDensity`): ranks above it never show.
 */
export function nearGrow(rank: number, amount: number, density = 1): number {
  if (rank >= density) return 0;
  const from = rank * 0.8;
  return smooth((amount - from) / 0.2);
}

export interface NearDisc {
  /** The disc's middle (tiles). */
  x: number;
  z: number;
  /** Its radius (tiles); 0 when there is no near detail from this camera. */
  r: number;
}

/**
 * The ground that can carry near detail from a camera at (cx, cy, cz) looking toward the focus
 * (fx, fy, fz): a disc from the camera's feet forward, within the level's reach of the eye. It shrinks
 * to nothing as the camera rises to the reach, and its area never passes `nearDiscMaxTiles`, so the
 * total stays bounded however close the view comes.
 */
export function nearDisc(
  cx: number,
  cy: number,
  cz: number,
  fx: number,
  fy: number,
  fz: number,
  level: NearLevel,
  out: NearDisc = { x: 0, z: 0, r: 0 },
): NearDisc {
  return viewDisc(cx, cy, cz, fx, fy, fz, nearEnd(level), DISC_AHEAD, DISC_RADIUS, out);
}

/**
 * The ground within `end` tiles of an eye at (cx, cy, cz) that looks toward (fx, fy, fz), as a disc of
 * `radius` of the reach along the ground, its middle `ahead` of it before the camera's feet; no disc (r 0)
 * from higher up than `end`.
 */
export function viewDisc(
  cx: number,
  cy: number,
  cz: number,
  fx: number,
  fy: number,
  fz: number,
  end: number,
  ahead: number,
  radius: number,
  out: NearDisc = { x: 0, z: 0, r: 0 },
): NearDisc {
  const h = Math.max(0, cy - fy);
  out.x = fx;
  out.z = fz;
  out.r = 0;
  if (end <= 0 || h >= end) return out;
  // The reach along the ground from the camera's feet.
  const reach = Math.sqrt(end * end - h * h);
  let dx = fx - cx;
  let dz = fz - cz;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) {
    // Looking straight down: the disc sits under the camera.
    dx = 0;
    dz = 0;
  } else {
    dx /= len;
    dz /= len;
  }
  out.x = cx + dx * reach * ahead;
  out.z = cz + dz * reach * ahead;
  out.r = reach * radius;
  return out;
}

/** The most tiles a level's disc ever covers. */
export function nearDiscMaxTiles(level: NearLevel): number {
  const r = nearEnd(level) * DISC_RADIUS;
  return Math.PI * r * r;
}

/**
 * The share of a ranked set that can show anywhere from a camera `height` tiles over the ground
 * (the nearest ground is that far from the eye): what a layer needs to draw at all.
 */
export function nearShare(height: number, level: NearLevel): number {
  const amount = nearAmount(Math.max(0, height), level);
  if (amount <= 0) return 0;
  // A rank shows from 0.8 rank of the amount (nearGrow).
  return Math.min(nearDensity(level), amount / 0.8 + 0.001);
}

/**
 * The same sums for a shader. `uNear` is (NEAR_FULL, the level's end, the level's density, 0) and
 * `uNearDisc` the disc (x, z, r). `qNearAmount(p)` is the amount at a world point: by the eye's
 * distance, and fading to nothing toward the disc's rim so the fill's edge never shows.
 */
export const NEAR_GLSL = /* glsl */ `
uniform vec4 uNear;
uniform vec3 uNearDisc;
float qNearAmount(vec3 p) {
  if (uNear.y <= 0.0 || uNearDisc.z <= 0.0) return 0.0;
  float eye = max(distance(cameraPosition, p), 0.001);
  float t = clamp((1.0 / eye - 1.0 / uNear.y) / (1.0 / uNear.x - 1.0 / uNear.y), 0.0, 1.0);
  float rim = 1.0 - smoothstep(${DISC_RIM.toFixed(2)} * uNearDisc.z, uNearDisc.z, distance(p.xz, uNearDisc.xy));
  return t * t * (3.0 - 2.0 * t) * rim;
}
float qNearGrow(float rank, float amount) {
  if (rank >= uNear.z) return 0.0;
  return smoothstep(rank * 0.8, rank * 0.8 + 0.2, amount);
}
`;
