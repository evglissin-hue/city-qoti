// The light map's interface (docs/spec/17-presentation.md, Night as the signature; the wave's
// handshakes in docs/build/v2-wave-notes.md). One top-down texture of the valley's lamplight, sized
// by preset (2, 4, 6 and 8 texels a tile on Low to Ultra), that every lit lantern, lamp, window's
// spill, oven door, bonfire, festival light and shop front is drawn into as a soft additive disc,
// and that the ground, walls, trees and hedges, folk and carts, smoke and water read.
//
// How it flows:
// - Writers: any layer feeds discs under its own source name (`env.lightWriter.set('lanterns', ...)`).
//   `set` and `clear` return true when the discs changed; a static layer then reports the change as
//   a static-layer event (`ctx.invalidate()`, or `frame()` returning true), so the still-frame cache
//   redraws. A writer that is not a static layer calls `renderer.invalidateStatic()`.
// - The redraw: the renderer calls `drawLightMap` once a frame, after the layers' `frame()`, and it
//   redraws only when a writer changed something (the lamplighter's round, a window's hour step, a
//   festival), bumping `env.lightMapRevision`.
// - Readers bind `lightMapUniforms(env)` and include `LIGHT_MAP_GLSL`, then call `qLightMap(xz)`.
//
// Light goes where a lamp could throw it: each disc is walked over the ground plan (groundPlan.ts), so a pool
// ends at the wall it meets, wraps round a corner, and has the shadow of a trunk, a hedge or a bench in it.
// That is paid on a redraw and never by a frame.
import type { KitLampOptions } from '@qoti/art';
import { MAP_SIZE } from '@qoti/sim';
import {
  AddEquation,
  BufferGeometry,
  Color,
  CustomBlending,
  Float32BufferAttribute,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { PLAN_GLSL, planFor } from './groundPlan';
import type { Quality } from './quality';

/** Texels a tile by preset (`17-presentation.md`, Quality presets: Light map). */
export const LIGHT_MAP_TEXELS: Record<Quality, number> = { low: 2, medium: 4, high: 6, ultra: 8 };

/** The light map's side in texels for a preset: 384 to 1,536 on the 192-tile valley. */
export function lightMapSize(quality: Quality, tiles = MAP_SIZE): number {
  return tiles * LIGHT_MAP_TEXELS[quality];
}

/** One soft additive disc of light on the map. */
export interface LightDisc {
  /** World x and z of its middle (tiles). */
  x: number;
  z: number;
  /** Where it fades to nothing (tiles). */
  radius: number;
  /** How far from its middle its bright heart has fallen to half (tiles; `HEART` of the radius when it does not say). */
  heart?: number;
  /** Its color (sRGB hex). */
  color: number;
  /** Its strength at the middle (1 is a lit lantern's pool). */
  intensity: number;
  /** How high over the ground the light hangs (tiles; a lantern's height when it does not say). */
  high?: number;
  /**
   * For light that falls out of a window or an open door: the way it faces (a unit vector, x and z). It then
   * lies on the ground before it as a patch the window's shape, wider and fainter with every step, and nothing
   * goes back through the wall.
   */
  toward?: readonly [x: number, z: number];
}

/** How high a light hangs that does not say (tiles), and how much of its radius its heart is. */
export const LAMP_HIGH = 0.85;
export const HEART = 0.236;

const sameDiscs = (a: readonly LightDisc[], b: readonly LightDisc[]): boolean =>
  a.length === b.length &&
  a.every((d, i) => {
    const e = b[i]!;
    return (
      d.x === e.x &&
      d.z === e.z &&
      d.radius === e.radius &&
      d.color === e.color &&
      d.intensity === e.intensity &&
      d.heart === e.heart &&
      d.high === e.high &&
      d.toward?.[0] === e.toward?.[0] &&
      d.toward?.[1] === e.toward?.[1]
    );
  });

/** The writers' side: discs by source, and whether the map needs a redraw. */
export class LightMapWriter {
  private readonly sources = new Map<string, readonly LightDisc[]>();
  private changed = false;

  /** Replaces one source's discs. True when anything changed (the caller reports a static change). */
  set(source: string, discs: readonly LightDisc[]): boolean {
    const before = this.sources.get(source);
    if (before ? sameDiscs(before, discs) : discs.length === 0) return false;
    if (discs.length === 0) this.sources.delete(source);
    else this.sources.set(source, [...discs]);
    this.changed = true;
    return true;
  }

  /** Removes one source's discs. True when it had any. */
  clear(source: string): boolean {
    return this.set(source, []);
  }

  /** Every disc of every source (sources in the order they first wrote). */
  *discs(): IterableIterator<LightDisc> {
    for (const list of this.sources.values()) yield* list;
  }

  /** Discs of all sources together. */
  get count(): number {
    let n = 0;
    for (const list of this.sources.values()) n += list.length;
    return n;
  }

  /** A writer changed something since the last redraw. */
  get dirty(): boolean {
    return this.changed;
  }

  /** Asks for a redraw with no disc changed (a resized or lost target). */
  requestRedraw(): void {
    this.changed = true;
  }

  /** Clears the redraw request and says whether there was one (the redraw's own call). */
  takeDirty(): boolean {
    const was = this.changed;
    this.changed = false;
    return was;
  }
}

/** The map's render target for a preset: linear half floats, so pools add up past 1 without banding. */
export function createLightMapTarget(quality: Quality = 'medium'): WebGLRenderTarget {
  const size = lightMapSize(quality);
  const target = new WebGLRenderTarget(size, size, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
  target.texture.name = 'qoti.lightMap';
  return target;
}

/** The fields the light map adds to `WorldEnv` (env.ts). */
export interface LightMapEnv {
  lightMap: WebGLRenderTarget;
  lightMapRevision: number;
  lightWriter: LightMapWriter;
}

/**
 * Sizes the map for a preset (the renderer calls it on a quality change). The texture object stays
 * the same, so uniforms that hold it keep working. True when the size changed (the map then needs a
 * redraw, which this asks for).
 */
export function resizeLightMap(env: LightMapEnv, quality: Quality): boolean {
  const size = lightMapSize(quality);
  if (env.lightMap.width === size) return false;
  env.lightMap.setSize(size, size);
  // A resized target holds nothing: the next drawLightMap redraws it.
  env.lightWriter.requestRedraw();
  return true;
}

/**
 * Redraws the map when a writer changed it; the renderer calls this once a frame after the layers'
 * `frame()`. Returns true when it redrew (and bumps `env.lightMapRevision`).
 *
 * Every disc of every source in one instanced draw of soft additive discs into a scratch
 * target, then one blur pass from it into the map (two draws a redraw, none on a frame with no
 * change; with no disc at all, a clear). The scratch target, the disc buffers and the programs are
 * made on the first redraw.
 */
export function drawLightMap(three: WebGLRenderer | null, env: LightMapEnv): boolean {
  if (!env.lightWriter.takeDirty()) return false;
  env.lightMapRevision++;
  if (!three) return true;
  let painter = painters.get(env);
  if (!painter) {
    painter = new LightMapPainter();
    painters.set(env, painter);
  }
  painter.paint(three, env);
  return true;
}

/** What the last redraw of an env's map did (tests, and the `?debug` log). */
export interface LightMapStats {
  /** Redraws so far. */
  redraws: number;
  /** Discs in the last one. */
  discs: number;
  /** Render calls in the last one: 2 (the discs, the blur), or 0 when it only cleared. */
  draws: number;
  /** CPU time the last one took to submit (ms). */
  ms: number;
}

const painters = new WeakMap<LightMapEnv, LightMapPainter>();

/** The last redraws' numbers for an env (zeros before the first). */
export function lightMapStats(env: LightMapEnv): LightMapStats {
  return painters.get(env)?.stats ?? { redraws: 0, discs: 0, draws: 0, ms: 0 };
}

/**
 * The pool's shape across a disc, t the distance from its middle over its radius: a bright heart under
 * the lamp and a long faint reach, as light has, brought to nothing at the radius ((1 - t^2)^2), so it pools
 * and fades and never ends in a ring. `heart` is where it has fallen to about half, over the radius too. Most
 * of the light is within twice the heart, so neighboring lamps make pools with darker ground between, not
 * one even wash. 1 in the middle, 0 at the edge.
 */
export function discFalloff(t: number, heart = HEART): number {
  const t2 = t * t;
  if (t2 >= 1) return 0;
  const w = (1 - t2) * (1 - t2);
  return w * (0.03 + 0.97 / (1 + t2 / (heart * heart)));
}

/**
 * How long a step is as a pool's light is walked over the ground plan from the lamp to each place it falls on
 * (tiles: under a texel of the plan, so that no fence slips between two of them), and the most it takes.
 */
const WAY_STEP = 0.11;
const WAY_MOST = 44;
/** Half a window's width, how much wider its light is a tile out, and where it is brightest and done (tiles). */
const PANE_LIGHT = { half: 0.13, spread: 0.34, full: 0.42, end: 1.7 } as const;

/** The strength of a window's light `along` tiles out from the wall and `across` off its middle (0 to 1). */
export function paneFalloff(along: number, across: number): number {
  const P = PANE_LIGHT;
  if (along <= 0 || along >= P.end) return 0;
  const step = (a: number, b: number, x: number): number => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const half = P.half + P.spread * along;
  const soft = 0.05 + 0.16 * along;
  return (
    step(0, P.full, along) *
    (1 - step(P.full, P.end, along)) *
    (1 - step(half - soft, half + soft, Math.abs(across)))
  );
}

const DISC_VERTEX = /* glsl */ `
attribute vec4 iDisc;
attribute vec4 iColor;
attribute vec2 iWay;
uniform float uMapSize;
varying vec2 vLocal;
varying vec4 vColor;
varying vec4 vLamp;
varying vec2 vWay;
void main() {
  vLocal = position.xy;
  vColor = iColor;
  vLamp = iDisc;
  vWay = iWay;
  vec2 xz = iDisc.xy + position.xy * iDisc.z;
  gl_Position = vec4(xz / uMapSize * 2.0 - 1.0, 0.0, 1.0);
}
`;

// The twin of discFalloff (and of paneFalloff, for a light with a way it faces), and then the shadows: the light
// is walked from the lamp to the place over the ground plan (groundPlan.ts), and what stands taller than its
// way passes there keeps it off. A lamp on a wall or a post starts inside it, which does not count. The way is
// `high` at the lamp and on the ground at the place, so a bench keeps the light off a hand's breadth behind it
// and a house off the whole back of itself.
const DISC_FRAGMENT = /* glsl */ `
varying vec2 vLocal;
varying vec4 vColor;
varying vec4 vLamp;
varying vec2 vWay;
${PLAN_GLSL}
void main() {
  float t2 = dot(vLocal, vLocal);
  if (t2 >= 1.0) discard;
  vec2 d = vLocal * vLamp.z;
  float w = (1.0 - t2) * (1.0 - t2) * (0.03 + 0.97 / (1.0 + t2 * vColor.a));
  if (dot(vWay, vWay) > 0.5) {
    float along = dot(d, vWay);
    float across = abs(dot(d, vec2(-vWay.y, vWay.x)));
    float wide = ${PANE_LIGHT.half.toFixed(2)} + ${PANE_LIGHT.spread.toFixed(2)} * along;
    float soft = 0.05 + 0.16 * along;
    w = smoothstep(0.0, ${PANE_LIGHT.full.toFixed(2)}, along) * (1.0 - smoothstep(${PANE_LIGHT.full.toFixed(2)}, ${PANE_LIGHT.end.toFixed(2)}, along))
      * (1.0 - smoothstep(wide - soft, wide + soft, across));
  }
  if (w < 0.002) discard;
  float lit = 1.0;
  float out_ = 0.0;
  int steps = int(clamp(ceil(length(d) / ${WAY_STEP.toFixed(2)}), 4.0, ${WAY_MOST}.0));
  for (int i = 0; i < steps; i++) {
    float s = (float(i) + 0.5) / float(steps);
    float top = qPlanTop(vLamp.xy + d * s);
    out_ = max(out_, 1.0 - step(0.01, top));
    lit = min(lit, 1.0 - out_ * step(0.03, top) * smoothstep(-0.05, 0.08, top - vLamp.w * (1.0 - s)));
  }
  gl_FragColor = vec4(vColor.rgb * (w * lit), 1.0);
}
`;

const BLUR_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// One pass: the middle and four bilinear taps 1.2 texels out on the diagonals (each the average of
// four texels), a soft kernel about five texels across that smooths the texel steps of small pools.
const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 o = uTexel * 1.2;
  vec3 c = texture2D(uSrc, vUv).rgb * 0.2;
  c += texture2D(uSrc, vUv + vec2(o.x, o.y)).rgb * 0.2;
  c += texture2D(uSrc, vUv + vec2(-o.x, o.y)).rgb * 0.2;
  c += texture2D(uSrc, vUv + vec2(o.x, -o.y)).rgb * 0.2;
  c += texture2D(uSrc, vUv + vec2(-o.x, -o.y)).rgb * 0.2;
  gl_FragColor = vec4(c, 1.0);
}
`;

const black = new Color(0);
const saved = new Color();
const linear = new Color();
const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');
let loggedAt = -Infinity;

/** With ?debug, logs a redraw's time (at most every 5 s), for the PR's redraw numbers. */
function logRedraw(s: LightMapStats): void {
  if (!DEBUG || (s.redraws > 1 && performance.now() - loggedAt < 5000)) return;
  loggedAt = performance.now();
  console.info(`[qoti] light map: ${s.discs} discs, ${s.draws} draws, ${s.ms.toFixed(2)} ms`);
}

/** Draws one env's map: the disc buffers, the scratch target and the two programs. */
class LightMapPainter {
  readonly stats: LightMapStats = { redraws: 0, discs: 0, draws: 0, ms: 0 };
  private scratch: WebGLRenderTarget | null = null;
  private geometry: InstancedBufferGeometry | null = null;
  private capacity = 0;
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly discMaterial = new ShaderMaterial({
    vertexShader: DISC_VERTEX,
    fragmentShader: DISC_FRAGMENT,
    uniforms: { uMapSize: { value: MAP_SIZE }, uPlan: { value: null } },
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    depthTest: false,
    depthWrite: false,
  });
  private readonly discs = new Mesh(new BufferGeometry(), this.discMaterial);
  private readonly discScene = new Scene().add(this.discs);
  private readonly blurMaterial = new ShaderMaterial({
    vertexShader: BLUR_VERTEX,
    fragmentShader: BLUR_FRAGMENT,
    uniforms: { uSrc: { value: null }, uTexel: { value: new Vector2() } },
    depthTest: false,
    depthWrite: false,
  });
  private readonly blurScene = new Scene().add(new Mesh(new PlaneGeometry(2, 2), this.blurMaterial));

  constructor() {
    this.discs.frustumCulled = false;
    for (const s of [this.discScene, this.blurScene]) s.matrixWorldAutoUpdate = false;
  }

  paint(three: WebGLRenderer, env: LightMapEnv): void {
    const t0 = performance.now();
    const map = env.lightMap;
    const count = env.lightWriter.count;
    const before = three.getRenderTarget();
    const autoClear = three.autoClear;
    three.getClearColor(saved);
    const alpha = three.getClearAlpha();
    three.autoClear = false;
    three.setClearColor(black, 0);
    let draws = 0;
    if (count === 0) {
      three.setRenderTarget(map);
      three.clear(true, false, false);
    } else {
      const scratch = this.target(map.width);
      this.fill(env, count);
      this.discMaterial.uniforms.uPlan!.value = planFor(env).value;
      three.setRenderTarget(scratch);
      three.clear(true, false, false);
      three.render(this.discScene, this.camera);
      this.blurMaterial.uniforms.uSrc!.value = scratch.texture;
      (this.blurMaterial.uniforms.uTexel!.value as Vector2).set(1 / map.width, 1 / map.height);
      three.setRenderTarget(map);
      three.render(this.blurScene, this.camera);
      draws = 2;
    }
    three.setRenderTarget(before);
    three.setClearColor(saved, alpha);
    three.autoClear = autoClear;
    // With ?debug the time includes the GPU's (it waits for the draws to finish), for the log.
    if (DEBUG) three.getContext().finish();
    const s = this.stats;
    s.redraws++;
    s.discs = count;
    s.draws = draws;
    s.ms = performance.now() - t0;
    logRedraw(s);
  }

  /** The scratch target at the map's size (made on the first redraw with a disc). */
  private target(size: number): WebGLRenderTarget {
    if (!this.scratch) {
      this.scratch = new WebGLRenderTarget(size, size, {
        type: HalfFloatType,
        format: RGBAFormat,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      });
      this.scratch.texture.name = 'qoti.lightMapScratch';
    } else if (this.scratch.width !== size) this.scratch.setSize(size, size);
    return this.scratch;
  }

  /** Writes every disc into the instance buffers, growing them to the next power of two. */
  private fill(env: LightMapEnv, count: number): void {
    if (!this.geometry || count > this.capacity) {
      this.geometry?.dispose();
      this.capacity = Math.max(64, 2 ** Math.ceil(Math.log2(count)));
      const g = new InstancedBufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('iDisc', new InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4));
      g.setAttribute('iColor', new InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4));
      g.setAttribute('iWay', new InstancedBufferAttribute(new Float32Array(this.capacity * 2), 2));
      this.geometry = g;
      this.discs.geometry = g;
    }
    const g = this.geometry;
    const disc = g.getAttribute('iDisc') as InstancedBufferAttribute;
    const color = g.getAttribute('iColor') as InstancedBufferAttribute;
    const way = g.getAttribute('iWay') as InstancedBufferAttribute;
    const da = disc.array as Float32Array;
    const ca = color.array as Float32Array;
    const wa = way.array as Float32Array;
    let i = 0;
    for (const d of env.lightWriter.discs()) {
      da[i * 4] = d.x;
      da[i * 4 + 1] = d.z;
      da[i * 4 + 2] = d.radius;
      da[i * 4 + 3] = d.high ?? LAMP_HIGH;
      wa[i * 2] = d.toward?.[0] ?? 0;
      wa[i * 2 + 1] = d.toward?.[1] ?? 0;
      // The map holds linear light: the sRGB hex to linear, times the disc's strength.
      linear.setHex(d.color);
      ca[i * 4] = linear.r * d.intensity;
      ca[i * 4 + 1] = linear.g * d.intensity;
      ca[i * 4 + 2] = linear.b * d.intensity;
      // How fast it falls off: one over the heart's share of the radius, squared.
      ca[i * 4 + 3] = d.heart ? (d.radius / d.heart) ** 2 : 1 / HEART ** 2;
      i++;
    }
    disc.addUpdateRange(0, i * 4);
    color.addUpdateRange(0, i * 4);
    way.addUpdateRange(0, i * 2);
    disc.needsUpdate = true;
    color.needsUpdate = true;
    way.needsUpdate = true;
    g.instanceCount = i;
  }

  dispose(): void {
    this.scratch?.dispose();
    this.geometry?.dispose();
    this.discMaterial.dispose();
    this.blurMaterial.dispose();
  }
}

/** Frees what the map's redraws made for an env (the renderer's dispose). */
export function disposeLightMap(env: LightMapEnv): void {
  painters.get(env)?.dispose();
  painters.delete(env);
  env.lightMap.dispose();
}

/**
 * Debug only: `?debug&lights=loop` keeps the ground's 32-light loop (`MAX_GROUND_LIGHTS`) and
 * reads the map nowhere, the night before V2A, so V2X can measure both on one build
 * (`v2-perf.mjs`) before it retires the loop. Read once a page.
 */
export const LIGHT_LOOP: boolean = ((): boolean => {
  if (typeof location === 'undefined') return false;
  const q = new URLSearchParams(location.search);
  return q.has('debug') && q.get('lights') === 'loop';
})();

/**
 * The light map for a kit or resident material (`patchKitShader`'s and
 * `createResidentMaterial`'s `lamp`), or none with the loop switched on.
 */
export function kitLamp(env: LightMapEnv & { night: { value: number } }): KitLampOptions | undefined {
  if (LIGHT_LOOP) return undefined;
  return { glsl: LIGHT_MAP_GLSL, uniforms: { ...lightMapUniforms(env) }, night: env.night };
}

/**
 * The preset's night switches for readers, one set per env (`QualityPreset.lampWater` and
 * `QualityPreset.rooms`, set by `Renderer.setQuality`): 1 or 0.
 */
export interface LampQualityUniforms {
  /** Lamplight on the river (none on Low). */
  uLampWater: { value: number };
  /** Rooms behind lit windows (none on Low: the flat glow). */
  uRooms: { value: number };
}

const lampQualityByEnv = new WeakMap<LightMapEnv, LampQualityUniforms>();

/** The env's night switches (both on until the renderer applies a preset). */
export function lampQuality(env: LightMapEnv): LampQualityUniforms {
  let u = lampQualityByEnv.get(env);
  if (!u) {
    u = { uLampWater: { value: 1 }, uRooms: { value: 1 } };
    lampQualityByEnv.set(env, u);
  }
  return u;
}

/** What a reader binds: the map's texture and the world-to-map transform (uv = xz * xy + zw). */
export interface LightMapUniforms {
  uLightMap: { value: Texture };
  uLightMapXf: { value: Vector4 };
}

const uniformsByEnv = new WeakMap<LightMapEnv, LightMapUniforms>();

/** The light map's uniforms for an env (one set per env, shared by every reader). */
export function lightMapUniforms(env: LightMapEnv): LightMapUniforms {
  let u = uniformsByEnv.get(env);
  if (!u) {
    u = {
      uLightMap: { value: env.lightMap.texture },
      uLightMapXf: { value: new Vector4(1 / MAP_SIZE, 1 / MAP_SIZE, 0, 0) },
    };
    uniformsByEnv.set(env, u);
  }
  return u;
}

/**
 * `qLampAlbedo(albedo)`, the albedo lamplight lands on: pulled toward a warm grey of the same
 * brightness, so amber light on green grass, leaves and paths reads amber rather than olive or
 * yellow-green. Part of `LIGHT_MAP_GLSL`; on its own for a fragment shader that reads the map in
 * its vertex shader (the meadow carpet).
 */
export const LAMP_ALBEDO_GLSL = /* glsl */ `
vec3 qLampAlbedo(vec3 albedo) {
  float lum = dot(albedo, vec3(0.3, 0.55, 0.15));
  return mix(albedo, lum * vec3(1.15, 0.9, 0.7), 0.8);
}
`;

/**
 * GLSL for readers: the uniforms and `qLightMap(xz)`, the lamplight (linear RGB) at a world point.
 * Readers scale it by the night themselves (the map holds light whether or not it is dark).
 */
export const LIGHT_MAP_GLSL = /* glsl */ `
uniform sampler2D uLightMap;
uniform vec4 uLightMapXf;
vec3 qLightMap(vec2 xz) {
  return texture(uLightMap, xz * uLightMapXf.xy + uLightMapXf.zw).rgb;
}
// The shared strength curve. The lamplight a surface \`up\` tiles above the ground takes at a
// world point, with a smooth ceiling where pools crowd (l / sqrt(1 + 2.5 y^2), y its brightness:
// nearly linear for one lamp's pool, never brighter than about 0.63 however many overlap), so a
// dense street glows rather than floods; fading out between 1.5 and 4 tiles up. Readers still scale
// it by their own night (walls and the ground by night squared, so at dusk the pools are a hint).
vec3 qLamp(vec2 xz, float up) {
  vec3 l = qLightMap(xz);
  float y = dot(l, vec3(0.3, 0.55, 0.15));
  l *= inversesqrt(1.0 + 2.5 * y * y);
  return l * (1.0 - smoothstep(1.5, 4.0, up));
}
${LAMP_ALBEDO_GLSL}`;
