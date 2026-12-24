import type { BuildingDef } from '@qoti/content';
import { footprintSize, type Rot4 } from '@qoti/sim';
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector3,
} from 'three';
import { drawDef } from '../defs';
import type { WorldEnv } from '../env';
import { groundY } from '../surface';
import {
  eavePlaces,
  FALLING,
  leafPlaces,
  splashPlaces,
  type Place,
  type PlaceHelp,
  type PlaceReader,
} from '../weatherPlaces';
import { WIND_GLSL, windUniforms } from '../wind';
import type { LayerContext, RenderLayer } from './types';

/**
 * What falls: rain and snow in a box that follows the view, and what has a place of its own
 * (`weatherPlaces.ts`): a splash on its stone, drops off an eave, leaves and petals that let go of a tree
 * when a gust comes through it and drift down beside it. One instanced draw for all of it. An
 * instance is a seed and, if it has one, a place; the vertex shader does the rest from the clock, so the
 * CPU does nothing between one placing and the next. Moving layer, no shadows; it draws only while
 * something falls.
 */

/** Instances per preset (critters level): Low gets a light sprinkle, Ultra a proper shower. */
export const WEATHER_PARTICLES = { none: 700, some: 1600, all: 3200 } as const;
/** The share of them that falls in the box while it rains or snows; the rest is for what has a place. */
const BOX_SHARE = 0.74;
/** Eaves near the view run to this share of the placed ones. */
const EAVE_SHARE = 0.36;
/** Placed anew once the view has moved this far (tiles). */
const REPLACE_AT = 5;

const VERT = /* glsl */ `
attribute vec4 seed;
attribute vec4 place;
attribute vec4 tint;
uniform float uTime;
uniform vec3 uFocus;
uniform float uSpan;
uniform float uFalls;
uniform float uStorm;
uniform float uSize;
uniform float uNear;
uniform float uPixel;
uniform float uNight;
varying vec2 vUv;
varying float vKind;
varying float vFade;
varying float vLife;
varying vec3 vTint;
${WIND_GLSL}
float wrap(float v, float lo, float span) { return lo + mod(v - lo, span); }
float hashN(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

void main() {
  vUv = position.xy + 0.5;
  vKind = place.w;
  vTint = tint.rgb;
  vLife = 0.0;
  float t = uTime;
  vec2 corner = position.xy;
  vec4 mv;
  if (vKind < 1.5) {
    // Rain and snow, in a box round the view that wraps in world space, so nothing slides with it.
    float height = uSpan * 0.42;
    float on = step(seed.w, uFalls);
    float speed = vKind < 0.5 ? 10.0 + seed.z * 3.5 : 0.55 + seed.z * 0.45;
    vec2 wind = uWindDir * (0.25 + 0.75 * uWindGust) * (vKind < 0.5 ? 2.4 + uStorm * 2.6 : 1.0 + uStorm);
    float y = height - mod(seed.y * height + t * speed, height);
    vec2 drift = wind * (height - y) / max(speed, 0.1);
    vec2 wander = vKind < 0.5 ? vec2(0.0) : vec2(sin(t * 0.9 + seed.x * 40.0), cos(t * 0.7 + seed.y * 40.0)) * 0.25;
    float x = wrap(seed.x * 977.0 + drift.x + wander.x, uFocus.x - uSpan * 0.5, uSpan);
    float z = wrap(seed.z * 613.0 + seed.y * 211.0 + drift.y + wander.y, uFocus.z - uSpan * 0.5, uSpan);
    vec3 p = vec3(x, uFocus.y + y - 0.3, z);
    vec2 edge = abs(vec2(x, z) - uFocus.xz) / (uSpan * 0.5);
    vFade = on * smoothstep(0.0, 0.08, y / height) * (1.0 - smoothstep(0.85, 1.0, y / height))
      * (1.0 - smoothstep(0.7, 1.0, max(edge.x, edge.y)));
    mv = viewMatrix * vec4(p, 1.0);
    if (vKind < 0.5) {
      // A stroke along its fall, never thinner than the pixel it is drawn with. It comes down in sheets:
      // heavier where a gust is passing.
      vFade *= 0.62 + 0.9 * qGust(p.xz, t);
      vec3 vd = (viewMatrix * vec4(normalize(vec3(wind.x, -speed, wind.y)), 0.0)).xyz;
      vec2 a = normalize(vd.xy + vec2(1e-4));
      vec2 side = vec2(-a.y, a.x);
      float len = (0.5 + 0.5 * seed.w) * uSize * uSize * (0.4 + 0.6 * length(vd.xy));
      mv.xy += a * corner.y * len + side * corner.x * max(0.014 * uSize, -mv.z * uPixel * 1.7);
    } else {
      mv.xy += corner * (0.06 + 0.05 * seed.x) * uSize;
    }
  } else if (vKind < 2.5) {
    // A splash: a drop strikes its stone, a different spot each time, and throws up a little crown.
    float beat = t * (1.1 + 0.7 * seed.x) + seed.y * 7.0;
    float n = floor(beat);
    vLife = fract(beat) * 1.9;
    vec3 p = place.xyz + vec3(hashN(n + seed.z * 91.0) - 0.5, 0.0, hashN(n + seed.w * 57.0) - 0.5) * 0.5;
    vFade = step(vLife, 1.0) * step(hashN(n + seed.x * 31.0), uFalls * 1.2);
    float s = (0.13 + 0.07 * seed.w) * uSize;
    vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
    p += right * corner.x * s * 1.5 + vec3(0.0, (corner.y + 0.5) * s, 0.0);
    mv = viewMatrix * vec4(p, 1.0);
    vFade *= 1.0 - smoothstep(0.75, 1.0, distance(p.xz, uFocus.xz) / (uSpan * 0.42));
  } else if (vKind < 3.5) {
    // Drops off an eave: they gather, let go and fall straight.
    float beat = t * (0.9 + 0.8 * seed.x) + seed.y * 5.0;
    vLife = fract(beat);
    float fall = max(vLife - 0.45, 0.0) / 0.55;
    vec3 p = place.xyz + vec3(0.0, tint.w * (1.0 - fall * fall), 0.0);
    vFade = smoothstep(0.0, 0.3, vLife) * step(hashN(floor(beat) + seed.z * 17.0), 0.3 + uFalls);
    vTint = vec3(0.86, 0.92, 1.0);
    mv = viewMatrix * vec4(p, 1.0);
    float len = 0.035 + 0.2 * smoothstep(0.02, 0.4, fall);
    mv.y += (corner.y + 0.4) * len * uSize;
    mv.x += corner.x * max(0.011 * uSize, -mv.z * uPixel * 1.4);
  } else {
    // Leaves and petals. Each waits on its tree until a gust comes through it, and a drift of them goes
    // together: down, away with the wind, turning over, and then it lies where it came down for a while.
    float period = 9.0 + 5.0 * seed.x;
    float beat = t / period + seed.y;
    float n = floor(beat);
    float p01 = fract(beat);
    float away = qGust(place.xz, t - p01 * period);
    float go = smoothstep(0.06, 0.22, away + 0.05 * hashN(n + seed.z * 9.0));
    float air = clamp(p01 / 0.62, 0.0, 1.0);
    float light = vKind > 4.5 ? 1.35 : 1.0;
    vec2 across = vec2(-uWindDir.y, uWindDir.x);
    vec3 p = place.xyz;
    p.xz += uWindDir * (0.4 + 5.0 * away) * air * light * (0.55 + 0.75 * seed.w)
      + across * (seed.z - 0.5) * 1.6 * air
      + vec2(sin(t * 1.7 + seed.x * 40.0), cos(t * 1.3 + seed.y * 40.0)) * 0.22 * sin(3.1416 * air);
    float down = air * air * (1.6 - 0.6 * air);
    p.y += tint.w * (1.0 - down) + 0.12 * sin(t * 2.3 + seed.w * 30.0) * sin(3.1416 * air) + 0.03;
    vFade = go * smoothstep(0.0, 0.05, p01) * (1.0 - smoothstep(0.86, 1.0, p01));
    mv = viewMatrix * vec4(p, 1.0);
    float flying = 1.0 - smoothstep(0.92, 1.0, air);
    float spin = (t * (1.6 + seed.x * 2.2) * flying + seed.y * 6.28);
    mat2 r = mat2(cos(spin), sin(spin), -sin(spin), cos(spin));
    vec2 leaf = vKind > 4.5 ? vec2(0.05, 0.04) : vec2(0.1, 0.055);
    leaf.y *= mix(0.55, 0.45 + 0.55 * abs(sin(spin * 1.3)), flying);
    mv.xy += r * (corner * leaf) * uSize;
  }
  // Nothing falls right in front of the lens: a leaf or a streak a tile or two from it filled the frame.
  vFade *= smoothstep(uNear, uNear * 2.0, -mv.z);
  gl_Position = projectionMatrix * mv;
  if (vFade <= 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uSky;
uniform vec3 uSunColor;
uniform float uNight;
varying vec2 vUv;
varying float vKind;
varying float vFade;
varying float vLife;
varying vec3 vTint;
void main() {
  vec2 c = vUv - 0.5;
  vec3 col;
  float a;
  if (vKind < 0.5) {
    // Rain: a pen stroke, thin at its tail, paler than whatever it falls before; fainter at night.
    col = mix(uSky, vec3(0.92, 0.95, 1.0), 0.6);
    a = (1.0 - smoothstep(0.25, 0.5, abs(c.x))) * smoothstep(-0.5, 0.35, c.y) * (1.0 - smoothstep(0.42, 0.5, c.y)) * mix(0.72, 0.4, uNight);
  } else if (vKind < 1.5) {
    // Snow: a soft round flake.
    col = vec3(0.97, 0.98, 1.0);
    a = (1.0 - smoothstep(0.18, 0.5, length(c))) * 0.95;
  } else if (vKind < 2.5) {
    // A splash: the ring it leaves, seen from the side, and three drops thrown up out of it.
    vec2 q = vec2(c.x * 2.0, vUv.y);
    float ring = abs(length(vec2(q.x, (q.y - 0.12) * 3.4)) - 0.25 - 0.6 * vLife);
    a = (1.0 - smoothstep(0.04, 0.12, ring)) * (1.0 - vLife) * 0.8;
    float up = 4.0 * vLife * (1.0 - vLife);
    for (int i = -1; i <= 1; i++) {
      vec2 o = q - vec2(float(i) * (0.16 + 0.55 * vLife), 0.14 + up * (i == 0 ? 0.74 : 0.5));
      a = max(a, (1.0 - smoothstep(0.05, 0.11, length(o))) * 0.85);
    }
    col = mix(uSky, vec3(1.0), 0.55);
  } else if (vKind < 3.5) {
    col = mix(uSky, vec3(1.0), 0.5);
    a = (1.0 - smoothstep(0.2, 0.5, abs(c.x))) * (1.0 - smoothstep(0.3, 0.5, abs(c.y))) * 0.5;
  } else {
    // A leaf is an almond with a darker vein, a petal a round chip; both take the hour's light.
    float petal = step(4.5, vKind);
    float l = length(c * vec2(1.0, mix(1.6, 1.15, petal)));
    col = vTint * mix(0.82 + 0.3 * smoothstep(0.0, 0.1, abs(c.y)), 1.0, petal);
    col *= mix(vec3(1.0), 0.55 * uSky + 0.62 * uSunColor, 0.75);
    a = 1.0 - smoothstep(0.38, 0.5, l);
  }
  col *= mix(1.0, 0.3, uNight);
  a *= min(vFade, 1.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

/** The seeds, from a fixed little generator: the same pattern on both laptops and every run. */
function seedsFor(n: number): Float32Array {
  let s = 0x9e3779b9;
  const next = (): number => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const seeds = new Float32Array(n * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = next();
  return seeds;
}

export function weatherLayer(): RenderLayer {
  let mesh: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  let env: WorldEnv | undefined;
  let ctx: LayerContext | null = null;
  const focus = new Vector3();
  let shown = false;
  /** What the instances were placed for: where, how many, and which kinds. */
  const placedAt = new Vector3(Number.NaN, 0, 0);
  let placedKey = '';
  let mapRevision = 0;

  function build(n: number): InstancedBufferGeometry {
    const g = new InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new InstancedBufferAttribute(seedsFor(n), 4));
    g.setAttribute('place', new InstancedBufferAttribute(new Float32Array(n * 4), 4));
    g.setAttribute('tint', new InstancedBufferAttribute(new Float32Array(n * 4), 4));
    g.instanceCount = 0;
    placedKey = '';
    return g;
  }

  /** Writes every instance: `box` of them rain or snow, then what has a place near the view. */
  function place(g: InstancedBufferGeometry, box: number, snowShare: number, places: readonly Place[]): void {
    const at = g.getAttribute('place') as InstancedBufferAttribute;
    const tint = g.getAttribute('tint') as InstancedBufferAttribute;
    const n = at.count;
    for (let i = 0; i < box; i++) at.setXYZW(i, 0, 0, 0, i < box * snowShare ? FALLING.snow : FALLING.rain);
    const m = Math.min(places.length, n - box);
    for (let i = 0; i < m; i++) {
      const p = places[i]!;
      at.setXYZW(box + i, p.x, p.y, p.z, p.kind);
      tint.setXYZW(box + i, p.r, p.g, p.b, p.high);
    }
    at.needsUpdate = true;
    tint.needsUpdate = true;
    g.instanceCount = box + m;
  }

  return {
    id: 'weather',
    motion: 'moving',
    init(c: LayerContext) {
      ctx = c;
      env = c.env;
      if (!env) return;
      const material = new ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: {
          uTime: env.time,
          uFocus: { value: focus },
          uSpan: { value: 60 },
          uFalls: { value: 0 },
          uStorm: env.storm,
          ...windUniforms(env),
          uSize: { value: 1 },
          uNear: { value: 3 },
          uPixel: { value: 0.001 },
          uSky: env.sky,
          uSunColor: env.sunColor,
          uNight: env.night,
        },
      });
      mesh = new Mesh(build(WEATHER_PARTICLES[env.critters]), material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      mesh.userData.noCast = true;
      mesh.visible = false;
      c.scene.add(mesh);
    },
    update(change) {
      if (change.full || change.buildings) mapRevision++;
    },
    frame() {
      if (!mesh || !env || !ctx) return false;
      const u = mesh.material.uniforms;
      const rain = env.rainfall.value;
      const snow = env.snowfall.value;
      const falls = Math.max(rain, snow);
      const autumn = env.autumn.value;
      const blossom = env.blossom.value;
      const letting = autumn > 0.2 || blossom > 0.2;
      // An eave drips on for a while after the rain has stopped.
      const drips = rain > 0.05 || (env.wet.value > 0.35 && snow < 0.01);
      const any = env.motion && (falls > 0.01 || letting || drips);
      const n = WEATHER_PARTICLES[env.critters];
      if (mesh.geometry.getAttribute('seed').count !== n) {
        mesh.geometry.dispose();
        mesh.geometry = build(n);
      }
      if (!any) {
        const was = shown;
        shown = mesh.visible = false;
        return was;
      }
      // The box follows the view: wider when the camera is back, with flakes and streaks a little
      // larger so they still read, but never beyond a miniature's.
      const d = env.camera.position.distanceTo(env.focus);
      focus.copy(env.focus);
      const span = Math.min(110, Math.max(26, d * 0.95));
      const box = falls > 0.01 ? Math.floor(n * BOX_SHARE) : 0;
      const snowShare = snow / Math.max(snow + rain, 1e-3);
      const kinds = `${box}|${snowShare > 0.5 ? 1 : 0}|${rain > 0.05 ? 1 : 0}${drips ? 1 : 0}|${letting ? Math.round((env.leaf.value.y + autumn + blossom) * 24) : 0}|${mapRevision}|${Math.round(span / 6)}`;
      if (kinds !== placedKey || !(placedAt.distanceTo(focus) < REPLACE_AT)) {
        placedKey = kinds;
        placedAt.copy(focus);
        const map = ctx.mirror as unknown as PlaceReader;
        const help: PlaceHelp = {
          groundY: (x, z) => groundY(ctx!.mirror, x, z),
          footprint: (b) => {
            const def = drawDef(b.def) as BuildingDef | undefined;
            const [w, h] = def ? footprintSize(def, b.rot as Rot4) : [1, 1];
            return { x: b.x, z: b.z, w, d: h };
          },
        };
        const room = n - box;
        const reach = Math.min(30, span * 0.42);
        const places: Place[] = [];
        // From far off a splash is less than a pixel, and an eave's drops are no more.
        if (drips && d < 44)
          places.push(
            ...eavePlaces(map, help, focus.x, focus.z, Math.min(reach, 16), Math.floor(room * EAVE_SHARE)),
          );
        if (letting) {
          const year = { leafDown: env.leaf.value.y, autumn, blossom };
          places.push(
            ...leafPlaces(
              map,
              help,
              focus.x,
              focus.z,
              reach,
              Math.floor(room * (rain > 0.05 ? 0.3 : 0.9)),
              year,
            ),
          );
        }
        if (rain > 0.05 && d < 60)
          places.push(...splashPlaces(map, help, focus.x, focus.z, reach, room - places.length));
        place(mesh.geometry, box, snowShare, places);
      }
      u.uFalls!.value = falls;
      u.uSpan!.value = span;
      u.uSize!.value = Math.min(2.4, Math.max(1, Math.sqrt(d / 30)));
      u.uNear!.value = Math.max(2, d * 0.4);
      // A pixel's width a tile from the eye.
      const tall = typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 900;
      u.uPixel!.value = (2 * Math.tan((env.camera.fov * Math.PI) / 360)) / tall;
      shown = mesh.visible = mesh.geometry.instanceCount > 0;
      return shown;
    },
    dispose() {
      mesh?.geometry.dispose();
      mesh?.material.dispose();
    },
  };
}
