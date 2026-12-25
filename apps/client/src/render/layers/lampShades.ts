// The shadows folk throw by lamplight. Whoever walks down a street at night has a long soft shadow that swings
// round them as they pass each lamp, away from it and longer the farther off it is: two of them between two lamps.
// Nothing that moves is in the light map (it is redrawn only when a lamp is lit), so each is a soft wedge laid on
// the ground from their feet, dark by as much of the light there as that lamp gives. All of them are one draw,
// a few dozen quads, and only by night.
//
// Whoever draws a figure posts it here as it is drawn (`lampShades(mirror).push`, the blobs' channels do it
// for theirs): this layer runs after them and lays the lot.
import { MAP_SIZE } from '@qoti/sim';
import {
  BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
} from 'three';
import type { WorldEnv } from '../env';
import { groundPlan, PLAN_TOP, STANDS, type GroundPlan } from '../groundPlan';
import { discFalloff, HEART, LAMP_HIGH, type LightDisc } from '../lightMap';
import { groundY } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/** Figures, and shadows, a frame can have. */
const MOST = 256;
/** The lamps a figure has a shadow from, the strongest first. */
const EACH = 2;
/** The longest a shadow is (tiles), and the least light that throws one. */
const LONGEST = 1.7;
const FAINTEST = 0.05;
/** How dark a shadow is where all the light there is one lamp's. */
const DARK = 0.62;
/** A lamp is looked up by the square of ground it is in, this many tiles a side. */
const CELL = 4;
const CELLS = Math.ceil(MAP_SIZE / CELL);
/** Floats a figure takes (x, y, z, height, half width) and a shadow (foot x y z, end x y z, half width, dark). */
const FIGURE = 5;
const SHADE = 8;

/** The figures drawn this frame. */
export class LampShades {
  readonly figures = new Float32Array(MOST * FIGURE);
  count = 0;

  /** Somebody (or some beast) stands at a ground point, `high` tall and `half` a width to each side (tiles). */
  push(x: number, y: number, z: number, high: number, half: number): void {
    if (this.count >= MOST) return;
    this.figures.set([x, y, z, high, half], this.count++ * FIGURE);
  }
}

const boards = new WeakMap<object, LampShades>();

/** Where a valley's figures are posted (keyed by its Mirror). */
export function lampShades(valley: object): LampShades {
  let s = boards.get(valley);
  if (!s) boards.set(valley, (s = new LampShades()));
  return s;
}

/** Round lights by the square of ground they reach into. (A window's light is a patch, and throws no shadow.) */
export function lampsByCell(discs: Iterable<LightDisc>): Map<number, LightDisc[]> {
  const out = new Map<number, LightDisc[]>();
  for (const d of discs) {
    if (d.toward || d.radius < 1.5) continue;
    const [x0, z0] = [Math.floor((d.x - d.radius) / CELL), Math.floor((d.z - d.radius) / CELL)];
    const [x1, z1] = [Math.floor((d.x + d.radius) / CELL), Math.floor((d.z + d.radius) / CELL)];
    for (let z = Math.max(0, z0); z <= Math.min(CELLS - 1, z1); z++)
      for (let x = Math.max(0, x0); x <= Math.min(CELLS - 1, x1); x++) {
        const i = z * CELLS + x;
        const list = out.get(i);
        if (list) list.push(d);
        else out.set(i, [d]);
      }
  }
  return out;
}

/** Whether nothing stands between a lamp and a place (what is over the light's way there, groundPlan.ts). */
export function litBy(plan: Pick<GroundPlan, 'at'>, d: LightDisc, x: number, z: number): boolean {
  const [dx, dz] = [x - d.x, z - d.z];
  const steps = Math.ceil(Math.hypot(dx, dz) / 0.1);
  const high = d.high ?? LAMP_HIGH;
  let out = false;
  for (let i = 1; i < steps; i++) {
    const s = i / steps;
    const v = plan.at(d.x + dx * s, d.z + dz * s);
    if (v < STANDS) out = true;
    else if (out && ((v - STANDS) / (255 - STANDS)) * PLAN_TOP > high * (1 - s)) return false;
  }
  return true;
}

/** Every shadow of the figures, into `out`; returns how many. `ground` gives the height of the ground. */
export function castShades(
  figures: Float32Array,
  count: number,
  lamps: ReadonlyMap<number, readonly LightDisc[]>,
  plan: Pick<GroundPlan, 'at'>,
  ground: (x: number, z: number) => number,
  out: Float32Array,
): number {
  let n = 0;
  const best: { d: LightDisc; light: number; away: number }[] = [];
  for (let i = 0; i < count && n < out.length / SHADE; i++) {
    const o = i * FIGURE;
    const [x, y, z, high, half] = [
      figures[o]!,
      figures[o + 1]!,
      figures[o + 2]!,
      figures[o + 3]!,
      figures[o + 4]!,
    ];
    const near = lamps.get(Math.floor(z / CELL) * CELLS + Math.floor(x / CELL));
    if (!near) continue;
    best.length = 0;
    let all = 0;
    for (const d of near) {
      const away = Math.hypot(x - d.x, z - d.z);
      if (away >= d.radius) continue;
      const light = d.intensity * discFalloff(away / d.radius, d.heart ? d.heart / d.radius : HEART);
      if (light < FAINTEST * 0.4) continue;
      all += light;
      best.push({ d, light, away });
    }
    best.sort((a, b) => b.light - a.light);
    for (const { d, light, away } of best.slice(0, EACH)) {
      if (light < FAINTEST || away < 0.08 || n >= out.length / SHADE || !litBy(plan, d, x, z)) continue;
      const lamp = d.high ?? LAMP_HIGH;
      // As long as the lamp's height over their head makes it; under a lamp no taller than they are, as long as can be.
      const long = Math.min(LONGEST, lamp > high + 0.05 ? (high * away) / (lamp - high) : LONGEST);
      const [ux, uz] = [(x - d.x) / away, (z - d.z) / away];
      const [ex, ez] = [x + ux * long, z + uz * long];
      out.set(
        [x, y, z, ex, ground(ex, ez), ez, half, DARK * (light / all) * Math.min(1, light / 0.22)],
        n * SHADE,
      );
      n++;
    }
  }
  return n;
}

const VERTEX = /* glsl */ `
attribute vec4 aFoot;
attribute vec4 aEnd;
varying vec2 vAt;
varying float vDark;
#include <common>
#include <fog_pars_vertex>
void main() {
  // (aFoot: x, y, z and half a width; aEnd: x, y, z and how dark.)
  vec3 along = aEnd.xyz - aFoot.xyz;
  vec2 way = normalize(along.xz + vec2(1e-5, 0.0));
  float t = uv.y;
  float half_ = aFoot.w * mix(1.0, 1.9, t);
  vec3 at = aFoot.xyz + along * t - vec3(way.x, 0.0, way.y) * aFoot.w * 0.5 * (1.0 - t);
  at.xz += vec2(-way.y, way.x) * (uv.x - 0.5) * 2.0 * half_ * 1.5;
  at.y += 0.014;
  vAt = vec2((uv.x - 0.5) * 3.0, t);
  vDark = aEnd.w;
  vec4 mvPosition = viewMatrix * vec4(at, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uShade;
uniform float uNight;
varying vec2 vAt;
varying float vDark;
#include <common>
#include <fog_pars_fragment>
void main() {
  // Sharp at the feet and softer the farther off, as a lamp behind frosted glass throws it.
  float soft = mix(0.35, 0.95, vAt.y);
  float side = 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.5, abs(vAt.x));
  float a = side * smoothstep(0.0, 0.06, vAt.y) * (1.0 - smoothstep(0.35, 1.0, vAt.y)) * vDark * uNight * uNight;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uShade, a);
}
`;

/** The layer. */
export function lampShadesLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let mesh: Mesh<InstancedBufferGeometry, ShaderMaterial> | null = null;
  let lamps = new Map<number, LightDisc[]>();
  let seen = -1;
  const out = new Float32Array(MOST * SHADE);
  let foot: InstancedBufferAttribute | null = null;
  let end: InstancedBufferAttribute | null = null;

  function make(): void {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    foot = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    end = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
    g.setAttribute('aFoot', foot);
    g.setAttribute('aEnd', end);
    const material = new ShaderMaterial({
      name: 'LampShades',
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        { uShade: { value: [0.012, 0.018, 0.04] }, uNight: { value: 0 } },
      ]),
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    mesh = new Mesh(g, material);
    mesh.name = 'lamp-shades';
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.renderOrder = 1;
    mesh.userData.noCast = true;
    ctx!.scene.add(mesh);
  }

  return {
    id: 'lamp-shades',
    motion: 'moving',
    init(c) {
      ctx = c;
      env = c.env ?? null;
    },
    update() {},
    frame() {
      if (!ctx || !env) return false;
      const board = lampShades(ctx.mirror);
      const count = board.count;
      board.count = 0;
      const night = env.night.value;
      if (night < 0.15 || count === 0) {
        if (mesh) mesh.visible = false;
        return false;
      }
      if (seen !== env.lightMapRevision) {
        seen = env.lightMapRevision;
        lamps = lampsByCell(env.lightWriter.discs());
      }
      const mirror = ctx.mirror;
      const n = castShades(
        board.figures,
        count,
        lamps,
        groundPlan(mirror),
        (x, z) => groundY(mirror, x, z),
        out,
      );
      if (!mesh) make();
      mesh!.visible = n > 0;
      if (n === 0) return false;
      const [fa, ea] = [foot!.array as Float32Array, end!.array as Float32Array];
      for (let i = 0; i < n; i++) {
        const [a, b] = [i * SHADE, i * 4];
        fa.set([out[a]!, out[a + 1]!, out[a + 2]!, out[a + 6]!], b);
        ea.set([out[a + 3]!, out[a + 4]!, out[a + 5]!, out[a + 7]!], b);
      }
      for (const at of [foot!, end!]) {
        at.clearUpdateRanges();
        at.addUpdateRange(0, n * 4);
        at.needsUpdate = true;
      }
      mesh!.geometry.instanceCount = n;
      mesh!.material.uniforms.uNight!.value = night;
      return false;
    },
    dispose() {
      if (mesh) {
        ctx?.scene.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      mesh = null;
      ctx = null;
    },
  };
}
