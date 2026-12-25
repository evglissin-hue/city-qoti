// The small plants of short grass, painted on the ground: tufts, daisies, buttercups, clover. Near the eye each
// stands as a card of its own (layers/flora.ts); past that there are thousands in a view, and they are stickers:
// the same plants off the same sheet (packages/art herbs.ts), laid flat by the ground's own shader, each
// turned to the eye and drawn out along the ground by just as much as the view foreshortens it, so it looks as
// if it stood there. At most one look at the sheet for each of three layers of them, whatever their number: no draw, no
// triangle, no list to keep.
import { HERB_GRID, HERB_SHAPES, HERBS, type HerbId } from '@qoti/art';
import { DataTexture, RGBAFormat, UnsignedByteType, Vector4, type Texture } from 'three';
import { grown } from './flora';
import { smallPrint } from './smallPrint';

/** The eye's distance (tiles) at which they begin, and where they have all come: the cards leave as they do. */
const FROM = [6, 12] as const;
/** A pixel this wide (tiles) and they begin to melt into the grass; this wide and they are gone. */
const MELT = [0.045, 0.075] as const;

const cellOf = (id: HerbId): string => (HERBS.findIndex((h) => h.id === id) * HERB_SHAPES).toFixed(1);

interface StickerUniforms {
  /** The plant sheet (a clear texel until it is painted). */
  uHerbs: { value: Texture };
  /** How grown a tuft, a daisy, a buttercup and a clover are today, each 0 to 1. */
  uStickers: { value: Vector4 };
  /** 1, or 0 on a preset without them. */
  uSmallPrint: { value: number };
}

const byEnv = new WeakMap<object, StickerUniforms>();

export function stickersFor(env: object): StickerUniforms {
  let u = byEnv.get(env);
  if (!u) {
    const clear = new DataTexture(new Uint8Array(4), 1, 1, RGBAFormat, UnsignedByteType);
    clear.needsUpdate = true;
    u = {
      uHerbs: { value: clear },
      uStickers: { value: new Vector4(1, 0, 0, 0) },
      uSmallPrint: smallPrint(env),
    };
    byEnv.set(env, u);
  }
  return u;
}

/** Sets them for a day of the year (`yearDay`). True when it changed what one sees. */
export function growStickers(env: object, day: number): boolean {
  const v = stickersFor(env).uStickers.value;
  const [daisy, buttercup, clover] = [grown('daisy', day), grown('buttercup', day), grown('clover', day)];
  if (v.y === daisy && v.z === buttercup && v.w === clover) return false;
  v.set(1, daisy, buttercup, clover);
  return true;
}

/**
 * GLSL: `qStickers(col, wp, blot, dx, dy, low, far, px)` lays them on the ground's color. `low` is how short the grass is
 * there (none in the long), `far` the eye's distance, `px` a pixel in tiles. `blot` is the ground's
 * own read of the washes (washes.ts). Needs `uAutumn` and `uBare`.
 */
export const STICKER_GLSL = /* glsl */ `
uniform sampler2D uHerbs;
uniform vec4 uStickers;
uniform float uSmallPrint;
vec3 qStickerHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
// One layer: a sticker or none to each cell of a grid laid askew, single plants or whole companies of them. right
// and away: the page's right, and away from the eye, on the ground; squash: how much the view shortens
// what lies along away. odds: how many cells in one hold a daisy, how many that or another flower, and how
// many anything at all.
void qStickerLayer(inout vec3 col, vec2 wp, vec3 odds, vec2 dx, vec2 dy, vec2 right, vec2 away, float squash, vec2 askew, float cell, float salt, bool many, float amount) {
  mat2 T = mat2(askew.x, askew.y, -askew.y, askew.x);
  vec2 id = floor(T * wp / cell);
  vec3 h = qStickerHash(id + salt);
  if (h.z >= odds.z) return;
  vec2 at = ((id + 0.5 + (h.xy - 0.5) * (many ? 0.3 : 0.44)) * cell) * T;
  float vary_ = fract(h.y * 9.7);
  float plant;
  float size;
  if (many) {
    plant = h.z < odds.x ? ${cellOf('daisy-drift')} : h.z < odds.y ? ${cellOf('clover-mat')} : ${cellOf('tufts')};
    size = 0.44 + 0.36 * vary_;
  } else {
    plant = h.z < odds.x ? ${cellOf('daisy')} : h.z < odds.y ? (vary_ < 0.5 ? ${cellOf('buttercup')} : ${cellOf('dandelion')}) : ${cellOf('tuft')};
    size = (h.z < odds.y ? 0.16 : 0.21) * (0.7 + 0.62 * vary_);
  }
  vec2 off = wp - at;
  vec2 q = vec2(dot(off, right) * (h.x < 0.5 ? -1.0 : 1.0), dot(off, away) * squash) / size + vec2(0.0, 0.5);
  // The shade at one plant's foot.
  if (!many) col *= 1.0 - 0.2 * amount * (1.0 - smoothstep(0.0, 0.42, length(vec2(q.x, (q.y - 0.06) * 1.5))));
  if (abs(q.x) > 0.5 || q.y < 0.0 || q.y > 1.0) return;
  float n = plant + floor(fract(h.x * 7.13) * ${HERB_SHAPES}.0);
  const vec2 GRID = vec2(${HERB_GRID[0].toFixed(1)}, ${HERB_GRID[1].toFixed(1)});
  vec2 uv = (vec2(mod(n, GRID.x), floor(n / GRID.x)) + vec2(q.x + 0.5, q.y)) / GRID;
  vec2 gx = vec2(dot(dx, right), dot(dx, away) * squash) / size / GRID;
  vec2 gy = vec2(dot(dy, right), dot(dy, away) * squash) / size / GRID;
  vec4 c = textureGrad(uHerbs, uv, gx, gy);
  // Grass goes to straw with the year, as it does on the cards that stand (layers/flora.ts).
  if (h.z >= odds.y) c.rgb = mix(c.rgb, vec3(0.62, 0.43, 0.17) * (0.5 + 2.2 * c.g), max(0.8 * uAutumn, 0.7 * uBare));
  // (Leaves have something of the color of what they grow in; a flower is all its own.)
  float leaf = smoothstep(0.0, 0.05, c.g - max(c.r, c.b)) * (many && h.z < odds.y ? 0.42 : 0.25);
  col = mix(col, c.rgb, smoothstep(0.16, 0.6, c.a) * amount * (1.0 - leaf));
}
void qStickers(inout vec3 col, vec2 wp, vec4 blot, vec2 dx, vec2 dy, float low, float far, float px) {
  // (From a walker's eye the ground is all but edge on, and only what stands is seen.)
  float over = (cameraPosition.y - vQWorld.y) / far;
  float amount = uSmallPrint * low * smoothstep(0.12, 0.26, over) * smoothstep(${FROM[0].toFixed(1)}, ${FROM[1].toFixed(1)}, far) * (1.0 - smoothstep(${MELT[0].toFixed(3)}, ${MELT[1].toFixed(3)}, px));
  if (amount < 0.02) return;
  vec2 right = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0]) + vec2(1e-5, 0.0));
  vec2 away = vec2(right.y, -right.x);
  float squash = clamp(over, 0.24, 1.0);
  // Daisies in their drifts, clover and buttercups by where the washes run, and tufts in companies. (The washes change
  // so slowly that a sticker is one thing all over.)
  float drift = smoothstep(0.58, 0.8, blot.a * 0.55 + blot.g * 0.45) * uStickers.y;
  float company = smoothstep(0.4, 0.68, blot.b * 0.65 + blot.a * 0.35);
  vec3 many = vec3(0.88 * drift, 0.6 * smoothstep(0.68, 0.9, blot.r) * uStickers.w, (0.03 + 0.66 * company) * uStickers.x);
  vec3 one = vec3(0.42 * drift, 0.42 * smoothstep(0.6, 0.86, blot.g) * uStickers.z, (0.05 + 0.5 * company) * uStickers.x);
  many = vec3(many.x, many.x + many.y, many.x + many.y + many.z);
  one = vec3(one.x, one.x + one.y, one.x + one.y + one.z);
  qStickerLayer(col, wp, many, dx, dy, right, away, squash, vec2(0.927, 0.375), 1.44, 3.7, true, amount);
  qStickerLayer(col, wp, many, dx, dy, right, away, squash, vec2(0.276, 0.961), 1.79, 17.3, true, amount);
  qStickerLayer(col, wp, one, dx, dy, right, away, squash, vec2(0.574, -0.819), 0.62, 31.9, false, amount);
}
`;
