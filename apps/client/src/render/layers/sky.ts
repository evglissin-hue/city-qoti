import { BackSide, Mesh, PerspectiveCamera, ShaderMaterial, SphereGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { createWorldEnv, NOISE_GLSL, type WorldEnv } from '../env';
import {
  AIR,
  AIR_SUN,
  CLOUD,
  FOG_BANK_TOP,
  HAZE_LIFT,
  HAZE_SPAN,
  hazeTermsAt,
  MOON,
  moonTermsAt,
  SKY_BAND,
  SKY_SHOWER,
} from '../lighting';
import { SKY_MOON, SKY_MOON_LOOK } from '../moon';
import type { LayerContext, RenderLayer } from './types';

/**
 * Sky: a dome around the camera with the hour's gradient, banks of painted cumulus standing on the
 * horizon (flat feet, heaped tops, sunlit shoulders and violet undersides, which is what a street sees
 * over the hills), thinner puffs overhead, and faint stars at night. Below the horizon it is the fog's
 * color, so the last ridge pales into it.
 */

/**
 * The lights of the night sky. `qMoonAt` is the moon for a view
 * direction: a disc with its phase (the lit limb toward where the sun went down, or will come up),
 * soft seas, a little earthshine on the dark side and a halo; pale by day, amber when it is the
 * harvest moon or just over the hills. `qStarsAt` is the stars: small round points, a few of them
 * large, twinkling, over a dust of faint ones that thickens into one pale road across the sky; more on a
 * clear and on a moonless night, none under a lid. Needs NOISE_GLSL and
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
  // A ball and not a coin: it falls away toward its limb, and the light it stands in is two rings of haze.
  float ball = 0.7 + 0.3 * sqrt(max(1.0 - mr * mr, 0.0));
  float halo = (pow(moonAmt, 420.0) * 0.2 + pow(moonAmt, 60.0) * 0.1 + pow(moonAmt, 8.0) * 0.035) * glow;
  float k = mix(0.3, 1.0, nightK) * uMoonLook.z * smoothstep(-0.004, 0.02, up);
  return moonCol * (disc * (lit * 1.05 * seas * ball + 0.05 * nightK) + halo * nightK) * k;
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
  // Behind them the small ones, thick along one great road over the valley and scarce away from it, with
  // the road's own pale breath. A full moon puts most of them out.
  float road = exp(-pow(dot(d, vec3(0.62, 0.26, 0.74)) * 3.4 + 0.5 * (qNoise(d.xz * 4.0) - 0.5), 2.0));
  vec2 fg = sg * 2.7 + 9.0;
  vec2 fc = floor(fg);
  vec2 fo = (vec2(qHash(fc + 31.0), qHash(fc + 43.0)) - 0.5) * 0.7;
  float faint = step(0.985 - 0.09 * road, qHash(fc + 17.0)) * smoothstep(0.17, 0.05, length(fract(fg) - 0.5 - fo));
  star += (faint * (0.2 + 0.25 * qHash(fc + 2.0)) + road * (0.02 + 0.035 * qNoise(d.xz * 9.0 + 3.0))) * (1.0 - 0.75 * glow);
  return starCol * star * smoothstep(0.62, 0.95, uNight) * smoothstep(0.015, 0.1, up) * (1.0 - cover) * (1.25 - 0.45 * glow);
}
`;

const SKY_GLSL = /* glsl */ `
uniform vec3 uSky;
uniform vec3 uSkyTop;
uniform vec3 uBand;
uniform vec4 uAirSun;
uniform vec4 uShower;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uNight;
uniform vec4 uAir;
uniform vec4 uCloud;
varying vec3 vDir;
${NOISE_GLSL}
${SKY_LIGHTS_GLSL}
// A bank of cumulus along the horizon: rgb its paint, a how much of the sky it covers. az and el are
// the view's bearing and height (radians), foot where the bank stands, tall how high it heaps.
vec4 qHeap(float az, float el, float foot, float tall, float scale, float seed, float open, vec3 lit, vec3 shade, float sunSide) {
  float x = az * scale + seed;
  float mass = smoothstep(open, open + 0.3, qNoise(vec2(x * 0.5, seed)));
  if (mass <= 0.0 || el > foot + tall * 1.3 || el < foot - 0.02) return vec4(0.0);
  float lump = 1.0 - abs(2.0 * qNoise(vec2(x * 1.9, seed + 4.0)) - 1.0);
  float small = qNoise(vec2(x * 5.3, el * scale * 5.3 + seed)) * 0.6 + qNoise(vec2(x * 11.0, el * scale * 11.0)) * 0.4;
  float top = foot + tall * mass * (0.5 + 0.5 * lump) * (0.8 + 0.42 * small);
  float soft = 0.06 * tall;
  float body = (1.0 - smoothstep(top - soft, top, el)) * smoothstep(foot - 0.006, foot + 0.01, el);
  float h = clamp((el - foot) / max(top - foot, 0.004), 0.0, 1.0);
  float light = smoothstep(0.2, 0.78, h * 0.8 + (small - 0.5) * 0.75 + sunSide * 0.3);
  return vec4(mix(shade, lit, light), body * smoothstep(0.0, 0.25, mass));
}
void main() {
  vec3 d = normalize(vDir);
  float up = d.y;
  vec3 sd = normalize(uSunDir);
  float sunSide = clamp(dot(normalize(d.xz + vec2(1e-4)), normalize(sd.xz + vec2(1e-4))), -1.0, 1.0);
  // 1 when the sun lies along the hills, 0 once it is well up (and at night, when uSunDir is the moon's).
  float low = (1.0 - smoothstep(0.1, 0.42, sd.y)) * (1.0 - smoothstep(0.8, 1.0, uNight));
  // The gradient in three paints: the horizon, a band a hand above it, the top. With a low sun the
  // horizon burns on its side and the other side goes to the band's color, over the earth's own shadow.
  vec3 foot = mix(uSky, uBand, (0.5 - 0.5 * sunSide) * 0.75 * low);
  vec3 col = mix(foot, uBand, smoothstep(0.015, 0.15, up));
  col = mix(col, uSkyTop, smoothstep(0.09, 0.46, up));
  // The sun: a flat disc in two rings of its own light, going down behind the hills (uAirSun.w is how
  // high it stands, a little lower than its light, which has to reach into a street).
  if (low > 0.0) {
    vec3 disc = normalize(vec3(sd.xz / max(length(sd.xz), 1e-3) * sqrt(max(1.0 - uAirSun.w * uAirSun.w, 0.0)), uAirSun.w).xzy);
    float away = acos(clamp(dot(d, disc), -1.0, 1.0));
    float open = low * (1.0 - 0.85 * uAir.w);
    vec3 gold = mix(uSun, vec3(1.0, 0.93, 0.74), 0.45);
    col += uSun * exp(-away * 5.5) * 0.55 * open;
    col = mix(col, mix(col, gold, 0.55), (1.0 - smoothstep(0.075, 0.085, away)) * 0.35 * open);
    col = mix(col, mix(col, gold, 0.75), (1.0 - smoothstep(0.045, 0.052, away)) * 0.45 * open);
    col = mix(col, gold * 1.25, (1.0 - smoothstep(0.026, 0.0285, away)) * open);
  } else {
    float sunAmt = max(dot(d, sd), 0.0);
    col += uSun * pow(sunAmt, 12.0) * 0.25 * (1.0 - uNight);
  }
  // The weather's cover (uAir.w: a few fair-weather puffs on a clear day, a gray lid under rain),
  // drifting downwind with the cloud shadows (uCloud.xy), the moon, stars on a clear night, the
  // golden hour's shafts and the rainbow.
  float cover = uAir.w;
  // The moon on its own path (render/moon.ts): uMoon is its direction and phase, uMoonLook its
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
    vec3 cloud = mix(uSky * 1.06 + vec3(0.05), vec3(1.0, 0.98, 0.95), (0.55 - 0.35 * cover) * (1.0 - 0.7 * low)) * (1.0 - uNight * 0.75);
    // A low sun lights them from under: rose and gold toward it, the band's color away from it.
    cloud = mix(cloud, mix(uBand * 0.95, mix(uSky, uSun, 0.45) * 1.05, 0.5 + 0.5 * sunSide), low * (1.0 - 0.6 * cover) * 0.8);
    // By night they are only a paler dark, blue as everything the moon lights.
    cloud = mix(cloud, mix(uSkyTop, uSky, 0.7) * 1.5 + vec3(0.012, 0.018, 0.035), smoothstep(0.55, 1.0, uNight));
    cloud *= 1.0 - 0.22 * cover * smoothstep(0.5, 0.9, c);
    cloud += uSun * rim * 0.15 * (1.0 - uNight) * (1.0 - cover);
    // The moon silvers the clouds' edges at night.
    cloud += vec3(0.55, 0.62, 0.75) * rim * nightK * pow(moonAmt, 6.0) * 0.25 * moonGlow;
    col = mix(col, cloud, puff * 0.85);
    // The banks on the horizon, the far one low and pale, the near one tall.
    float az = atan(d.x, d.z);
    float el = asin(clamp(up, 0.0, 1.0));
    vec3 white = mix(vec3(1.0, 0.985, 0.95), uSun, 0.34) * mix(1.0, 0.34, uNight) * (1.0 - 0.3 * cover);
    vec3 under = mix(mix(uSky, uSkyTop, 0.42), white, 0.28) * vec3(0.97, 0.95, 1.03) * (1.0 - 0.18 * cover);
    white = mix(white, uSky * 1.45, nightK);
    under = mix(under, uSky * 0.85, nightK);
    float drift = uCloud.x * 0.8;
    vec4 far = qHeap(az, el, 0.008, 0.062, 5.1, 3.7 + drift, 0.42 - 0.3 * cover, mix(white, uSky, 0.4), mix(under, uSky, 0.5), sunSide);
    vec4 near = qHeap(az, el, 0.03, 0.15, 2.6, 11.3 + drift * 1.7, 0.47 - 0.32 * cover, white, under, sunSide);
    float heaped = far.a;
    col = mix(col, far.rgb, far.a * 0.8);
    col = mix(col, near.rgb, near.a * 0.92);
    heaped = max(heaped, near.a);
    // The moon and the stars (SKY_LIGHTS_GLSL), behind the clouds.
    col += qMoonAt(d, up, nightK) * (1.0 - max(puff, heaped) * 0.9);
    col += qStarsAt(d, up, cover) * (1.0 - max(puff, heaped));
  }
  // A shower. Its shelf comes over the hills the wind blows from: a slate lid with a scalloped lip, pale
  // where the light still gets under it. When it has passed it stands over the far hills, trailing
  // its rain, and that is what a rainbow is seen against.
  if (uShower.x + uShower.y > 0.0) {
    float bearing = atan(d.x, d.z);
    float el = asin(clamp(up, 0.0, 1.0));
    float with = dot(normalize(d.xz + vec2(1e-4)), uShower.zw);
    float lightL = dot(uSky, vec3(0.2126, 0.7152, 0.0722));
    vec3 slate = mix(vec3(0.46, 0.56, 0.78) * lightL, uSkyTop, 0.3) * 0.62;
    if (uShower.x > 0.0) {
      float lumps = 1.0 - abs(2.0 * qNoise(vec2(bearing * 3.1 + 1.7, 0.4)) - 1.0);
      float reach = uShower.x * uShower.x * (1.7 - 0.95 * (0.5 + 0.5 * with)) * (0.86 + 0.2 * lumps) - 0.01;
      float folds = qNoise(vec2(bearing * 2.4, (el - reach) * 17.0)) * 0.6 + qNoise(vec2(bearing * 7.0, (el - reach) * 40.0)) * 0.4;
      float lid = 1.0 - smoothstep(reach - 0.012, reach + 0.004, el);
      vec3 body = slate * mix(1.12, 0.78, smoothstep(0.3, 0.7, folds));
      float lip = smoothstep(reach - 0.035, reach - 0.01, el);
      col = mix(col, mix(body, mix(uSky, vec3(1.0), 0.3) * 0.92, lip * 0.55), lid * 0.94);
    }
    if (uShower.y > 0.0) {
      float over = smoothstep(0.05, 0.6, with + 0.14 * (qNoise(vec2(bearing * 2.0, 3.0)) - 0.5));
      float top = 0.42 + 0.16 * qNoise(vec2(bearing * 3.0, 9.0));
      float foot = 0.15 + 0.03 * qNoise(vec2(bearing * 6.0, 2.0));
      float bank = smoothstep(foot - 0.012, foot + 0.02, el) * (1.0 - smoothstep(top - 0.12, top, el));
      // The rain under it: long strokes that lean with the wind, thin at the ends.
      float slant = bearing * 26.0 + el * 9.0 * sign(uShower.z + 1e-3);
      float strokes = smoothstep(0.35, 0.8, qNoise(vec2(slant, el * 5.0 + 4.0)) * 0.7 + qNoise(vec2(slant * 2.7, el * 9.0)) * 0.3);
      float falls = (1.0 - smoothstep(foot - 0.01, foot + 0.02, el)) * (0.42 + 0.4 * strokes);
      vec3 heavy = mix(slate, mix(uSky, uSun, 0.35), 0.25 * smoothstep(0.55, 0.8, qNoise(vec2(bearing * 5.0, el * 14.0))));
      col = mix(col, heavy, max(bank * 0.9, falls * 0.8) * over * uShower.y);
    }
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
    col += (spec * band * 0.2 + vec3(inside)) * uAir.z * uSky * 1.6 * smoothstep(-0.02, 0.06, up);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** The hearths (households with a home) and where they gather, for the chimneys' winter haze. */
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
          uBand: SKY_BAND,
          uAirSun: AIR_SUN,
          uShower: SKY_SHOWER,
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
      // The haze's terms are set as the dome draws (it is drawn first and every frame the scene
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
        env.haze.terms.value.set(HAZE_LIFT, 0, HAZE_SPAN, env.fog.value);
        // The river's dawn mist is the air's low mist now (lighting.ts AIR_FOG), at every zoom.
        env.haze.adds.value.set(0, t.chimney, FOG_BANK_TOP, 0);
        env.haze.town.value.set(hearths.x, hearths.z, hearths.radius, 0);
        // The moon's muting follows the light step's night (lighting.ts, MOON).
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
