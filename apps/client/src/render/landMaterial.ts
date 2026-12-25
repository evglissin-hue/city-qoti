// The paint of what stands on the open land (packages/art, kits/land.ts): the hill's rock, with the ground's
// own turf running up over the backs of its beds and lapping at the foot of every stone, so it comes up out of
// the hill and does not lie on it; anthills, which are that turf in a dome; hay. All of them are pooled shapes
// (shapePool.ts), one draw a level.
import { LAND, LAND_LINE } from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import { MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking, type DataTexture } from 'three';
import { NOISE_GLSL, type WorldEnv } from './env';
import { groundTexturesFor } from './groundRead';
import { LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';
import { meadowPaint } from './meadowPaint';
import { SOLID_POOL_GLSL } from './shapePool';
import { SNOW_GLSL } from './snowfield';
import { STRIKE } from './sward';
import { lin, SWARD_LAYER, TURF_GLSL, turfUniforms } from './turf';
import { WASH_GLSL } from './washes';

const stuff = (k: number): string => `abs(vQStuff - ${k.toFixed(1)}) < 0.5`;

const FRAGMENT = /* glsl */ `
varying vec3 vQAt;
varying vec3 vQUpward;
varying float vQStuff;
varying float vQOver;
varying vec2 vQRow;
uniform sampler2D uGroundColor;
uniform sampler2D uGroundDetail;
uniform highp sampler2DArray uMaps;
uniform float uSnow;
uniform float uWet;
uniform float uNight;
uniform vec3 uSunDir;
${LIGHT_MAP_GLSL}
${NOISE_GLSL}
${WASH_GLSL}
${SNOW_GLSL}
${TURF_GLSL}
// The ground's paint at a point, as ground.ts lays it.
vec3 qTurfHere(vec2 wp, vec2 dx, vec2 dy, out QTurf t) {
  vec2 uv = wp / ${MAP_SIZE.toFixed(1)};
  t = qReadTurf(wp, dx, dy);
  QSward s = qSwardAt(t, texture2D(uGroundDetail, uv), texture(uMaps, vec3(uv, ${SWARD_LAYER.toFixed(1)})));
  vec3 c = qSwardColor(t, s, texture2D(uGroundColor, uv).rgb);
  c = qDabsOf(t.fine, t.laid, c, 1.0);
  c *= 1.0 + (t.fine.b - 0.5) * vec3(0.95, 0.85, 0.6) * s.tall;
  return c * (1.0 + (t.fine.a - 0.5) * (0.4 + 0.5 * s.heath) * (1.0 - s.tall));
}
vec3 qLandPaint(vec3 base) {
  vec3 dx = dFdx(vQAt);
  vec3 dy = dFdy(vQAt);
  QTurf t;
  vec3 turf = qTurfHere(vQAt.xz, dx.xz, dy.xz, t);
  float up = normalize(vQUpward).y;
  vec3 c = base;
  float lies = 1.0;
  if (${stuff(LAND.rock)}) {
    // Its beds run along the strike: fine courses across every face that is not one of them, a stroke of the
    // brush along each. A face is read along the strike and up it, a top as the ground is.
    const vec2 ALONG = vec2(${STRIKE[0].toFixed(3)}, ${STRIKE[1].toFixed(3)});
    float side = 1.0 - smoothstep(0.55, 0.85, up);
    vec2 q = vec2(dot(vQAt.xz, ALONG), mix(dot(vQAt.xz, vec2(-ALONG.y, ALONG.x)), vQAt.y * 2.3, side));
    vec2 qx = vec2(dot(dx.xz, ALONG), mix(dot(dx.xz, vec2(-ALONG.y, ALONG.x)), dx.y * 2.3, side));
    vec2 qy = vec2(dot(dy.xz, ALONG), mix(dot(dy.xz, vec2(-ALONG.y, ALONG.x)), dy.y * 2.3, side));
    const float FINE = 0.11;
    vec4 stroke = textureGrad(uStrokes, q * FINE, qx * FINE, qy * FINE);
    c *= 1.0 + (stroke.r - 0.5) * vec3(0.5, 0.46, 0.4) + (stroke.g - 0.5) * 0.5;
    float course = abs(fract(vQAt.y * 9.0 + (stroke.r - 0.5) * 0.5) - 0.5) * 2.0;
    c *= 1.0 - 0.2 * side * smoothstep(0.72, 0.98, course);
    // Lichen where the sun gets at it, rosettes of gray green and a few of orange; moss where it does not.
    float sunny = clamp(dot(normalize(vQUpward), normalize(vec3(uSunDir.x, 0.35, uSunDir.z))), 0.0, 1.0);
    float spots = t.blot.a * 0.6 + stroke.a * 0.4;
    c = mix(c, ${lin(0xd2d0a2)}, smoothstep(0.58, 0.7, spots) * (0.1 + 0.4 * sunny));
    c = mix(c, ${lin(0xd9a24e)}, smoothstep(0.72, 0.78, spots) * sunny * 0.55);
    c = mix(c, ${lin(0x7f9450)}, smoothstep(0.5, 0.75, t.blot.b) * (1.0 - sunny) * 0.45);
    // The turf: where it has grown over (a ledge's back, kits/land.ts), on a boulder's top where that is level
    // enough to hold it, and up round the foot. Its edge is tufts.
    float ragged = (stroke.b - 0.5) * 0.7 + (t.blot.a - 0.5) * 0.5;
    float over = clamp((vQStuff - ${LAND.rock.toFixed(1)}) / 0.45, 0.0, 1.0);
    float back = 0.7 * smoothstep(0.86, 0.95, up + ragged * 0.12) * smoothstep(0.45, 0.7, t.blot.b + ragged * 0.4);
    back = max(back, smoothstep(0.34, 0.5, over + ragged * 0.55));
    float foot = 1.0 - smoothstep(0.01, 0.05, vQOver + ragged * 0.05);
    lies = 1.0 - max(back, foot);
    c = mix(turf, c, lies);
    c = mix(c, c * vec3(0.62, 0.62, 0.66), uWet * 0.7 * lies);
  } else if (${stuff(LAND.turf)}) {
    // Warmer and drier than the turf round it, its south side most.
    c = turf * base * vec3(1.08, 1.03, 0.86);
    c = mix(turf, c, smoothstep(0.0, 0.05, vQOver));
    lies = 0.2;
  } else if (vQStuff > ${(LAND.swath - 0.2).toFixed(1)}) {
    // Grass as the scythe laid it: its stalks across the row and a little aslant, half green yet. The row runs
    // thick here and thin there, with ragged sides, and the stubble shows where it has almost none.
    vec2 row = normalize(vQRow);
    mat2 lay = mat2((-row.y - row.x * 0.5) * 0.24, row.x * 0.7, (row.x - row.y * 0.5) * 0.24, row.y * 0.7);
    vec4 stalk = textureGrad(uStrokes, lay * vQAt.xz, lay * dx.xz, lay * dy.xz);
    float thick = (stalk.b - 0.5) * 0.9 + (t.blot.a - 0.5) * 0.9 + (t.blot.b - 0.5) * 0.5;
    c = mix(c, turf * vec3(1.2, 1.14, 0.92), 0.4 + 0.3 * smoothstep(0.3, 0.8, t.blot.b));
    c *= 1.0 + (stalk.r - 0.5) * vec3(0.8, 0.76, 0.6) + (stalk.g - 0.5) * 0.55 + (t.blot.a - 0.5) * 0.3;
    c = mix(turf, c, smoothstep(0.006, 0.034, vQOver + thick * 0.036));
  } else {
    // Hay: combed strokes down its sides, and the stubble showing at its foot.
    float a = atan(vQUpward.z, vQUpward.x);
    vec4 straw = texture2D(uStrokes, vec2(vQAt.y * 0.32 + t.blot.a * 0.02, a * 0.16));
    c *= 1.0 + (straw.b - 0.5) * vec3(0.9, 0.86, 0.7) + (straw.r - 0.5) * 0.3;
    c = mix(turf, c, smoothstep(0.002, 0.022, vQOver + (t.fine.b - 0.5) * 0.045));
  }
  // Snow lies on what is level, and is heaped wherever the ground's turf comes up to a stone.
  float cap = max(smoothstep(0.45, 0.8, up + (t.blot.a - 0.5) * 0.35), 1.0 - lies);
  c = mix(c, qSnowOn(normalize(vQUpward), uSunDir.xz, t), cap * uSnow * 0.95);
  return mix(c, mix(c, vec3(0.74, 1.02, 0.9) * dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.55), uNight * (1.0 - 0.6 * lies));
}
`;

/** The material of a level of the land's pieces. */
export function createLandMaterial(env: WorldEnv, pool: DataTexture): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    const ground = groundTexturesFor(env).value;
    Object.assign(shader.uniforms, {
      uPool: { value: pool },
      uGroundColor: { value: ground?.color },
      uGroundDetail: { value: ground?.detail },
      uMaps: { value: ground?.maps },
      uSnow: env.snow,
      uWet: env.wet,
      uNight: env.night,
      uSunDir: env.sunDir,
      ...meadowPaint(),
      ...turfUniforms(env),
      ...lightMapUniforms(env),
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${SOLID_POOL_GLSL}\nvarying vec3 vQAt;\nvarying vec3 vQUpward;\nvarying float vQStuff;\nvarying float vQOver;\nvarying vec2 vQRow;`,
      )
      .replace('#include <uv_vertex>', 'qPull();\n#include <uv_vertex>')
      .replace(
        '#include <project_vertex>',
        [
          '#include <project_vertex>',
          '{',
          '  mat4 qM = modelMatrix * instanceMatrix;',
          '  vQAt = (qM * vec4(transformed, 1.0)).xyz;',
          '  vQUpward = mat3(qM) * objectNormal;',
          '  vQStuff = tkind;',
          '  vQRow = qM[0].xz;',
          `  vQOver = (transformed.y - ${LAND_LINE.toFixed(3)}) * length(qM[1].xyz);`,
          '}',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT}`)
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = qLandPaint(diffuseColor.rgb);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\nif (uNight > 0.01) totalEmissiveRadiance += diffuseColor.rgb * qLamp(vQAt.xz, vQOver) * (uNight * uNight * 1.3);',
      );
  };
  m.customProgramCacheKey = () => 'qoti-land';
  return m;
}

/** What the sun's shadow pass draws the pieces with: the pooled shape and nothing else. */
export function createLandDepthMaterial(pool: DataTexture): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPool = { value: pool };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SOLID_POOL_GLSL}`)
      .replace('#include <uv_vertex>', 'qPull();\n#include <uv_vertex>');
  };
  m.customProgramCacheKey = () => 'qoti-land-depth';
  return m;
}
