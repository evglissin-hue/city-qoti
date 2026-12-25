import { SURFACE } from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import {
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  MeshLambertMaterial,
  SRGBColorSpace,
  Vector4,
  type BufferGeometry,
  type Texture,
} from 'three';
import { NOISE_GLSL, type WorldEnv } from './env';
import { groundTexturesFor } from './groundRead';
import { LIGHT_MAP_GLSL, lightMapUniforms } from './lightMap';
import { meadowPaint } from './meadowPaint';
import { DROWN_GLSL, riverSheets } from './riverPaint';
import { WATER_Y } from './surface';
import { WASH_GLSL } from './washes';
import { WIND_GLSL, windUniforms } from './wind';

/**
 * What the wind and the current do to a piece (tiles at its tip): `wind` in a full gust, growing with
 * the square of the way up a stem `tall` high; `drift` where it lies on the water, growing downstream
 * from its root.
 */
interface Give {
  wind: number;
  tall: number;
  drift?: number;
}

const GIVE: Readonly<Record<string, Give>> = {
  'bank-fern': { wind: 0.018, tall: 0.18 },
  'bank-grass': { wind: 0.04, tall: 0.24 },
  'bank-spires': { wind: 0.05, tall: 0.4 },
  'bank-turf': { wind: 0.035, tall: 0.2 },
  'cress-raft': { wind: 0, tall: 1, drift: 0.006 },
  'edge-flowers': { wind: 0.008, tall: 0.1 },
  'flag-iris': { wind: 0.045, tall: 0.36 },
  'lily-raft': { wind: 0, tall: 1, drift: 0.008 },
  meadowsweet: { wind: 0.03, tall: 0.36 },
  'reed-stand': { wind: 0.1, tall: 0.6 },
  reedmace: { wind: 0.06, tall: 0.52 },
  'turf-lip': { wind: 0.012, tall: 0.08 },
  'water-crowfoot': { wind: 0, tall: 1, drift: 0.03 },
};

/**
 * Readies a kit's geometry for the waterside's material: what it needs of the kit (position, normal,
 * color, surface) and `aGive`: how far the wind carries each vertex, how far the current does, and
 * whether the piece is one of the `small` ones, which draw down to nothing nearer.
 */
export function watersideGeometry(kit: string, g: BufferGeometry, small = false): BufferGeometry {
  const give = GIVE[kit];
  const pos = g.getAttribute('position');
  const surf = g.getAttribute('surface');
  const n = pos.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3 + 2] = small ? 1 : 0;
    const s = surf ? surf.getX(i) : 0;
    if (!give || s === SURFACE.stone || s === SURFACE.woodGrain) continue;
    const up = Math.max(0, pos.getY(i)) / give.tall;
    a[i * 3] = give.wind * Math.min(1.2, up * up);
    if (give.drift) a[i * 3 + 1] = give.drift * Math.min(1, Math.max(0.1, (pos.getX(i) + 0.36) / 0.8));
  }
  g.setAttribute('aGive', new Float32BufferAttribute(a, 3));
  for (const name of Object.keys(g.attributes))
    if (!['position', 'normal', 'color', 'surface', 'aGive'].includes(name)) g.deleteAttribute(name);
  return g;
}

/**
 * The view distances (tiles) between which plants draw down to nothing, the small ones (xy) and the
 * rest (zw); the layer sets them with the preset.
 */
export interface WatersideUniforms {
  uGone: { value: Vector4 };
}

/** A plain green for turf where there is no painted ground to take its color from (the gallery). */
let plain: Texture | null = null;
function plainGround(): Texture {
  if (!plain) {
    const t = new DataTexture(new Uint8Array([0x96, 0xb4, 0x62, 0]), 1, 1);
    t.colorSpace = SRGBColorSpace;
    t.needsUpdate = true;
    plain = t;
  }
  return plain;
}

const VERTEX_PARS = /* glsl */ `
attribute float surface;
attribute vec3 aGive;
uniform float uTime;
uniform vec4 uGone;
uniform float uSnow;
varying vec3 vQWp;
varying vec3 vQNw;
varying float vQKind;
varying float vQTip;
varying vec3 vQTurf;
uniform sampler2D uGroundColor;
${WIND_GLSL}
${NOISE_GLSL}
${WASH_GLSL}
`;

const FRAGMENT_PARS = /* glsl */ `
uniform sampler2D uRipple;
uniform vec3 uSeasonTint;
uniform float uAutumn;
uniform float uSnow;
uniform float uNight;
uniform float uWet;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec3 vQWp;
varying vec3 vQNw;
varying float vQKind;
varying float vQTip;
varying vec3 vQTurf;
${NOISE_GLSL}
${DROWN_GLSL}
${LIGHT_MAP_GLSL}
bool qIs(float id) { return abs(vQKind - id) < 0.5; }

// What a piece at the water is painted: a stone mottled and lichened, wood along its grain, a plant
// lighter where the light comes through it; then snow, the wet of the river on it, and the river's
// own color over whatever stands under the water.
vec3 qWaterside(vec3 c) {
  float above = vQWp.y - ${WATER_Y.toFixed(3)};
  float up = clamp(vQNw.y, 0.0, 1.0);
  bool stone = qIs(${SURFACE.stone}.0);
  bool wood = qIs(${SURFACE.woodGrain}.0);
  float blot = 0.5;
  if (stone || wood) {
    vec2 uv = vQWp.xz * 0.83 + vec2(vQWp.y * 0.9, vQWp.y * 1.4);
    vec4 a = texture2D(uRipple, uv * 0.6);
    float fine = texture2D(uRipple, uv * vec2(2.9, 2.6)).a;
    blot = a.a * 0.6 + fine * 0.4;
    c *= 0.66 + 0.68 * blot;
    if (stone) {
      // Lichen, in pale rings and rust, on what stays dry.
      float lichen = smoothstep(0.56, 0.66, a.a) * smoothstep(0.02, 0.09, above) * up;
      c = mix(c, qSrgb(vec3(0.83, 0.82, 0.68)), lichen * 0.45);
      c = mix(c, qSrgb(vec3(0.78, 0.56, 0.30)), smoothstep(0.6, 0.7, fine) * lichen * 0.6);
    }
  } else if (qIs(${SURFACE.grass}.0)) {
    c *= mix(vec3(1.0), uSeasonTint, 0.8);
    c = mix(c, c * vec3(1.2, 0.95, 0.56), uAutumn * 0.45);
  } else if (qIs(${SURFACE.field}.0)) {
    // The meadow's blades: the ground's color at their root, from a deep foot to a light tip.
    c = vQTurf * (0.6 + 0.86 * c.r) * mix(vec3(1.0), vec3(1.14, 0.9, 0.52), uAutumn * 0.5);
  }
  if (uSnow > 0.001 && above > 0.012) {
    float cover = stone || wood ? smoothstep(0.32, 0.62, up + (blot - 0.5) * 0.7) : qIs(${SURFACE.field}.0) ? 0.86 : 0.3 + 0.42 * vQTip;
    c = mix(c, vec3(0.9, 0.92, 0.95), cover * uSnow * smoothstep(0.012, 0.05, above));
  }
  // Wet to a wandering line a hand over the water; all over in the rain.
  float soak = 1.0 - smoothstep(0.004, 0.03 + 0.05 * blot, above);
  soak = max(soak, uWet * 0.5 * (stone || wood ? 1.0 : 0.3));
  c *= mix(vec3(1.0), vec3(0.58, 0.56, 0.55), soak * (stone || wood || vQKind < 0.5 ? 1.0 : 0.35));
  return above < 0.0 ? qDrown(c, -above) : c;
}
`;

/**
 * The material of everything that grows or lies at the water (layers/waterside.ts): one batch, one
 * program. Matte as the meadow is; plants take the ground's light whichever way a leaf faces.
 */
export function createWatersideMaterial(env: WorldEnv): MeshLambertMaterial {
  // The kits' leaves are single sheets, seen from both sides.
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const own: WatersideUniforms = { uGone: { value: new Vector4(1000, 1100, 1000, 1100) } };
  m.userData.waterside = own;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own, {
      uTime: env.staticTime,
      uRipple: { value: riverSheets().ripple },
      ...meadowPaint(),
      uGroundColor: { value: groundTexturesFor(env).value?.color ?? plainGround() },
      uSeasonTint: env.seasonTint,
      uAutumn: env.autumn,
      uSnow: env.snow,
      uNight: env.night,
      uWet: env.wet,
      uSunDir: env.sunDir,
      uSunColor: env.sunColor,
      ...windUniforms(env),
      ...lightMapUniforms(env),
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace(
        '#include <beginnormal_vertex>',
        [
          '#include <beginnormal_vertex>',
          // Leaves shade with the bank, not each its own way: a bed of them is one mass, not a scatter
          // of lit and dark slips.
          `bool qSoft = surface > ${(SURFACE.grass - 0.5).toFixed(1)} && surface < ${(SURFACE.flowers + 0.5).toFixed(1)};`,
          'if (qSoft) objectNormal = normalize(objectNormal * 0.45 + vec3(0.0, 1.0, 0.0));',
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '{',
          '#ifdef USE_BATCHING',
          '  mat4 qM = modelMatrix * batchingMatrix;',
          '#else',
          '  mat4 qM = modelMatrix;',
          '#endif',
          '  vec3 qAt = qM[3].xyz;',
          '  float qSize = max(dot(qM[0].xyz, qM[0].xyz), 1e-4);',
          '  float qPh = qAt.x * 2.7 + qAt.z * 3.9;',
          '  vQKind = surface;',
          '  vQTurf = vec3(0.0);',
          `  if (abs(surface - ${SURFACE.field}.0) < 0.5) {`,
          '    vec3 qRoot = (qM * vec4(transformed.x, 0.0, transformed.z, 1.0)).xyz;',
          `    vec3 g = textureLod(uGroundColor, qRoot.xz / ${MAP_SIZE.toFixed(1)}, 0.0).rgb;`,
          '    vQTurf = qGrassWash(qRoot.xz, g, 0.0);',
          // Lusher toward the water, as the ground is painted there (ground.ts, qBank).
          `    float lush = 1.0 - smoothstep(0.05, 0.4, qRoot.y - ${WATER_Y.toFixed(3)});`,
          '    vQTurf = mix(vQTurf, vQTurf * vec3(0.72, 0.9, 0.66), lush * 0.75);',
          '  }',
          '  vQTip = clamp(aGive.x * 22.0, 0.0, 1.0);',
          // The snow presses the turf down.
          `  if (abs(surface - ${SURFACE.field}.0) < 0.5) transformed.y *= 1.0 - 0.72 * uSnow;`,
          '  if (aGive.x > 0.0) {',
          // The one wind (render/wind.ts): a gust presses the stems over, and they shiver on their own.
          '    float g = qGust(qAt.xz, uTime);',
          '    float shiver = (0.25 + 0.75 * uWindGust) * sin(uTime * 2.1 + qPh + transformed.x * 9.0);',
          '    vec2 lean = uWindDir * (0.25 * uWindGust + 1.1 * g) + vec2(-uWindDir.y, uWindDir.x) * 0.22 * shiver + uWindDir * 0.18 * shiver;',
          '    transformed += (vec4(lean.x, -0.25 * dot(lean, lean), lean.y, 0.0) * qM).xyz * (aGive.x / qSize);',
          '  }',
          '  if (aGive.y > 0.0)',
          '    transformed.z += aGive.y * sin(uTime * 1.4 - transformed.x * 7.0 + qPh);',
          '  float qAway = distance(cameraPosition, qAt);',
          '  vec2 qGone = aGive.z > 0.5 ? uGone.xy : uGone.zw;',
          '  if (qSoft || aGive.z > 0.5) transformed *= 1.0 - smoothstep(qGone.x, qGone.y, qAway);',
          '}',
        ].join('\n'),
      )
      .replace(
        '#include <project_vertex>',
        [
          '#include <project_vertex>',
          '{',
          '  vec4 qW = vec4(transformed, 1.0);',
          '#ifdef USE_BATCHING',
          '  qW = batchingMatrix * qW;',
          '#endif',
          '  vQWp = (modelMatrix * qW).xyz;',
          '  vQNw = inverseTransformDirection(transformedNormal, viewMatrix);',
          '}',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_PARS}`)
      .replace(
        '#include <normal_fragment_begin>',
        // Both sides of a leaf take the bank's light: undo the flip.
        // Under the water a stone takes the bed's soft light, not its own: seen through the river it is part of it.
        [
          '#include <normal_fragment_begin>',
          `float qSunk = smoothstep(0.0, 0.06, ${WATER_Y.toFixed(3)} - vQWp.y);`,
          'normal = normalize(mix(normalize(vNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, qSunk * 0.9));',
        ].join('\n'),
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = qWaterside(diffuseColor.rgb);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          `if (qIs(${SURFACE.grass}.0) || qIs(${SURFACE.flowers}.0)) {`,
          // Against the light a leaf glows with the sun behind it, most of all near its tip.
          '  float qInto = max(dot(normalize(vQWp - cameraPosition), uSunDir), 0.0);',
          '  totalEmissiveRadiance += diffuseColor.rgb * uSunColor * (qInto * qInto * (0.1 + 0.3 * vQTip) * (1.0 - uNight));',
          '}',
          'if (uNight > 0.01)',
          '  totalEmissiveRadiance += qLampAlbedo(diffuseColor.rgb) * qLamp(vQWp.xz, max(vQWp.y - 0.5, 0.0)) * (uNight * uNight * 1.05);',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'qoti-waterside';
  return m;
}
