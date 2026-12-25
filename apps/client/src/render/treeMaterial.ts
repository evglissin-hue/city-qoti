import {
  Float32BufferAttribute,
  MeshDepthMaterial,
  MeshLambertMaterial,
  RGBADepthPacking,
  ShaderChunk,
  Vector2,
  type BufferGeometry,
  type Texture,
} from 'three';
import { LEAF_KIND, LEAF_MASK_GLSL, leafMaskAtlas } from '@qoti/art';
import { NOISE_GLSL, type WorldEnv } from './env';
import { GARDEN_GROWTH_GLSL, GARDEN_KIND_GLSL, GARDEN_PAINT_GLSL } from './gardenYear';
import { LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';
import { POOL_GLSL } from './shapePool';
import { LAID_BACK_GLSL } from './turf';
import { WIND_GLSL, windUniforms } from './wind';

/**
 * The crown material's `tkind` on every vertex of a geometry (the tree table's `shade`,
 * `TREE_KIND_GLSL` below).
 */
export function markKind(g: BufferGeometry, kind: number): void {
  const n = g.getAttribute('position').count;
  g.setAttribute('tkind', new Float32BufferAttribute(new Float32Array(n).fill(kind), 1));
}

/**
 * The distances (tiles from the eye, at Medium) between which a near crown's sprays of leaves shrink
 * away and its lobes grow in as whole puffs. Past the second the near level and the far one are the same
 * drawing, so the trees layer hands over beyond it (`TREE_LOD_DISTANCE`).
 */
export const SPRAY_REACH: readonly [number, number] = [16, 26];

/** The `tkind` of ferns and bracken: up late in spring, russet before any tree, down first. */
export const FERN_KIND = 7;

/** `instanceColor.r` holds a tree's tint and, in fours, how deep in a wood it stands (0 alone to 3). */
export const WOOD_STEP = 4;

/**
 * The crown's kinds (`tkind`, the tree table's `shade`): 0 oak, 1 evergreen, 2 birch, 3 willow,
 * 4 maple, 5 poplar, 6 rowan, and 7 the ferns under them (`FERN_KIND`); a bush or a hedge has no attribute
 * and reads 0; from 8 on they are the garden's (`gardenYear.ts`, with `garden`). `qIs` says whether
 * a kind is the one asked; `qRow` is the atlas row a card is cut from (`LEAF_KIND`), by its kind of tree
 * and its place (`PLACE`, kits/trees.ts).
 */
const TREE_KIND_GLSL = /* glsl */ `
float qIs(float k, float v) { return 1.0 - step(0.5, abs(k - v)); }
float qRow(float k, float place) {
  float small = qIs(k, 2.0) + qIs(k, 3.0) + qIs(k, 5.0) + qIs(k, 6.0);
  if (place < 1.5) return ${LEAF_KIND.needle}.0 * qIs(k, 1.0) + ${LEAF_KIND.small}.0 * small;
  if (place < 2.1) return mix(${LEAF_KIND.fallen}.0, ${LEAF_KIND.needles}, qIs(k, 1.0));
  if (place < 2.5) return ${LEAF_KIND.puff}.0;
  if (place < 3.5) return ${LEAF_KIND.puff}.0 + (${LEAF_KIND.lace}.0 - ${LEAF_KIND.puff}.0) * (qIs(k, 2.0) + qIs(k, 6.0));
  if (place < 6.5) return place < 4.5 ? ${LEAF_KIND.strand}.0 : place < 5.5 ? ${LEAF_KIND.twig}.0 : ${LEAF_KIND.frond}.0;
  return place < 7.5 ? ${LEAF_KIND.bough}.0 : place < 8.5 ? ${LEAF_KIND.spike}.0 : ${LEAF_KIND.bell};
}
`;

/**
 * What both passes read. A card is a quad whose six corners all sit at its center (`kits/trees.ts`): the
 * `card` attribute carries each corner's offset (xy, world units) and its place on the card times the
 * kind of card (zw, `PLACE`), and `lobe` the middle and radius of the lobe it takes its light from. The
 * whole part of `dab` is what a vertex is (`GROWS`: 0 leaf, 1 blossom, 2 berry, 3 fine wood that shows
 * when the leaves are off, 4 wood, 5 a guest's leaf that never falls, 6 a flower of spring, 7 one of
 * summer, 8 fallen leaves, 9 fungi), the rest of it its light.
 *
 * `qLeafOn` is how much of its leaf a tree carries today. `uLeaf` is the woods' year: x how far spring's
 * leaves are out, y how far autumn's are down, z how far they have turned. Each kind has its own days in
 * it and each tree its own hour, so a wood greens and thins tree by tree: the birch first, the oak last.
 */
const GROWTH_GLSL = /* glsl */ `
#ifdef QOTI_POOL
${POOL_GLSL}
#else
attribute vec4 card;
attribute vec4 lobe;
attribute float surface;
attribute float tkind;
attribute float dab;
#endif
varying vec3 vQCard;
uniform vec3 uLeaf;
uniform float uBlossom;
uniform float uBerry;
uniform vec3 uFloor;
float qCardScale = 1.0;
float qFar = 1.0;
float qOn = 1.0;
float qSeed = 0.0;
float qCardHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
${TREE_KIND_GLSL}
#ifdef QOTI_GARDEN
${GARDEN_KIND_GLSL}
${GARDEN_GROWTH_GLSL}
#endif
float qLeafOn(float k, float s) {
#ifdef QOTI_GARDEN
  if (k > 7.5) return qGardenLeaf(k, s);
#endif
#ifdef QOTI_LEAF_FALL
  float early = 0.52 - 0.52 * qIs(k, 2.0) - 0.46 * qIs(k, 3.0) - 0.22 * qIs(k, 4.0) - 0.2 * qIs(k, 5.0) - 0.36 * qIs(k, 6.0) - 0.1 * qIs(k, 7.0);
  float late = 0.46 - 0.34 * qIs(k, 2.0) + 0.14 * qIs(k, 3.0) - 0.26 * qIs(k, 4.0) - 0.12 * qIs(k, 5.0) - 0.2 * qIs(k, 6.0) - 0.3 * qIs(k, 7.0);
  float a = early + 0.24 * fract(s * 5.31);
  float b = late + 0.26 * fract(s * 7.77);
  return max(qIs(k, 1.0), smoothstep(a, a + 0.24, uLeaf.x) * (1.0 - smoothstep(b, b + 0.14, uLeaf.y)));
#else
  return 1.0;
#endif
}
// The cut of a vertex's card.
float qCutOf(float place, float what) {
#ifdef QOTI_GARDEN
  if (tkind > 7.5) return qGardenRow(tkind, place, what);
#endif
  return qRow(tkind, place);
}
// How big a card is today (0 to 1): its kind's season, its own turn to come and go, and the eye's distance.
float qCardSize(float place, float rank) {
  float what = floor(dab + 0.001);
  float size = 1.0;
#ifdef QOTI_GARDEN
  if (tkind > 7.5) size = qGardenSize(tkind, qSeed, what, rank, qOn, place);
  else
#endif
  if (what < 0.5) size = clamp((qOn * 1.15 - fract(rank * 7.77)) * 6.7, 0.0, 1.0) * (place > 2.5 ? 0.72 + 0.28 * qOn : 1.0);
  else if (what < 1.5) {
#ifdef QOTI_LEAF_FALL
    // (One birch in seven is a wild cherry, near enough.)
    size = uBlossom * (qIs(tkind, 2.0) > 0.5 ? step(qSeed, 0.14) : 1.0);
#endif
  }
  else if (what < 2.5) size = uBerry;
  else if (what < 3.5) size = clamp((1.0 - qOn) * 1.7, 0.0, 1.0);
  else if (what > 5.5) {
    // The floor's own year: flowers come up a few at a time; most of what falls comes down in late autumn.
    float lot = fract(rank * 7.77);
    if (what < 6.5) size = clamp((uFloor.x * 1.4 - lot * 0.4) * 1.6, 0.0, 1.0);
    else if (what < 7.5) size = clamp((uFloor.y * 1.4 - lot * 0.4) * 1.6, 0.0, 1.0);
    else size = (lot < 0.4 ? 1.0 : clamp((max(uLeaf.y, uLeaf.z * 0.5) * 1.5 - lot) * 4.0, 0.0, 1.0)) * (1.0 - 0.9 * smoothstep(1.0, 1.25, uLeaf.y));
  }
  if (place < 1.5) size *= 1.0 - smoothstep(rank * 0.86, rank * 0.86 + 0.14, qFar);
  else if (fract(place) > 0.1) size *= mix(0.84, 1.0, qFar);
  return size;
}
// Fine wood has no card to shrink: it draws in to its own middle while the leaves are on.
// Fungi do the same out of their season, into the ground.
vec3 qDrawIn(vec3 p) {
  if (abs(card.z) > 0.5) return p;
  if (dab > 2.5 && dab < 3.5) return mix(lobe.xyz, p, clamp((1.0 - qOn) * 1.7, 0.0, 1.0));
  if (dab > 8.5 && dab < 10.0) return mix(lobe.xyz, p, clamp(uFloor.z * 1.6 - 0.6 * qSeed, 0.0, 1.0));
  return p;
}
`;

/**
 * Spreads a card's corners, after `project_vertex`: flat on the ground, turning about its own stem
 * (whips and ferns), or facing the eye. A card facing the eye stands at the depth of its lobe and not at
 * its own, so the pen, which draws a line at every step in depth, draws round a lobe and never round each
 * leaf on it.
 */
const CARD_VERTEX = /* glsl */ `
float qPlace = abs(card.z);
if (qPlace > 0.5) {
  vec2 qAt = card.zw / qPlace;
  // (A bough's corners lie along its line, so its lot is drawn by its lobe.)
  float qRank = qCardHash(qPlace > 6.5 && qPlace < 7.5 ? lobe.xyz : position);
  float qSize = qCardSize(qPlace, qRank) * qCardScale;
#ifdef QOTI_AIRY
  // (All the sprays of a bare bush laid over each other would close it up again: its dimmer ones go from afar.)
  if (dab > 3.9 && dab < 5.0)
    qSize *= 1.0 - smoothstep(AIRY_FROM, AIRY_BY, distance(cameraPosition, qBase)) * (1.0 - smoothstep(0.48, 0.54, fract(dab)));
#endif
  bool qPersp = isPerspectiveMatrix(projectionMatrix);
  vec3 qUpV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  vec3 qMid = mvPosition.xyz;
  float qStand = qMid.z;
  if (qPlace > 1.5 && qPlace < 2.5) {
    // (Along the ground, as its instance is laid.)
    mvPosition.xyz += (viewMatrix * qModel * vec4(card.x, 0.0, -card.y, 0.0)).xyz * (qSize / qCardScale);
  } else if (qPlace > 6.5 && qPlace < 7.5) {
    vec3 qEye = qPersp ? normalize(-qMid) : vec3(0.0, 0.0, 1.0);
    vec3 qAlong = normalize((viewMatrix * qModel * vec4(normal, 0.0)).xyz);
    vec3 qAcross = cross(qAlong, qEye);
    qAcross /= max(length(qAcross), 0.0001);
    mvPosition.xyz += qAcross * card.x * qSize * QOTI_CARD_FLIP;
    QOTI_BOUGH_LIGHT
  } else if ((qPlace > 3.9 && qPlace < 4.5) || qPlace > 5.5) {
    vec3 qEye = qPersp ? normalize(-qMid) : vec3(0.0, 0.0, 1.0);
    vec3 qSide = normalize(cross(qUpV, qEye));
    mvPosition.xyz += (qSide * card.x * QOTI_CARD_FLIP + qUpV * card.y) * qSize;
    QOTI_STEM_LIGHT
  } else {
    // The cut never reaches the card's corners: the quad is drawn a little inside it.
    float qQuad = qPlace < 1.5 ? 0.88 : 0.95;
    // A lobe wider than it is tall is as round as it looks from above.
    vec2 qHalf = vec2(card.x, sign(card.y) * sqrt(card.y * card.y * qUpV.y * qUpV.y + card.x * card.x * (1.0 - qUpV.y * qUpV.y)));
    vec3 qLc = (viewMatrix * qModel * vec4(lobe.xyz, 1.0)).xyz;
    float qR = max(lobe.w * qCardScale, 0.0001);
    vec3 qCn = normalize(normalMatrix * QOTI_CARD_TURN(normal));
    float qFacing = dot(qCn, qPersp ? normalize(-qMid) : vec3(0.0, 0.0, 1.0));
    // A spray whose leaves face well away sits behind its own lobe: it keeps no area.
    if (qPlace < 1.5 && qFacing < -0.3) qSize = 0.0;
    qAt *= qQuad;
    mvPosition.xy += qHalf * qQuad * qSize * vec2(QOTI_CARD_FLIP, 1.0);
    QOTI_LOBE_LIGHT
    qStand = qPlace < 1.5 ? qLc.z + qR * 0.7 + (qMid.z - qLc.z) * 0.3 : qMid.z;
  }
  vQCard = vec3(qAt, 1.0 + qRank);
  gl_Position = projectionMatrix * mvPosition;
  if (qPersp) {
    vec4 qAtDepth = projectionMatrix * vec4(0.0, 0.0, min(qStand + (mvPosition.z - qMid.z), -0.55), 1.0);
    gl_Position.z = qAtDepth.z / qAtDepth.w * gl_Position.w;
#ifdef QOTI_AIRY
    // (A bush that is all twigs, from farther off: no line of the pen's round what is mostly air.)
    if (dab > 3.9 && dab < 5.0)
      gl_Position.z = qLaidBackFrom(gl_Position, cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz, qBase, vec3(0.0, 1.0, 0.0), vec2(AIRY_FROM, AIRY_BY));
#endif
  }
} else if (card.z > 0.25) {
  // A ribbon: the middle line of a bough, widened across the view, its shading turned round it.
  vec3 qEye = isPerspectiveMatrix(projectionMatrix) ? normalize(-mvPosition.xyz) : vec3(0.0, 0.0, 1.0);
  vec3 qAcross = cross((viewMatrix * qModel * vec4(normal, 0.0)).xyz, qEye);
  qAcross /= max(length(qAcross), 0.0001);
  float qHalfWide = card.w * qCardScale * (dab < 4.0 ? clamp((1.0 - qOn) * 1.7, 0.0, 1.0) : 1.0);
  mvPosition.xyz += qAcross * qHalfWide * QOTI_CARD_FLIP;
  gl_Position = projectionMatrix * mvPosition;
  QOTI_RIBBON_LIGHT
}
`;

/** From how far off (tiles) a bare bush is a haze of twigs, and by where all of it is. */
const AIRY = '#define QOTI_AIRY\n#define AIRY_FROM 17.0\n#define AIRY_BY 27.0';

/**
 * The crown material. Trees, bushes, hedgerows and the woods' floor draw with it (the meadow's grass
 * keeps `createFoliageMaterial` in scatter.ts). It paints rather than shades:
 *
 * - **Lobes, not leaves.** Every leaf takes its light from the lobe it hangs on, pixel by pixel (the
 *   lobe is a ball, whatever its cards are), so the cards of a lobe melt into one rounded mass and only
 *   its outline is leafy. Near sprays and far puffs are the same paint.
 * - **Three tones.** A leaf's light (its lobe's place in the crown, which way the lobe turns there, and
 *   the leaf's own luck) is laid on as shade, body and sun, each a color: blue green, the tree's own, and
 *   lemon. The edge between two tones falls along the leaves.
 * - **Wood** has bark with a direction to it, by kind: the oak's furrows, the birch's black bars and
 *   peelings, the pine's plates. Moss takes the north side of a foot in the woods.
 * - **The year** is worked out tree by tree (`qLeafOn`, and the autumn below), so nothing in a wood
 *   happens all at once. Snow lies along boughs and on whatever faces up.
 *
 * Sway follows the one wind (`wind.ts`). Everything is static between steps (`env.staticTime`), so the
 * still frame holds. `skirt` is for trees (their low leaves stand in each other's shade), and so is
 * `leafFall`; bushes, hedges and the floor thin by their geometry. `airy` is for bushes that are bare in
 * winter: from farther off a haze of twigs, broken at its rim, with no line round it. `garden` adds the
 * kinds people plant (`gardenYear.ts`), which keep a year of their own. With a `pool` (shapePool.ts) it draws
 * instances whose vertices are read from the pool's texture.
 */
export function createCrownMaterial(
  env: WorldEnv,
  opts: { skirt?: boolean; leafFall?: boolean; airy?: boolean; garden?: boolean; pool?: Texture } = {},
): MeshLambertMaterial {
  const skirt = opts.skirt !== false ? '1.0' : '0.0';
  const leafFall = opts.leafFall ?? opts.skirt !== false;
  const pool = opts.pool;
  // Lambert: leaves are all but matte, and a crown's cards are drawn several deep, so each fragment counts.
  const m = new MeshLambertMaterial({ vertexColors: true });
  const reach = new Vector2();
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: env.staticTime,
      uSnow: env.snow,
      uSeasonTint: env.seasonTint,
      uAutumn: env.autumn,
      uBlossom: env.blossom,
      uBerry: env.berry,
      uLeaf: env.leaf,
      uFloor: env.floor,
      uYear: env.year,
      uStorm: env.storm,
      uNight: env.night,
      uSunWay: env.sunDir,
      // Follows the preset's detail distance (Medium 80).
      uReach: {
        get value() {
          return reach.set(...SPRAY_REACH).multiplyScalar(env.detailDistance / 80);
        },
      },
      ...lightMapUniforms(env),
      ...windUniforms(env),
      uLeafAtlas: { value: leafMaskAtlas() },
      ...(pool ? { uPool: { value: pool } } : {}),
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <uv_vertex>', pool ? 'qPull();\n#include <uv_vertex>' : '#include <uv_vertex>')
      .replace(
        '#include <common>',
        [
          '#include <common>',
          leafFall ? '#define QOTI_LEAF_FALL' : '',
          opts.garden ? '#define QOTI_GARDEN' : '',
          pool ? '#define QOTI_POOL' : '',
          opts.airy ? `${AIRY}\n${LAID_BACK_GLSL}` : '',
          '#define QOTI_CARD_FLIP 1.0',
          '#ifdef USE_INSTANCING',
          '#define QOTI_CARD_TURN(n) (mat3(instanceMatrix) * (n))',
          '#else',
          '#define QOTI_CARD_TURN(n) (n)',
          '#endif',
          // The way out of the lobe at this corner, in lobes, and how much the card itself bulges; and where
          // the sun's shadow is read: a lobe takes it a little toward the sun, clear of its own.
          '#define QOTI_LOBE_LIGHT vQLobe = qPlace < 1.5 ? vec4((mvPosition.xyz - qLc) / qR, 0.3) : vec4(qAt, 0.0, 1.0); vNormal *= mix(0.4, 1.15, qFar); if (qPlace > 2.5) qShadeAt = (vec4(mvPosition.xyz - qMid, 0.0) * viewMatrix).xyz * 0.8 + uSunWay * qR * 0.75;',
          // What stands on a stem (ferns, spikes) takes the light from above, and most at its top; a curtain
          // of whips hangs, and takes it from the side.
          '#define QOTI_STEM_LIGHT vNormal = normalize(qUpV * (qPlace < 4.5 ? 0.12 : 0.8) + qEye * 0.4 + qSide * qAt.x * 0.5); vQLobe = vec4(vNormal, 0.0); vNormal *= mix(0.4, 1.15, qFar); vQMade.y = clamp(vQMade.y + qAt.y * 0.2, 0.0, 1.0); qShadeAt = uSunWay * 0.12;',
          // A bough's upper face looks up out of its own line; the side of it that is lower on the picture
          // turns down.
          '#define QOTI_BOUGH_LIGHT vNormal = normalize(normalize(qUpV * 1.04 - qAlong * dot(qUpV, qAlong)) + qAcross * sign(card.x) * 0.7 + qEye * 0.2); vQLobe = vec4(vNormal, 0.0); vNormal *= mix(0.4, 1.15, qFar); qShadeAt = uSunWay * 0.14;',
          '#define QOTI_RIBBON_LIGHT vNormal = normalize(qEye * 0.55 + qAcross * sign(card.w)); vQUp = (vec4(vNormal, 0.0) * viewMatrix).xyz;',
          'uniform float uTime;',
          'uniform float uStorm;',
          'uniform vec2 uReach;',
          'uniform vec3 uSunWay;',
          // Cards: the lobe's light. Wood: round the limb, along it, 1, and moss.
          'varying vec4 vQLobe;',
          // The tree: its kind, its seed, how high in it this is (about 1 at a grown crown's top), the gust.
          'varying vec4 vQTree;',
          // This vertex: what it is, its light, its atlas row, and how deep in a wood its tree stands.
          'varying vec4 vQMade;',
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQFoot;',
          'float qWood = 0.0;',
          'vec3 qShadeAt = vec3(0.0);',
          GROWTH_GLSL,
          WIND_GLSL,
        ].join('\n'),
      )
      .replace(
        '#include <color_vertex>',
        [
          'vColor = vec4(color, 1.0);',
          '#ifdef USE_INSTANCING_COLOR',
          `qWood = floor(instanceColor.r / ${WOOD_STEP}.0);`,
          `vColor.rgb *= vec3(instanceColor.r - ${WOOD_STEP}.0 * qWood, instanceColor.gb);`,
          'qWood /= 3.0;',
          '#endif',
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          'vec3 qBase = instanceMatrix[3].xyz;',
          'mat4 qModel = modelMatrix * instanceMatrix;',
          '#else',
          'vec3 qBase = vec3(0.0);',
          'mat4 qModel = modelMatrix;',
          '#endif',
          'qCardScale = length(qModel[0].xyz);',
          'qSeed = fract(sin(dot(qBase.xz, vec2(12.9898, 78.233))) * 43758.5453);',
          'qOn = qLeafOn(tkind, qSeed);',
          'if (isPerspectiveMatrix(projectionMatrix))',
          '  qFar = smoothstep(uReach.x, uReach.y, length((viewMatrix * qModel * vec4(0.0, 0.9, 0.0, 1.0)).xyz));',
          'else qFar = 0.0;',
          'transformed = qDrawIn(transformed);',
          'float qLeafy = step(abs(surface - 13.0), 0.5);',
          'float qWhatNow = floor(dab + 0.001);',
          'vQFoot = qBase.y;',
          // The one wind: the crown leans downwind with the gust (by the height squared, its outer
          // reaches a little more), rocks a touch on its own, and its leaves flutter.
          'float qPhase = qBase.x * 0.37 + qBase.z * 0.61;',
          'float qSway = max(transformed.y - 0.25, 0.0);',
          'float qWind = 1.0 + uStorm * 1.6;',
          'float qG = qGust(qBase.xz, uTime);',
          'vQTree = vec4(tkind, qSeed, transformed.y / 1.5, qG);',
          // (A near crown's puff is the dark behind its sprays, until they go.)
          'vQMade = vec4(qWhatNow, dab - qWhatNow - (1.0 - qFar) * 0.62 * step(0.1, fract(abs(card.z))) * step(0.5, abs(card.z)), qCutOf(abs(card.z), qWhatNow), qWood);',
          'vQLobe = vec4(card.x, card.y, step(0.05, card.z) * step(card.z, 0.2), card.w);',
          'float qOuter = 1.0 + 0.35 * qLeafy * clamp(length(transformed.xz) * 1.4, 0.0, 1.0);',
          'float qAmp = qSway * qSway * qWind * qOuter;',
          // A willow's whips swing more than other leaves, and a poplar's leaves quiver.
          'qAmp *= 1.0 + 1.4 * qIs(tkind, 3.0) * qLeafy;',
          'vec2 qBend = uWindDir * qG * 0.07 * qAmp;',
          'float qStir = 0.25 + 0.75 * uWindGust;',
          'qBend.x += sin(uTime * (1.3 + uStorm) + qPhase) * 0.02 * qAmp * qStir;',
          'qBend.y += cos(uTime * (1.05 + uStorm) + qPhase * 1.3) * 0.015 * qAmp * qStir;',
          'if (abs(card.z) > 0.5) {',
          '  float qId = qCardHash(position);',
          '  qBend += vec2(sin(uTime * 3.1 + qId * 40.0), cos(uTime * 2.6 + qId * 23.0)) * 0.012 * (0.3 * uWindGust + qG) * qWind * (1.0 + 1.2 * qIs(tkind, 5.0));',
          '}',
          // The bend is a world direction: bring it into the tree's own frame.
          'vec3 qD = (vec4(qBend.x, 0.0, qBend.y, 0.0) * qModel).xyz;',
          'transformed += qD / max(dot(qModel[0].xyz, qModel[0].xyz), 0.0001);',
          'vQWorld = (qModel * vec4(transformed, 1.0)).xyz;',
          'vQUp = normalize(mat3(qModel) * objectNormal);',
          'vQCard = vec3(0.0);',
        ].join('\n'),
      )
      .replace('#include <project_vertex>', ['#include <project_vertex>', CARD_VERTEX].join('\n'))
      .replace(
        '#include <worldpos_vertex>',
        [
          '#include <worldpos_vertex>',
          '#ifdef USE_SHADOWMAP',
          'worldPosition.xyz += qShadeAt;',
          '#endif',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          leafFall ? '#define QOTI_LEAF_FALL' : '',
          opts.garden ? '#define QOTI_GARDEN' : '',
          opts.airy ? AIRY : '',
          'uniform float uSnow;',
          'uniform vec3 uSeasonTint;',
          'uniform float uAutumn;',
          'uniform float uBlossom;',
          'uniform vec3 uLeaf;',
          'uniform float uNight;',
          'uniform vec3 uSunWay;',
          'varying vec3 vQCard;',
          'varying vec4 vQLobe;',
          'varying vec4 vQTree;',
          'varying vec4 vQMade;',
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQFoot;',
          // Set per fragment in color_fragment, read by the patched light below.
          'float qWrap = 0.0;',
          'float qEdge = 0.0;',
          'vec3 qGlow = vec3(0.0);',
          'vec3 qN = vec3(0.0);',
          NOISE_GLSL,
          LIGHT_MAP_GLSL,
          TREE_KIND_GLSL,
          LEAF_MASK_GLSL,
          opts.garden ? GARDEN_KIND_GLSL + GARDEN_PAINT_GLSL : '',
          PAINT_GLSL,
        ].join('\n'),
      )
      // A card takes the sun's shadow all of it alike, so the shadow filter's per-pixel turn would stipple
      // a card on a shadow's edge: a card turns the filter by its own id instead and sits in an even half
      // shade.
      .replace(
        '#include <shadowmap_pars_fragment>',
        ShaderChunk.shadowmap_pars_fragment.replace(
          'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;',
          'float phi = mix( interleavedGradientNoise( gl_FragCoord.xy ), fract( vQCard.z ), step( 0.5, vQCard.z ) ) * PI2;',
        ),
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nif (dot(qN, qN) > 0.5) normal = qN;',
      )
      // Wrap light and translucency in the direct light (the sun, with its shadow).
      .replace(
        '#include <lights_lambert_pars_fragment>',
        ShaderChunk.lights_lambert_pars_fragment
          .replace(
            'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;',
            [
              'float dotNLraw = dot( geometryNormal, directLight.direction );',
              'float dotNL = saturate( ( dotNLraw + qWrap ) / ( 1.0 + qWrap ) );',
              'vec3 irradiance = dotNL * directLight.color;',
              // Sun behind the leaves: the edges of a lobe glow.
              'float qBack = pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 4.0 );',
              'reflectedLight.directDiffuse += qBack * qEdge * qGlow * directLight.color * 0.5;',
            ].join('\n\t'),
          )
          // The crown keeps a share of the sky's light back, so the shade under its lit tops holds its depth.
          .replace(
            'reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
            'reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ) * 0.82;',
          ),
      )
      .replace('#include <color_fragment>', ['#include <color_fragment>', PAINT(skirt)].join('\n'))
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          '{',
          // Lamplight from below at night, low on the crown and on leaves turned down.
          '  float qDown = dot(qN, qN) > 0.5 ? -dot(qN, viewMatrix[1].xyz) : -vQUp.y;',
          '  float qK = (1.0 - smoothstep(0.1, 1.7, vQWorld.y - vQFoot)) * (0.55 + 0.45 * max(0.0, qDown));',
          '  totalEmissiveRadiance += qLampAlbedo(diffuseColor.rgb) * qLamp(vQWorld.xz, 0.0) * (uNight * uNight) * qK;',
          '}',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () =>
    `qoti-crown-${skirt}-${leafFall ? 1 : 0}-${pool ? 1 : 0}-${opts.airy ? 1 : 0}-${opts.garden ? 1 : 0}`;
  return m;
}

/** The paints: shade, body and sun of a leaf at a light (`m`, 0 to 1), and a tree's own autumn. */
const PAINT_GLSL = /* glsl */ `
vec3 qTones(vec3 deep, vec3 body, vec3 sun, float m) {
  return mix(mix(deep, body, smoothstep(0.24, 0.56, m)), sun, smoothstep(0.62, 0.96, m));
}
// Each kind its own color, each tree its own shade of it: russet oaks, clear yellow birches and poplars,
// maples from amber to scarlet, willows a dull gold, rowans crimson.
vec3 qAutumn(float k, float s) {
  float a = fract(s * 3.71);
#ifdef QOTI_GARDEN
  if (k > 7.5) return mix(qTurnA[qPlot(k)].rgb, qTurnB[qPlot(k)].rgb, a);
#endif
  vec3 c = mix(vec3(0.5, 0.2, 0.05), vec3(0.62, 0.34, 0.07), a);
  c = mix(c, mix(vec3(0.86, 0.56, 0.07), vec3(0.9, 0.7, 0.14), a), qIs(k, 2.0));
  c = mix(c, mix(vec3(0.6, 0.56, 0.15), vec3(0.72, 0.6, 0.14), a), qIs(k, 3.0));
  c = mix(c, a < 0.42 ? vec3(0.68, 0.075, 0.04) : a < 0.76 ? vec3(0.8, 0.2, 0.035) : vec3(0.88, 0.4, 0.05), qIs(k, 4.0));
  c = mix(c, mix(vec3(0.88, 0.6, 0.06), vec3(0.86, 0.72, 0.16), a), qIs(k, 5.0));
  c = mix(c, mix(vec3(0.62, 0.12, 0.06), vec3(0.76, 0.27, 0.05), a), qIs(k, 6.0));
  c = mix(c, mix(vec3(0.56, 0.24, 0.06), vec3(0.74, 0.42, 0.1), a), qIs(k, 7.0));
  return c;
}
// When each kind turns (0 the first morning of autumn, 1 the end of its fourth day): the ferns and the
// birches first, the willows and the oaks last, half of them still green when the birches are bright.
float qTurnDay(float k) {
#ifdef QOTI_GARDEN
  if (k > 7.5) return qTurnA[qPlot(k)].a;
#endif
  return 0.52 - 0.5 * qIs(k, 2.0) + 0.06 * qIs(k, 3.0) - 0.36 * qIs(k, 4.0) - 0.24 * qIs(k, 5.0) - 0.36 * qIs(k, 6.0) - 0.52 * qIs(k, 7.0);
}
`;

const PAINT = (skirt: string): string => /* glsl */ `
{
  vec3 c = diffuseColor.rgb;
  float kind = vQTree.x;
  float seed = vQTree.y;
  float what = floor(vQMade.x + 0.5);
  float level = vQMade.y;
  bool onCard = vQCard.z > 0.5;
  bool leafy = what < 2.5 || (what > 4.5 && what < 8.5) || what > 9.5;
  float id = fract(vQCard.z);
  float relief = 0.0;
  float qFine = 0.0;
  float qLays = 1.0;
#ifdef QOTI_AIRY
  float qAiry = 0.0;
#endif
  vec3 nGiven = normalize(vNormal);
  if (onCard) {
    vec2 cell = fwidth(vQCard.xy);
    // Whips, twigs and ferns close up into one mass before they are finer than the pen's own line; a fern,
    // whose leaflets are the finest, first, and then it is its fronds.
    qFine = smoothstep(0.035, 0.11, max(cell.x, cell.y) * (1.0 + 1.2 * qIs(vQMade.z, ${LEAF_KIND.frond}.0)));
    vec2 cut = vQMade.z > 4.5 && vQMade.z < 10.9
      ? qLeafMass(vQCard.xy, id, qFine, vQMade.z)
      : qLeafMask(vQCard.xy, id, smoothstep(0.16, 0.5, length(cell)), vQMade.z);
    if (cut.x < 0.0) discard;
    relief = cut.y;
    if (vQMade.z > 2.5 && vQMade.z < 4.5) {
      float px = max(cell.x, cell.y);
      float close = 1.0 - smoothstep(0.012, 0.032, px);
      if (close > 0.0) {
        float lay = qLeavesOn(vQCard.xy, id, px);
        relief = mix(relief, relief * 0.55 + 0.4 * lay, close);
        // (In the shade the three paints are one, so the leaves are told apart on top of it.)
        qLays = 1.0 + close * (0.07 + 0.8 * lay);
      }
    }
#ifdef QOTI_AIRY
    if (what > 3.5 && what < 4.5) {
      qAiry = smoothstep(AIRY_FROM, AIRY_BY, distance(cameraPosition, vQWorld));
      float air = qNoise(vQCard.xy * vec2(3.4, 2.8) + id * 57.0) * 0.6 + qNoise(vQCard.xy * vec2(8.0, 6.4) + id * 91.0) * 0.4;
      if (air < qAiry * (0.34 + 0.34 * length(vQCard.xy))) discard;
    }
#endif
    // The lobe as a ball, turned by the whole crown's own roundness: a little of it close up, and most of
    // it from afar, where it is the crown one sees and no longer its lobes (the vertex shader's weight).
    qN = normalize(vQLobe.xyz + vec3(0.0, 0.0, vQLobe.w * sqrt(max(0.0, 1.0 - dot(vQCard.xy, vQCard.xy)))));
    qN = normalize(qN + vNormal);
  }
  float up = dot(onCard ? qN : nGiven, viewMatrix[1].xyz);
  if (leafy) {
    // The light comes down out of the sky and round from the sun's side.
    float lit = up * 0.72 + dot(onCard ? qN : nGiven, normalize((viewMatrix * vec4(uSunWay, 0.0)).xyz)) * 0.42;
    // (From afar the dark between the sprays has closed up, so the whole crown carries it.)
    float away = onCard ? clamp((length(vNormal) - 0.4) * 1.333, 0.0, 1.0) : 0.0;
    float m = 0.5 * level + 0.56 * (lit * 0.5 + 0.5) - 0.06 - 0.12 * away;
    if (onCard) m += 0.46 * relief;
    else {
      // A pine's bough: laid on in dabs.
      float dabs = qNoise(vQWorld.xz * 9.0 + vec2(vQWorld.y * 7.1, -vQWorld.y * 8.3) + seed * 40.0) - 0.5;
      m += 0.24 * dabs;
    }
    // Low leaves stand in each other's shade, the more the deeper in a wood.
    m -= ${skirt} * (0.05 + 0.3 * vQMade.w) * (1.0 - smoothstep(0.34, 1.0, vQTree.z));
    m += 0.05 * vQTree.w;
    vec3 deep = mix(c, vec3(0.012, 0.094, 0.1), 0.78);
    vec3 sun = mix(c, vec3(0.7, 0.8, 0.22), 0.36);
    if (kind > 0.5 && kind < 1.5) {
      deep = mix(c, vec3(0.012, 0.07, 0.095), 0.7);
      sun = mix(c, vec3(0.5, 0.66, 0.3), 0.34);
    }
    if (what < 0.5) {
      // (An evergreen hardly minds the season.)
      vec3 tint = mix(uSeasonTint, vec3(1.0), 0.85 * (qIs(kind, 1.0) + qIs(kind, 12.0) + qIs(kind, 17.0)));
      c *= tint;
      sun *= tint;
#ifdef QOTI_LEAF_FALL
      float turned = 0.0;
      if (kind < 0.5 || kind > 1.5) {
        // New leaves are thin and yellow and the light comes through them.
        c = mix(c, c * vec3(1.22, 1.12, 0.7) + vec3(0.03, 0.035, 0.0), uBlossom * 0.8);
        float day = qTurnDay(kind) + 0.42 * fract(seed * 7.31);
        turned = smoothstep(day, day + 0.26, uLeaf.z + 0.16 * (level - 0.5) + 0.12 * relief);
      }
#else
      float turned = uAutumn * smoothstep(0.1, 0.6, uAutumn + 0.3 * (fract(seed * 7.31) - 0.5));
#endif
      if (turned > 0.0) {
        vec3 au = qAutumn(kind, seed) * (0.92 + 0.3 * relief);
        c = mix(c, au, turned * 0.95);
        deep = mix(deep, au * vec3(0.36, 0.24, 0.3) + vec3(0.03, 0.008, 0.03), turned);
        // An oak's sun is copper, everyone else's gold.
        sun = mix(sun, mix(au, mix(vec3(1.0, 0.82, 0.3), vec3(0.84, 0.46, 0.16), qIs(kind, 0.0)), 0.42), turned);
      }
#ifdef QOTI_GARDEN
    } else if (kind > 7.5 && what < 1.5) {
      deep = qPetalShade(kind, c);
      sun = mix(c, vec3(1.0, 0.98, 0.95), 0.6);
      m += 0.24 * relief;
    } else if (kind > 7.5 && (what < 2.5 || what > 9.5)) {
      // A fruit is a ball in the sun: green till its days are up, and browning where it lies.
      c = mix(vec3(0.3, 0.4, 0.06), c, qRipe(kind, fract(id * 7.77)));
      if (what > 9.5) c = mix(c, vec3(0.3, 0.14, 0.05), 0.4 * smoothstep(16.0, 18.0, uYear));
      deep = mix(c * vec3(0.42, 0.3, 0.42), vec3(0.08, 0.02, 0.05), 0.2);
      sun = mix(c, vec3(1.0, 0.88, 0.62), 0.55);
      m = 0.46 + 0.95 * relief;
#endif
    } else if (what < 1.5) {
      // Blossom: violet in its own shade, white in the sun.
      deep = mix(c, vec3(0.32, 0.22, 0.48), 0.5);
      sun = mix(c, vec3(1.0, 0.98, 0.95), 0.6);
    } else if (what < 2.5) {
      deep = c * vec3(0.42, 0.3, 0.5);
      // (A bramble's berries are black, and shine blue.)
      sun = mix(c, vec3(1.0, 0.42, 0.22), 0.45);
      if (c.r < 0.1) sun = mix(c, vec3(0.3, 0.26, 0.5), 0.4);
      // (And old man's beard is white all through.)
      if (c.g > 0.5) {
        deep = c * vec3(0.62, 0.62, 0.72);
        sun = mix(c, vec3(1.0), 0.6);
      }
    } else if (what > 5.5 && what < 7.5) {
      deep = mix(c, c * vec3(0.5, 0.36, 0.74), 0.8);
      sun = mix(c, vec3(1.0, 0.94, 1.0), 0.2);
    } else if (what > 7.5) {
      // Fallen leaves: last year's are all one brown; this year's lie in their tree's own colors.
      float lately = kind > 0.5 && kind < 1.5 ? 0.0 : smoothstep(0.25, 1.0, uLeaf.z) * step(uLeaf.y, 1.2);
      vec3 au = qAutumn(kind, fract(id * 3.3)) * vec3(0.94, 0.86, 0.86);
      c = mix(c, au, lately * (0.55 + 0.45 * smoothstep(-0.2, 0.3, relief)));
      deep = mix(c * vec3(0.5, 0.4, 0.42), vec3(0.05, 0.05, 0.03), 0.25);
      sun = mix(c, vec3(1.0, 0.78, 0.42), 0.3);
      m = 0.52 + 0.7 * relief;
    }
    c = qTones(deep, c, sun, m) * qLays;
    c *= vec3(1.0 + 0.1 * (seed - 0.5), 1.0, 1.0 - 0.16 * (seed - 0.5));
    qWrap = 0.34;
    float r = length(vQCard.xy);
    qEdge = onCard ? smoothstep(0.35, 0.95, r) : 0.2;
    qGlow = mix(c, vec3(0.78, 0.92, 0.28), what > 0.5 && what < 2.5 ? 0.0 : 0.45) * 0.9;
    if (uSnow > 0.001) {
      // Snow lies on the upper face of a bough, thick there, and leaves its underside and its hollows green.
      // (A pine's boughs hold it in the crook of each finger, and stay green between.)
      bool bough = vQMade.z > 7.5 && vQMade.z < 8.5;
      float lie = bough
        ? smoothstep(0.5, 0.78, up * 0.62 + relief * 1.1 + 0.34 * (level - 0.5))
        : smoothstep(0.42, 0.72, up * 0.8 + relief * 0.8 + 0.2 * (level - 0.5) + (onCard ? 0.0 : 0.6 * (qNoise(vQWorld.xz * 8.0 + vQWorld.y * 5.0) - 0.5)));
      c = mix(c, mix(vec3(0.62, 0.72, 0.9), vec3(0.9, 0.93, 0.98), smoothstep(0.1, 0.8, up)), lie * smoothstep(0.1, 0.7, uSnow) * 0.94);
    }
  } else if (onCard) {
    // A haze of bare twigs, paler where they thin out against the sky; the snow lies on the upper side of
    // each, and from afar along the top of the whole crown.
#ifdef QOTI_AIRY
    c = mix(c, vec3(0.43, 0.38, 0.33), 0.6 * qAiry);
#endif
    c *= 0.86 + 0.24 * level + 0.2 * up + 0.6 * relief;
    float lie = smoothstep(0.02, 0.24, relief + 0.12 * up + 0.14 * qFine * up);
    c = mix(c, vec3(0.86, 0.9, 0.97), lie * smoothstep(0.2, 0.9, uSnow) * (0.56 + 0.36 * max(up, 0.0)));
    qWrap = 0.5;
  } else {
    // Wood. Bark runs along the limb.
    if (vQLobe.z > 0.5) {
      vec2 b = vQLobe.xy;
      float grain = qNoise(vec2(b.x * 40.0, b.y * 5.0) + seed * 17.0);
      if (kind > 1.5 && kind < 2.5) {
        // Birch: bars across, black at the foot and in the forks, a peeling here and there.
        float bars = qNoise(vec2(b.x * 7.0, b.y * 30.0) + seed * 9.0);
        float patches = qNoise(vec2(b.x * 6.0 + 5.0, b.y * 6.0) + seed * 5.0);
        c = mix(c, vec3(0.7, 0.42, 0.28), 0.4 * smoothstep(0.62, 0.78, patches));
        c = mix(c, vec3(0.09, 0.07, 0.075), 0.8 * smoothstep(0.68, 0.76, bars) * (1.0 - 0.7 * smoothstep(0.5, 1.1, vQTree.z)));
        c = mix(vec3(0.09, 0.07, 0.07), c, smoothstep(0.02, 0.2, b.y + 0.16 * (grain - 0.4)));
      } else if (kind > 0.5 && kind < 1.5) {
        float plates = qNoise(vec2(b.x * 26.0, b.y * 11.0) + seed * 9.0);
        c *= mix(0.6, 1.2, smoothstep(0.28, 0.6, plates));
      }
#ifdef QOTI_GARDEN
      else if (abs(kind - 9.0) < 0.5) c = qCherryBark(c, qNoise(vec2(b.x * 7.0, b.y * 34.0) + seed * 9.0), grain);
#endif
      else c *= mix(0.62, 1.24, smoothstep(0.24, 0.72, grain));
      // (The north side of what stands, and the top of what lies.)
      float north = smoothstep(-0.1, 0.7, max(-vQUp.z, vQUp.y * 1.3 - 0.2) + 0.7 * (grain - 0.5));
      c = mix(c, vec3(0.17, 0.25, 0.055) * (0.7 + 0.8 * grain), clamp(vQLobe.w * north * (0.25 + 0.75 * vQMade.w), 0.0, 0.85));
      c *= mix(1.0, 0.72, vQMade.w * (1.0 - smoothstep(0.2, 1.0, vQTree.z)));
    }
    qWrap = 0.2;
    if (uSnow > 0.001) {
      float n = qNoise(vQWorld.xz * 7.0 + vQWorld.y * 3.0);
      c = mix(c, vec3(0.87, 0.9, 0.95), smoothstep(0.32, 0.66, vQUp.y + 0.2 * (n - 0.5)) * smoothstep(0.2, 0.8, uSnow) * 0.94);
    }
  }
  diffuseColor.rgb = c;
}
`;

/**
 * The crown's depth material for the sun's shadow map: each lobe as one puff turned to the light, cut to
 * the same leaves, so a crown's shadow has a leafy edge and daylight in it. Set it as the mesh's
 * `customDepthMaterial`. (The shadow pass draws back faces, hence the flip.) Give it the `env` and
 * `leafFall` where the crown material sheds its leaves by the day, and its `pool`.
 */
export function createCrownDepthMaterial(
  env?: WorldEnv,
  opts: { leafFall?: boolean; garden?: boolean; pool?: Texture } = {},
): MeshDepthMaterial {
  const pool = opts.pool;
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  const leafFall = env !== undefined && opts.leafFall === true;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uLeafAtlas: { value: leafMaskAtlas() },
      uLeaf: env?.leaf ?? { value: [1, 0, 0] },
      uBlossom: env?.blossom ?? { value: 0 },
      uBerry: env?.berry ?? { value: 0 },
      uFloor: env?.floor ?? { value: [0, 0, 0] },
      uYear: env?.year ?? { value: 6 },
      ...(pool ? { uPool: { value: pool } } : {}),
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <uv_vertex>', pool ? 'qPull();\n#include <uv_vertex>' : '#include <uv_vertex>')
      .replace(
        '#include <common>',
        [
          '#include <common>',
          leafFall ? '#define QOTI_LEAF_FALL' : '',
          opts.garden ? '#define QOTI_GARDEN' : '',
          pool ? '#define QOTI_POOL' : '',
          '#define QOTI_CARD_FLIP -1.0',
          '#define QOTI_CARD_TURN(n) (n)',
          '#define QOTI_LOBE_LIGHT',
          '#define QOTI_STEM_LIGHT',
          '#define QOTI_BOUGH_LIGHT',
          '#define QOTI_RIBBON_LIGHT',
          'varying float vQRow;',
          GROWTH_GLSL,
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          'mat4 qModel = modelMatrix * instanceMatrix;',
          'vec3 qBase = instanceMatrix[3].xyz;',
          '#else',
          'mat4 qModel = modelMatrix;',
          'vec3 qBase = vec3(0.0);',
          '#endif',
          'qCardScale = length(qModel[0].xyz);',
          'qSeed = fract(sin(dot(qBase.xz, vec2(12.9898, 78.233))) * 43758.5453);',
          'qOn = qLeafOn(tkind, qSeed);',
          'transformed = qDrawIn(transformed);',
          'vQCard = vec3(0.0);',
          'vQRow = qCutOf(abs(card.z), floor(dab + 0.001));',
        ].join('\n'),
      )
      .replace('#include <project_vertex>', ['#include <project_vertex>', CARD_VERTEX].join('\n'));
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        ['#include <common>', 'varying vec3 vQCard;', 'varying float vQRow;', LEAF_MASK_GLSL].join('\n'),
      )
      .replace(
        '#include <clipping_planes_fragment>',
        [
          '#include <clipping_planes_fragment>',
          'if (vQCard.z > 0.5 && qLeafMass(vQCard.xy, fract(vQCard.z), 0.6, vQRow).x < 0.0) discard;',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () =>
    `qoti-crown-depth-${leafFall ? 1 : 0}-${pool ? 1 : 0}-${opts.garden ? 1 : 0}`;
  return m;
}
