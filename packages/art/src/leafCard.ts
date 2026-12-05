// P5B: leaf cards, shared by the client's crown material (forest trees, bushes, hedgerows) and the
// kit material (fruit and orchard trees). A card is a quad whose corners all sit at its center; a
// vertex shader spreads them in view space, so the card faces the camera, and the fragment shader
// cuts it to a spray of leaves with `LEAF_MASK_GLSL`.
//
// The kit material's geometry has no spare attribute (position, normal, color, glow, surface, and
// the lots' batches copy exactly those), so a kit card says which corner it is and how wide the card
// is in its `surface` byte: ids from `CARD_SURFACE` up, past every real surface. The kit shader
// reads such a vertex as a leaf (`SURFACE.leaf`) and no other surface changes.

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

/**
 * The leaf cluster a card is cut to: a spray of sixteen small pointed leaves, all hanging roughly
 * one way round a small knot (no center to radiate from, so a card never reads as a star or a
 * flower), every card its own (the `id` sets each leaf's place, length and turn). x is positive
 * inside; y is positive on the leaves that stand clear of the knot. `soft` (0 near to 1 far) relaxes
 * it to an uneven lump as the card shrinks toward a few pixels, so a far crown is a quiet mass and
 * nothing sparkles. `kind` 0 broad leaves, 1 needles (thin, hanging), 2 small hanging leaves.
 */
export const LEAF_MASK_GLSL = /* glsl */ `
vec2 qLeafMask(vec2 uv, float id, float soft, float kind) {
  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  float lump = 0.68 + 0.13 * sin(ang * 3.0 + id * 40.0) + 0.08 * sin(ang * 5.0 - id * 23.0) - r;
  // Far (a card of a few pixels, most of what Low and the opening camera draw): the lump alone,
  // without the sixteen leaves.
  if (soft > 0.995) return vec2(lump, 0.0);
  float needle = step(0.5, kind) * (1.0 - step(1.5, kind));
  float small = step(1.5, kind);
  float body = 0.36 + 0.06 * needle - length(uv - vec2(0.0, 0.12 + 0.1 * needle));
  float m = body;
  float wide = mix(mix(0.125, 0.07, needle), 0.1, small);
  float spread = mix(mix(2.6, 0.9, needle), 1.5, small);
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float h = fract(id * (7.13 + fi * 3.71) + fi * 0.618);
    float h2 = fract(h * 9.37 + id * 3.1);
    float h3 = fract(h2 * 5.71 + fi * 0.37);
    float a = (fi + 0.9 * h) * 0.3927 + id * 6.2832;
    vec2 at = vec2(cos(a), sin(a)) * (0.26 + 0.4 * h2) + vec2(0.0, 0.12);
    float turn = -1.5708 + (h3 - 0.5) * spread;
    vec2 d = vec2(cos(turn), sin(turn));
    float len = (0.17 + 0.1 * h + 0.1 * needle) * (1.0 - 0.3 * small);
    vec2 q = uv - at;
    float al = dot(q, d) / len;
    float ac = dot(q, vec2(-d.y, d.x));
    m = max(m, wide * (1.0 - al * al) - abs(ac));
  }
  // Between: toward the uneven lump (never a disc: a crown of coins is a pattern again).
  return vec2(mix(m, lump, soft), m - body);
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
  mvPosition.xy += vQCard.xy * qKitCardSize * qCs;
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
