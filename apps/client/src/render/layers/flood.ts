import { Flags, MAP_SIZE } from '@qoti/sim';
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshLambertMaterial, PerspectiveCamera } from 'three';
import { levelY } from '../coords';
import { createWorldEnv, type WorldEnv } from '../env';
import { riverPoint, riverPointOf, softNoise } from '../river';
import { riverSheets, STROKE_EDGE } from '../riverPaint';
import { surfaceY, SurfaceTiles, WATER_Y } from '../surface';
import type { LayerContext, RenderLayer } from './types';

/** How far over the floodplain's highest ground the flood stands at its height. */
const FLOOD_OVER = 0.1;
/** Share of the event spent rising, and falling. */
const RISE = 0.25;
const FALL = 0.35;
/** Past the plain, the tiles over which the flood runs down to the river's own level. */
const APRON = 4;
/** How far past the plain's own tiles the shore may wander before it falls (tiles). */
const WANDER = 1.7;
/** Cells a tile's side of its sheet. */
const GRID = 2;

const debugFlood = (): number | null => {
  if (typeof location === 'undefined' || !/[?&]debug\b/.test(location.search)) return null;
  const m = /[?&]flood=([\d.]+)/.exec(location.search);
  return m ? Math.min(1, Math.max(0, Number(m[1]))) : null;
};

/** 0 to 1 through a flood event: rising, standing, then falling away. */
export function floodLevel(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  if (t < RISE) return t / RISE;
  if (t > 1 - FALL) return (1 - t) / FALL;
  return 1;
}

/**
 * How much of the flood's height each tile takes, 0 to 1: all of it on the floodplain and the river beside
 * it, falling to none over `APRON` tiles past them, so the flood runs down to the river above and below
 * the plain and goes to ground on the dry side; the land itself draws its shore.
 */
export function floodReach(
  flags: ArrayLike<number>,
  water: (x: number, z: number) => number,
): { reach: Float32Array; any: boolean } {
  const N = MAP_SIZE;
  const steps = new Uint8Array(N * N).fill(APRON);
  let ring: number[] = [];
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      if (!(flags[z * N + x]! & Flags.floodplain)) continue;
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          const i = (z + dz) * N + x + dx;
          if (x + dx < 0 || z + dz < 0 || x + dx >= N || z + dz >= N || steps[i] === 0) continue;
          if ((dx !== 0 || dz !== 0) && !water(x + dx, z + dz)) continue;
          steps[i] = 0;
          ring.push(i);
        }
    }
  const any = ring.length > 0;
  for (let k = 1; k < APRON; k++) {
    const next: number[] = [];
    for (const i of ring) {
      const x = i % N;
      const z = Math.floor(i / N);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const j = i + dz * N + dx;
        if (x + dx < 0 || z + dz < 0 || x + dx >= N || z + dz >= N || steps[j]! <= k) continue;
        steps[j] = k;
        next.push(j);
      }
    }
    ring = next;
  }
  const reach = Float32Array.from(steps, (s) => 1 - s / APRON);
  return { reach, any };
}

const FLOOD_COLOR = /* glsl */ `
#include <color_fragment>
{
  float px = length(fwidth(vQW.xz));
  if (vDeep < 0.0) discard;
  // The river's own strokes, brown now and going by at a run; out on the meadow it only creeps.
  float run = 1.0 - smoothstep(1.6, 3.4, abs(vLie.y));
  vec4 a = texture2D(uRipple, vec2(vLie.x * 0.12 - uClock * 0.16, vLie.y * 0.2));
  vec4 b = texture2D(uRipple, vec2(vLie.x * 0.4 - uClock * 0.52, vLie.y * 0.62 + 0.4));
  vec4 c = texture2D(uRipple, vec2(vLie.x * 0.17 - uClock * 0.022, vLie.y * 0.26 + 0.2));
  float still = c.a * 0.6 + a.a * 0.4;
  vec3 col = mix(vec3(0.4, 0.29, 0.13), vec3(0.24, 0.155, 0.07), smoothstep(0.05, 0.45, vDeep));
  col *= 0.86 + 0.34 * mix(still, a.a, run);
  float ea = fwidth(a.b) * 0.8 + 0.004;
  float eb = fwidth(b.b) * 0.8 + 0.004;
  float ec = fwidth(c.b) * 0.8 + 0.004;
  float near = clamp(1.3 - px * 7.0, 0.0, 1.0);
  float fat = smoothstep(0.012, 0.05, px) * 0.09;
  float pale = max(smoothstep(-ea, ea + 0.03, a.b + fat + (b.a - 0.5) * 0.14 - ${STROKE_EDGE.toFixed(2)}), 0.8 * smoothstep(-eb, eb + 0.02, b.b + fat + (a.a - 0.5) * 0.2 - ${(STROKE_EDGE + 0.02).toFixed(2)})) * run;
  pale = max(pale, 0.4 * smoothstep(-ec, ec + 0.03, c.b + fat - ${(STROKE_EDGE + 0.02).toFixed(2)}) * (1.0 - run));
  col = mix(col, vec3(0.8, 0.7, 0.5), pale * 0.6 * near);
  // The sky lies on it where it stands.
  vec3 v = normalize(cameraPosition - vQW);
  float fres = pow(1.0 - max(v.y, 0.0), 3.0);
  col = mix(col, uSky * (1.0 - 0.6 * uNight), (0.05 + 0.13 * (1.0 - run) + 0.5 * fres) * (1.0 - 0.5 * run));
  // A scummy line where it laps at the grass, and the meadow showing through its thin edge.
  float shore = vDeep / max(fwidth(vDeep), 1e-5) * px;
  float lap = 0.02 + 0.03 * c.a + 0.012 * sin(uClock * 0.8 + c.r * 12.0);
  float scum = (1.0 - smoothstep(lap, lap + max(px, 0.008), shore)) * smoothstep(0.38, 0.5, b.a);
  col = mix(col, vec3(0.8, 0.74, 0.6), scum * 0.7);
  // Over the meadow it is a hand deep, and the grass lies combed under it.
  diffuseColor = vec4(col, max(mix(0.42, 0.94, smoothstep(0.0, 0.3, vDeep)), scum * 0.8));
}
`;

/** The flood's water: matte brown paint and what rides on it, thin at its edge. */
function createFloodMaterial(env: WorldEnv): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ transparent: true, depthWrite: false });
  const level = { value: 0 };
  m.userData.level = level;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uLevel: level,
      uClock: env.time,
      uNight: env.night,
      uSky: env.sky,
      uRipple: { value: riverSheets().ripple },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uLevel;',
          'attribute vec4 flie;',
          'varying vec2 vLie;',
          'varying float vDeep;',
          'varying vec3 vQW;',
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          // (Its own way over the ground: the flood's height here is the peak's share of its reach.)
          `transformed.y = ${WATER_Y.toFixed(3)} + 0.012 + uLevel * flie.w;`,
          'vLie = flie.xy;',
          'vDeep = transformed.y - flie.z;',
          'vQW = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uClock;',
          'uniform float uNight;',
          'uniform vec3 uSky;',
          'uniform sampler2D uRipple;',
          'varying vec2 vLie;',
          'varying float vDeep;',
          'varying vec3 vQW;',
        ].join('\n'),
      )
      .replace('#include <color_fragment>', FLOOD_COLOR);
  };
  m.customProgramCacheKey = () => 'qoti-flood';
  return m;
}

/**
 * Flood water over the floodplain (the flood event, 14-challenge.md's weather): one sheet over every
 * floodplain tile and the river beside it, raised from the river's line to just over the plain's highest
 * ground as the flood rises and lowered as it falls, so the ground itself draws the shoreline as it creeps
 * up the plain and back. It is the river still, gone brown: its strokes run fast down the course and only
 * creep out on the meadow. A moving layer; it casts no shadow. With `?debug&flood=0.6` the level is pinned
 * for review.
 */
export function floodLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let mesh: Mesh | null = null;
  let shown = -1;
  /** The flood's height at its peak: just over the plain's highest tile. */
  let top = WATER_Y + 0.34;
  const pinned = debugFlood();
  let material: MeshLambertMaterial | null = null;

  function sheet(): BufferGeometry | null {
    const mirror = ctx!.mirror;
    const flags = mirror.layers.flags as Uint8Array;
    const N = MAP_SIZE;
    const { reach, any } = floodReach(flags, (x, z) => mirror.water(x, z));
    if (!any) return null;
    let high = 0;
    const box = [N, N, 0, 0];
    for (let i = 0; i < N * N; i++) {
      const [x, z] = [i % N, Math.floor(i / N)];
      if (flags[i]! & Flags.floodplain) high = Math.max(high, mirror.height(x, z));
      if (reach[i]! <= 0) continue;
      box[0] = Math.min(box[0]!, x);
      box[1] = Math.min(box[1]!, z);
      box[2] = Math.max(box[2]!, x);
      box[3] = Math.max(box[3]!, z);
    }
    top = levelY(high) + FLOOD_OVER;
    const tiles = new SurfaceTiles(mirror);
    tiles.cache(box[0]! - 2, box[1]! - 2, box[2]! + 3, box[3]! + 3);
    const river = tiles.river();
    const lies = riverPointOf();
    const at = (x: number, z: number): number => (x < 0 || z < 0 || x >= N || z >= N ? 0 : reach[z * N + x]!);
    const pos: number[] = [];
    const lie: number[] = [];
    const index: number[] = [];
    // One vertex a grid point, shared by the tiles round it.
    const ids = new Map<number, number>();
    const M = N * GRID + 1;
    const vertex = (i: number, j: number): number => {
      const key = j * M + i;
      const have = ids.get(key);
      if (have !== undefined) return have;
      const x = i / GRID;
      const z = j / GRID;
      // Its share of the flood: between the four tile middles round it.
      const u = x - 0.5;
      const v = z - 0.5;
      const iu = Math.floor(u);
      const iv = Math.floor(v);
      const [fu, fv] = [u - iu, v - iv];
      const share =
        (at(iu, iv) * (1 - fu) + at(iu + 1, iv) * fu) * (1 - fv) +
        (at(iu, iv + 1) * (1 - fu) + at(iu + 1, iv + 1) * fu) * fv;
      // The plain ends along the tiles; the water does not, and wanders some way out past them.
      const past = softNoise(x, z, 3.2, 461) * 0.7 + softNoise(x, z, 1.1, 462) * 0.3;
      const own = Math.min(1, share + (past * WANDER) / APRON);
      if (river) riverPoint(river, x, z, lies);
      const id = pos.length / 3;
      pos.push(x, 0, z);
      lie.push(
        river ? lies.s : z,
        river ? lies.off : x,
        surfaceY(tiles, Math.min(N - 0.001, x), Math.min(N - 0.001, z)),
        own,
      );
      ids.set(key, id);
      return id;
    };
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        if (reach[z * N + x]! <= 0) continue;
        for (let j = 0; j < GRID; j++)
          for (let i = 0; i < GRID; i++) {
            const [a, b] = [vertex(x * GRID + i, z * GRID + j), vertex(x * GRID + i + 1, z * GRID + j)];
            const [c, d] = [
              vertex(x * GRID + i, z * GRID + j + 1),
              vertex(x * GRID + i + 1, z * GRID + j + 1),
            ];
            index.push(a, c, d, a, d, b);
          }
      }
    tiles.uncache();
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('flie', new Float32BufferAttribute(lie, 4));
    const n = new Float32Array(pos.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new Float32BufferAttribute(n, 3));
    g.setIndex(index);
    g.computeBoundingSphere();
    // (The sheet stands up to the plain's top; its bounds are laid at the river's line.)
    g.boundingSphere!.radius += top - WATER_Y;
    return g;
  }

  function level(): number {
    if (pinned !== null) return pinned;
    const m = ctx?.mirror;
    const ev = m?.weather.value?.events.find((e) => e.event === 'flood' && e.active);
    if (!m || !ev || ev.end <= ev.start) return 0;
    return floodLevel((m.tick.value - ev.start) / (ev.end - ev.start));
  }

  function clear(): void {
    if (!mesh) return;
    ctx?.scene.remove(mesh);
    mesh.geometry.dispose();
    mesh = null;
  }

  return {
    id: 'flood',
    motion: 'moving',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
    },
    update(change) {
      // The plain is fixed with the map; a new map (a load) rebuilds the sheet.
      if (change.full) clear();
    },
    frame() {
      if (!ctx) return false;
      const k = level();
      if (k <= 0.001) {
        if (mesh) {
          clear();
          shown = -1;
          return true;
        }
        return false;
      }
      if (!mesh) {
        const g = sheet();
        if (!g) return false;
        material ??= createFloodMaterial(env!);
        mesh = new Mesh(g, material);
        mesh.castShadow = false;
        // Over the river's own water.
        mesh.renderOrder = 6;
        ctx.scene.add(mesh);
      }
      const y = k * (top - WATER_Y);
      if (Math.abs(y - shown) >= 0.0005) {
        shown = y;
        (material!.userData.level as { value: number }).value = y;
        return true;
      }
      // At its level it still runs.
      return !!env?.motion;
    },
    dispose() {
      clear();
      material?.dispose();
    },
  };
}
