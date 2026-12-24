import { HERB_FRAME, HERB_GRID, HERB_SHAPES, HerbPainter, HERBS, type HerbId } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, TILE_FP } from '@qoti/sim';
import {
  BufferAttribute,
  DataTexture,
  DoubleSide,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { ChunkDirt } from '../chunkDirt';
import { createWorldEnv, type WorldEnv } from '../env';
import { floraOf, grown, herbIndex, yearDay, type Flora, type Plant } from '../flora';
import { MOWN } from '../ground';
import { viewDisc } from '../nearDetail';
import { LIGHT_MAP_GLSL, lightMapUniforms } from '../lightMap';
import { GROUND_FELT, SurfaceTiles, surfaceY } from '../surface';
import { swardOf } from '../sward';
import { LAID_BACK_GLSL } from '../turf';
import { WIND_GLSL, windUniforms } from '../wind';
import { chunkNear, FillRule } from './meadow';
import { decorClear } from './nearGround';
import { ringTile } from './riddle';
import type { LayerContext, RenderLayer } from './types';

/**
 * The meadow's flowers and tall grasses, the rushes, the heather, the nettles along a wall: every plant of
 * `flora.ts` round the view as a card of the plant sheet (`herbs.ts` in packages/art), turned to the eye and
 * leaning with the one wind. All of them are one draw. The chunks keep the year's plants with their places;
 * a fill takes those that are up on the day, each as grown as the day has it. A static, shadowless layer, as
 * the grass is: a resting view stays on its still frame.
 */

/**
 * How far from the eye the tallest plants stand (tiles, at the Medium preset's detail distance); a small one
 * is gone at four fifths of it. Past that a drift is paint on the ground (`qInFlower`, turf.ts), which by then
 * is all the eye makes of it.
 */
const REACH = 34;
/** The ground that can carry any, before the camera's feet (`viewDisc`). */
const DISC = { ahead: 0.52, radius: 0.6 } as const;
/** Chunks looked at again in a frame. */
const CHUNKS_PER_FRAME = 2;
/** Plants of the sheet painted in a frame, until it is done. */
const PAINTED_PER_FRAME = 3;

/**
 * Floats a kept plant takes: x, y, z, size (tiles, full grown), kind, shape, tone, and which way it faces (its
 * sign; 2 where it stands before a hedge, a wall or a tree and must keep its own depth), and the day it is cut.
 */
export const PLANT_FLOATS = 9;
/** And an instance: root and height, cell, tone and facing. */
const CARD_FLOATS = 8;

/** A chunk's plants of the whole year. */
export function buildFloraChunk(
  flora: Flora,
  tiles: SurfaceTiles,
  cx: number,
  cz: number,
  /** Tiles with decor on or next to them (nothing wild grows there). */
  decor: ReadonlySet<number>,
): Float32Array {
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const out: number[] = [];
  const plants: Plant[] = [];
  tiles.cache(x0 - 2, z0 - 2, x0 + CHUNK_SIZE + 1, z0 + CHUNK_SIZE + 1);
  for (let z = z0; z < z0 + CHUNK_SIZE; z++)
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      if (decor.has(z * MAP_SIZE + x)) continue;
      for (const p of flora.plantsAt(x, z, plants))
        out.push(
          p.x,
          surfaceY(tiles, p.x, p.z),
          p.z,
          HERBS[p.herb]!.tall * p.size,
          p.herb,
          p.shape,
          p.tone,
          (p.flip ? -1 : 1) * (p.before ? 2 : 1),
          p.until,
        );
    }
  tiles.uncache();
  return Float32Array.from(out);
}

const HEATHER = herbIndex('heather');
const THISTLE = herbIndex('thistle');

/** The cell a plant is drawn from on a day: heather is brown but for its weeks, a thistle goes over to down. */
export function cellOf(herb: number, shape: number, day: number): number {
  let v = shape;
  if (herb === HEATHER) v = day > 9.6 && day < 14.6 ? shape % 2 : 2;
  if (herb === THISTLE) v = day > 12 ? 2 : shape % 2;
  return herb * HERB_SHAPES + v;
}

/**
 * The instances of the plants that are up on `day` within `radius` of (fx, fz), into `out` (eight floats
 * each: root and height, cell and tone and facing). Returns how many, or -1 when `out` is too small.
 */
export function selectPlants(
  chunks: ReadonlyMap<number, Float32Array>,
  fx: number,
  fz: number,
  radius: number,
  day: number,
  out: Float32Array,
): number {
  const up = HERBS.map((h) => grown(h.id as HerbId, day));
  const r2 = radius * radius;
  let n = 0;
  for (const [key, data] of chunks) {
    if (!chunkNear(key, fx, fz, radius)) continue;
    for (let o = 0; o < data.length; o += PLANT_FLOATS) {
      const herb = data[o + 4]!;
      const cut = data[o + 8]!;
      const k = cut && day >= cut ? 0 : up[herb]!;
      const dx = data[o]! - fx;
      const dz = data[o + 2]! - fz;
      if (k <= 0.05 || dx * dx + dz * dz > r2) continue;
      if (n + CARD_FLOATS > out.length) return -1;
      const cell = cellOf(herb, data[o + 5]!, day);
      out[n] = data[o]!;
      out[n + 1] = data[o + 1]!;
      out[n + 2] = data[o + 2]!;
      out[n + 3] = data[o + 3]! * k;
      out[n + 4] = cell % HERB_GRID[0];
      out[n + 5] = Math.floor(cell / HERB_GRID[0]);
      out[n + 6] = data[o + 6]!;
      out[n + 7] = data[o + 7]!;
      n += CARD_FLOATS;
    }
  }
  return n / CARD_FLOATS;
}

function herbTexture(painter: HerbPainter): DataTexture {
  const [top] = painter.sheets;
  const t = new DataTexture(
    top!.data as Uint8Array<ArrayBuffer>,
    top!.width,
    top!.height,
    RGBAFormat,
    UnsignedByteType,
  );
  t.mipmaps = painter.sheets.map((s) => ({ data: s.data, width: s.width, height: s.height }));
  t.colorSpace = SRGBColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

const VERTEX_PARS = /* glsl */ `
attribute vec4 aAt;
attribute vec4 aLook;
uniform float uReach;
uniform float uTime;
uniform float uSnow;
uniform float uStorm;
uniform float uNight;
varying vec2 vQCell;
varying vec3 vQLook;
varying vec3 vQGlow;
${LIGHT_MAP_GLSL}
${WIND_GLSL}
${LAID_BACK_GLSL}
`;

const PLACE = /* glsl */ `
vec3 transformed;
{
  vec2 corner = position.xy;
  float gone = uReach * mix(0.79, 1.0, smoothstep(0.2, 0.55, aAt.w));
  float size = aAt.w * (1.0 - smoothstep(0.64 * gone, gone, distance(aAt.xyz, cameraPosition)));
  // Snow lies on what is low and leaves the tall standing in it.
  size *= 1.0 - uSnow * 0.75 * (1.0 - smoothstep(0.2, 0.42, aAt.w));
  // Turned to the eye, and leaning back from it as it looks down, so a head shows its face.
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) + vec3(1e-5, 0.0, 0.0));
  vec3 up = normalize(vec3(0.0, 1.0, 0.0) + 0.85 * vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
  float gust = qGust(aAt.xz, uTime);
  float phase = aAt.x * 1.7 + aAt.z * 2.9;
  float shiver = (0.25 + 0.75 * uWindGust) * sin(uTime * 2.0 + phase);
  vec2 lean = (uWindDir * (0.2 * uWindGust + 1.2 * gust) + 0.16 * shiver) * (1.0 + uStorm * 0.7);
  vec2 stands = corner * ${HERB_FRAME.grow.toFixed(4)} - vec2(0.0, ${HERB_FRAME.foot.toFixed(4)});
  transformed = aAt.xyz + right * (stands.x * size * sign(aLook.w)) + up * (stands.y * size - 0.012);
  float bend = corner.y * corner.y * size * 0.34;
  transformed += vec3(lean.x * bend, -0.3 * dot(lean, lean) * bend, lean.y * bend);
  vQCell = (aLook.xy + vec2(corner.x + 0.5, corner.y)) / vec2(${HERB_GRID[0].toFixed(1)}, ${HERB_GRID[1].toFixed(1)});
  vQLook = vec3(aLook.z, corner.y, gust);
  vQGlow = uNight > 0.01 ? qLamp(aAt.xz, 0.0) * (uNight * uNight * 1.05) : vec3(0.0);
}
`;

/** The plants' material: cut from the sheet, matte, lit as the ground they stand on is. */
export function createFloraMaterial(
  env: WorldEnv,
  sheet: DataTexture,
  reach: { value: number },
): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ side: DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uHerbs: { value: sheet },
      uReach: reach,
      uTime: env.staticTime,
      uSnow: env.snow,
      uStorm: env.storm,
      uNight: env.night,
      uSward: env.sward,
      uAutumn: env.autumn,
      ...windUniforms(env),
      ...lightMapUniforms(env),
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_PARS}`)
      .replace('#include <begin_vertex>', PLACE)
      .replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nif (abs(aLook.w) < 1.5) gl_Position.z = qLaidBack(gl_Position, transformed, aAt.xyz, vec3(0.0, 1.0, 0.0));',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform sampler2D uHerbs;',
          'uniform vec4 uSward;',
          'uniform float uAutumn;',
          'uniform float uSnow;',
          'uniform float uNight;',
          'varying vec2 vQCell;',
          'varying vec3 vQLook;',
          'varying vec3 vQGlow;',
        ].join('\n'),
      )
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize(vNormal);',
      )
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          '{',
          '  vec4 q = texture2D(uHerbs, vQCell);',
          '  if (q.a < 0.42) discard;',
          '  vec3 c = q.rgb;',
          // What is green on it bleaches with the meadow; what is petal keeps its color.
          '  float green = clamp((c.g - max(c.r, c.b)) * 9.0, 0.0, 1.0);',
          '  c = mix(c, vec3(0.62, 0.43, 0.17) * (0.5 + 2.2 * c.g), green * max(uSward.y * 0.72, uAutumn * 0.8));',
          '  c *= vQLook.x * (0.72 + 0.36 * vQLook.y);',
          '  c = mix(c, vec3(0.86, 0.89, 0.94), uSnow * 0.55 * smoothstep(0.35, 0.95, vQLook.y));',
          '  c *= 1.0 + 0.12 * vQLook.z;',
          '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));',
          '  diffuseColor.rgb = mix(c, vec3(0.8, 1.02, 0.9) * l, 0.5 * uNight);',
          '}',
        ].join('\n'),
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vQGlow * 1.2;',
      );
  };
  m.customProgramCacheKey = () => 'qoti-flora';
  return m;
}

/** A card's two triangles, its corners across (-0.5 to 0.5) and up (0 to 1). */
function cardGeometry(): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3),
  );
  g.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export function floraLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  let flora: Flora | null = null;
  let painter: HerbPainter | null = null;
  let sheet: DataTexture | null = null;
  let mesh: Mesh | null = null;
  let geometry: InstancedBufferGeometry | null = null;
  let material: MeshLambertMaterial | null = null;
  let buffer: InstancedInterleavedBuffer | null = null;
  let decor = new Set<number>();
  /** Where somebody dances a ring into the grass this season (layers/riddle.ts), or -1: kept clear as decor is. */
  let ring = -1;
  let day = -1;
  let hayRevision = 0;
  let pending = false;
  const disc = { x: 0, z: 0, r: 0 };
  const reach = { value: 0 };
  const chunks = new Map<number, Float32Array>();
  const dirt = new ChunkDirt();
  const rule = new FillRule();

  function room(count: number): void {
    if (!geometry || (buffer && buffer.count >= count)) return;
    let cap = 1024;
    while (cap < count) cap *= 2;
    buffer = new InstancedInterleavedBuffer(new Float32Array(cap * CARD_FLOATS), CARD_FLOATS, 1);
    buffer.setUsage(35048); // DynamicDrawUsage
    geometry.setAttribute('aAt', new InterleavedBufferAttribute(buffer, 4, 0));
    geometry.setAttribute('aLook', new InterleavedBufferAttribute(buffer, 4, 4));
    // Three keeps the instance limit of the first buffer it binds until told otherwise.
    (geometry as { _maxInstanceCount?: number })._maxInstanceCount = undefined;
  }

  function fill(fx: number, fz: number, radius: number): void {
    if (!geometry) return;
    room(1);
    let n = selectPlants(chunks, fx, fz, radius, day, buffer!.array as Float32Array);
    while (n < 0) {
      room(buffer!.count * 2);
      n = selectPlants(chunks, fx, fz, radius, day, buffer!.array as Float32Array);
    }
    buffer!.clearUpdateRanges();
    buffer!.addUpdateRange(0, Math.max(1, n * CARD_FLOATS));
    buffer!.needsUpdate = true;
    geometry.instanceCount = n;
  }

  /** Decor clears the ground under it and round it: what stood there goes, what was cleared grows again. */
  function clearDecor(): void {
    if (!ctx) return;
    const next = decorClear(ctx.mirror.decor.values());
    if (ring >= 0)
      for (const i of decorClear([
        { fx: (ring % MAP_SIZE) * TILE_FP, fz: Math.floor(ring / MAP_SIZE) * TILE_FP },
      ]))
        next.add(i);
    for (const i of [...next, ...decor])
      if (next.has(i) !== decor.has(i)) {
        const [x, z] = [i % MAP_SIZE, Math.floor(i / MAP_SIZE)];
        dirt.markRect([x, z, x, z], 0);
      }
    decor = next;
  }

  return {
    id: 'flora',
    motion: 'static',
    shadowless: true,
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      tiles = new SurfaceTiles(c.mirror);
      flora = floraOf(c.mirror.layers, swardOf(c.mirror.layers));
      decor = decorClear(c.mirror.decor.values());
      painter = new HerbPainter();
      dirt.markAll();
    },
    update(change) {
      if (change.full) dirt.markAll();
      if (change.full || change.decor) clearDecor();
      for (const layer of ['terrain', 'water', 'height', 'occupant', 'road', 'tree', 'lot'] as const)
        for (const rect of change.rects.get(layer) ?? [])
          dirt.markRect(
            rect,
            layer === 'occupant' ? MOWN : layer === 'road' || layer === 'lot' ? 0 : GROUND_FELT + 2,
          );
    },
    frame() {
      if (!ctx || !env || !tiles || !flora) return false;
      const danced = ringTile(ctx.mirror.riddle.peek()?.scene);
      if (danced !== ring) {
        ring = danced;
        clearDecor();
      }
      const eye = (REACH * env.detailDistance) / 80;
      const c = env.camera.position;
      viewDisc(c.x, c.y, c.z, env.focus.x, env.focus.y, env.focus.z, eye, DISC.ahead, DISC.radius, disc);
      const f = disc;
      const R = Math.ceil(disc.r * 2) / 2;
      const want = R > 0 && !env.skipScene;
      if (!want) {
        rule.due(f.x, f.z, 0);
        rule.reset();
        if (!mesh?.visible) return false;
        mesh.visible = false;
        return true;
      }
      if (!sheet) {
        // The sheet is painted over the first frames, a few plants in each.
        if (!painter!.step(PAINTED_PER_FRAME)) return false;
        sheet = herbTexture(painter!);
        painter = null;
        geometry = cardGeometry();
        geometry.instanceCount = 0;
        material = createFloraMaterial(env, sheet, reach);
        mesh = new Mesh(geometry, material);
        mesh.name = 'flora';
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        // As the grass: kept out of every shadow pass.
        mesh.userData.qotiShadows = false;
        ctx.scene.add(mesh);
      }
      let changed = false;
      if (!mesh!.visible) mesh!.visible = changed = true;
      const now = yearDay(env.shown);
      let refill = false;
      if (now !== day) {
        day = now;
        refill = true;
        // Other fields are to be cut this year than were: every plant is asked again when its hour is.
        flora.hay.turnTo(now);
        if (flora.hay.revision !== hayRevision) {
          hayRevision = flora.hay.revision;
          dirt.markAll();
        }
      }
      const taken = dirt.take(CHUNKS_PER_FRAME, { x: f.x, z: f.z }, R * 1.25 + CHUNK_SIZE * 0.75);
      for (const i of taken)
        chunks.set(
          i,
          buildFloraChunk(flora, tiles, i % CHUNKS_PER_SIDE, Math.floor(i / CHUNKS_PER_SIDE), decor),
        );
      if (taken.length) pending = true;
      if (pending && taken.length < CHUNKS_PER_FRAME) {
        pending = false;
        refill = true;
      }
      reach.value = eye;
      if (rule.due(f.x, f.z, R) && !(pending && rule.resting)) refill = true;
      if (refill) {
        fill(f.x, f.z, rule.radius(R));
        rule.filled(f.x, f.z, R);
        changed = true;
      }
      return changed;
    },
    dispose() {
      if (mesh) ctx?.scene.remove(mesh);
      geometry?.dispose();
      material?.dispose();
      sheet?.dispose();
      mesh = null;
    },
  };
}
