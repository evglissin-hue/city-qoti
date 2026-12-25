// The pen on the live picture (docs/spec/17-presentation.md, Poster paint: the pen). The valley is
// painted, then drawn over in ink, as the plates of an old picture book are: a line where one thing
// stands in front of another, a fainter one where a surface turns (a ridge, a corner, a door's
// reveal). The books' pictures have had a pen since they were first drawn (`ink.ts`); this is the
// same idea on the game itself, made cheap enough for every frame.
//
// A line is read from depth alone. The depth buffer is linear in screen space along any plane (it
// is an affine of 1/z), so its second difference is zero on flat ground, a wall or a roof however
// steeply it recedes, and what is left is an edge: large where the depth steps, small where a surface
// folds. Only the nearer side of a step is inked, so a line belongs to the thing in front and never
// doubles.
//
// At rest the lines of the static layers are drawn once a still frame, with the pen's own soft edge
// (five looks a pixel), into a one-channel sheet the restore pass lays over the picture under the
// moving layers (`cache.ts`): an idle frame pays one fetch. A moving frame draws them in the final
// pass from the depth of the frame itself (`post.ts`): five fetches, one look.
//
// And when the ink is dry, a thin stroke of white: on the light's side of a thing, just inside its line, where a
// ridge, a sill or a rail catches the sky. It is laid into the same sheet (ink over nothing, white under it),
// so only a picture at rest has it and an idle frame pays nothing more.
import { MathUtils, Vector2, Vector3, Vector4, type Texture } from 'three';

/** How the pen draws. *(tune)* */
export const PEN = {
  /** A step this share of the distance starts a line, and this one draws it in full. */
  step: [0.0028, 0.0105],
  /** Close in, a step under this many tiles is texture, not an edge. */
  least: 0.045,
  /** A fold (the change of slope across a pixel) that starts a crease, and that draws it in full. */
  fold: [0.7, 2.0],
  /** A crease's strength beside a line's. */
  crease: 0.34,
  /** The strength of a full line, and the share of it that lies on leaves and grass: drawn round, they are cut paper. */
  strength: 0.68,
  green: 0.2,
  /** The view distances (tiles) between which creases go, and the lines thin to their far share. */
  creaseGone: [36, 80],
  thin: [60, 170],
  far: 0.4,
  /** The ink, as what it leaves of the paint under it (linear): a warm aubergine by day. */
  day: [0.27, 0.19, 0.27],
  /** And by night, a deep blue. */
  night: [0.24, 0.24, 0.42],
  /** The pen's width in CSS pixels, near and far. */
  width: [1.15, 0.9],
  /** The white's strength by day and by night, and its color (what it adds to the paint, linear). */
  white: [0.3, 0.2],
  chalk: [0.62, 0.54, 0.4],
} as const;

export interface PenUniforms {
  /** The depth the lines are read from. */
  tPenDepth: { value: Texture | null };
  /** One pen width in uv, and the angle it subtends (the change of slope is measured by it). */
  uPenPx: { value: Vector2 };
  uPenAngle: { value: number };
  /** near, far (the camera's planes), the step that starts a line and the one that draws it. */
  uPenLens: { value: Vector4 };
  /** The lines' strength, the creases' strength, and the view distance. */
  uPenWeight: { value: Vector3 };
  uPenInk: { value: Vector3 };
  /** The way to the light across the page (right and up, a unit vector), and how much white there is. */
  uPenLight: { value: Vector3 };
}

export function penUniforms(): PenUniforms {
  return {
    tPenDepth: { value: null },
    uPenPx: { value: new Vector2(1 / 1280, 1 / 800) },
    uPenAngle: { value: 0.001 },
    uPenLens: { value: new Vector4(0.5, 2000, PEN.step[0], PEN.step[1]) },
    uPenWeight: { value: new Vector3(0, 0, 60) },
    uPenInk: { value: new Vector3(...PEN.day) },
    uPenLight: { value: new Vector3(0, 1, 0) },
  };
}

/** What the renderer knows of a frame the pen draws on. */
export interface PenView {
  near: number;
  far: number;
  /** The camera's distance to what it looks at (tiles) and its vertical field of view (degrees). */
  distance: number;
  fov: number;
  /** The canvas in CSS pixels. */
  width: number;
  height: number;
  /** 0 by day, 1 at full night. */
  night: number;
  /** 0 to 1: the player's setting, or 0 with the pen put down. */
  strength: number;
  /** Where the sun or the moon stands on the page: to the right and up, in the camera's own terms. */
  light?: readonly [right: number, up: number];
}

const ramp = (x: number, a: number, b: number): number => MathUtils.smoothstep(x, a, b);

/** Sets the pen for a view: how wide, how strong, what counts as an edge at this distance. */
export function setPen(u: PenUniforms, v: PenView): void {
  const thin = ramp(v.distance, PEN.thin[0], PEN.thin[1]);
  const w = PEN.width[0] + (PEN.width[1] - PEN.width[0]) * ramp(v.distance, 12, 60);
  u.uPenPx.value.set(w / Math.max(1, v.width), w / Math.max(1, v.height));
  u.uPenAngle.value = (2 * Math.tan(MathUtils.degToRad(v.fov / 2)) * w) / Math.max(1, v.height);
  const from = Math.max(PEN.step[0], PEN.least / Math.max(1, v.distance));
  u.uPenLens.value.set(v.near, v.far, from, from + (PEN.step[1] - PEN.step[0]));
  const k = v.strength * PEN.strength;
  u.uPenWeight.value.set(
    k * (1 + (PEN.far - 1) * thin),
    k * PEN.crease * (1 - ramp(v.distance, PEN.creaseGone[0], PEN.creaseGone[1])),
    v.distance,
  );
  const n = Math.min(1, Math.max(0, v.night));
  // The sky is over everything, whatever side the sun is on: the white is mostly on upper edges.
  const [right, up] = v.light ?? [0, 1];
  const [lx, ly] = [right * 0.8, 0.75 + 0.5 * Math.max(0, up)];
  const len = Math.hypot(lx, ly);
  u.uPenLight.value.set(lx / len, ly / len, v.strength * (PEN.white[0] + (PEN.white[1] - PEN.white[0]) * n));
  u.uPenInk.value.set(
    PEN.day[0] + (PEN.night[0] - PEN.day[0]) * n,
    PEN.day[1] + (PEN.night[1] - PEN.day[1]) * n,
    PEN.day[2] + (PEN.night[2] - PEN.day[2]) * n,
  );
}

/**
 * The three texels of a column the pen reads for a point at `uv` of a depth texture `size` texels tall, with
 * a pen `px` wide (in uv): the twin of `qPenAt`'s first lines, for the test that holds it to a plane.
 */
export function penLooks(uv: number, size: number, px: number): [down: number, at: number, up: number] {
  const step = Math.max(Math.floor(px * size + 0.5), 1);
  const at = Math.floor(uv * size);
  return [at - step, at, at + step];
}

/**
 * The pen's GLSL. `qPenAt(uv)` is how much ink a pixel takes (0 to 1) from the depth about it;
 * `qPenLay(color, ink)` lays it on, thinner on leaves (a crown is a hundred small edges, and drawn
 * in full it is a scribble); below 0 the ink is white (`qPenWhite`), and leaves have none. `qPenKeep` and
 * `qPenKept` put the two in one channel of a byte and take them out again.
 */
export const PEN_GLSL = /* glsl */ `
uniform sampler2D tPenDepth;
uniform vec2 uPenPx;
uniform float uPenAngle;
uniform vec4 uPenLens;
uniform vec3 uPenWeight;
uniform vec3 uPenInk;
uniform vec3 uPenLight;
float qPenAt(vec2 uv) {
  // Every look falls on the middle of a texel and both steps are the same whole number of them (penLooks).
  // A frame drawn smaller than the canvas otherwise reads one neighbor and itself on some rows, and the
  // slope of flat ground passes for an edge: level lines ruled across the picture like lined paper.
  vec2 size = vec2(textureSize(tPenDepth, 0));
  vec2 step_ = max(floor(uPenPx * size + 0.5), 1.0) / size;
  uv = (floor(uv * size) + 0.5) / size;
  float d = texture2D(tPenDepth, uv).r;
  if (d >= 1.0) return 0.0;
  float dl = texture2D(tPenDepth, uv - vec2(step_.x, 0.0)).r;
  float dr = texture2D(tPenDepth, uv + vec2(step_.x, 0.0)).r;
  float du = texture2D(tPenDepth, uv + vec2(0.0, step_.y)).r;
  float dd = texture2D(tPenDepth, uv - vec2(0.0, step_.y)).r;
  float range = uPenLens.y - uPenLens.x;
  float z = uPenLens.x * uPenLens.y / (uPenLens.y - d * range);
  // The second difference as a share of the distance; positive where this pixel stands in front.
  float k = z * range / (uPenLens.x * uPenLens.y);
  float s = max(dl + dr - 2.0 * d, du + dd - 2.0 * d) * k;
  float line = smoothstep(uPenLens.z, uPenLens.w, s) * uPenWeight.x;
  float fold = smoothstep(${PEN.fold[0].toFixed(2)}, ${PEN.fold[1].toFixed(2)}, s * uPenPx.y / (uPenAngle * step_.y)) * uPenWeight.y;
  // Far land keeps its haze: the pen lifts well past what the view looks at.
  float reach = 1.0 - smoothstep(1.4, 3.4, z / uPenWeight.z);
  return max(line, fold) * reach;
}
// The white at a point: there is a line one pen's width off toward the light, and this is the same thing's
// near side of it. (own: the ink at the point itself, where no white shows.)
float qPenWhite(vec2 uv, float own) {
  if (uPenLight.z <= 0.0 || own > 0.3) return 0.0;
  vec2 size = vec2(textureSize(tPenDepth, 0));
  vec2 off = floor(uPenLight.xy * max(floor(uPenPx * size + 0.5), 1.0) + 0.5) / size;
  float d = texture2D(tPenDepth, uv).r;
  float e = texture2D(tPenDepth, uv + off).r;
  float range = uPenLens.y - uPenLens.x;
  float z = uPenLens.x * uPenLens.y / (uPenLens.y - d * range);
  float ze = uPenLens.x * uPenLens.y / (uPenLens.y - e * range);
  float same = 1.0 - smoothstep(0.004, 0.012, abs(z - ze) / z);
  return qPenAt(uv + off) * same * (1.0 - own / 0.3) * uPenLight.z;
}
float qPenKeep(float ink) { return 0.25 + ink * (ink > 0.0 ? 0.75 : 0.25); }
float qPenKept(float v) { float x = v - 0.25; return abs(x) < 0.004 ? 0.0 : x > 0.0 ? x / 0.75 : x * 4.0; }
vec3 qPenLay(vec3 c, float ink) {
  float leaf = smoothstep(0.03, 0.16, (c.g - max(c.r * 0.96, c.b)) / max(c.g, 0.02));
  if (ink < 0.0) return c + (c + 0.05) * vec3(${PEN.chalk.map((v) => v.toFixed(2)).join(', ')}) * (-ink * (1.0 - leaf));
  return c * mix(vec3(1.0), uPenInk, ink * (1.0 - ${(1 - PEN.green).toFixed(2)} * leaf));
}
`;
