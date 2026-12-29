import { flyerMaking, HERBS, swimmerMaking, type HerbId } from '@qoti/art';
import { CHUNK_SIZE, CHUNKS_PER_SIDE, MAP_SIZE } from '@qoti/sim';
import {
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  type BufferGeometry,
} from 'three';
import { setSongbirds } from '../../audio/scene';
import { spotRange, wetDamp } from '../../audio/street';
import { hash2 } from '../coords';
import { FLYER_FRAG, FLYER_VERT, SWIM_FRAG, SWIM_VERT } from '../critterShaders';
import type { WorldEnv } from '../env';
import { floraOf, grown, yearDay, type Plant } from '../flora';
import {
  broodOf,
  butterflyOf,
  CRITTER_KINDS,
  crittersAbout,
  FLY,
  followSeed,
  songbirdOf,
  SWIM,
  type CritterKind,
} from '../smallOnes';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import { surfaceY, SurfaceTiles, WATER_Y } from '../surface';
import { swardOf } from '../sward';
import { swimRoom } from '../waterside';
import type { LayerContext, RenderLayer } from './types';

/**
 * Ambient critters: cosmetic, client-side wildlife near the habitats that would draw it
 * (`habitats.updated` scores per chunk; the sim's sightings still decide the Field Guide). Butterflies by kind
 * and week on the flowers that are out, bees on the flowers and in and out of the hives, fireflies and
 * June's glow worms, songbirds about hedgerows and woods, dragonflies along the reeds, moths and
 * bats round the lamps, and on open water ducks and swans with their young in spring, and fish that
 * rise. None is a resident species. Who is about is in render/smallOnes.ts and how they move in
 * render/critterShaders.ts: the CPU picks where they live when the view moves on or the hour turns, the
 * vertex shaders fly, flutter and paddle them, so a frame costs two instanced draws. Counts follow
 * `QualityPreset.critters` (none on Low, some on Medium, all on High and Ultra). Moving layer; too small
 * for blob shadows.
 */

/** Most flyers and swimmers per preset level. */
export const CRITTER_CAP = { none: [0, 0], some: [56, 26], all: [150, 64] } as const;

/** Which habitat (HABITAT_IDS index) draws each kind, and how many per chunk at a full score. What keeps to lamps, hives and lanes has no chunk. */
const HOME: Partial<Record<CritterKind, { habitat: number[]; perChunk: number }>> = {
  butterfly: { habitat: [0, 5, 4], perChunk: 6 },
  bee: { habitat: [0, 5], perChunk: 5 },
  firefly: { habitat: [4, 1], perChunk: 10 },
  songbird: { habitat: [2, 3], perChunk: 3 },
  dragonfly: { habitat: [1], perChunk: 4 },
  duck: { habitat: [1], perChunk: 3 },
  swan: { habitat: [1], perChunk: 1 },
  fish: { habitat: [1], perChunk: 2 },
  glowworm: { habitat: [2, 4], perChunk: 4 },
};

/** The flowers a butterfly or a bee sits on. */
const BLOOMS = new Set<HerbId>([
  'ox-eye',
  'poppy',
  'cornflower',
  'buttercup',
  'cow-parsley',
  'meadowsweet',
  'foxglove',
  'thistle',
  'harebell',
  'heather',
  'primrose',
  'cowslip',
  'scabious',
  'yarrow',
  'clover',
  'knapweed',
  'daisy',
]);

interface Herd {
  mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  anchors: Float32Array;
  seeds: Float32Array;
  cap: number;
}

function herd(base: BufferGeometry, material: ShaderMaterial, cap: number): Herd {
  const g = new InstancedBufferGeometry();
  for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
  const anchors = new Float32Array(Math.max(1, cap) * 3);
  const seeds = new Float32Array(Math.max(1, cap) * 4);
  g.setAttribute('anchor', new InstancedBufferAttribute(anchors, 3));
  g.setAttribute('cseed', new InstancedBufferAttribute(seeds, 4));
  g.instanceCount = 0;
  const mesh = new Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.userData.noCast = true;
  mesh.visible = false;
  return { mesh, anchors, seeds, cap };
}

/** A raft of ducks or a swan on the water, one sound spot each (one per chunk, not per bird). */
export interface Raft {
  kind: 'duck' | 'swan';
  key: string;
  x: number;
  z: number;
}

/**
 * The swimmers' sound spots (docs/build/cycle-p7a-world-sounds.md): ducks quack now and then
 * where a raft of them paddles, and a swan beats its wings now and then, rarer still. Drowned a
 * little by the rain; the range closes in at the street.
 */
export function critterSoundSpots(rafts: readonly Raft[], q: SpotQuery, damp: number): SoundSpot[] {
  const out: SoundSpot[] = [];
  for (const r of rafts) {
    const duck = r.kind === 'duck';
    out.push({
      key: `critters:${r.key}`,
      sound: duck ? 'ducks-quack' : 'swan-wings',
      x: r.x,
      z: r.z,
      play: 'every',
      every: duck ? [20, 60] : [120, 300],
      gain: (duck ? 0.45 : 0.4) * damp,
      range: spotRange(duck ? 16 : 18, q.distance),
    });
  }
  return out;
}

export function crittersLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let rafts: Raft[] = [];
  let offSpots: (() => void) | null = null;
  let env: WorldEnv | undefined;
  let tiles: SurfaceTiles | null = null;
  let flyers: Herd | null = null;
  let swimmers: Herd | null = null;
  let key = '';
  let lastPick = -Infinity;
  let habitatsRev = 0;

  const flyerMat = (e: WorldEnv) =>
    new ShaderMaterial({
      vertexShader: FLYER_VERT,
      fragmentShader: FLYER_FRAG,
      side: DoubleSide,
      transparent: true,
      depthWrite: true,
      uniforms: { uTime: e.time, uNight: e.night, uSunDir: e.sunDir, uSunColor: e.sunColor, uSky: e.sky },
    });
  const swimMat = (e: WorldEnv) =>
    new ShaderMaterial({
      vertexShader: SWIM_VERT,
      fragmentShader: SWIM_FRAG,
      uniforms: {
        uTime: e.time,
        uNight: e.night,
        uSunDir: e.sunDir,
        uSunColor: e.sunColor,
        uSky: e.sky,
      },
    });

  function setCaps(): void {
    if (!ctx || !env) return;
    const [fc, sc] = CRITTER_CAP[env.critters];
    if ((flyers?.cap ?? 0) === fc && (swimmers?.cap ?? 0) === sc) return;
    const [fly, swim] = [flyers?.mesh.material, swimmers?.mesh.material];
    for (const h of [flyers, swimmers]) {
      if (!h) continue;
      ctx.scene.remove(h.mesh);
      h.mesh.geometry.dispose();
    }
    flyers = swimmers = null;
    key = '';
    // (Low has none: nothing is built for it.)
    if (fc + sc === 0) {
      fly?.dispose();
      swim?.dispose();
      return;
    }
    // (The first picture does without them: what they are drawn from is made in the first moments there are to spare.)
    const made = [flyerMaking, swimmerMaking].map((m) => ctx!.ahead?.has(m) ?? true);
    if (made.includes(false)) return;
    flyers = herd(flyerMaking.get(), fly ?? flyerMat(env), fc);
    swimmers = herd(swimmerMaking.get(), swim ?? swimMat(env), sc);
    ctx.scene.add(flyers.mesh, swimmers.mesh);
  }

  const blooms: Plant[] = [];
  /** A flower that is out on a tile: where its head is, or null. */
  function bloomOn(x: number, z: number, day: number, nth: number): [number, number, number] | null {
    const L = ctx!.mirror.layers;
    blooms.length = 0;
    floraOf(L, swardOf(L)).plantsAt(x, z, blooms);
    let left = nth % 5;
    let found: Plant | null = null;
    for (const p of blooms) {
      const h = HERBS[p.herb]!;
      if (!BLOOMS.has(h.id) || (p.until && day >= p.until) || grown(h.id, day) < 0.7) continue;
      found = p;
      if (left-- <= 0) break;
    }
    return found ? [found.x, HERBS[found.herb]!.tall * found.size * 0.94, found.z] : null;
  }

  /** Places the critters about the view: by chunk, from the habitat scores (or the land), then those of the hives and the lamps. */
  function pick(): void {
    if (!ctx || !env || !tiles || !flyers || !swimmers) return;
    const m = ctx.mirror;
    const { season, hour, day } = env.shown;
    const about = crittersAbout(
      season,
      hour,
      env.wet.value,
      env.frozen.value > 0.5 || env.snow.value > 0.5,
      day,
    );
    const today = yearDay(env.shown);
    const f = env.focus;
    const reach = Math.min(48, Math.max(24, env.detailDistance * 0.45));
    const c0x = Math.max(0, Math.floor((f.x - reach) / CHUNK_SIZE));
    const c1x = Math.min(CHUNKS_PER_SIDE - 1, Math.floor((f.x + reach) / CHUNK_SIZE));
    const c0z = Math.max(0, Math.floor((f.z - reach) / CHUNK_SIZE));
    const c1z = Math.min(CHUNKS_PER_SIDE - 1, Math.floor((f.z + reach) / CHUNK_SIZE));
    let nf = 0;
    let ns = 0;
    const fly = (kind: number, x: number, y: number, z: number, seed: number, a = 0, b = 0): boolean => {
      if (nf >= flyers!.cap) return false;
      flyers!.anchors.set([x, y, z], nf * 3);
      flyers!.seeds.set([kind, seed, a, b], nf * 4);
      nf++;
      return true;
    };
    const swim = (kind: number, x: number, z: number, seed: number, rx: number, rz: number): boolean => {
      if (ns >= swimmers!.cap) return false;
      swimmers!.anchors.set([x, WATER_Y, z], ns * 3);
      swimmers!.seeds.set([kind, seed, rx, rz], ns * 4);
      ns++;
      return true;
    };
    // The rafts on the water and the songbirds near the focus, for the sound.
    const nextRafts: Raft[] = [];
    let birds = 0;
    let bx = 0;
    let bz = 0;
    const chunks: [number, number, number][] = [];
    for (let cz = c0z; cz <= c1z; cz++)
      for (let cx = c0x; cx <= c1x; cx++) {
        const dx = (cx + 0.5) * CHUNK_SIZE - f.x;
        const dz = (cz + 0.5) * CHUNK_SIZE - f.z;
        chunks.push([cx, cz, dx * dx + dz * dz]);
      }
    // Nearest chunks first, so the cap keeps the ones in view.
    chunks.sort((a, b) => a[2] - b[2]);
    tiles.cache(
      c0x * CHUNK_SIZE - 1,
      c0z * CHUNK_SIZE - 1,
      Math.min(MAP_SIZE - 1, (c1x + 1) * CHUNK_SIZE),
      Math.min(MAP_SIZE - 1, (c1z + 1) * CHUNK_SIZE),
    );
    // Those of the lamps and the hives first: they are few, and nobody else can stand in for them.
    if (about.has('moth') || about.has('bat')) {
      const lamps = [...env.lightWriter.discs()]
        .map((d) => ({ d, far: (d.x - f.x) ** 2 + (d.z - f.z) ** 2 }))
        .filter((l) => l.far < reach * reach && l.d.radius >= 1.2)
        .sort((a, b) => a.far - b.far)
        .slice(0, env.critters === 'all' ? 12 : 6);
      lamps.forEach(({ d }, i) => {
        const y = surfaceY(tiles!, d.x, d.z);
        const u = hash2(Math.floor(d.x * 8), Math.floor(d.z * 8), 811);
        if (about.has('moth'))
          for (let k = 0; k < 2 + Math.floor(u * 2); k++) fly(FLY.moth, d.x, y + 0.74, d.z, u + k * 0.217);
        if (about.has('bat') && i % 3 === 0) fly(FLY.bat, d.x, y, d.z, u * 0.7 + 0.1);
      });
    }
    if (about.has('bee'))
      for (const b of m.buildings.values()) {
        if (
          b.def !== 'apiary' ||
          b.stage !== 'built' ||
          Math.abs(b.x - f.x) > reach ||
          Math.abs(b.z - f.z) > reach
        )
          continue;
        for (let k = 0; k < 6; k++) {
          const u = hash2(b.id, k, 821);
          const a = hash2(b.id, k % 3, 823) * 6.283;
          const [x, z] = [b.x + 0.5 + hash2(b.id, k, 827), b.z + 0.5 + hash2(b.id, k, 829)];
          fly(
            FLY.hiveBee,
            x,
            surfaceY(tiles, x, z) + 0.2,
            z,
            u,
            Math.sin(a) * (1.6 + 2 * u),
            Math.cos(a) * (1.6 + 2 * u),
          );
        }
      }
    for (const [cx, cz] of chunks) {
      const scores = m.habitats.get(cz * CHUNKS_PER_SIDE + cx);
      for (let k = 0; k < CRITTER_KINDS.length; k++) {
        const kind = CRITTER_KINDS[k]!;
        const home = HOME[kind];
        if (!about.has(kind) || !home) continue;
        // Before the first habitats pass (or in a fixture), a light share everywhere it suits.
        const score = scores ? Math.max(...home.habitat.map((h) => scores[h] ?? 0)) / 255 : 0.3;
        // Butterflies and songbirds pass through any green chunk now and then; the rest keep to
        // their habitat.
        const floor =
          kind === 'butterfly' || kind === 'glowworm'
            ? 0.5
            : kind === 'songbird' || kind === 'firefly'
              ? 0.35
              : 0;
        const n = Math.round(home.perChunk * Math.min(1, floor + score * 1.6));
        const swims = kind === 'duck' || kind === 'swan' || kind === 'fish';
        const sips = kind === 'butterfly' || kind === 'bee';
        for (let i = 0; i < n; i++) {
          // A seeded tile in the chunk that suits it: open water for swimmers, a flower for those that sip,
          // the water's edge for a dragonfly, dry land for the rest.
          let placed = false;
          for (let tries = 0; tries < (swims ? 9 : 6) && !placed; tries++) {
            const x = cx * CHUNK_SIZE + Math.floor(hash2(cx * 31 + i, cz * 17 + tries, 101 + k) * CHUNK_SIZE);
            const z = cz * CHUNK_SIZE + Math.floor(hash2(cz * 29 + tries, cx * 13 + i, 211 + k) * CHUNK_SIZE);
            const wet = m.water(x, z) > 0;
            if (m.occupant(x, z)) continue;
            const seed = hash2(x, z, 7 + i);
            if (swims) {
              // (No duck swims over the gravel of a shoal or through a stone.)
              const room = wet ? swimRoom(tiles, x, z) : null;
              if (!room) continue;
              if (kind === 'fish') {
                placed = swim(SWIM.fish, room.x, room.z, seed, room.rx, room.rz);
                continue;
              }
              const far = 0.6 + ((seed * 3.7) % 1) * 0.9;
              const [rx, rz] = [Math.min(room.rx, far), Math.min(room.rz, far * 0.8)];
              const swan = kind === 'swan';
              // The first of a raft is a duck, and in spring her brood is behind her; the next a drake.
              placed = swim(swan ? SWIM.swan : i % 2 ? SWIM.drake : SWIM.duck, room.x, room.z, seed, rx, rz);
              if (!placed) continue;
              if (swan)
                swim(SWIM.swan, room.x, room.z, followSeed(seed, 1, Math.max(rx, rz), true) - 0.004, rx, rz);
              const young = swan || i % 2 === 0 ? broodOf(kind, season, day, seed) : 0;
              for (let j = 0; j < young; j++)
                swim(
                  swan ? SWIM.cygnet : SWIM.duckling,
                  room.x,
                  room.z,
                  followSeed(seed, j, Math.max(rx, rz), swan),
                  rx,
                  rz,
                );
              if (i === 0) nextRafts.push({ kind, key: `${kind}:${cx}:${cz}`, x: room.x, z: room.z });
              continue;
            }
            if (wet) continue;
            const [px, pz] = [x + 0.5, z + 0.5];
            if (sips) {
              const at = bloomOn(x, z, today, i);
              // (One in three finds a garden where there is no wild flower.)
              if (!at && (tries < 5 || hash2(x, z, 13) > 0.34)) continue;
              const [ax, ah, az] = at ?? [px, 0.14, pz];
              placed = fly(
                kind === 'bee' ? FLY.bee : FLY.butterfly,
                ax,
                surfaceY(tiles, ax, az) + ah,
                az,
                seed,
                butterflyOf(season, day, seed),
              );
              continue;
            }
            const y = surfaceY(tiles, px, pz);
            if (kind === 'dragonfly') {
              const bank = [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
              ].find(([dx, dz]) => m.water(x + dx!, z + dz!) > 0);
              if (!bank) continue;
              placed = fly(
                FLY.dragonfly,
                px + bank[0]! * 0.8,
                Math.max(y, WATER_Y),
                pz + bank[1]! * 0.8,
                seed,
                Math.floor(seed * 3),
              );
              continue;
            }
            if (kind === 'glowworm') {
              // On the bank of a lane or under a hedge, in the grass.
              const by =
                m.road(x + 1, z) ||
                m.road(x - 1, z) ||
                m.road(x, z + 1) ||
                m.road(x, z - 1) ||
                m.tree(x + 1, z) ||
                m.tree(x, z + 1);
              if (m.road(x, z) || !by) continue;
              placed = fly(FLY.glowworm, x + hash2(x, z, 831), y + 0.05, z + hash2(x, z, 833), seed);
              continue;
            }
            placed = fly(
              kind === 'firefly' ? FLY.firefly : FLY.songbird,
              px,
              y,
              pz,
              seed,
              songbirdOf(season, seed),
            );
            if (kind === 'songbird' && placed && (x - f.x) ** 2 + (z - f.z) ** 2 < 144) {
              birds++;
              bx += px;
              bz += pz;
            }
          }
        }
      }
    }
    tiles.uncache();
    rafts = nextRafts;
    setSongbirds(birds, birds ? bx / birds : 0, birds ? bz / birds : 0);
    for (const [h, n] of [
      [flyers, nf],
      [swimmers, ns],
    ] as const) {
      h.mesh.geometry.instanceCount = n;
      h.mesh.visible = n > 0;
      (h.mesh.geometry.getAttribute('anchor') as InstancedBufferAttribute).needsUpdate = true;
      (h.mesh.geometry.getAttribute('cseed') as InstancedBufferAttribute).needsUpdate = true;
    }
  }

  return {
    id: 'critters',
    motion: 'moving',
    // Fireflies and glow worms glow past the night bloom's threshold (post.ts keeps the bloom live for them).
    glowing() {
      if (!env || !flyers?.mesh.visible) return false;
      const { hour, season, day } = env.shown;
      const about = crittersAbout(season, hour, env.wet.value, env.frozen.value > 0.5, day);
      return about.has('firefly') || about.has('glowworm');
    },
    init(c: LayerContext) {
      ctx = c;
      env = c.env;
      if (!env) return;
      tiles = new SurfaceTiles(c.mirror);
      setCaps();
      offSpots = registerSoundSpots('critters', (q) =>
        flyers?.mesh.visible || swimmers?.mesh.visible
          ? critterSoundSpots(rafts, q, wetDamp(c.mirror.weather.value?.today))
          : [],
      );
    },
    update(change) {
      if (change.seasons) habitatsRev++;
    },
    frame() {
      if (!ctx || !env) return false;
      setCaps();
      if (!flyers || !swimmers || flyers.cap + swimmers.cap === 0 || !env.motion) {
        const was = !!flyers?.mesh.visible || !!swimmers?.mesh.visible;
        if (flyers) flyers.mesh.visible = false;
        if (swimmers) swimmers.mesh.visible = false;
        if (was) setSongbirds(0, 0, 0);
        return was;
      }
      // Pick again when the view moves on a few tiles, the hour or the weather turns, or the
      // habitats change; at most twice a second.
      const { hour, season, day } = env.shown;
      const f = env.focus;
      const k = [
        Math.round(f.x / 6),
        Math.round(f.z / 6),
        Math.floor(hour * 2),
        season,
        day,
        env.critters,
        Math.round(env.wet.value * 4),
        env.frozen.value > 0.5,
        habitatsRev,
      ].join('|');
      const now = performance.now();
      if (k !== key && now - lastPick > 500) {
        key = k;
        lastPick = now;
        pick();
      }
      return flyers.mesh.visible || swimmers.mesh.visible;
    },
    dispose() {
      offSpots?.();
      offSpots = null;
      setSongbirds(0, 0, 0);
      for (const h of [flyers, swimmers]) {
        h?.mesh.geometry.dispose();
        h?.mesh.material.dispose();
      }
    },
  };
}
