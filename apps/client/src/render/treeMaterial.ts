import { MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, ShaderChunk } from 'three';
import { NOISE_GLSL, type WorldEnv } from './env';
import { LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';
import { WIND_GLSL, windUniforms } from './wind';

/**
 * P5B: leaf cards. A card is a quad whose six corners all sit at its center (`kits/trees.ts`); the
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
`;

/** After `project_vertex`: `qCardScale` is the instance's scale. */
const CARD_VERTEX = /* glsl */ `
vQCard = vec3(card.zw, 0.0);
if (abs(card.z) > 0.5) {
  // A corner place of 2 marks a card that lies flat on the ground (the forest floor's litter).
  float qFlat = step(1.5, abs(card.z));
  vQCard.xy = card.zw / (1.0 + qFlat);
  vQCard.z = 1.0 + qCardHash(position);
  if (qFlat > 0.5) mvPosition.xyz += (viewMatrix * vec4(card.x, 0.0, -card.y, 0.0)).xyz * qCardScale;
  else mvPosition.xy += card.xy * qCardScale * vec2(QOTI_CARD_FLIP, 1.0);
  gl_Position = projectionMatrix * mvPosition;
}
`;

/**
 * The leaf cluster a card is cut to: a spray of sixteen small pointed leaves, every
 * card its own (the `id` turns it and sets each leaf's length and place). x is positive inside; y is
 * positive on the leaves that stand clear of the body. `soft` (0 near to 1 far) rounds it off as the
 * card shrinks toward a few pixels, so a far crown is a soft mass and nothing sparkles. `kind` 0
 * broad leaves, 1 needles (thin, hanging), 2 small hanging leaves.
 */
const CARD_FRAGMENT_PARS = /* glsl */ `
varying vec3 vQCard;
vec2 qLeafMask(vec2 uv, float id, float soft, float kind) {
  float r = length(uv);
  float needle = step(0.5, kind) * (1.0 - step(1.5, kind));
  float small = step(1.5, kind);
  // A spray: sixteen small leaves scattered over the card, all hanging roughly one way (each its own place,
  // length and turn), round a small knot that holds them together. No center to radiate from, so
  // a card never reads as a star or a flower.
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
  // Far: an uneven lump (never a disc: a crown of coins is a pattern again).
  float ang = atan(uv.y, uv.x);
  float lump = 0.68 + 0.13 * sin(ang * 3.0 + id * 40.0) + 0.08 * sin(ang * 5.0 - id * 23.0) - r;
  return vec2(mix(m, lump, soft), m - body);
}
`;

/**
 * P5B: the crown material. Trees, bushes and hedgerows draw with it (the meadow's grass keeps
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
export function createCrownMaterial(env: WorldEnv): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: env.staticTime,
      uSnow: env.snow,
      uSeasonTint: env.seasonTint,
      uAutumn: env.autumn,
      uBare: env.bare,
      uBlossom: env.blossom,
      uStorm: env.storm,
      uNight: env.night,
      ...lightMapUniforms(env),
      ...windUniforms(env),
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          '#define QOTI_CARD_FLIP 1.0',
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
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
          'varying float vQGust;',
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
          'vQPine = step(0.5, tkind) * (1.0 - step(1.5, tkind));',
          'vQBirch = step(1.5, tkind);',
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
          'float qOuter = 1.0 + 0.35 * vQLeaf * clamp(length(transformed.xz) * 1.4, 0.0, 1.0);',
          'float qAmp = qSway * qSway * qWind * qOuter;',
          'vec2 qBend = uWindDir * qG * 0.07 * qAmp;',
          'float qStir = 0.25 + 0.75 * uWindGust;',
          'qBend.x += sin(uTime * (1.3 + uStorm) + qPhase) * 0.02 * qAmp * qStir;',
          'qBend.y += cos(uTime * (1.05 + uStorm) + qPhase * 1.3) * 0.015 * qAmp * qStir;',
          'if (abs(card.z) > 0.5) {',
          '  float qId = qCardHash(position);',
          '  qBend += vec2(sin(uTime * 3.1 + qId * 40.0), cos(uTime * 2.6 + qId * 23.0)) * 0.012 * (0.3 * uWindGust + qG) * qWind;',
          '}',
          // The bend is a world direction: bring it into the tree's own frame.
          'vec3 qD = (vec4(qBend.x, 0.0, qBend.y, 0.0) * qModel).xyz;',
          'transformed += qD / max(dot(qModel[0].xyz, qModel[0].xyz), 0.0001);',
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
          'uniform float uNight;',
          'varying float vQTwig;',
          'varying float vQBaseY;',
          'varying float vQLeaf;',
          'varying float vQPine;',
          'varying float vQBirch;',
          'varying vec3 vQWorld;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
          'varying float vQGust;',
          // Set per fragment in color_fragment, read by the patched direct light below.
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
      // and sits in an even half shade.
      .replace(
        '#include <shadowmap_pars_fragment>',
        ShaderChunk.shadowmap_pars_fragment.replace(
          'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;',
          'float phi = mix( interleavedGradientNoise( gl_FragCoord.xy ), fract( vQCard.z ), step( 0.5, vQCard.z ) ) * PI2;',
        ),
      )
      // Wrap light and translucency in the physical direct light (the sun, with its shadow).
      .replace(
        '#include <lights_physical_pars_fragment>',
        ShaderChunk.lights_physical_pars_fragment.replace(
          'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n\n\tvec3 irradiance = dotNL * directLight.color;',
          [
            'float dotNLraw = dot( geometryNormal, directLight.direction );',
            'float dotNL = saturate( ( dotNLraw + qWrap ) / ( 1.0 + qWrap ) );',
            'vec3 irradiance = dotNL * directLight.color;',
            // Sun behind the leaves: the cards' edges glow.
            'float qBack = pow( saturate( dot( geometryViewDir, - directLight.direction ) ), 4.0 );',
            'reflectedLight.directDiffuse += qBack * qEdge * qGlow * directLight.color * 0.5;',
          ].join('\n\t'),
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
          '    vec2 qM = qLeafMask(vQCard.xy, qId, qSoft, vQPine + 2.0 * vQBirch);',
          '    if (qM.x < 0.0) discard;',
          // The card's own light: upper leaves a touch lighter, its root deeper, the leaves that
          // stand clear of the cluster lightest.
          '    float qLift = (0.07 * vQCard.y + 0.05 * smoothstep(0.0, 0.08, qM.y) - 0.02) * (1.0 - 0.7 * qSoft);',
          '    c *= 1.0 + qLift;',
          '  }',
          '  if (vQLeaf > 0.5) {',
          '    qWrap = 0.32;',
          '    qEdge = mix(0.25, smoothstep(0.25, 0.9, qR), qCardOn);',
          '    c *= vec3(1.0 + 0.1 * (vQSeed - 0.5), 1.0, 1.0 - 0.16 * (vQSeed - 0.5)) * (1.0 + 0.1 * vQGust);',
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
          '      au = mix(au, qId < 0.5 ? gold : amber, 0.3 * qCardOn * abs(qId - 0.5) * 2.0);',
          '      au *= 0.86 + 0.26 * qId;',
          '      float delay = 0.4 * fract(s * 7.31);',
          '      float tk = smoothstep(delay, delay + 0.45, uAutumn);',
          '      float k = tk * (0.8 + 0.2 * qNoise(vQWorld.xz * 1.7));',
          '      c = mix(c, au * (0.55 + lum * 2.4), k);',
          '    }',
          // Blossom on some of the wood's birches: whole clusters in pink and white among the green.
          '    float qBloomTree = vQBirch * step(vQSeed, 0.24);',
          '    if (decid > 0.5 && uBlossom > 0.001 && qBloomTree > 0.5) {',
          '      float on = qCardOn * step(fract(qId * 5.3), 0.2 + 0.5 * uBlossom);',
          '      vec3 petal = fract(qId * 13.7) < 0.5 ? vec3(0.95, 0.74, 0.8) : vec3(0.96, 0.92, 0.9);',
          '      c = mix(c, petal * (0.62 + lum * 1.2), on * 0.9);',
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
  m.customProgramCacheKey = () => 'qoti-crown-p5b';
  return m;
}

/**
 * P5B: the crown's depth material for the sun's shadow map: the same cards, turned to the light and
 * cut to the same leaves, so a crown's shadow has a leafy edge and no square corners. Set it as the
 * mesh's `customDepthMaterial`. (The shadow pass draws back faces, hence the flip.)
 */
export function createCrownDepthMaterial(): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          '#define QOTI_CARD_FLIP -1.0',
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
          'if (vQCard.z > 0.5 && qLeafMask(vQCard.xy, fract(vQCard.z), 0.0, vQKind).x < 0.0) discard;',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'qoti-crown-depth-p5b';
  return m;
}
