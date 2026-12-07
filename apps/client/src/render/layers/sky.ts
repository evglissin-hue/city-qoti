import { BackSide, Mesh, PerspectiveCamera, ShaderMaterial, SphereGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { createWorldEnv, NOISE_GLSL, type WorldEnv } from '../env';
import { AIR, CLOUD, HAZE_LIFT, HAZE_SPAN, hazeTermsAt, MOON, moonTermsAt } from '../lighting';
import { SKY_MOON, SKY_MOON_LOOK } from '../moon';
import type { LayerContext, RenderLayer } from './types';

/**
 * C3D-1 sky: a dome around the camera with the hour's gradient, a few soft painterly clouds that
 * drift and catch the sun on their edges, and faint stars at night. Below the horizon it fades into
 * the fog color, so the valley's rim melts into haze.
 */

/**
 * P7E: the lights of the night sky, shared by the dome and the horizon's haze curtain (which stands
 * in for the low sky from the street: `layers/horizon.ts`). `qMoonAt` is the moon for a view
 * direction: a disc with its phase (the lit limb toward where the sun went down, or will come up),
 * soft seas, a little earthshine on the dark side and a halo; pale by day, amber when it is the
 * harvest moon or just over the hills. `qStarsAt` is the stars: small round points, a few of them
 * large, twinkling; more on a clear and on a moonless night, none under a lid. Needs NOISE_GLSL and
 * the uniforms uTime and uNight; uMoon is the moon's direction and phase, uMoonLook its size, amber,
 * how far it has risen and its lit share (render/moon.ts).
 */
export const SKY_LIGHTS_GLSL = /* glsl */ `
uniform vec4 uMoon;
uniform vec4 uMoonLook;
vec3 qMoonAt(vec3 d, float up, float nightK) {
  vec3 moonDir = normalize(uMoon.xyz);
  float moonAmt = max(dot(d, moonDir), 0.0);
  float glow = uMoonLook.z * uMoonLook.w;
  vec3 mu = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
  vec3 mv = cross(moonDir, mu);
  vec2 mp = vec2(dot(d, mu), dot(d, mv)) / (0.019 * uMoonLook.x);
  float mr = length(mp);
  float disc = (1.0 - smoothstep(0.9, 1.0, mr)) * step(0.0, dot(d, moonDir));
  float waxing = step(uMoon.w, 0.5);
  vec2 toSun = normalize(vec2(mix(1.0, -1.0, waxing) * 0.86, -0.5));
  float mx = dot(mp, toSun);
  float my = dot(mp, vec2(-toSun.y, toSun.x));
  float limb = sqrt(max(1.0 - my * my, 0.0));
  float lit = smoothstep(-0.07, 0.07, mx - cos(uMoon.w * 6.28318) * limb);
  float seas = 1.0 - 0.2 * smoothstep(0.42, 0.7, qNoise(mp * 1.9 + 4.7)) * (1.0 - 0.5 * mr);
  vec3 moonCol = mix(vec3(0.86, 0.9, 1.0), vec3(1.0, 0.7, 0.36), uMoonLook.y);
  float halo = (pow(moonAmt, 60.0) * 0.12 + pow(moonAmt, 8.0) * 0.04) * glow;
  float k = mix(0.3, 1.0, nightK) * uMoonLook.z * smoothstep(-0.004, 0.02, up);
  return moonCol * (disc * (lit * 0.85 * seas + 0.045 * nightK) + halo * nightK) * k;
}
vec3 qStarsAt(vec3 d, float up, float cover) {
  float glow = uMoonLook.z * uMoonLook.w;
  vec2 sg = vec2(atan(d.x, d.z), asin(clamp(up, 0.0, 1.0))) * 70.0;
  vec2 sc = floor(sg);
  vec2 so = (vec2(qHash(sc + 11.0), qHash(sc + 23.0)) - 0.5) * 0.7;
  float big = qHash(sc + 7.0);
  float sr = mix(0.05, 0.13, big * big * big);
  float rare = mix(0.94, 0.985, cover) + 0.02 * glow;
  float star = step(rare, qHash(sc)) * smoothstep(sr, sr * 0.35, length(fract(sg) - 0.5 - so));
  star *= 0.62 + 0.38 * sin(uTime * 2.0 + qHash(sc + 3.0) * 6.28);
  star *= 0.5 + 0.5 * big;
  vec3 starCol = mix(vec3(0.82, 0.88, 1.0), vec3(1.0, 0.93, 0.8), qHash(sc + 5.0));
  return starCol * star * uNight * smoothstep(0.015, 0.1, up) * (1.0 - cover) * (1.25 - 0.45 * glow);
}
`;

const SKY_GLSL = /* glsl */ `
uniform vec3 uSky;
uniform vec3 uSkyTop;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uNight;
uniform vec4 uAir;
uniform vec4 uCloud;
varying vec3 vDir;
${NOISE_GLSL}
${SKY_LIGHTS_GLSL}
void main() {
  vec3 d = normalize(vDir);
  float up = d.y;
  vec3 col = mix(uSky, uSkyTop, smoothstep(0.0, 0.55, up));
  // A warm glow around the sun near the horizon.
  float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSun * pow(sunAmt, 12.0) * 0.25 * (1.0 - uNight);
  // P5D: the weather's cover (uAir.w: a few fair-weather puffs on a clear day, a gray lid under rain),
  // drifting downwind with the cloud shadows (uCloud.xy), the moon, stars on a clear night, the
  // golden hour's shafts and the rainbow.
  float cover = uAir.w;
  // P7E: the moon on its own path (render/moon.ts): uMoon is its direction and phase, uMoonLook its
  // size, amber, how far it has risen and its lit share.
  vec3 moonDir = normalize(uMoon.xyz);
  float moonAmt = max(dot(d, moonDir), 0.0);
  float moonGlow = uMoonLook.z * uMoonLook.w;
  float nightK = smoothstep(0.6, 0.95, uNight);
  if (up > 0.0) {
    // Clouds painted on a plane high above: soft-edged puffs, lit from the sun's side.
    vec2 p = d.xz / (up + 0.18) * 1.6 + vec2(uTime * 0.004, uTime * 0.002) + uCloud.xy * 9.0;
    float c = qFbm(p * 1.3);
    float lo = mix(0.6, 0.22, cover);
    float puff = smoothstep(lo, lo + 0.2 + 0.15 * cover, c) * smoothstep(0.0, 0.25, up);
    float rim = smoothstep(lo, lo + 0.1, c) - smoothstep(lo + 0.1, lo + 0.25, c);
    vec3 cloud = mix(uSky * 1.06 + vec3(0.05), vec3(1.0, 0.98, 0.95), 0.55 - 0.35 * cover) * (1.0 - uNight * 0.75);
    cloud *= 1.0 - 0.22 * cover * smoothstep(0.5, 0.9, c);
    cloud += uSun * rim * 0.15 * (1.0 - uNight) * (1.0 - cover);
    // The moon silvers the clouds' edges at night.
    cloud += vec3(0.55, 0.62, 0.75) * rim * nightK * pow(moonAmt, 6.0) * 0.25 * moonGlow;
    col = mix(col, cloud, puff * 0.85);
    // P7E: the moon and the stars (SKY_LIGHTS_GLSL), behind the clouds.
    col += qMoonAt(d, up, nightK) * (1.0 - puff * 0.9);
    col += qStarsAt(d, up, cover) * (1.0 - puff);
  }
  // Shafts: soft streaks fanning from the sun through the low sky.
  if (uAir.y > 0.0) {
    vec3 s = normalize(uSunDir);
    vec3 u = normalize(cross(s, vec3(0.0, 1.0, 0.0)) + vec3(0.0, 0.0, 1e-4));
    vec3 v = cross(u, s);
    float ang = atan(dot(d, v), dot(d, u));
    float rays = smoothstep(0.45, 0.72, qNoise(vec2(ang * 9.0, 0.5)) * 0.7 + qNoise(vec2(ang * 23.0, 3.1)) * 0.3);
    float toward = pow(max(dot(d, s) * 0.5 + 0.5, 0.0), 4.0);
    col += uSky * vec3(1.0, 0.86, 0.62) * rays * toward * (1.0 - smoothstep(0.0, 0.5, up)) * uAir.y * 0.2;
  }
  // The rainbow: 42 degrees round the point opposite the sun, violet inside to red outside.
  if (uAir.z > 0.0) {
    float deg = degrees(acos(clamp(dot(d, -normalize(uSunDir)), -1.0, 1.0)));
    float x = (deg - 40.4) / 2.2;
    float band = smoothstep(-0.15, 0.3, x) * smoothstep(1.15, 0.7, x);
    vec3 spec = clamp(abs(fract((1.0 - x) * 0.75 + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    float inside = (1.0 - smoothstep(32.0, 40.5, deg)) * 0.05;
    col += (spec * band * 0.1 + vec3(inside)) * uAir.z * uSky * 1.6 * smoothstep(-0.02, 0.06, up);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** V3C: the hearths (households with a home) and where they gather, for the chimneys' winter haze. */
export function hearthsOf(mirror: Mirror): { count: number; x: number; z: number; radius: number } {
  let count = 0;
  let sx = 0;
  let sz = 0;
  const homes: [number, number][] = [];
  for (const h of mirror.households.values()) {
    const b = mirror.buildings.get(h.homeId);
    if (!b) continue;
    count++;
    sx += b.x;
    sz += b.z;
    homes.push([b.x, b.z]);
  }
  if (count === 0) return { count: 0, x: 0, z: 0, radius: 1 };
  const x = sx / count;
  const z = sz / count;
  let r2 = 0;
  for (const [hx, hz] of homes) r2 += (hx - x) ** 2 + (hz - z) ** 2;
  // Most homes fall inside 1.6 times the spread; the haze reaches a little past them.
  return { count, x, z, radius: Math.sqrt(r2 / count) * 1.6 + 8 };
}

export function skyLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let dome: Mesh | null = null;
  const geometry = new SphereGeometry(1200, 32, 16);
  let material: ShaderMaterial | null = null;
  let hearths = { count: 0, x: 0, z: 0, radius: 1 };
  let hearthsRevision = -1;
  let mirrorRevision = 0;

  return {
    id: 'sky',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = new ShaderMaterial({
        uniforms: {
          uSky: env.sky,
          uSkyTop: env.skyTop,
          uSun: env.sunColor,
          uSunDir: env.sunDir,
          uTime: env.staticTime,
          uNight: env.night,
          uAir: AIR,
          uCloud: CLOUD,
          uMoon: SKY_MOON,
          uMoonLook: SKY_MOON_LOOK,
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: SKY_GLSL,
        side: BackSide,
        depthWrite: false,
        fog: false,
      });
      dome = new Mesh(geometry, material);
      dome.frustumCulled = false;
      dome.renderOrder = -1000;
      dome.userData.qotiShadows = false;
      dome.matrixAutoUpdate = true;
      // V3C: the haze's terms are set as the dome draws (it is drawn first and every frame the scene
      // is), from the light step the renderer has just applied, so every material that fogs reads
      // the same terms on that frame and a still frame keeps them.
      dome.onBeforeRender = () => {
        if (!env) return;
        if (hearthsRevision !== mirrorRevision && ctx) {
          hearths = hearthsOf(ctx.mirror);
          hearthsRevision = mirrorRevision;
        }
        const winter = env.shown.season === 3 ? 1 : 0;
        const t = hazeTermsAt(env.shown.hour, winter, hearths.count);
        env.haze.terms.value.set(HAZE_LIFT, 0, HAZE_SPAN, 0);
        // P5D: the river's dawn mist is the air's low mist now (lighting.ts AIR_FOG), at every zoom.
        env.haze.adds.value.set(0, t.chimney, 0, 0);
        env.haze.town.value.set(hearths.x, hearths.z, hearths.radius, 0);
        // P3C: the moon's muting follows the light step's night (lighting.ts, MOON).
        const moon = moonTermsAt(env.night.value);
        MOON.value.set(moon.mute, moon.knee, moon.hold, 0);
      };
      ctx.scene.add(dome);
    },
    update(change) {
      if (change.full || change.households || change.buildings) mirrorRevision++;
    },
    frame() {
      if (dome && env) dome.position.copy(env.camera.position);
      return false;
    },
    dispose() {
      if (dome) ctx?.scene.remove(dome);
      geometry.dispose();
      material?.dispose();
    },
  };
}
