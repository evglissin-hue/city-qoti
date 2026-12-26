import {
  fowlMaking,
  HEN_STRIDE,
  newFowlMatrices,
  newFowlPose,
  poseFowl,
  type AnimalLevel,
  type FowlArt,
} from '@qoti/art';
import { AGENT_STRIDE } from '@qoti/sim';
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { hash2 } from '../coords';
import { hensOut, type CustomReads, type HenYard } from '../customs';
import { FramePool } from '../pool';
import { groundY, type SurfaceReader } from '../surface';
import { animalNear } from './animals';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

/**
 * The hens the town has settled about (render/customs.ts says where): about the lanes all day, or behind
 * their wattle. They peck, look round as if spoken to, walk a few steps for no reason, and scatter when
 * somebody comes through, which is all anybody needs to know about what they cost a cart. By night and in
 * a storm they have gone in. Looks only, on the local clock: no two screens' hens stand quite alike, and
 * nobody has ever minded. They are the yard's own hens (kits/fowl.ts), the body with its bent neck and the legs under it.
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
  /** The peck's beat (radians), and how far down her bill is (0 to 1, eased). */
  phase: number;
  down: number;
  /** Her steps (cycles), how much of a walk and how much of a run it is (0 to 1, eased), and the turn of her head. */
  steps: number;
  move: number;
  run: number;
  yaw: number;
}

/** Tiles a second, walking and running for it. */
const STROLL = 0.24;
const RUN = 1.5;
/** How near somebody comes before a hen remembers she was going (tiles). */
const SHY = 0.42;
/** Beyond this from the camera a hen is less than a dot (tiles). */
const SEEN = 46;
const SIZE = 1.2;
/** Her coat in the yard's kit by her variant: white, red, gold. */
const COATS = [1, 0, 3];
/** Her legs go round no faster than this (times a second), whoever is behind her. */
const PATTER = 6.5;

const turnTo = (from: number, to: number, most: number): number => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return from + Math.max(-most, Math.min(most, d));
};

interface Make {
  art: FowlArt;
  level: AnimalLevel;
}

export interface HensLayer extends RenderLayer {
  readonly count: number;
  /** Hens within this many tiles are drawn in the near make; 0 turns it off. */
  setNear(distance: number): void;
}

export function hensLayer(): HensLayer {
  let ctx: LayerContext | null = null;
  let blobs: BlobChannel | null = null;
  /** One a coat and a make, and one of legs a make: a hen's legs are the same whatever she wears. */
  const pools = new Map<string, FramePool>();
  let near = 0;
  let hens: Hen[] = [];
  let seen: unknown;
  let dirty = true;
  let clock = 0;
  let lookOut = 0;
  let shown = false;

  const m = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const up = new Vector3(0, 1, 0);
  const k = new Vector3(SIZE, SIZE, SIZE);
  const cam = new Vector3();
  const pose = newFowlPose();
  const mats = newFowlMatrices();
  /** Whether each coat's hens are drawn near this frame: all of one coat are, when any is (a draw is dearer than a few feathers). */
  const close = COATS.map(() => false);

  function pool(key: string, make: () => BufferGeometry): FramePool {
    let pl = pools.get(key);
    if (!pl) {
      pl = new FramePool(ctx!.scene, make().clone(), ctx!.figures ?? ctx!.material, 16);
      pools.set(key, pl);
      pl.begin();
    }
    return pl;
  }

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
                variant: Math.floor(hash2(seed, 3, 7) * COATS.length),
                x,
                z,
                heading: hash2(seed, 4, 9) * Math.PI * 2,
                tx: x,
                tz: z,
                mode: 'peck',
                timer: hash2(seed, 5, 11) * 4,
                phase: hash2(seed, 6, 13) * 6,
                down: 0,
                steps: hash2(seed, 6, 13),
                move: 0,
                run: 0,
                yaw: 0,
              },
        );
      }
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

  function step(h: Hen, dt: number): void {
    h.timer -= dt;
    let want = 0;
    let going = 0;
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
        going = 1;
        h.steps = (h.steps + Math.min(PATTER * dt, go / (HEN_STRIDE * SIZE * (1 + 1.4 * h.run)))) % 1;
      }
    } else if (h.mode === 'peck') {
      h.phase += dt * 5;
      // Down, a few quick ones, and up to see who noticed.
      const beat = Math.sin(h.phase * 0.31 + h.seed);
      want = beat > -0.1 ? 0.74 + Math.sin(h.phase * 2.2) * 0.26 : 0;
      if (h.timer <= 0) decide(h);
    } else {
      if (h.timer > 0.4) h.heading += Math.sin(clock * 1.7 + h.seed) * dt * 0.9;
      if (h.timer <= 0) decide(h);
    }
    h.down += (want - h.down) * Math.min(1, dt * 11);
    h.move += (going - h.move) * Math.min(1, dt * 9);
    h.run += ((h.mode === 'flee' ? going : 0) - h.run) * Math.min(1, dt * 7);
    // She looks about in jerks: one eye, then the other.
    const glance = Math.floor(clock * 1.6 + h.seed * 0.37);
    const yaw =
      h.mode === 'look' || (h.mode === 'peck' && want === 0) ? (hash2(h.seed, glance, 47) - 0.5) * 2 : 0;
    h.yaw += (yaw - h.yaw) * Math.min(1, dt * 20);
  }

  /** What the hens of a coat are drawn from at a level: the far make while the near one is being made, null while there is neither. */
  function makeOf(variant: number, level: AnimalLevel): Make | null {
    const m = fowlMaking('hen', COATS[variant]!, level);
    if (ctx?.ahead?.has(m) ?? true) return { art: m.get(), level };
    return level === 'near' ? makeOf(variant, 'far') : null;
  }

  function draw(h: Hen, { art, level }: Make, y: number): void {
    const coat = COATS[h.variant]!;
    const stamp = Math.sin(h.steps * Math.PI * 2);
    pose.phase = h.steps;
    pose.move = h.move;
    pose.down = h.down * (1 - h.move);
    pose.yaw = h.yaw * (1 - h.run);
    // Running for it: her neck out ahead, rolling from foot to foot, half of the time off the ground.
    pose.stretch = -0.5 * h.run;
    pose.hop = 0.35 * h.run * Math.abs(stamp);
    pose.roll = 0.16 * h.run * stamp;
    m.compose(p.set(h.x, y, h.z), q.setFromAxisAngle(up, h.heading), k);
    poseFowl(art, pose, m, mats);
    pool(`${coat}:${level}`, () => art.body).push(mats.body, mats.bend.body);
    const legs = pool(`legs:${level}`, () => art.leg);
    legs.push(mats.legs[0], mats.bend.legs[0]);
    legs.push(mats.legs[1], mats.bend.legs[1]);
  }

  return {
    id: 'hens',
    motion: 'moving',
    town: true,
    get count() {
      return hens.length;
    },
    setNear(distance) {
      near = distance;
      ctx?.invalidate();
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
      for (const pl of pools.values()) pl.begin();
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
      if (!roosting) {
        close.fill(false);
        for (const h of hens) {
          step(h, step1);
          if (animalNear(h.x - cam.x, h.z - cam.z, cam.y, near)) close[h.variant] = true;
        }
        const makes = COATS.map((_, v) =>
          hens.some((h) => h.variant === v) ? makeOf(v, close[v] ? 'near' : 'far') : null,
        );
        for (const h of hens) {
          const make = makes[h.variant];
          if (!make || Math.hypot(h.x - cam.x, cam.y, h.z - cam.z) > SEEN) continue;
          const y = groundY(ctx.mirror as unknown as SurfaceReader, h.x, h.z);
          draw(h, make, y);
          blobs?.push(h.x, y, h.z, 0.06, 0.075, h.heading);
          drew++;
        }
      }
      for (const pl of pools.values()) pl.finish();
      blobs?.end();
      const was = shown;
      shown = drew > 0;
      return shown || was;
    },
    coming() {
      if (near <= 0) return [];
      return [...new Set(hens.map((h) => h.variant))].map((v) => {
        const making = fowlMaking('hen', COATS[v]!, 'near');
        return {
          making,
          ready: () => {
            pool(`${COATS[v]!}:near`, () => making.get().body);
            pool('legs:near', () => making.get().leg);
          },
        };
      });
    },
    dispose() {
      for (const pl of pools.values()) pl.dispose();
      pools.clear();
      hens = [];
      ctx = null;
    },
  };
}
