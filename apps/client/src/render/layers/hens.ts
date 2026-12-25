import { hen, ShapeBuilder } from '@qoti/art';
import { AGENT_STRIDE } from '@qoti/sim';
import { Euler, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { hash2 } from '../coords';
import { hensOut, type CustomReads, type HenYard } from '../customs';
import { FramePool } from '../pool';
import { groundY, type SurfaceReader } from '../surface';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

/**
 * The hens the town has settled about (render/customs.ts says where): about the lanes all day, or behind
 * their wattle. They peck, look round as if spoken to, walk a few steps for no reason, and scatter when
 * somebody comes through, which is all anybody needs to know about what they cost a cart. By night and in
 * a storm they have gone in. Looks only, on the local clock: no two screens' hens stand quite alike, and
 * nobody has ever minded.
 */
interface Hen {
  yard: HenYard;
  seed: number;
  variant: number;
  x: number;
  z: number;
  heading: number;
  tx: number;
  tz: number;
  mode: 'peck' | 'look' | 'walk' | 'flee';
  timer: number;
  /** The walk's bob and the peck's beat, in radians. */
  phase: number;
  pitch: number;
}

const VARIANTS = 3;
/** Tiles a second, walking and running for it. */
const STROLL = 0.24;
const RUN = 1.5;
/** How near somebody comes before a hen remembers she was going (tiles). */
const SHY = 0.42;
/** Beyond this from the camera a hen is less than a dot (tiles). */
const SEEN = 46;
const SIZE = 1.2;

/** A hen on her own two legs, facing +z. */
function henGeometry(variant: number): BufferGeometry {
  const s = new ShapeBuilder();
  // Her colors come from the first number drawn: white, red, brown.
  let first = true;
  hen(s, 0, 0, Math.PI / 2, () => {
    if (!first) return 0.5;
    first = false;
    return (variant + 0.5) / VARIANTS;
  });
  for (const x of [-0.016, 0.016]) {
    s.box(x - 0.005, -0.012, -0.004, x + 0.005, 0.03, 0.006, 0xd9a441);
    s.box(x - 0.008, -0.012, -0.004, x + 0.008, -0.006, 0.02, 0xd9a441);
  }
  return s.translate(0, 0.012, 0).build();
}

const turnTo = (from: number, to: number, most: number): number => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + Math.max(-most, Math.min(most, d));
};

export interface HensLayer extends RenderLayer {
  readonly count: number;
}

export function hensLayer(): HensLayer {
  let ctx: LayerContext | null = null;
  let blobs: BlobChannel | null = null;
  const pools: FramePool[] = [];
  let hens: Hen[] = [];
  let seen: unknown;
  let dirty = true;
  let clock = 0;
  let lookOut = 0;
  let shown = false;

  const m = new Matrix4();
  const e = new Euler(0, 0, 0, 'YXZ');
  const q = new Quaternion();
  const p = new Vector3();
  const k = new Vector3(SIZE, SIZE, SIZE);
  const cam = new Vector3();

  function collect(): void {
    const was = new Map(hens.map((h) => [h.seed, h]));
    hens = [];
    for (const yard of hensOut(ctx!.mirror as unknown as CustomReads))
      for (let i = 0; i < yard.count; i++) {
        const seed = yard.seed * 97 + i;
        const [x0, z0, x1, z1] = yard.rect;
        const x = x0 + (x1 - x0) * (0.1 + hash2(seed, 1, 3) * 0.8);
        const z = z0 + (z1 - z0) * (0.1 + hash2(seed, 2, 5) * 0.8);
        const had = was.get(seed);
        hens.push(
          had
            ? { ...had, yard }
            : {
                yard,
                seed,
                variant: Math.floor(hash2(seed, 3, 7) * VARIANTS),
                x,
                z,
                heading: hash2(seed, 4, 9) * Math.PI * 2,
                tx: x,
                tz: z,
                mode: 'peck',
                timer: hash2(seed, 5, 11) * 4,
                phase: hash2(seed, 6, 13) * 6,
                pitch: 0,
              },
        );
      }
    if (hens.length > 0 && pools.length === 0)
      for (let v = 0; v < VARIANTS; v++)
        pools.push(new FramePool(ctx!.scene, henGeometry(v), ctx!.figures ?? ctx!.material, 16));
  }

  /** Somewhere else in her yard, `from` and away or anywhere. */
  function aim(h: Hen, dx: number, dz: number, far: number): void {
    const [x0, z0, x1, z1] = h.yard.rect;
    h.tx = Math.min(x1 - 0.06, Math.max(x0 + 0.06, h.x + dx * far));
    h.tz = Math.min(z1 - 0.06, Math.max(z0 + 0.06, h.z + dz * far));
  }

  function decide(h: Hen): void {
    const n = Math.floor(clock * 7 + h.seed);
    const r = hash2(h.seed, n, 17);
    if (r < 0.5) {
      h.mode = 'peck';
      h.timer = 1.5 + hash2(h.seed, n, 19) * 4;
    } else if (r < 0.68) {
      h.mode = 'look';
      h.timer = 0.6 + hash2(h.seed, n, 23) * 1.6;
    } else {
      const a = hash2(h.seed, n, 29) * Math.PI * 2;
      h.mode = 'walk';
      h.timer = 6;
      aim(h, Math.sin(a), Math.cos(a), 0.4 + hash2(h.seed, n, 31) * 1.3);
    }
  }

  /** Whoever is walking or driving by sends the ones in the way out of it. */
  function scatter(): void {
    const a = ctx!.mirror.folk;
    if (!a) return;
    for (const h of hens) {
      if (h.mode === 'flee') continue;
      for (let o = 0; o + AGENT_STRIDE <= a.length; o += AGENT_STRIDE) {
        const dx = h.x - a[o + 1]!;
        const dz = h.z - a[o + 2]!;
        const d = dx * dx + dz * dz;
        if (d > SHY * SHY) continue;
        const len = Math.sqrt(d) || 1;
        // Not straight away from them: a hen goes off at the angle that is most in the way.
        const side = hash2(h.seed, Math.floor(clock), 37) < 0.5 ? 0.6 : -0.6;
        aim(h, dx / len - (dz / len) * side, dz / len + (dx / len) * side, 0.8 + hash2(h.seed, 7, 41) * 0.6);
        h.mode = 'flee';
        h.timer = 1.4;
        break;
      }
    }
  }

  function step(h: Hen, dt: number): number {
    h.timer -= dt;
    let hop = 0;
    if (h.mode === 'walk' || h.mode === 'flee') {
      const dx = h.tx - h.x;
      const dz = h.tz - h.z;
      const left = Math.hypot(dx, dz);
      const speed = h.mode === 'flee' ? RUN : STROLL;
      if (left < 0.03 || h.timer <= 0) {
        h.mode = 'look';
        h.timer = 0.5 + hash2(h.seed, Math.floor(clock), 43);
      } else {
        const go = Math.min(left, speed * dt);
        h.heading = turnTo(h.heading, Math.atan2(dx, dz), dt * (h.mode === 'flee' ? 14 : 5));
        h.x += (dx / left) * go;
        h.z += (dz / left) * go;
        h.phase += dt * (h.mode === 'flee' ? 26 : 11);
        hop = Math.abs(Math.sin(h.phase)) * (h.mode === 'flee' ? 0.05 : 0.008);
      }
      h.pitch += (Math.sin(h.phase * 2) * 0.1 - h.pitch) * Math.min(1, dt * 12);
    } else if (h.mode === 'peck') {
      h.phase += dt * 5;
      // Down, a few quick ones, and up to see who noticed.
      const beat = Math.sin(h.phase * 0.31 + h.seed);
      const want = beat > -0.1 ? 0.62 + Math.sin(h.phase * 2.2) * 0.2 : -0.08;
      h.pitch += (want - h.pitch) * Math.min(1, dt * 9);
      if (h.timer <= 0) decide(h);
    } else {
      h.pitch += (-0.12 - h.pitch) * Math.min(1, dt * 8);
      if (h.timer > 0.4) h.heading += Math.sin(clock * 1.7 + h.seed) * dt * 0.9;
      if (h.timer <= 0) decide(h);
    }
    return hop;
  }

  return {
    id: 'hens',
    motion: 'moving',
    town: true,
    get count() {
      return hens.length;
    },
    init(c) {
      ctx = c;
      blobs = blobChannel(c, 'hens');
    },
    update(change) {
      if (change.full || change.buildings || change.rects.has('road')) dirty = true;
    },
    frame(dt) {
      if (!ctx) return false;
      const { meeting } = ctx.mirror;
      if (dirty || meeting.value !== seen) {
        dirty = false;
        seen = meeting.value;
        collect();
      }
      if (hens.length === 0 && !shown) return false;
      const env = ctx.env;
      const roosting = (env?.night.value ?? 0) > 0.72 || (env?.storm.value ?? 0) > 0.5;
      for (const pl of pools) pl.begin();
      blobs?.begin();
      const step1 = Math.min(dt, 0.1);
      clock += step1;
      lookOut -= dt;
      if (lookOut <= 0) {
        lookOut = 0.2;
        if (!roosting) scatter();
      }
      cam.setFromMatrixPosition(ctx.camera.matrixWorld);
      let drew = 0;
      if (!roosting)
        for (const h of hens) {
          const hop = step(h, step1);
          if (Math.hypot(h.x - cam.x, cam.y, h.z - cam.z) > SEEN) continue;
          const y = groundY(ctx.mirror as unknown as SurfaceReader, h.x, h.z);
          e.set(h.pitch, h.heading, 0);
          m.compose(p.set(h.x, y + hop, h.z), q.setFromEuler(e), k);
          pools[h.variant]!.push(m);
          blobs?.push(h.x, y, h.z, 0.06, 0.075, h.heading);
          drew++;
        }
      for (const pl of pools) pl.finish();
      blobs?.end();
      const was = shown;
      shown = drew > 0;
      return shown || was;
    },
    dispose() {
      for (const pl of pools.splice(0)) pl.dispose();
      hens = [];
      ctx = null;
    },
  };
}
