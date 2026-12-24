import { kitById } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE, Terrain, TILE_FP } from '@qoti/sim';
import { treeDefAt } from '../treeTable';
import {
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  type BufferGeometry,
} from 'three';
import type { Mirror } from '../../state/mirror';
import { ChunkDirt } from '../chunkDirt';
import { hash2 } from '../coords';
import { createWorldEnv, type WorldEnv } from '../env';
import { NEAR_GLSL } from '../nearDetail';
import { nearUniforms, nearView, updateNear, type NearUniforms } from '../nearUniforms';
import { GROUND_FELT, SurfaceTiles, surfaceY } from '../surface';
import { chunkNear, FillRule, VERGE_HALF } from './meadow';
import type { LayerContext, RenderLayer } from './types';

/**
 * The near ground: the small things a close look earns, each in its place and always sparse.
 * Grit and the odd dandelion along a path's edge, moss and a dandelion at a wall's foot, leaves
 * blown out from under the broadleaves in autumn, a cone or two at the pines' edge, a molehill or
 * three out in the rough grass. Placed from the Mirror with seeded hashes (the same on both
 * laptops, never sim state), drawn only inside the near disc (`render/nearDetail.ts`) and grown in
 * by rank as the eye comes close, so nothing pops and the opening camera draws none of it. Never
 * on a street, a plot, a field, water, under a building or round decor. A static, shadowless layer:
 * at rest the still frame holds. None on Low (`nearDetail` 0).
 */

interface KindSpec {
  id: string;
  kit: string;
  seed: number;
  /** How it keeps the seasons: 0 always, 1 while things grow, 2 when leaves fall. */
  season: 0 | 1 | 2;
}

/** The kinds, one instanced draw each (only while the near disc holds any). */
export const NEAR_GROUND_KINDS: readonly KindSpec[] = [
  { id: 'cone', kit: 'pine-litter', seed: 32, season: 0 },
  { id: 'dandelion:0', kit: 'dandelion', seed: 33, season: 1 },
  { id: 'dandelion:1', kit: 'dandelion', seed: 47, season: 1 },
  { id: 'grit', kit: 'pebbles', seed: 12, season: 0 },
  { id: 'leaves:0', kit: 'fallen-leaves', seed: 31, season: 2 },
  { id: 'leaves:1', kit: 'fallen-leaves', seed: 58, season: 2 },
  { id: 'molehill', kit: 'molehill', seed: 35, season: 0 },
  { id: 'moss', kit: 'moss-cushion', seed: 34, season: 0 },
];
const KIND = new Map(NEAR_GROUND_KINDS.map((k, i) => [k.id, i]));

/** How deep a kind sits in the ground, at scale 1 (its kit stands whole on y = 0). */
const SINK = new Map([
  ['molehill', 0.012],
  ['moss', 0.006],
]);

/** Floats an item holds: x, y, z, yaw; scale, rank, tint, spare. */
export const ITEM_FLOATS = 8;

export interface NearGroundChunk {
  /** Per kind: ITEM_FLOATS floats an item. */
  items: number[][];
}

/** The tiles decor keeps clear: its own and those round it. */
export function decorClear(decor: Iterable<{ fx: number; fz: number }>): Set<number> {
  const out = new Set<number>();
  for (const d of decor) {
    const tx = Math.floor(d.fx / TILE_FP);
    const tz = Math.floor(d.fz / TILE_FP);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = tx + dx;
        const z = tz + dz;
        if (x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE) out.add(z * MAP_SIZE + x);
      }
  }
  return out;
}

const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * A chunk's small things, by habitat. Pure: the map's layers and seeded hashes in, items out.
 * `height(x, z)` is the ground there (tiles).
 */
export function buildNearGroundChunk(
  L: Mirror['layers'],
  cx: number,
  cz: number,
  decor: ReadonlySet<number>,
  height: (x: number, z: number) => number,
): NearGroundChunk {
  const items: number[][] = NEAR_GROUND_KINDS.map(() => []);
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const inMap = (x: number, z: number) => x >= 0 && z >= 0 && x < MAP_SIZE && z < MAP_SIZE;
  const at = (x: number, z: number) => z * MAP_SIZE + x;
  /** Ground a small thing may lie on: open, unbuilt, unplotted, untilled, dry and clear of decor. */
  const open = (x: number, z: number): boolean => {
    if (!inMap(x, z)) return false;
    const i = at(x, z);
    const t = L.terrain[i]!;
    return (
      !L.water[i] &&
      !L.occupant[i] &&
      !L.lot?.[i] &&
      !L.fieldOwner?.[i] &&
      !L.crop?.[i] &&
      !decor.has(i) &&
      (t === Terrain.grass || t === Terrain.meadow || t === Terrain.forestFloor)
    );
  };
  const put = (kind: string, px: number, pz: number, salt: number, scale: number): void => {
    const tx = Math.floor(px);
    const tz = Math.floor(pz);
    // A thing that would land on a neighbor it may not lie on is left out.
    if (!open(tx, tz) || L.road[at(tx, tz)]! > 2) return;
    const hx = Math.floor(px * 16);
    const hz = Math.floor(pz * 16);
    items[KIND.get(kind)!]!.push(
      px,
      // A fallen leaf rests on the grass, not under it; a heap and a cushion sit a little into the ground.
      height(px, pz) + (kind.startsWith('leaves') ? 0.045 : 0) - (SINK.get(kind) ?? 0) * scale,
      pz,
      hash2(hx, hz, salt) * Math.PI * 2,
      scale,
      hash2(hx, hz, salt + 1),
      0.9 + hash2(hx, hz, salt + 2) * 0.18,
      0,
    );
  };
  for (let z = z0; z < z0 + CHUNK_SIZE; z++) {
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      if (!open(x, z)) continue;
      const i = at(x, z);
      const h = (salt: number) => hash2(x, z, salt);
      const road = L.road[i]!;
      if (road > 2) continue;
      if (road > 0) {
        // A path or a lane: grit and the odd dandelion just off its trodden band, where it runs straight.
        const alongX =
          (inMap(x + 1, z) && L.road[at(x + 1, z)]! > 0) || (inMap(x - 1, z) && L.road[at(x - 1, z)]! > 0);
        const alongZ =
          (inMap(x, z + 1) && L.road[at(x, z + 1)]! > 0) || (inMap(x, z - 1) && L.road[at(x, z - 1)]! > 0);
        if (alongX === alongZ) continue;
        const half = VERGE_HALF[road - 1]!;
        // Stony stretches and clean ones: an even sprinkle down a path reads as a dotted line.
        const stony = hash2(x >> 2, z >> 2, 409) < 0.4 ? 0.5 : 0.05;
        for (const side of [-1, 1]) {
          const s = 410 + (side + 1) * 10;
          const along = 0.1 + h(s) * 0.8;
          const off = side * (half + 0.07 + h(s + 1) * 0.07);
          const px = alongX ? x + along : x + 0.5 + off;
          const pz = alongX ? z + 0.5 + off : z + along;
          if (h(s + 2) < stony) put('grit', px, pz, s + 3, 0.5 + h(s + 4) * 0.3);
          else if (h(s + 2) > 0.9)
            put(h(s + 5) < 0.5 ? 'dandelion:0' : 'dandelion:1', px, pz, s + 6, 0.8 + h(s + 7) * 0.4);
        }
        continue;
      }
      // What stands round the tile.
      let wall: readonly [number, number] | null = null;
      for (const side of SIDES)
        if (inMap(x + side[0], z + side[1]) && L.occupant[at(x + side[0], z + side[1])]) wall = side;
      let broadleaf = 0;
      let pine = 0;
      let built = false;
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++) {
          if (!inMap(x + dx, z + dz)) continue;
          const j = at(x + dx, z + dz);
          if (L.occupant[j] || L.road[j] || L.lot?.[j]) built = true;
          const tree = L.tree[j]!;
          if (!tree) continue;
          // Needles and cones under the evergreens (the tree table's `litter`), leaves under the rest.
          if (treeDefAt(tree)?.litter === 'needle') {
            if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) pine++;
          } else broadleaf++;
        }
      const underTree = L.tree[i]! > 0;
      if (wall) {
        // A wall's foot: moss in its damp (more on the side that faces north), a dandelion in the crack.
        const along = 0.12 + h(440) * 0.76;
        const px = wall[0] !== 0 ? x + 0.5 + wall[0] * (0.36 + h(441) * 0.08) : x + along;
        const pz = wall[1] !== 0 ? z + 0.5 + wall[1] * (0.36 + h(441) * 0.08) : z + along;
        const roll = h(442);
        if (roll < (wall[1] > 0 ? 0.42 : 0.24)) put('moss', px, pz, 443, 0.7 + h(444) * 0.6);
        else if (roll > 0.86)
          put(h(445) < 0.5 ? 'dandelion:0' : 'dandelion:1', px, pz, 446, 0.85 + h(447) * 0.4);
        continue;
      }
      if (underTree) continue;
      const spot = (salt: number): [number, number] => [x + 0.1 + h(salt) * 0.8, z + 0.1 + h(salt + 1) * 0.8];
      // Leaves blown out from under the broadleaves: more the closer the trees stand.
      if (broadleaf > 0 && L.terrain[i] !== Terrain.forestFloor) {
        const chance = Math.min(0.75, 0.16 + broadleaf * 0.07);
        if (h(450) < chance)
          put(h(451) < 0.5 ? 'leaves:0' : 'leaves:1', ...spot(452), 454, 0.8 + h(455) * 0.5);
        if (h(456) < chance * 0.45)
          put(h(457) < 0.5 ? 'leaves:0' : 'leaves:1', ...spot(458), 460, 0.7 + h(461) * 0.4);
      }
      // Cones and needles at the pines' edge (the forest floor's own litter lies under them).
      if (pine > 0 && h(462) < 0.3) put('cone', ...spot(463), 465, 0.8 + h(466) * 0.4);
      // Moss in the wood's shade.
      if (L.terrain[i] === Terrain.forestFloor && h(467) < 0.1)
        put('moss', ...spot(468), 470, 0.8 + h(471) * 0.7);
      // Molehills: a run of two or three in a quiet corner of rough grass, well away from anything built.
      if (
        !built &&
        broadleaf + pine === 0 &&
        L.terrain[i] === Terrain.grass &&
        hash2(x >> 2, z >> 2, 472) < 0.07 &&
        h(473) < 0.2
      )
        put('molehill', x + 0.25 + h(474) * 0.5, z + 0.25 + h(475) * 0.5, 476, 0.75 + h(477) * 0.5);
    }
  }
  return { items };
}

/** Concatenates a kind's items within `radius` of (fx, fz) from the cached chunks; returns the count. */
export function selectItems(
  chunks: ReadonlyMap<number, NearGroundChunk>,
  kind: number,
  fx: number,
  fz: number,
  radius: number,
  out: number[],
): number {
  out.length = 0;
  const r2 = radius * radius;
  for (const [key, chunk] of chunks) {
    if (!chunkNear(key, fx, fz, radius)) continue;
    const data = chunk.items[kind]!;
    for (let o = 0; o < data.length; o += ITEM_FLOATS) {
      const dx = data[o]! - fx;
      const dz = data[o + 2]! - fz;
      if (dx * dx + dz * dz > r2) continue;
      for (let k = 0; k < ITEM_FLOATS; k++) out.push(data[o + k]!);
    }
  }
  return out.length / ITEM_FLOATS;
}

/** The small things' material: the kit's own colors, placed, turned and grown in by the near rule. */
export function createNearGroundMaterial(
  env: WorldEnv,
  near: NearUniforms,
  season: 0 | 1 | 2,
): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ...near,
      uAutumn: env.autumn,
      uBare: env.bare,
      uSnow: env.snow,
    });
    const seasonK =
      season === 1
        ? '(1.0 - uAutumn) * (1.0 - uBare)'
        : season === 2
          ? 'clamp(uAutumn * 1.3 + uBare * 0.55, 0.0, 1.0)'
          : '1.0';
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'attribute vec4 aAt;',
          'attribute vec4 aLook;',
          'uniform float uAutumn;',
          'uniform float uBare;',
          'uniform float uSnow;',
          NEAR_GLSL,
          'vec3 qTurn(vec3 p) {',
          '  float c = cos(aAt.w);',
          '  float s = sin(aAt.w);',
          '  return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);',
          '}',
        ].join('\n'),
      )
      .replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal = qTurn(objectNormal);',
      )
      .replace(
        '#include <begin_vertex>',
        [
          // Grown in by rank as the eye comes close; kept by its season; under snow it is gone.
          `float qSize = aLook.x * qNearGrow(aLook.y, qNearAmount(aAt.xyz)) * ${seasonK} * (1.0 - smoothstep(0.15, 0.5, uSnow));`,
          'vec3 transformed = qTurn(position) * qSize + aAt.xyz;',
        ].join('\n'),
      )
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= aLook.z;');
  };
  m.customProgramCacheKey = () => `qoti-near-ground-${season}`;
  return m;
}

interface KindDraw {
  geometry: InstancedBufferGeometry;
  material: MeshStandardMaterial;
  mesh: Mesh;
  buffer: InstancedInterleavedBuffer | null;
  capacity: number;
}

function instanced(source: BufferGeometry): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  for (const name of ['position', 'normal', 'color'] as const)
    g.setAttribute(name, source.getAttribute(name));
  if (source.index) g.setIndex(source.index);
  g.instanceCount = 0;
  return g;
}

export function nearGroundLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let tiles: SurfaceTiles | null = null;
  let draws: KindDraw[] = [];
  let sources: BufferGeometry[] = [];
  let decor = new Set<number>();
  let shown = false;
  let pending = false;
  const chunks = new Map<number, NearGroundChunk>();
  const dirt = new ChunkDirt();
  const rule = new FillRule();
  const nearU = nearUniforms();
  const near = nearView();
  const scratch: number[] = [];

  function build(): void {
    if (!ctx || !env) return;
    for (const spec of NEAR_GROUND_KINDS) {
      const source = kitById.get(spec.kit)!.build({ seed: spec.seed });
      sources.push(source);
      const geometry = instanced(source);
      const material = createNearGroundMaterial(env, nearU, spec.season);
      const mesh = new Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      // As the carpet: too small to cast, and kept out of every shadow pass.
      mesh.userData.qotiShadows = false;
      mesh.receiveShadow = true;
      mesh.visible = false;
      mesh.name = `near-ground:${spec.id}`;
      ctx.scene.add(mesh);
      draws.push({ geometry, material, mesh, buffer: null, capacity: 0 });
    }
  }

  function fill(fx: number, fz: number, radius: number): void {
    draws.forEach((d, kind) => {
      const n = selectItems(chunks, kind, fx, fz, radius, scratch);
      if (n > d.capacity || !d.buffer) {
        let cap = Math.max(32, d.capacity);
        while (cap < n) cap *= 2;
        d.buffer = new InstancedInterleavedBuffer(new Float32Array(cap * ITEM_FLOATS), ITEM_FLOATS, 1);
        d.buffer.setUsage(35048); // DynamicDrawUsage
        d.geometry.setAttribute('aAt', new InterleavedBufferAttribute(d.buffer, 4, 0));
        d.geometry.setAttribute('aLook', new InterleavedBufferAttribute(d.buffer, 4, 4));
        d.capacity = cap;
        (d.geometry as { _maxInstanceCount?: number })._maxInstanceCount = undefined;
      }
      (d.buffer.array as Float32Array).set(scratch);
      d.buffer.clearUpdateRanges();
      d.buffer.addUpdateRange(0, Math.max(1, n * ITEM_FLOATS));
      d.buffer.needsUpdate = true;
      d.geometry.instanceCount = n;
      d.mesh.visible = shown && n > 0;
    });
  }

  function rebuild(i: number): void {
    if (!ctx || !tiles) return;
    const cx = i % CHUNKS_PER_SIDE;
    const cz = Math.floor(i / CHUNKS_PER_SIDE);
    const t = tiles;
    t.cache(cx * CHUNK_SIZE - 2, cz * CHUNK_SIZE - 2, (cx + 1) * CHUNK_SIZE + 1, (cz + 1) * CHUNK_SIZE + 1);
    chunks.set(
      i,
      buildNearGroundChunk(ctx.mirror.layers, cx, cz, decor, (x, z) => surfaceY(t, x, z)),
    );
    t.uncache();
  }

  return {
    id: 'near-ground',
    motion: 'static',
    shadowless: true,
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      tiles = new SurfaceTiles(c.mirror);
      decor = decorClear(c.mirror.decor.values());
      dirt.markAll();
    },
    update(change) {
      if (change.full) dirt.markAll();
      if (change.full || change.decor) {
        if (ctx) decor = decorClear(ctx.mirror.decor.values());
        // Decor is rare and small: the chunks round the view rebuild as they are next needed.
        dirt.markAll();
      }
      for (const layer of [
        'terrain',
        'road',
        'water',
        'occupant',
        'height',
        'tree',
        'lot',
        'fieldOwner',
        'crop',
      ] as const)
        for (const rect of change.rects.get(layer) ?? [])
          dirt.markRect(rect, layer === 'height' || layer === 'water' ? GROUND_FELT : 2);
    },
    frame() {
      if (!ctx || !env || !tiles) return false;
      const { disc, on } = updateNear(nearU, near, env);
      if (!on) {
        rule.due(disc.x, disc.z, 0);
        if (!shown) return false;
        for (const d of draws) d.mesh.visible = false;
        shown = false;
        rule.reset();
        return true;
      }
      if (!draws.length) build();
      let changed = false;
      if (!shown) {
        shown = true;
        changed = true;
      }
      const r = Math.ceil(disc.r * 2) / 2;
      // The chunks the disc (with the moving margin) can touch, a couple a frame.
      const taken = dirt.take(2, { x: disc.x, z: disc.z }, r * 1.25 + CHUNK_SIZE * 0.75);
      for (const i of taken) rebuild(i);
      if (taken.length) pending = true;
      let refill = changed;
      if (pending && taken.length < 2) {
        pending = false;
        refill = true;
      }
      if (rule.due(disc.x, disc.z, r) && !(pending && rule.resting)) refill = true;
      if (refill) {
        fill(disc.x, disc.z, rule.radius(r));
        rule.filled(disc.x, disc.z, r);
        changed = true;
      }
      return changed;
    },
    dispose() {
      for (const d of draws) {
        ctx?.scene.remove(d.mesh);
        d.geometry.dispose();
        d.material.dispose();
      }
      for (const g of sources) g.dispose();
      draws = [];
      sources = [];
    },
  };
}
