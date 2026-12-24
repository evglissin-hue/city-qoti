import {
  artKitId,
  kitById,
  moduleAnchors,
  type KitAnchors,
  type KitBuildOptions,
  type KitPart,
} from '@qoti/art';
import { streetShare } from '../../input/camera';
import { drawDef } from '../defs';
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  Quaternion,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { BuildingView } from '@qoti/sim';
import { buildingKey, buildingKitOptions, buildingMatrix, standLevel } from '../kitGeometry';
import { LIGHT_MAP_GLSL, lightMapUniforms } from '../lightMap';
import type { WorldEnv } from '../env';
import {
  PLUME_FRAG,
  PLUME_VERT,
  plumeLean,
  plumePuffs,
  plumesOf,
  plumeTops,
  type PlumeStack,
} from '../plumes';
import type { LayerContext, RenderLayer } from './types';

/** Kit anchors and parts rerun the generator, so cache them per def. */
const anchorCache = new Map<string, KitAnchors>();
const partCache = new Map<string, { geometry: BufferGeometry; part: KitPart }[]>();

function kitOptions(defId: string): { kitId: string; opts: KitBuildOptions } | null {
  const def = drawDef(defId);
  if (!def) return null;
  return {
    kitId: artKitId(def.art),
    opts: {
      size: def.size,
      entrance: def.entrance,
      ...(def.art.params ? { params: def.art.params } : {}),
    },
  };
}

/** Anchors per building variant (chimneys move with the seeded look and customization). */
function anchorsOf(b: BuildingView): KitAnchors {
  if (b.stage !== 'built') return {};
  const key = buildingKey(b);
  let a = anchorCache.get(key);
  if (!a) {
    const def = drawDef(b.def);
    const kit = def ? kitById.get(artKitId(def.art)) : undefined;
    const opts = buildingKitOptions(b);
    a = moduleAnchors(kit?.anchors?.(opts) || {}, opts);
    anchorCache.set(key, a);
  }
  return a;
}

function partsOf(defId: string): { geometry: BufferGeometry; part: KitPart }[] {
  let list = partCache.get(defId);
  if (!list) {
    const k = kitOptions(defId);
    const kit = k ? kitById.get(k.kitId) : undefined;
    const parts = (k && kit?.parts?.(k.opts)) || [];
    // Part geometry is in kit-local coordinates: move it so the pivot sits at the origin.
    list = parts.map((part) => ({
      part,
      geometry: part.geometry.clone().translate(-part.pivot[0], -part.pivot[1], -part.pivot[2]),
    }));
    partCache.set(defId, list);
  }
  return list;
}

/** Ribbons of smoke per chimney (two, crossed a little, so a stack reads as a soft column). */
export const RIBBONS_PER_CHIMNEY = 2;
/** At most this many ribbons in the one draw (the puffs' cap before them was 400 puffs). */
export const MAX_RIBBONS = 400;

/**
 * `?debug&plumes=<n>`: the first n built buildings with a chimney smoke a full day's worth, for
 * pictures and the perf table (looks only; the sim's own `smoke` draws everywhere else).
 */
export const PLUME_PIN: number = ((): number => {
  if (typeof location === 'undefined') return 0;
  const q = new URLSearchParams(location.search);
  const n = Number(q.get('plumes'));
  return q.has('debug') && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
})();
/** Segments along a ribbon: two vertices each, so a ribbon is 2 x SEGMENTS triangles. */
export const RIBBON_SEGMENTS = 12;

/**
 * V2C ribbon smoke. Every ribbon is a strip from its chimney's anchor, placed and animated in the
 * vertex shader from the chimney (an instance attribute), its seed and the clock: it rises about a
 * tile and a half, widens then thins to wisps, leans downwind (more in a storm), wavers in waves that travel up it and
 * fades out at the top. The strip turns about the vertical to face the camera. At night it takes
 * the light map's glow (`qLamp`, scaled by the night) where it passes lamps and lit windows.
 * A chimney has a number of its own (the attribute's whole part, shared by its two ribbons):
 * it smokes only while the hour's share of lit hearths (`uSmokeShare`) is above it, so most do at
 * breakfast and supper and about a third at midday, all of them in winter; and that number gives it
 * its own strength, so no two plumes are alike. A cold chimney's strips fold away before the
 * rasterizer, so fewer plumes cost less.
 * The CPU writes nothing per frame but the clock, so an idle frame costs one small draw.
 */
const SMOKE_VERT = /* glsl */ `
attribute vec4 chimney;
uniform float uTime;
uniform float uCold;
uniform float uStorm;
uniform float uNight;
uniform float uNear;
uniform vec2 uWindDir;
uniform float uWindGust;
uniform float uSmokeShare;
${LIGHT_MAP_GLSL}
varying vec2 vUv;
varying float vFade;
varying float vSeed;
varying float vLit;
varying vec3 vGlow;
#include <fog_pars_vertex>

// Where the ribbon's line passes at t (0 at the chimney, 1 at its top), in world space.
vec3 qSmokeAt(float t, vec3 base, float seed, float climb, float lean, vec2 wind) {
  float rise = t * climb;
  // Waves that travel up the ribbon: the smoke seems to rise while the strip stays put.
  float w1 = sin(t * 7.0 - uTime * 1.6 + seed * 6.28);
  float w2 = sin(t * 13.0 - uTime * 2.3 + seed * 17.0);
  vec2 across = vec2(-wind.y, wind.x);
  vec2 drift = wind * (t * t * 0.7 + t * 0.3) * lean + across * (w1 * 0.13 + w2 * 0.05) * t;
  return base + vec3(drift.x, rise, drift.y);
}

void main() {
  float seed = fract(chimney.w);
  float hearth = floor(chimney.w) / 64.0;
  float lit = clamp((mix(uSmokeShare, 1.0, uCold) - hearth) / 0.08 + 0.5, 0.0, 1.0);
  if (lit <= 0.0) {
    // A cold hearth: the strip folds behind the far plane, so it draws nothing at all.
    vUv = vec2(0.0);
    vFade = 0.0;
    vSeed = 0.0;
    vLit = 0.0;
    vGlow = vec3(0.0);
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  float strength = 0.5 + 0.5 * fract(hearth * 7.31 + 0.37);
  vLit = lit * strength;
  float t = position.y;
  vUv = vec2(position.x + 0.5, t);
  vec3 base = chimney.xyz;
  // Winter: every hearth is lit, so smoke is fuller, slower and climbs less before it spreads.
  // Seen from the street (uNear, the zoom curve's share) a column a tile and a half tall
  // fills the frame and reads as rain: close in it climbs half as high, as wider puffs that lean
  // further down the valley's one wind. From the wide views it is as it was.
  float climb =
    (1.45 - uCold * 0.3) * (0.85 + 0.3 * fract(seed * 7.13)) * (0.7 + 0.4 * strength) * (1.0 - 0.5 * uNear);
  float gust = 0.8 + 0.2 * sin(uTime * 0.27 + seed * 9.0);
  // On a still morning it goes straight up, and higher; a breeze lays it over.
  float still = 1.0 - smoothstep(0.1, 0.32, uWindGust);
  climb *= 1.0 + 0.55 * still;
  float lean = (1.0 + uStorm * 1.6) * gust * (1.0 + 0.6 * uNear) * mix(0.35 + 1.5 * uWindGust, 0.12, still);
  // The valley's one wind at every distance: the ribbons, the works' plumes and the trees agree.
  vec2 wind = normalize(uWindDir + vec2(1e-4, 0.0));
  vec3 c = qSmokeAt(t, base, seed, climb, lean, wind);
  vec3 view = cameraPosition - c;
  // The strip turns about the vertical to face the camera, so it never twists however the
  // column leans (the old turn about its own tangent made bow ties where the lean lined up with the
  // view). Its width is always across the screen; only a camera straight overhead sees it edge on.
  vec3 side = vec3(-view.z, 0.0, view.x) / max(length(view.xz), 1e-4);
  // The column widens through its first two thirds, then thins back out so the top
  // breaks up into wisps instead of ending as a wide flat band.
  float width =
    (0.08 + t * 0.34) * (1.0 - 0.62 * smoothstep(0.62, 1.0, t)) * (1.0 + uCold * 0.45) * (1.0 + 0.9 * uNear);
  vec3 p = c + side * position.x * width;
  // Seen from nearly overhead the strip is edge on and would read as a thin bright line: it
  // fades out as the camera climbs past about 70 degrees.
  float facing = length(view.xz) / max(length(view), 1e-4);
  vFade = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.28, 0.95, t)) * smoothstep(0.1, 0.38, facing);
  vSeed = seed;
  // The shared curve's ceiling (qLamp), not its height fade: smoke over a lamplit street
  // takes the glow from below however high it climbs.
  vGlow = qLamp(c.xz, 0.0) * uNight;
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const SMOKE_FRAG = /* glsl */ `
uniform float uTime;
uniform float uCold;
uniform float uNight;
uniform float uNear;
uniform vec3 uSky;
uniform vec3 uSkyTop;
uniform vec3 uSunColor;
uniform vec3 uSmoke;
varying vec2 vUv;
varying float vFade;
varying float vSeed;
varying float vLit;
varying vec3 vGlow;
#include <fog_pars_fragment>
void main() {
  // Soft across the ribbon with no straight side (the edge eases to zero), and breaking into
  // puffs toward the top: two slow noises travel up it and carve gaps that grow with height.
  float s = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float across = s * s * (3.0 - 2.0 * s);
  float n1 = 0.5 + 0.5 * sin(vUv.y * 10.0 - uTime * 1.3 + vSeed * 6.0 + vUv.x * 2.0);
  float n2 = 0.5 + 0.5 * sin(vUv.y * 17.0 - uTime * 2.1 + vSeed * 11.0 - vUv.x * 3.0);
  float broken = smoothstep(0.2, 0.78, n1 * 0.6 + n2 * 0.5);
  // Close in it breaks into puffs sooner and is a little fainter (softer, not a streak).
  float wisp = mix(0.85, broken, smoothstep(0.1 - 0.1 * uNear, 0.7 - 0.3 * uNear, vUv.y)) * (1.0 - 0.25 * uNear);
  // By day about a fifth opaque at its strongest (a strong hearth), a little fuller in the cold.
  float a = across * wisp * vFade * vLit * (0.22 + uCold * 0.08) * mix(1.0, 1.15, uNight);
  if (a < 0.01) discard;
  // Lit by the sky and the sun by day, a dim blue-gray by night, tinted toward the sky so dusk
  // smoke takes the dusk's color; lamp glow warms it a little but never blows it out.
  // (The sun leaves the chimneys before it leaves the sky: from then on smoke is the shade's own blue, or
  // every roof at the blue hour would trail an orange ribbon.)
  vec3 air = mix(uSky, uSkyTop * 1.5, 0.7 * smoothstep(0.12, 0.55, uNight));
  vec3 light = air * 0.5 + uSunColor * 0.52 * (1.0 - smoothstep(0.05, 0.42, uNight));
  vec3 tint = mix(uSmoke, air * 1.1, 0.3);
  vec3 col = tint * light * mix(1.0, 0.45, uNight) + uSmoke * min(vGlow, vec3(0.3)) * 0.8;
  col = min(col, vec3(0.8));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

/** The strip every ribbon draws: x across (-0.5 to 0.5), y along (0 to 1). */
function ribbonStrip(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const pos: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
    const t = i / RIBBON_SEGMENTS;
    pos.push(-0.5, t, 0, 0.5, t, 0);
    if (i < RIBBON_SEGMENTS) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** The smoke's material, bound to the world env's clock-free look state and the light map. */
function smokeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uTime: { value: 0 },
        uCold: { value: 0 },
        uNear: { value: 0 },
        uSmokeShare: { value: 1 },
        uSmoke: { value: new Vector3(0.86, 0.85, 0.84) },
      },
    ]),
    vertexShader: SMOKE_VERT,
    fragmentShader: SMOKE_FRAG,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
  });
}

/** Binds the env's shared look uniforms (the objects, so the hour reaches the smoke as it changes). */
function bindSmoke(m: ShaderMaterial, env: WorldEnv): void {
  m.uniforms.uNight = env.night;
  m.uniforms.uSky = env.sky;
  m.uniforms.uSkyTop = env.skyTop;
  m.uniforms.uSunColor = env.sunColor;
  m.uniforms.uStorm = env.storm;
  m.uniforms.uWindDir = env.windDir;
  m.uniforms.uWindGust = env.windGust;
  m.uniforms.uSmokeShare = env.smokeShare;
  Object.assign(m.uniforms, lightMapUniforms(env));
}

/** One puff's quad: x and y across the billow (-0.5 to 0.5), turned to the camera in the shader. */
function puffQuad(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** The plumes' material (render/plumes.ts), bound to the env's look and the light map. */
function plumeMaterial(time: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      ...UniformsUtils.merge([
        UniformsLib.fog,
        { uLean: { value: 0.45 }, uCoal: { value: new Vector3(0.3, 0.28, 0.27) } },
      ]),
      uTime: time,
    },
    vertexShader: PLUME_VERT,
    fragmentShader: PLUME_FRAG,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    fog: true,
  });
}

function bindPlume(m: ShaderMaterial, env: WorldEnv): void {
  m.uniforms.uNight = env.night;
  m.uniforms.uSky = env.sky;
  m.uniforms.uSunColor = env.sunColor;
  m.uniforms.uWindDir = env.windDir;
  m.uniforms.uWindGust = env.windGust;
  Object.assign(m.uniforms, lightMapUniforms(env));
}

interface Spinner {
  mesh: Mesh;
  base: Matrix4;
  pivot: Vector3;
  axis: Vector3;
  speed: number;
  phase: number;
  /** How far it has turned (radians): the wind sets the pace, so the angle is kept, not computed. */
  angle: number;
}

/**
 * Effects: windmill sails that turn slowly, soft chimney smoke that rises in ribbons, leans with
 * the wind and fades, and a works' plume, thick with the day's smoke (render/plumes.ts). They come
 * from the optional kit contract (`parts`, `anchors().smoke`, `anchors().stacks`); kits without them
 * add nothing.
 */
export interface EffectsLayer extends RenderLayer {
  /** Smoke (the ribbons and the plumes) is a Medium and High nicety; Low hides it and stops its redraws. */
  setSmoke(on: boolean): void;
  /** The plumes standing now (tests and tools). */
  plumes(): readonly PlumeStack[];
}

export function effectsLayer(): EffectsLayer {
  let ctx: LayerContext | null = null;
  let smokeOn = true;
  let spinners: Spinner[] = [];
  let chimneys: Vector3[] = [];
  let smoke: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  let stacks: PlumeStack[] = [];
  let plume: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  let time = 0;
  const material = smokeMaterial();
  // The plumes share the ribbons' clock (the one uniform object).
  const plumeMat = plumeMaterial(material.uniforms.uTime as { value: number });
  const q = new Quaternion();
  const s = new Vector3();
  function clearSpinners(): void {
    for (const sp of spinners) ctx?.scene.remove(sp.mesh);
    spinners = [];
  }

  function rebuild(): void {
    if (!ctx) return;
    clearSpinners();
    chimneys = [];
    stacks = [];
    let pinned = PLUME_PIN;
    for (const b of ctx.mirror.buildings.values()) {
      const level = standLevel(ctx.mirror, b.def, b.x, b.z, b.rot);
      const place = buildingMatrix(b.def, b.x, b.z, b.rot, level);
      const anchors = anchorsOf(b);
      // A works smoking today: its plume stands in for its chimney's ribbons.
      const pin = pinned > 0 && b.stage === 'built' && !b.smoke && !!anchors.smoke?.length && pinned-- > 0;
      const smoking = pin ? 100 : b.smoke;
      const def = b.stage === 'built' && smoking ? drawDef(b.def) : undefined;
      const plumes = def ? plumesOf(smoking, plumeTops(anchors, def.size), place) : [];
      stacks.push(...plumes);
      for (const [x, y, z] of plumes.length ? [] : (anchors.smoke ?? []))
        chimneys.push(new Vector3(x, y, z).applyMatrix4(place));
      for (const { geometry, part } of b.stage === 'built' ? partsOf(b.def) : []) {
        const mesh = new Mesh(geometry, ctx.material);
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = true;
        const pivot = new Vector3(part.pivot[0], part.pivot[1], part.pivot[2]);
        const axis = new Vector3(...(part.spinAxis ?? [0, 0, 1])).normalize();
        spinners.push({
          mesh,
          base: place.clone(),
          pivot,
          axis,
          speed: part.spinSpeed ?? 0.6,
          phase: b.id * 0.7,
          angle: 0,
        });
        ctx.scene.add(mesh);
      }
    }
    if (smoke) {
      ctx.scene.remove(smoke);
      smoke.geometry.dispose();
      smoke = null;
    }
    const count = Math.min(MAX_RIBBONS, chimneys.length * RIBBONS_PER_CHIMNEY);
    if (count > 0) {
      const g = ribbonStrip();
      const data = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        const c = chimneys[Math.floor(i / RIBBONS_PER_CHIMNEY)]!;
        const k = i % RIBBONS_PER_CHIMNEY;
        // The second ribbon of a stack starts a hair aside and has its own seed, so they cross; the
        // whole part is the chimney's own number (0 to 63), the same for both.
        const hearth = Math.floor((((((c.x * 3.7311 + c.z * 9.1797) * 17.13) % 1) + 1) % 1) * 64);
        data[i * 4] = c.x + k * 0.03;
        data[i * 4 + 1] = c.y + 0.03;
        data[i * 4 + 2] = c.z - k * 0.02;
        data[i * 4 + 3] =
          hearth + Math.min(0.999, (((c.x * 12.9898 + c.z * 78.233 + k * 37.719) % 1) + 1) % 1);
      }
      g.setAttribute('chimney', new InstancedBufferAttribute(data, 4));
      g.instanceCount = count;
      smoke = new Mesh(g, material);
      smoke.frustumCulled = false;
      smoke.renderOrder = 3;
      smoke.visible = smokeOn;
      ctx.scene.add(smoke);
    }
    if (plume) {
      ctx.scene.remove(plume);
      plume.geometry.dispose();
      plume = null;
    }
    const puffs = plumePuffs(stacks);
    if (puffs.count > 0) {
      const g = puffQuad();
      g.setAttribute('stack', new InstancedBufferAttribute(puffs.stack, 4));
      g.setAttribute('puff', new InstancedBufferAttribute(puffs.puff, 2));
      g.instanceCount = puffs.count;
      plume = new Mesh(g, plumeMat);
      plume.name = 'plumes';
      plume.frustumCulled = false;
      // Over the ribbons: a plume is the thicker smoke.
      plume.renderOrder = 4;
      plume.visible = smokeOn;
      ctx.scene.add(plume);
    }
    animate(0);
    ctx.invalidate();
  }

  function animate(dt: number): void {
    time += dt;
    const local = new Matrix4();
    // The sails turn with the wind's strength: slow in a calm, brisk in a gale, never still.
    const pace = 0.4 + 1.7 * (ctx?.env?.windGust.value ?? 0.35);
    for (const sp of spinners) {
      sp.angle += dt * sp.speed * pace;
      q.setFromAxisAngle(sp.axis, sp.angle + sp.phase);
      local.compose(sp.pivot, q, s.set(1, 1, 1));
      sp.mesh.matrix.multiplyMatrices(sp.base, local);
      sp.mesh.matrixWorldNeedsUpdate = true;
    }
    // Smoke moves on the GPU from the clock; C5E part 2: winter smoke is fuller and slower.
    material.uniforms.uTime!.value = time;
    material.uniforms.uCold!.value = Math.min(1, ctx?.env?.snow.value ?? 0);
    // The plumes lean by the strength of the sim's wind, eased so a new day's wind is no jump.
    const lean = plumeLean(ctx?.mirror.weather.value?.wind?.strength);
    const u = plumeMat.uniforms.uLean!;
    u.value += (lean - u.value) * (dt > 0 ? Math.min(1, dt * 0.4) : 1);
  }

  return {
    id: 'effects',
    motion: 'moving',
    init(c) {
      ctx = c;
      if (c.env) {
        bindSmoke(material, c.env);
        bindPlume(plumeMat, c.env);
      }
      rebuild();
    },
    update(change) {
      if (change.full || change.buildings || change.rects.has('height')) rebuild();
    },
    frame(dt) {
      if (spinners.length === 0 && !((smoke || plume) && smokeOn)) return false;
      animate(dt);
      // The street-level shape, from the camera's distance to the focus.
      const env = ctx?.env;
      if (env) material.uniforms.uNear!.value = streetShare(env.camera.position.distanceTo(env.focus));
      return true;
    },
    setSmoke(on) {
      smokeOn = on;
      if (smoke) smoke.visible = on;
      if (plume) plume.visible = on;
      ctx?.invalidate();
    },
    plumes: () => stacks,
    dispose() {
      clearSpinners();
      if (smoke) {
        ctx?.scene.remove(smoke);
        smoke.geometry.dispose();
      }
      if (plume) {
        ctx?.scene.remove(plume);
        plume.geometry.dispose();
      }
      material.dispose();
      plumeMat.dispose();
    },
  };
}
