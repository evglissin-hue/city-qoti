import {
  Float32BufferAttribute,
  MeshDepthMaterial,
  MeshLambertMaterial,
  RGBADepthPacking,
  ShaderChunk,
  type BufferGeometry,
} from 'three';
import { LEAF_MASK_GLSL, leafMaskAtlas } from '@qoti/art';
import { NOISE_GLSL, type WorldEnv } from './env';
import { LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';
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
 * The crown's kinds (`tkind`, the tree table's `shade`): 0 oak, 1 evergreen, 2 birch, 3 willow,
 * 4 maple, 5 poplar, 6 rowan; a bush, hedgerow or fruit tree has no attribute and reads 0. `qIs`
 * says whether a kind is the one asked; `qMaskKind` is the leaf mask's row for it (0 broad leaves,
 * 1 needles, 2 small leaves and leaflets).
 */
const TREE_KIND_GLSL = /* glsl */ `
float qIs(float k, float v) { return 1.0 - step(0.5, abs(k - v)); }
float qMaskKind(float k) {
  return qIs(k, 1.0) + 2.0 * (qIs(k, 2.0) + qIs(k, 3.0) + qIs(k, 5.0) + qIs(k, 6.0));
}
`;

/**
 * Leaf cards. A card is a quad whose six corners all sit at its center (`kits/trees.ts`); the
 * `card` attribute carries each corner's offset (xy, world units) and its place on the card (zw, -1
 * to 1; 2 for a card that lies flat on the ground). The vertex shader spreads the corners in view
 * space, so a card always faces the camera (or the sun, in the shadow pass) and a crown has a leafy
 * outline from any side; the fragment shader
 * cuts the card to a cluster of leaves (`qLeafMask`). `QOTI_CARD_FLIP` mirrors the quad for the
 * shadow pass, which draws back faces.
 */
const CARD_VERTEX_PARS = /* glsl */ `
attribute vec4 card;
varying vec3 vQCard;
float qCardHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
${TREE_KIND_GLSL}
`;

/** After `project_vertex`: `qCardScale` is the instance's scale. */
const CARD_VERTEX = /* glsl */ `
vQCard = vec3(card.zw, 0.0);
if (abs(card.z) > 0.5) {
  // The corner's place says what the card is: 1 a near crown's card, 2 one lying flat on the ground
  // (the forest floor's litter), 3 a far crown's card.
  float qPlace = abs(card.z);
  vQCard.xy = card.zw / qPlace;
  float qRank = qCardHash(position);
  vQCard.z = 1.0 + qRank;
  if (qPlace > 1.5 && qPlace < 2.5) {
    mvPosition.xyz += (viewMatrix * vec4(card.x, 0.0, -card.y, 0.0)).xyz * qCardScale;
  } else {
    // A card whose leaves face well away from the eye sits behind its own clump: it keeps no area.
    vec3 qCn = normal;
#ifdef USE_INSTANCING
    qCn = mat3(instanceMatrix) * qCn;
#endif
    qCn = normalize(normalMatrix * qCn);
    bool qPersp = isPerspectiveMatrix(projectionMatrix);
    vec3 qCv = qPersp ? normalize(-mvPosition.xyz) : vec3(0.0, 0.0, 1.0);
    // A near crown sheds cards with distance (each by its own rank, shrinking away over a short
    // band, the rest a little larger): past about 42 tiles a third remain, where a card is a few
    // pixels and a crown's cards were drawn many deep. Every card's whole quad is paid for, cut
    // or not, so this is where the frame's time went. A far crown's few cards do the same from
    // 42 tiles out.
    float qFarOff = length(mvPosition.xyz);
    float qKeep = !qPersp ? 1.0 : qPlace < 1.5
        ? mix(1.0, 0.36, smoothstep(15.0, 42.0, qFarOff))
        : mix(1.0, 0.5, smoothstep(42.0, 90.0, qFarOff));
    float qSize = clamp((qKeep - qRank) * 10.0 + 1.0, 0.0, 1.0) * (1.0 + 0.3 * (1.0 - qKeep));
    // The quad is cut close to the spray (its corners were paid for and always empty): to 0.92 of
    // the card near, 0.8 far, where the outline is the lump or nearly.
    float qQuad = qPlace > 2.5 ? 0.8 : 0.92;
    vQCard.xy *= qQuad;
    if (dot(qCn, qCv) > QOTI_CARD_AWAY)
      mvPosition.xy += card.xy * qQuad * qSize * qCardScale * vec2(QOTI_CARD_FLIP, 1.0);
  }
  gl_Position = projectionMatrix * mvPosition;
}
`;

const CARD_FRAGMENT_PARS = `
varying vec3 vQCard;
${TREE_KIND_GLSL}
${LEAF_MASK_GLSL}`;

/**
 * The crown material. Trees, bushes and hedgerows draw with it (the meadow's grass keeps
 * `createFoliageMaterial` in scatter.ts). Foliage is leaf cards over dark clump cores (`crown.ts`):
 *
 * - Value first: the kit bakes each card's color by where it sits (light and warm on a clump's top,
 *   cool and deep underneath and inside) and its normal between the clump's and the crown's, so a
 *   crown has a lit top, a body and a shaded underside, and each clump within it the same. A card is a
 *   touch lighter toward its upper leaves and deeper at its root, which is the fine grain up close.
 * - Wrap light on leaves (`(n.l + w) / (1 + w)`), and where the sun is behind the crown the cards'
 *   edges glow a leaf green brightened toward yellow.
 * - No pattern drawn on the surface: the grain is the leaves' own outlines, and it fades to a quiet
 *   mass with distance.
 * - Seasons: autumn by tree and by card (gold, amber, rust; birches pale yellow), blossom as whole
 *   clusters on some of the wood's birches, snow on upward leaves and twigs, lamplight from below at
 *   night. The bare winter look is geometry (boughs and twigs, no crown).
 *
 * Sway follows the one wind (`wind.ts`): the crown leans downwind with the gust and its leaves
 * flutter. Everything is static between steps (`env.staticTime`), so the still frame holds.
 */
export function createCrownMaterial(env: WorldEnv, opts: { skirt?: boolean } = {}): MeshLambertMaterial {
  // The skirt's shade is for trees; bushes, hedgerows and the forest floor are low all over.
  const skirt = opts.skirt !== false ? '1.0' : '0.0';
  // Lambert (P5B's performance round): leaves were all but matte under the standard material
  // (roughness 0.92), and a crown's cards are drawn several deep, so each fragment's cost counts.
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: env.staticTime,
      uSnow: env.snow,
      uSeasonTint: env.seasonTint,
      uAutumn: env.autumn,
      uBare: env.bare,
      uBlossom: env.blossom,
      uBerry: env.berry,
      uStorm: env.storm,
      uNight: env.night,
      ...lightMapUniforms(env),
      ...windUniforms(env),
      uLeafAtlas: { value: leafMaskAtlas() },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          '#define QOTI_CARD_FLIP 1.0',
          '#define QOTI_CARD_AWAY -0.3',
          'uniform float uTime;',
          'uniform float uStorm;',
          'attribute float surface;',
          'attribute float tkind;',
          'attribute float dab;',
          'varying float vQTwig;',
          'varying float vQBaseY;',
          'varying float vQLeaf;',
          'varying float vQPine;',
          'varying float vQBirch;',
          'varying float vQKind;',
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
          'varying float vQGust;',
          'varying float vQHigh;',
          'float qCardScale = 1.0;',
          CARD_VERTEX_PARS,
          WIND_GLSL,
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
          'vQLeaf = step(abs(surface - 13.0), 0.5);',
          'vQKind = tkind;',
          'vQPine = qIs(tkind, 1.0);',
          'vQBirch = qIs(tkind, 2.0);',
          'vQTwig = step(2.5, dab);',
          'vQBaseY = qBase.y;',
          'vQSeed = fract(sin(dot(qBase.xz, vec2(12.9898, 78.233))) * 43758.5453);',
          // The one wind: the crown leans downwind with the gust (by the height squared, its outer
          // reaches a little more), rocks a touch on its own, and its leaves flutter.
          'float qPhase = qBase.x * 0.37 + qBase.z * 0.61;',
          'float qSway = max(transformed.y - 0.25, 0.0);',
          'float qWind = 1.0 + uStorm * 1.6;',
          'float qG = qGust(qBase.xz, uTime);',
          'vQGust = qG;',
          // How high in its tree this leaf sits (0 at the foot, about 1 at a grown crown's top).
          'vQHigh = transformed.y / 1.5;',
          'float qOuter = 1.0 + 0.35 * vQLeaf * clamp(length(transformed.xz) * 1.4, 0.0, 1.0);',
          'float qAmp = qSway * qSway * qWind * qOuter;',
          // A willow's fronds swing more than other leaves, and a poplar's leaves quiver.
          'qAmp *= 1.0 + 1.4 * qIs(tkind, 3.0);',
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
          // As a near crown sheds its cards with distance (CARD_VERTEX) its cores swell to fill the
          // clump and take the color the leaves had, so it stays a full, lit crown and never a dark one
          // with a few pale leaves on it. (`card` on a core's vertex: kits/trees.ts, `build`.)
          'if (abs(card.z - 0.25) < 0.1 && isPerspectiveMatrix(projectionMatrix)) {',
          '  float qShed = smoothstep(13.0, 38.0, length((viewMatrix * qModel * vec4(0.0, 0.9, 0.0, 1.0)).xyz));',
          '  vec3 qFull = vec3(card.x, card.y, card.w);',
          '#ifdef USE_INSTANCING_COLOR',
          '  qFull *= instanceColor.xyz;',
          '#endif',
          '  vColor.rgb = mix(vColor.rgb, qFull, qShed);',
          '  transformed += objectNormal * 0.07 * qShed;',
          '}',
          'vQWorld = (qModel * vec4(transformed, 1.0)).xyz;',
          'vQUp = normalize(mat3(qModel) * objectNormal);',
        ].join('\n'),
      )
      .replace('#include <project_vertex>', ['#include <project_vertex>', CARD_VERTEX].join('\n'));
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uSnow;',
          'uniform vec3 uSeasonTint;',
          'uniform float uAutumn;',
          'uniform float uBare;',
          'uniform float uBlossom;',
          'uniform float uBerry;',
          'uniform float uNight;',
          'varying float vQTwig;',
          'varying float vQBaseY;',
          'varying float vQLeaf;',
          'varying float vQPine;',
          'varying float vQBirch;',
          'varying float vQKind;',
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
          'varying float vQGust;',
          'varying float vQHigh;',
          // Set per fragment in color_fragment, read by the patched direct light below.
          '#define QOTI_CROWN_SKY 0.84',
          'float qWrap = 0.0;',
          'float qEdge = 0.0;',
          'vec3 qGlow = vec3(0.0);',
          NOISE_GLSL,
          LIGHT_MAP_GLSL,
          CARD_FRAGMENT_PARS,
        ].join('\n'),
      )
      // A card takes the sun's shadow at its center, all of it alike, so the shadow filter's per-pixel
      // turn would stipple a card on a shadow's edge: a card turns the filter by its own id instead
      // and sits in an even half shade. (Reading it once per corner in the vertex shader was tried in
      // the performance round: no saving, the vertex taps cost what the fragment taps had.)
      .replace(
        '#include <shadowmap_pars_fragment>',
        ShaderChunk.shadowmap_pars_fragment.replace(
          'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;',
          'float phi = mix( interleavedGradientNoise( gl_FragCoord.xy ), fract( vQCard.z ), step( 0.5, vQCard.z ) ) * PI2;',
        ),
      )
      // Wrap light and translucency in the physical direct light (the sun, with its shadow).
      .replace(
        '#include <lights_lambert_pars_fragment>',
        ShaderChunk.lights_lambert_pars_fragment
          .replace(
            'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\tvec3 irradiance = dotNL * directLight.color;',
            [
              'float dotNLraw = dot( geometryNormal, directLight.direction );',
              'float dotNL = saturate( ( dotNLraw + qWrap ) / ( 1.0 + qWrap ) );',
              'vec3 irradiance = dotNL * directLight.color;',
              // Sun behind the leaves: the cards' edges glow.
              'float qBack = pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 4.0 );',
              'reflectedLight.directDiffuse += qBack * qEdge * qGlow * directLight.color * 0.5;',
            ].join('\n\t'),
          )
          // The standard material gave a little of the sky's light to its (faint) specular; Lambert
          // hands it all to the leaves, which lifted every shade side and flattened golden hour. The
          // crown keeps the old share, so the shade under the lit tops holds its depth.
          .replace(
            'reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',
            'reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor ) * QOTI_CROWN_SKY;',
          ),
      )
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          '{',
          '  vec3 c = diffuseColor.rgb;',
          '  float decid = vQLeaf * (1.0 - vQPine);',
          '  float qCardOn = step(0.5, vQCard.z);',
          '  float qId = fract(vQCard.z);',
          '  float qR = length(vQCard.xy);',
          '  if (qCardOn > 0.5) {',
          '    float qSoft = smoothstep(0.16, 0.5, length(fwidth(vQCard.xy)));',
          '    vec2 qM = qLeafMask(vQCard.xy, qId, qSoft, qMaskKind(vQKind));',
          '    if (qM.x < 0.0) discard;',
          // The card's own light: upper leaves a touch lighter, its root deeper, the leaves that
          // stand clear of the cluster lightest.
          '    float qLift = (0.07 * vQCard.y + 0.05 * smoothstep(0.0, 0.08, qM.y) - 0.02) * (1.0 - 0.7 * qSoft);',
          '    c *= 1.0 + qLift;',
          '  }',
          '  if (vQLeaf > 0.5) {',
          // A crown's surface between its cards is laid on in dabs, light over dark.
          '    if (qCardOn < 0.5) {',
          '      float qDab = qNoise(vQWorld.xz * 5.5 + vec2(vQWorld.y * 4.6, -vQWorld.y * 5.2) + vQSeed * 40.0);',
          '      c *= mix(vec3(0.8, 0.86, 0.9), vec3(1.14, 1.1, 1.0), smoothstep(0.38, 0.62, qDab));',
          '    }',
          '    qWrap = 0.26;',
          '    qEdge = mix(0.25, smoothstep(0.25, 0.9, qR), qCardOn);',
          '    c *= vec3(1.0 + 0.1 * (vQSeed - 0.5), 1.0, 1.0 - 0.16 * (vQSeed - 0.5)) * (1.0 + 0.1 * vQGust);',
          // A crown's skirt sits in its own and its neighbors' shade: deeper and cooler low down, so
          // crowns standing close part from one another (pines carry this in their skirts already).
          `    float qSkirt = ${skirt} * (1.0 - smoothstep(0.38, 0.8, vQHigh));`,
          '    c *= mix(vec3(1.0), vec3(0.74, 0.86, 0.98), qSkirt * (1.0 - 0.6 * vQPine));',
          '    c *= uSeasonTint;',
          '    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));',
          '    if (decid > 0.5 && uAutumn > 0.001) {',
          // Each tree its own autumn from its seed: a few still green-yellow, most gold or amber, some
          // orange, a few rust; birches pale yellow. Cards wander a little within the tree's own hue,
          // and the trees turn a few days apart.
          '      vec3 gy = vec3(0.55, 0.6, 0.12);',
          '      vec3 gold = vec3(0.78, 0.5, 0.08);',
          '      vec3 amber = vec3(0.8, 0.36, 0.06);',
          '      vec3 orange = vec3(0.82, 0.3, 0.05);',
          '      vec3 rust = vec3(0.6, 0.17, 0.05);',
          '      float s = vQSeed;',
          '      vec3 au = s < 0.1 ? gy : s < 0.48 ? gold : s < 0.78 ? amber : s < 0.93 ? orange : rust;',
          '      au = mix(au, vec3(0.86, 0.74, 0.28), vQBirch * 0.85);',
          // Maples the brightest in the valley, red through orange; poplars clear yellow;
          // willows a quiet yellow-green, and late; rowans orange-red.
          '      float qWillow = qIs(vQKind, 3.0);',
          '      float qMaple = qIs(vQKind, 4.0);',
          '      vec3 mapleAu = s < 0.4 ? vec3(0.82, 0.1, 0.05) : s < 0.75 ? vec3(0.88, 0.22, 0.04) : vec3(0.92, 0.42, 0.05);',
          '      au = mix(au, mapleAu, qMaple);',
          '      au = mix(au, vec3(0.95, 0.78, 0.14), qIs(vQKind, 5.0) * 0.9);',
          '      au = mix(au, vec3(0.74, 0.72, 0.26), qWillow * 0.85);',
          '      au = mix(au, vec3(0.84, 0.3, 0.07), qIs(vQKind, 6.0) * 0.8);',
          '      au = mix(au, qId < 0.5 ? gold : amber, 0.3 * qCardOn * abs(qId - 0.5) * 2.0);',
          '      au *= 0.86 + 0.26 * qId;',
          '      float delay = 0.4 * fract(s * 7.31) + 0.4 * qWillow;',
          '      float tk = smoothstep(delay, delay + 0.45, uAutumn);',
          '      float k = tk * (0.8 + 0.2 * qNoise(vQWorld.xz * 1.7));',
          '      c = mix(c, au * (0.55 + lum * 2.4) * (1.0 + 0.3 * qMaple), k);',
          '    }',
          // Blossom on some of the wood's birches: whole clusters in pink and white among the green.
          // Every rowan blossoms too, in flat clusters of creamy white.
          '    float qRowan = qIs(vQKind, 6.0);',
          '    float qBloomTree = vQBirch * step(vQSeed, 0.24) + qRowan;',
          '    if (decid > 0.5 && uBlossom > 0.001 && qBloomTree > 0.5) {',
          '      float on = qCardOn * step(fract(qId * 5.3), 0.2 + 0.5 * uBlossom);',
          '      vec3 petal = qRowan > 0.5 ? vec3(0.97, 0.95, 0.86) : fract(qId * 13.7) < 0.5 ? vec3(0.95, 0.74, 0.8) : vec3(0.96, 0.92, 0.9);',
          '      c = mix(c, petal * (0.62 + lum * 1.2), on * 0.9);',
          '    }',
          // The rowan's berries, clusters of scarlet from late summer through autumn.
          '    if (qRowan > 0.5 && uBerry > 0.001) {',
          '      float on = qCardOn * step(fract(qId * 7.7), 0.34 * uBerry);',
          '      c = mix(c, vec3(0.8, 0.09, 0.05) * (0.75 + lum * 0.9), on * 0.95);',
          '    }',
          // The glow a leaf gives back: its own color brightened toward yellow-green.
          '    qGlow = mix(c, vec3(0.78, 0.92, 0.28), 0.5) * 0.9;',
          '  } else if (vQTwig > 0.5) {',
          '    qWrap = 0.2;',
          '  }',
          '  if (uSnow > 0.001) {',
          '    float up = smoothstep(mix(0.3, 0.1, vQPine), mix(0.85, 0.5, vQPine), vQUp.y + 0.25 * qCardOn * vQCard.y);',
          '    float hold = (vQLeaf > 0.5 ? mix(0.85, 0.8, vQPine) : 0.0) + vQTwig * 0.55 * smoothstep(0.5, 0.9, vQUp.y);',
          '    float n = qNoise(vQWorld.xz * 5.0 + vQWorld.y * 2.0);',
          '    float cover = up * hold * smoothstep(0.2, 0.6, uSnow * 1.2 + n * 0.4 - 0.2);',
          '    c = mix(c, vec3(0.86, 0.89, 0.94), clamp(cover, 0.0, 0.95));',
          '  }',
          '  diffuseColor.rgb = c;',
          '}',
        ].join('\n'),
      )
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          '{',
          // Lamplight from below at night, low on the crown and on leaves turned down.
          '  float qK = (1.0 - smoothstep(0.1, 1.7, vQWorld.y - vQBaseY)) * (0.55 + 0.45 * max(0.0, -vQUp.y));',
          '  totalEmissiveRadiance += qLampAlbedo(diffuseColor.rgb) * qLamp(vQWorld.xz, 0.0) * (uNight * uNight) * qK;',
          '}',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => `qoti-crown-${skirt}`;
  return m;
}

/**
 * The crown's depth material for the sun's shadow map: the same cards, turned to the light and
 * cut to the same leaves, so a crown's shadow has a leafy edge and no square corners. Set it as the
 * mesh's `customDepthMaterial`. (The shadow pass draws back faces, hence the flip.)
 */
export function createCrownDepthMaterial(): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLeafAtlas = { value: leafMaskAtlas() };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          '#define QOTI_CARD_FLIP -1.0',
          '#define QOTI_CARD_AWAY -0.3',
          'attribute float tkind;',
          'varying float vQKind;',
          'float qCardScale = 1.0;',
          CARD_VERTEX_PARS,
        ].join('\n'),
      )
      .replace(
        '#include <project_vertex>',
        [
          '#ifdef USE_INSTANCING',
          'qCardScale = length((modelMatrix * instanceMatrix)[0].xyz);',
          '#else',
          'qCardScale = length(modelMatrix[0].xyz);',
          '#endif',
          'vQKind = tkind;',
          '#include <project_vertex>',
          CARD_VERTEX,
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        ['#include <common>', 'varying float vQKind;', CARD_FRAGMENT_PARS].join('\n'),
      )
      .replace(
        '#include <clipping_planes_fragment>',
        [
          '#include <clipping_planes_fragment>',
          'if (vQCard.z > 0.5 && qLeafMask(vQCard.xy, fract(vQCard.z), 0.0, qMaskKind(vQKind)).x < 0.0) discard;',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'qoti-crown-depth-p9g';
  return m;
}
