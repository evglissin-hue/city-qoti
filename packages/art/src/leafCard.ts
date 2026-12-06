// P5B: leaf cards, shared by the client's crown material (forest trees, bushes, hedgerows) and the
// kit material (fruit and orchard trees). A card is a quad whose corners all sit at its center; a
// vertex shader spreads them in view space, so the card faces the camera, and the fragment shader
// cuts it to a spray of leaves with `LEAF_MASK_GLSL`.
//
// The kit material's geometry has no spare attribute (position, normal, color, glow, surface, and
// the lots' batches copy exactly those), so a kit card says which corner it is and how wide the card
// is in its `surface` byte: ids from `CARD_SURFACE` up, past every real surface. The kit shader
// reads such a vertex as a leaf (`SURFACE.leaf`) and no other surface changes.

import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, UnsignedByteType } from 'three';

/** The first surface byte that means "a leaf card's corner" (real surfaces end at 24). */
export const CARD_SURFACE = 32;
/** A kit card's half widths: `CARD_SIZES` steps from `CARD_SIZE_MIN`, `CARD_SIZE_STEP` apart (world units). */
export const CARD_SIZES = 16;
export const CARD_SIZE_MIN = 0.03;
export const CARD_SIZE_STEP = 0.012;

/** A card's two triangles by corner index (0 to 3, counterclockwise from the lower left). */
export const CARD_TRIANGLES: readonly number[] = [0, 1, 2, 0, 2, 3];
/** The corners' places on the card (-1 to 1). */
export const CARD_CORNER_UV: readonly [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

/** The surface byte of a kit card's corner: the corner (0 to 3) and the nearest size step. */
export function cardSurface(corner: number, size: number): number {
  const step = Math.min(CARD_SIZES - 1, Math.max(0, Math.round((size - CARD_SIZE_MIN) / CARD_SIZE_STEP)));
  return CARD_SURFACE + (corner & 3) + 4 * step;
}

/** What a surface byte says about a card corner, or null for a real surface. */
export function cardOfSurface(id: number): { corner: number; size: number } | null {
  if (id < CARD_SURFACE || id >= CARD_SURFACE + 4 * CARD_SIZES) return null;
  const k = id - CARD_SURFACE;
  return { corner: k & 3, size: CARD_SIZE_MIN + Math.floor(k / 4) * CARD_SIZE_STEP };
}

/** The mask atlas: `LEAF_VARIANTS` sprays a kind across, the three kinds down (a spare row below). */
export const LEAF_VARIANTS = 16;
export const LEAF_CELL = 64;
const LEAF_ROWS = 4;
/** How the atlas stores a distance: 0.5 at the outline, `LEAF_GAIN` (R) and `CLEAR_GAIN` (G) a unit. */
const LEAF_GAIN = 2;
const CLEAR_GAIN = 4;

const fract = (x: number): number => x - Math.floor(x);

/**
 * The leaf cluster a card is cut to, at a point of the card (-1 to 1): a spray of sixteen small
 * pointed leaves, all hanging roughly one way round a small knot (no center to radiate from, so a
 * card never reads as a star or a flower), every `id` (0 to 1) its own spray (each leaf's place,
 * length and turn). `kind` 0 broad leaves, 1 needles (thin, hanging), 2 small hanging leaves.
 * Returns the distance inside the outline (positive inside) and how far a point stands clear of the
 * knot (positive on the leaves). P5B's performance round bakes this into `leafMaskAtlas` once; it
 * ran per fragment before, sixteen leaves and four trig calls each.
 */
export function leafSpray(kind: number, id: number): (u: number, v: number) => [number, number] {
  const needle = kind === 1 ? 1 : 0;
  const small = kind === 2 ? 1 : 0;
  const knot = 0.36 + 0.06 * needle;
  const knotY = 0.12 + 0.1 * needle;
  const wide = needle ? 0.07 : small ? 0.1 : 0.125;
  const spread = needle ? 0.9 : small ? 1.5 : 2.6;
  const leaves: [number, number, number, number, number][] = [];
  for (let i = 0; i < 16; i++) {
    const h = fract(id * (7.13 + i * 3.71) + i * 0.618);
    const h2 = fract(h * 9.37 + id * 3.1);
    const h3 = fract(h2 * 5.71 + i * 0.37);
    const a = (i + 0.9 * h) * 0.3927 + id * 6.2832;
    const reach = 0.26 + 0.4 * h2;
    const turn = -1.5708 + (h3 - 0.5) * spread;
    leaves.push([
      Math.cos(a) * reach,
      Math.sin(a) * reach + 0.12,
      Math.cos(turn),
      Math.sin(turn),
      (0.17 + 0.1 * h + 0.1 * needle) * (1 - 0.3 * small),
    ]);
  }
  return (u, v) => {
    const body = knot - Math.hypot(u, v - knotY);
    let m = body;
    for (const [x, y, dx, dy, len] of leaves) {
      const qx = u - x;
      const qy = v - y;
      const al = (qx * dx + qy * dy) / len;
      const ac = -qx * dy + qy * dx;
      m = Math.max(m, wide * (1 - al * al) - Math.abs(ac));
    }
    // Nothing reaches the card's edge (a long needle would): the atlas's cells end outside the
    // outline, so no mip blends one spray into its neighbor.
    m = Math.min(m, 0.94 - Math.max(Math.abs(u), Math.abs(v)));
    return [m, m - body];
  };
}

/** The atlas's bytes (RGBA: R the outline distance, G the stand-clear value), the same every time. */
export function leafMaskData(): { data: Uint8Array; width: number; height: number } {
  const width = LEAF_VARIANTS * LEAF_CELL;
  const height = LEAF_ROWS * LEAF_CELL;
  const data = new Uint8Array(width * height * 4);
  const byte = (x: number): number => Math.min(255, Math.max(0, Math.round(x * 255)));
  for (let kind = 0; kind < 3; kind++)
    for (let variant = 0; variant < LEAF_VARIANTS; variant++) {
      const at = leafSpray(kind, (variant + 0.37) / LEAF_VARIANTS);
      for (let py = 0; py < LEAF_CELL; py++)
        for (let px = 0; px < LEAF_CELL; px++) {
          const [m, clear] = at(((px + 0.5) / LEAF_CELL) * 2 - 1, ((py + 0.5) / LEAF_CELL) * 2 - 1);
          const o = ((kind * LEAF_CELL + py) * width + variant * LEAF_CELL + px) * 4;
          data[o] = byte(0.5 + m * LEAF_GAIN);
          data[o + 1] = byte(0.5 + clear * CLEAR_GAIN);
          data[o + 3] = 255;
        }
    }
  return { data, width, height };
}

let atlas: DataTexture | null = null;

/** The baked leaf masks as one mipmapped texture, made on first use and shared by every material. */
export function leafMaskAtlas(): DataTexture {
  if (atlas) return atlas;
  const { data, width, height } = leafMaskData();
  atlas = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  atlas.minFilter = LinearMipmapLinearFilter;
  atlas.magFilter = LinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  return atlas;
}

/**
 * The cut in a fragment shader: one fetch from the atlas (`uLeafAtlas`). A card picks one of the
 * `LEAF_VARIANTS` sprays of its kind by its `id` and may mirror it, so a crown shows thirty-two
 * sprays a kind, overlapping at every size and turn of light. x is positive inside; y is positive
 * on the leaves that stand clear of the knot. `soft` (0 near to 1 far) relaxes the outline to an
 * uneven lump as the card shrinks toward a few pixels (an off-center round, its place and size from
 * the id: never a centered disc, a crown of coins is a pattern again), and a card that small skips
 * the fetch. Cells end outside the outline, so the mips never bleed one spray into the next.
 */
export const LEAF_MASK_GLSL = /* glsl */ `
uniform sampler2D uLeafAtlas;
vec2 qLeafMask(vec2 uv, float id, float soft, float kind) {
  vec2 off = vec2(fract(id * 5.37), fract(id * 9.71)) - 0.5;
  float lump = 0.62 + 0.14 * fract(id * 3.19) - length(uv - off * 0.34);
  if (soft > 0.995) return vec2(lump, 0.0);
  float variant = floor(fract(id * 7.31) * ${LEAF_VARIANTS}.0);
  vec2 c = uv * 0.5 + 0.5;
  c.x = fract(id * 13.7) < 0.5 ? c.x : 1.0 - c.x;
  vec2 s = texture2D(uLeafAtlas, (vec2(variant, floor(kind + 0.5)) + c) / vec2(${LEAF_VARIANTS}.0, ${LEAF_ROWS}.0)).rg;
  return vec2(mix((s.r - 0.5) / ${LEAF_GAIN}.0, lump, soft), (s.g - 0.5) / ${CLEAR_GAIN}.0);
}
`;

/** Kit material, vertex head: the card varying (xy the place on the card, z 0 or 1 plus the card's id). */
export const KIT_CARD_VERTEX_HEAD = /* glsl */ `
varying vec3 vQCard;
float qKitCardSize = 0.0;
`;

/** Kit material, with the sway (before the surface id is used): decode a card corner, read it as a leaf. */
export const KIT_CARD_DECODE = /* glsl */ `
vQCard = vec3(0.0);
if (surface > ${(CARD_SURFACE - 0.5).toFixed(1)}) {
  float qCk = surface - ${CARD_SURFACE.toFixed(1)};
  float qCorner = mod(qCk, 4.0);
  qKitCardSize = ${CARD_SIZE_MIN.toFixed(3)} + floor(qCk / 4.0) * ${CARD_SIZE_STEP.toFixed(3)};
  vQCard.xy = vec2(qCorner > 0.5 && qCorner < 2.5 ? 1.0 : -1.0, qCorner > 1.5 ? 1.0 : -1.0);
  vQCard.z = 1.0 + fract(sin(dot(position, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  vQSurf = 13.0;
}
`;

/** Kit material, after `project_vertex`: spread the card's corners in view space. */
export const KIT_CARD_PROJECT = /* glsl */ `
if (vQCard.z > 0.5) {
  float qCs = length(modelMatrix[0].xyz);
#ifdef USE_INSTANCING
  qCs *= length(instanceMatrix[0].xyz);
#endif
#ifdef USE_BATCHING
  qCs *= length(batchingMatrix[0].xyz);
#endif
  // A card facing well away from the eye sits behind its own clump: it keeps no area. And a crown
  // sheds cards with distance, each by its own rank (the crown material's rule, treeMaterial.ts).
  float qKeep = mix(1.0, 0.36, smoothstep(15.0, 42.0, length(mvPosition.xyz)));
  float qSize = clamp((qKeep - fract(vQCard.z)) * 10.0 + 1.0, 0.0, 1.0) * (1.0 + 0.3 * (1.0 - qKeep));
  if (dot(normalize(transformedNormal), normalize(-mvPosition.xyz)) > -0.3)
    mvPosition.xy += vQCard.xy * 0.92 * qKitCardSize * qSize * qCs;
  // (The quad is cut to 0.92 of the card: its corners are always empty.)
  vQCard.xy *= 0.92;
  gl_Position = projectionMatrix * mvPosition;
}
`;

/** Kit material, fragment head and the cut (in `color_fragment`, before the surface's pattern). */
export const KIT_CARD_FRAGMENT_HEAD = /* glsl */ `
varying vec3 vQCard;
${LEAF_MASK_GLSL}
`;
export const KIT_CARD_FRAGMENT = /* glsl */ `
if (vQCard.z > 0.5) {
  float qSoft = smoothstep(0.16, 0.5, length(fwidth(vQCard.xy)));
  vec2 qM = qLeafMask(vQCard.xy, fract(vQCard.z), qSoft, 0.0);
  if (qM.x < 0.0) discard;
  diffuseColor.rgb *= 1.0 + (0.07 * vQCard.y + 0.05 * smoothstep(0.0, 0.08, qM.y) - 0.02) * (1.0 - 0.7 * qSoft);
}
`;
