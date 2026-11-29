import { MeshStandardMaterial, ShaderChunk } from 'three';
import { NOISE_GLSL, type WorldEnv } from './env';
import { LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';

/**
 * P4E: the crown material. Trees, hedges and orchard crowns draw with it (the meadow's grass keeps
 * `createFoliageMaterial` in scatter.ts, which it no longer shares a program with). It is the
 * foliage material's kit look with leaves treated as leaves:
 *
 * - Wrap light: a leaf face takes the sun as `(n.l + w) / (1 + w)`, so the shadow side of a crown is
 *   soft green rather than black. The kit bakes the crown's normals toward its center (`crown.ts`),
 *   so a crown takes this light as one soft mass.
 * - Translucency: where the sun is behind the leaves, the crown's edge glows a leaf green brightened
 *   toward yellow (`pow(view . -light, 4)`, masked to the rim by `1 - n . view`).
 * - A gentle rim from the sky, per-tree hue and value variation from the instance, and a fine speckle
 *   of leaf clumps from an object-space noise (value only) so a crown is not plastic close up.
 * - Leafy edges: near a silhouette (`1 - n . view` high) an object-space noise cuts small gaps. The
 *   sun's shadow map keeps the opaque crown (no custom depth material: the cutouts are small and a
 *   second program per tree would cost more than the edge shadow is worth).
 *
 * The seasons stay in the shader as the foliage material has them (autumn gold to red per tree,
 * blossom, snow on upward faces, lamplight from below at night); the bare winter look is geometry
 * now (`kits/trees.ts`: boughs and twigs, no crown), so only snow and the far fade remain of it.
 * Everything is static between steps (the sway runs on `env.staticTime`), so the still frame holds.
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
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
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
          'varying vec3 vQObj;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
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
          'vQLeaf = step(abs(surface - 13.0), 0.5);',
          'vQPine = step(0.5, tkind) * (1.0 - step(1.5, tkind));',
          'vQBirch = step(1.5, tkind);',
          'vQTwig = step(2.5, dab);',
          'vQBaseY = qBase.y;',
          'vQSeed = fract(sin(dot(qBase.xz, vec2(12.9898, 78.233))) * 43758.5453);',
          'vQObj = transformed;',
          // The crown sways as one mass (the height squared), its outer reaches a little more.
          'float qPhase = qBase.x * 0.37 + qBase.z * 0.61;',
          'float qSway = max(transformed.y - 0.25, 0.0);',
          'float qWind = 1.0 + uStorm * 1.6;',
          'float qOuter = 1.0 + 0.35 * vQLeaf * clamp(length(transformed.xz) * 1.4, 0.0, 1.0);',
          'transformed.x += sin(uTime * (1.3 + uStorm) + qPhase) * qSway * qSway * 0.035 * qWind * qOuter;',
          'transformed.z += cos(uTime * (1.05 + uStorm) + qPhase * 1.3) * qSway * qSway * 0.025 * qWind * qOuter;',
          'vQWorld = (qModel * vec4(transformed, 1.0)).xyz;',
          'vQUp = normalize(mat3(qModel) * objectNormal);',
        ].join('\n'),
      );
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
          'varying vec3 vQObj;',
          'varying vec3 vQUp;',
          'varying float vQSeed;',
          // Set per fragment in color_fragment, read by the patched direct light below.
          'float qWrap = 0.0;',
          'float qEdge = 0.0;',
          'vec3 qGlow = vec3(0.0);',
          NOISE_GLSL,
          LIGHT_MAP_GLSL,
          // A cellular (Worley) pattern in object space: x the distance to the nearest cell point
          // (about 0 to 0.9), y that cell's own random number. Two cells either way per axis.
          'float qH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
          'vec2 qCell(vec3 p) {',
          '  vec3 i = floor(p);',
          '  vec3 f = fract(p);',
          '  vec3 s = step(0.5, f) - 1.0;',
          '  float best = 9.0;',
          '  float id = 0.0;',
          '  for (int z = 0; z < 2; z++) for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {',
          '    vec3 g = i + s + vec3(float(x), float(y), float(z));',
          '    vec3 o = vec3(qH3(g), qH3(g + 7.3), qH3(g + 19.1));',
          '    vec3 d = g + o - p;',
          '    float dd = dot(d, d);',
          '    if (dd < best) { best = dd; id = qH3(g + 3.7); }',
          '  }',
          '  return vec2(sqrt(best), id);',
          '}',
          'float qNoise3(vec3 p) { return mix(qNoise(p.xz + p.y * 1.7), qNoise(p.zy * 1.3 + p.x * 2.3 + 11.0), 0.5); }',
        ].join('\n'),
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
            // Sun behind the leaves: the rim glows.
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
          '  float far = clamp(length(fwidth(vQWorld.xz)) * 4.0, 0.0, 1.0);',
          '  vec3 qV = normalize(vViewPosition);',
          '  vec3 qNv = normalize(vNormal);',
          '  float qRim = 1.0 - clamp(dot(qNv, qV), 0.0, 1.0);',
          '  if (vQLeaf > 0.5) {',
          '    qWrap = 0.5;',
          '    qEdge = qRim;',
          // Leaf clusters: soft cells, lighter on their upper side and darker at their edges (about
          // plus or minus 12 percent), fading out as the cells shrink under a pixel.
          '    vec3 qP = vQObj * 11.0;',
          '    float cellFw = length(fwidth(qP));',
          '    float cellK = 1.0 - smoothstep(0.35, 1.1, cellFw);',
          '    vec2 cell = qCell(qP);',
          '    float blob = 1.0 - smoothstep(0.15, 0.62, cell.x);',
          '    float cellV = (blob - 0.45) * 0.3 + (cell.y - 0.5) * 0.08 + 0.05 * clamp(vQUp.y, -1.0, 1.0) * blob;',
          '    c *= 1.0 + cellV * cellK;',
          '    c *= vec3(1.0 + 0.05 * (vQSeed - 0.5), 1.0, 1.0 - 0.07 * (vQSeed - 0.5));',
          '    c *= uSeasonTint;',
          '    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));',
          '    if (decid > 0.5 && uAutumn > 0.001) {',
          // Each tree its own autumn from its seed: a few still green-yellow, most gold or amber, some
          // orange, a few rust; birches pale yellow. The cells stay within the tree's own hue, and the
          // trees turn a few days apart.
          '      vec3 gy = vec3(0.55, 0.6, 0.12);',
          '      vec3 gold = vec3(0.78, 0.5, 0.08);',
          '      vec3 amber = vec3(0.8, 0.36, 0.06);',
          '      vec3 orange = vec3(0.82, 0.3, 0.05);',
          '      vec3 rust = vec3(0.6, 0.17, 0.05);',
          '      float s = vQSeed;',
          '      vec3 au = s < 0.1 ? gy : s < 0.48 ? gold : s < 0.78 ? amber : s < 0.93 ? orange : rust;',
          '      au = mix(au, vec3(0.86, 0.74, 0.28), vQBirch * 0.85);',
          '      au *= 0.84 + 0.3 * cell.y;',
          '      au *= 0.92 + 0.14 * blob;',
          '      float delay = 0.4 * fract(s * 7.31);',
          '      float tk = smoothstep(delay, delay + 0.45, uAutumn);',
          '      float k = tk * (0.8 + 0.2 * qNoise(vQWorld.xz * 1.7));',
          '      c = mix(c, au * (0.55 + lum * 2.4), k);',
          '    }',
          // Blossom on some of the wood's trees: soft pink and white clusters across the crown.
          '    float qBloomTree = vQBirch * step(vQSeed, 0.24);',
          '    if (decid > 0.5 && uBlossom > 0.001 && qBloomTree > 0.5) {',
          '      vec2 dots = qCell(vQObj * 26.0 + vQSeed * 11.0);',
          '      float dotOn = (1.0 - smoothstep(0.16, 0.3, dots.x)) * step(dots.y, 0.28 + 0.62 * uBlossom);',
          '      vec3 petal = fract(dots.y * 13.7) < 0.5 ? vec3(0.95, 0.74, 0.8) : vec3(0.96, 0.92, 0.9);',
          '      float qDist = length(vViewPosition);',
          '      float dk = (1.0 - smoothstep(0.5, 1.2, length(fwidth(vQObj * 26.0)))) * (1.0 - smoothstep(18.0, 26.0, qDist));',
          '      c = mix(c, petal * 0.9, dotOn * dk * 0.95);',
          '      c = mix(c, vec3(0.93, 0.8, 0.82) * (0.6 + lum), uBlossom * 0.5 * smoothstep(14.0, 26.0, qDist));',
          '    }',
          // The glow a leaf gives back: its own green brightened toward yellow.
          '    qGlow = mix(c, vec3(0.78, 0.92, 0.28), 0.55) * 0.9;',
          '  } else if (vQTwig > 0.5) {',
          '    qWrap = 0.2;',
          '  }',
          '  if (uSnow > 0.001) {',
          '    float up = smoothstep(mix(0.3, 0.1, vQPine), mix(0.85, 0.5, vQPine), vQUp.y);',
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
          // A cool rim from the sky on upward-facing leaf edges, by day only.
          '  totalEmissiveRadiance += vQLeaf * vec3(0.62, 0.78, 0.7) * 0.035 * pow(qEdge, 3.0) * (0.4 + 0.6 * max(vQUp.y, 0.0)) * (1.0 - uNight);',
          '  float qK = (1.0 - smoothstep(0.1, 1.7, vQWorld.y - vQBaseY)) * (0.55 + 0.45 * max(0.0, -vQUp.y));',
          '  totalEmissiveRadiance += qLampAlbedo(diffuseColor.rgb) * qLamp(vQWorld.xz, 0.0) * (uNight * uNight) * qK;',
          '}',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'qoti-crown-p4e';
  return m;
}
