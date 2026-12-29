// Carts on the lanes (docs/spec/13-ledger.md, Streets and traffic). Carts ride in the agent
// frames as rows with anim AgentAnim.cart and their first load good. Each is drawn as a body in one
// of a few paints, two wheels that turn with the distance covered, the load on the bed, a carter
// standing at the front board and a pony between the shafts whose legs walk in step with the ground
// it covers. The sim moves carts a tile at a time; here they glide on a damped follow and turn at a
// pony's pace, tilting with the slope, so they feel calm and heavy rather than skating.
// The pony on jointed legs at a walk, a trot or a canter in time with the cart's speed (packages/art/src/cartGait.ts),
// her feet kept where they were put down, leaning into the collar while she pulls; at rest she stands as she stopped,
// a hind foot on its toe, an ear at the flies (packages/art/src/stockMotion.ts).
import {
  animalMaking,
  cartBodyGeometry,
  cartLoadGeometry,
  cartWheelGeometry,
  CARTER_SEAT,
  cartGait,
  cartStrides,
  kitById,
  Making,
  newFooting,
  newQuadPose,
  newStockLook,
  newStockMatrices,
  newStockMood,
  PONY_OFFSET,
  poseFarmBeast,
  quadSolve,
  stockCycles,
  stockLook,
  stockStep,
  WHEEL_RADIUS,
  WHEEL_X,
  type AnimalLevel,
  type CartGaitName,
  type CartStrides,
  type Footing,
  type Steps,
} from '@qoti/art';
import { content } from '@qoti/content';
import { AGENT_STRIDE, AgentAnim } from '@qoti/sim';
import { footstepSpots } from '../../audio/footsteps';
import { spotRange, wetDamp } from '../../audio/street';
import { customIn } from '../../state/settled';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../soundSpots';
import {
  Euler,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type MeshLambertMaterial,
} from 'three';
import { AgentPlayback } from '../agentPlayback';
import type { Coming } from '../ahead';
import { hash2 } from '../coords';
import { createWorldEnv } from '../env';
import { createFigureMaterial } from '../material';
import { FramePool } from '../pool';
import { animalNear, eachPool, pushBeast, quadPools, walkStride, type QuadPools } from './animals';
import { groundY } from '../surface';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

const VARIANTS = 3;
/** How quickly a cart's drawn position follows the frames (per second), and its fastest turn. */
const FOLLOW = 5;
const TURN_RATE = 2.4;
/** How far off the middle of the lane a cart keeps where it has been asked to (tiles). */
const VERGE = 0.21;
const CARTERS = ['badger', 'otter', 'rabbit'];

/** Carts heard at once, most (the nearest rolling ones). */
export const MAX_CARTS_HEARD = 3;

/**
 * The carts' sound spots (docs/build/cycle-p7a-world-sounds.md): the nearest few carts that are
 * rolling, each a loop of its wheels and its pony's hooves where it is drawn.
 */
export function cartSoundSpots(
  tracks: ReadonlyMap<number, Readonly<CartTrack>>,
  serial: number,
  damp: number,
  q: SpotQuery,
): SoundSpot[] {
  const range = spotRange(12, q.distance);
  const near: [number, number, Readonly<CartTrack>][] = [];
  for (const [id, t] of tracks) {
    if (t.seen < serial - 1 || t.speed <= 0.05) continue;
    const d = (t.x - q.x) ** 2 + (t.z - q.z) ** 2;
    if (d <= range * range) near.push([d, id, t]);
  }
  near.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return near.slice(0, MAX_CARTS_HEARD).map(([, id, t]) => ({
    key: `carts:${id}`,
    sound: 'cart-roll',
    x: t.x,
    z: t.z,
    play: 'loop' as const,
    gain: 0.4 * damp,
    range,
  }));
}

export interface CartTrack {
  x: number;
  z: number;
  heading: number;
  wheel: number;
  /** The pony's step: P11H counts it in cycles of its gait. */
  gait: number;
  speed: number;
  /** How far going has taken over from standing (0 to 1), and how fast she goes at more than a walk. */
  move?: number;
  run?: number;
  /** Her gait, the one before it and how far this one has taken over. */
  pace?: CartGaitName;
  was?: CartGaitName;
  fade?: number;
  stride?: number;
  /** A hind foot resting on its toe, and her feet where they stand. */
  cock?: number;
  feet?: Footing;
  /** How a cycle of her step goes: tiles forward, and radians round. */
  ahead?: number;
  turn?: number;
  seen: number;
  variant: number;
}

function angleDelta(a: number, b: number): number {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export interface CartsLayer extends RenderLayer {
  /** Carts drawn last frame. */
  readonly drawn: number;
  /** Where each cart is drawn (tiles, heading), for walkers stepping aside; `seen` is a frame count. */
  readonly tracks: ReadonlyMap<number, Readonly<CartTrack>>;
  /** The frame count that `seen` is measured against: a cart with `seen >= serial - 1` is current. */
  readonly serial: number;
  /** The carts-only kit material (patterns laid from local position), or null before init. */
  readonly material: MeshLambertMaterial | null;
  /** Ponies and carters within this many tiles are drawn in the near make; 0 turns it off. */
  setNear(distance: number): void;
  /** Where a cart is right now, [x, z, yaw] (debug shots). */
  spots(): Record<string, number[]>;
}

export function cartsLayer(): CartsLayer {
  let ctx: LayerContext | null = null;
  let material: MeshLambertMaterial | null = null;
  let blobs: BlobChannel | null = null;
  const playback = new AgentPlayback();
  let lastLatest: Float32Array | null = null;
  const tracks = new Map<number, CartTrack>();
  const bodies: FramePool[] = [];
  /** The ponies by their making: far, and near once one has been made (render/ahead.ts). */
  const ponies = new Map<Making, QuadPools>();
  const carters: FramePool[] = [];
  // The pony this frame: her pose, what she is about, and her parts.
  const pose = newQuadPose();
  const mood = newStockMood();
  const look = newStockLook();
  const parts = newStockMatrices();
  const place = { x: 0, z: 0, heading: 0, size: 1 };
  const strides: CartStrides = { walk: 0, trot: 0, canter: 0 };
  /** The carters' near make, and its making: the resident kit's near figure, its small things all there. */
  const nearCarters: (FramePool | undefined)[] = [];
  const carterMakings = CARTERS.map(
    (species, i) =>
      new Making(`carter ${species}`, function* (): Steps<BufferGeometry> {
        yield;
        return kitById.get('resident')!.build({ params: { species, look: 41 + i * 13, level: 'near' } });
      }),
  );
  let near = 0;
  const camPos = new Vector3();
  let wheels: FramePool | null = null;
  const loads = new Map<number, FramePool>();
  let serial = 0;
  let drawn = 0;
  let clock = 0;
  const offSpots: (() => void)[] = [];

  const m = new Matrix4();
  const base = new Matrix4();
  const part = new Matrix4();
  const q = new Quaternion();
  const e = new Euler(0, 0, 0, 'YXZ');
  const p = new Vector3();
  const one = new Vector3(1, 1, 1);

  /** Whether a make can be drawn (where nobody makes them ahead, it is made where it is wanted). */
  const has = (m: Making): boolean => ctx?.ahead?.has(m) ?? true;

  /** A pony's pools, or her far make's while the near one is being made; null while there is neither. */
  function ponyFor(v: number, level: AnimalLevel): QuadPools | null {
    const making = animalMaking('pony', v, level);
    let pp = ponies.get(making);
    if (!pp) {
      if (!has(making)) return level === 'near' ? ponyFor(v, 'far') : null;
      pp = quadPools(ctx!.scene, making.get(), material ?? ctx!.material, level);
      ponies.set(making, pp);
      eachPool(pp, (pl) => pl.begin());
    }
    return pp;
  }

  function carterFor(i: number, close: boolean): FramePool {
    if (!close) return carters[i]!;
    let c = nearCarters[i];
    if (!c) {
      const making = carterMakings[i]!;
      if (!has(making)) return carters[i]!;
      c = new FramePool(ctx!.scene, making.get().scale(1.3, 1.3, 1.3), material ?? ctx!.material);
      nearCarters[i] = c;
      c.begin();
    }
    return c;
  }

  function loadPool(good: number): FramePool | null {
    if (!ctx) return null;
    let pl = loads.get(good);
    if (!pl) {
      const id = content.goods[good]?.id ?? '';
      pl = new FramePool(ctx.scene, cartLoadGeometry(id), material ?? ctx.material);
      loads.set(good, pl);
    }
    return pl;
  }

  /** Composes base * translate(v) * rotateX(angle) into m. */
  function at(b: Matrix4, x: number, y: number, z: number, rx: number, out: Matrix4): Matrix4 {
    e.set(rx, 0, 0);
    q.setFromEuler(e);
    p.set(x, y, z);
    part.compose(p, q, one);
    return out.multiplyMatrices(b, part);
  }

  function draw(dt: number): boolean {
    if (!ctx || !wheels) return false;
    clock += dt;
    const mirror = ctx.mirror;
    const ag = mirror.agents;
    if (ag.latest !== lastLatest) {
      lastLatest = ag.latest;
      playback.push(ag.t, ag.latest);
    }
    playback.advance(dt);
    serial++;
    const sample = playback.sample();
    const L = sample?.b.data ?? ag.latest;
    const P = sample?.a.data ?? ag.latest;
    const prevIndex = sample?.a.index;
    const alpha = sample?.alpha ?? 0;
    for (const pl of bodies) pl.begin();
    blobs?.begin();
    for (const pp of ponies.values()) eachPool(pp, (pl) => pl.begin());
    for (const c of carters) c.begin();
    for (const c of nearCarters) c?.begin();
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    for (const pl of loads.values()) pl.begin();
    wheels.begin();
    drawn = 0;
    const follow = 1 - Math.exp(-dt * FOLLOW);
    const verge = customIn(mirror, 'carts-keep-to-the-edge') ? VERGE : 0;

    for (let o = 0; o + AGENT_STRIDE <= L.length; o += AGENT_STRIDE) {
      if (L[o + 5] !== AgentAnim.cart) continue;
      const id = L[o]!;
      let x = L[o + 1]!;
      let z = L[o + 2]!;
      let heading = L[o + 4]!;
      const carry = L[o + 6]!;
      const po = prevIndex?.get(id);
      if (po !== undefined) {
        const px = P[po + 1]!;
        const pz = P[po + 2]!;
        x = px + (x - px) * alpha;
        z = pz + (z - pz) * alpha;
        heading = P[po + 4]! + angleDelta(P[po + 4]!, heading) * alpha;
      }
      let t = tracks.get(id);
      if (!t || t.seen < serial - 30) {
        t = {
          x,
          z,
          heading,
          wheel: 0,
          gait: 0,
          speed: 0,
          seen: serial,
          variant: Math.floor(hash2(id, 5, 11) * VARIANTS),
        };
        tracks.set(id, t);
      }
      const nx = t.x + (x - t.x) * follow;
      const nz = t.z + (z - t.z) * follow;
      const dx = nx - t.x;
      const dz = nz - t.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      t.x = nx;
      t.z = nz;
      t.seen = serial;
      t.speed += ((dt > 0 ? dist / dt : 0) - t.speed) * Math.min(1, dt * 4);
      // Face the way it is rolling when it rolls, else the frame's heading; turn at a pony's pace.
      const want = dist > 0.0005 ? Math.atan2(dx, dz) : heading;
      const turn = angleDelta(t.heading, want);
      const was = t.heading;
      t.heading += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, turn));
      t.wheel += dist / WHEEL_RADIUS;

      const h = t.heading;
      const fx = Math.sin(h);
      const fz = Math.cos(h);
      // Where the town has settled that wheels keep to the edge, each keeps to its right.
      const cx = t.x - fz * verge;
      const cz = t.z + fx * verge;
      const cy = groundY(mirror, cx, cz);
      const ponyX = cx + fx * PONY_OFFSET[2];
      const ponyZ = cz + fz * PONY_OFFSET[2];
      const py = groundY(mirror, ponyX, ponyZ);
      const pitch = -Math.atan2(py - cy, PONY_OFFSET[2]);

      const v = t.variant;
      const close = animalNear(cx - camPos.x, cz - camPos.z, camPos.y, near);
      const pony = ponyFor(v, close ? 'near' : 'far');
      // (No cart comes by without its pony.)
      if (!pony) continue;
      const art = pony.art;
      const legs = art.quad!.legs;
      // A walk while slow, a trot once the walk would hurry past a pony's pace, a canter once
      // the trot would beat past three a second (packages/art/src/cartGait.ts); each stride follows
      // the speed within the legs' reach so the feet stay planted, and a change of gait blends.
      const rolling = t.speed > 0.05;
      const walkS = walkStride(art);
      const gait = cartGait(legs, walkS, t.speed);
      if (gait !== (t.pace ?? 'walk')) {
        t.was = t.pace ?? 'walk';
        t.fade = 0;
      }
      t.pace = gait;
      const ease = (v: number | undefined, to: number, rate: number): number =>
        (v ?? 0) + (to - (v ?? 0)) * Math.min(1, dt * rate);
      t.fade = Math.min(1, (t.fade ?? 1) + dt / 0.45);
      t.move = ease(t.move, rolling ? 1 : 0, 4);
      t.run = ease(t.run, gait === 'walk' ? 0 : gait === 'trot' ? 0.6 : 1, 2.5);
      const stride = (t.stride = ease(
        t.stride ?? walkS,
        cartStrides(legs, walkS, t.speed, strides)[gait],
        6,
      ));
      const cycles = stockCycles(legs, stride, dist, t.heading - was);
      t.gait += cycles;
      if (cycles > 1e-5) {
        t.turn = ease(t.turn, Math.max(-2, Math.min(2, (t.heading - was) / cycles)), 10);
        t.ahead = ease(t.ahead ?? stride, Math.min(stride, dist / cycles), 10);
      }
      t.cock = ease(t.cock, t.move < 0.1 && Math.sin(clock * 0.06 + id * 1.7) > 0.1 ? 1 : 0, 1.3);
      const bob = rolling
        ? Math.abs(Math.sin(t.gait * Math.PI * 2)) * 0.018
        : Math.sin(clock * 1.3 + id) * 0.003;

      // The cart: body, wheels, load and the carter on the board.
      e.set(pitch, h, 0);
      q.setFromEuler(e);
      p.set(cx, cy + bob * 0.3, cz);
      base.compose(p, q, one);
      bodies[v]!.push(base);
      for (const wx of [-WHEEL_X, WHEEL_X]) wheels.push(at(base, wx, WHEEL_RADIUS, 0, t.wheel, m));
      if (carry > 0) loadPool(carry - 1)?.push(base);
      const who = Math.floor(hash2(id, 9, 3) * carters.length);
      carterFor(who, close).push(
        at(base, CARTER_SEAT[0], CARTER_SEAT[1] - 0.06 + bob * 0.5, CARTER_SEAT[2], 0, m),
      );

      // The pony: her head low and nodding with the step while she pulls, up and idling at rest.
      e.set(0, h, 0);
      q.setFromEuler(e);
      p.set(ponyX, py, ponyZ);
      base.compose(p, q, one);
      place.x = ponyX;
      place.z = ponyZ;
      place.heading = h;
      t.feet ??= newFooting();
      stockStep(
        legs,
        {
          kind: 'pony',
          gait,
          was: t.was,
          fade: t.fade,
          stride,
          phase: t.gait,
          move: t.move,
          clock,
          seed: id,
          cock: t.cock,
          footing: t.feet,
          place,
          ahead: t.ahead ?? stride,
          turn: t.turn,
          dt,
          pace: dt > 0 ? cycles / dt : 0,
        },
        pose,
      );
      // Leaning into the collar: the body a touch nose down while it pulls.
      pose.pitch += 0.035 * t.move;
      quadSolve(legs, pose);
      mood.move = t.move;
      mood.run = t.run * t.move;
      mood.phase = t.gait;
      stockLook(art, 'pony', mood, clock, id, look);
      look.neck += 0.09 * t.move * (1 - t.run);
      poseFarmBeast(art, pose, look, base, parts);
      const dx0 = ponyX - camPos.x;
      const dz0 = ponyZ - camPos.z;
      const far2 = dx0 * dx0 + dz0 * dz0 + (py - camPos.y) * (py - camPos.y);
      const detail = ctx.env?.detailDistance ?? 80;
      pushBeast(pony, parts, far2 < detail * detail ? 'jointed' : 'whole');
      // One long soft blob under the cart and its pony (render/layers/blobs.ts).
      blobs?.push(
        (cx + ponyX) / 2,
        (cy + py) / 2,
        (cz + ponyZ) / 2,
        0.26,
        0.2 + Math.abs(PONY_OFFSET[2]) * 0.55,
        h,
      );
      drawn++;
    }
    blobs?.end();

    for (const pl of bodies) pl.finish();
    for (const pp of ponies.values()) eachPool(pp, (pl) => pl.finish());
    for (const c of carters) c.finish();
    for (const c of nearCarters) c?.finish();
    for (const pl of loads.values()) pl.finish();
    wheels.finish();
    if (serial % 120 === 0) for (const [id, t] of tracks) if (t.seen < serial - 600) tracks.delete(id);
    return drawn > 0;
  }

  return {
    id: 'carts',
    motion: 'moving',
    town: true,
    setNear(distance) {
      near = distance;
      ctx?.invalidate();
    },
    spots() {
      const out: Record<string, number[]> = {};
      for (const t of tracks.values()) if (t.seen >= serial - 1) out.cart ??= [t.x, t.z, t.heading + 2.2];
      return out;
    },
    get drawn() {
      return drawn;
    },
    tracks,
    get material() {
      return material;
    },
    get serial() {
      return serial;
    },
    init(c) {
      ctx = c;
      // A carts-only figure material: an ink edge of its own, and patterns laid from local position,
      // so wood grain, paint, iron and cloth ride along instead of sliding. It reads the same env
      // uniforms (season, snow, sway, night, lamp light, wall AO, patterns) as the shared one, which
      // is how that follows the look; the renderer never pushes hooks to a single material.
      const mat = createFigureMaterial(c.env ?? createWorldEnv(new PerspectiveCamera()));
      material = mat;
      blobs = blobChannel(c, 'carts');
      for (let v = 0; v < VARIANTS; v++) {
        bodies.push(new FramePool(c.scene, cartBodyGeometry(v), mat));
      }
      wheels = new FramePool(c.scene, cartWheelGeometry(), mat);
      // The carts' wheels and hooves, and (the agent frames being read here) the footsteps.
      // (Nobody is heard walking through a pause.)
      const damp = () => wetDamp(c.mirror.weather.value?.today);
      const held = () => (c.env?.town.rate ?? 1) < 0.5;
      offSpots.push(
        registerSoundSpots('carts', (q) => (held() ? [] : cartSoundSpots(tracks, serial, damp(), q))),
        registerSoundSpots('footsteps', (q) =>
          held()
            ? []
            : footstepSpots(
                c.mirror.folk,
                c.mirror,
                (c.env?.snow.value ?? 0) > 0.5 || c.mirror.weather.value?.today === 'snow',
                damp(),
                q,
              ),
        ),
      );
      const resident = kitById.get('resident');
      CARTERS.forEach((species, i) => {
        const g: BufferGeometry | undefined = resident?.build({ params: { species, look: 41 + i * 13 } });
        if (g) carters.push(new FramePool(c.scene, g.scale(1.3, 1.3, 1.3), mat));
      });
    },
    update() {},
    frame(dt) {
      return draw(dt);
    },
    coming() {
      if (near <= 0) return [];
      // The ponies and the carters of the carts there are.
      const out = new Map<Making, Coming>();
      for (const [id, t] of tracks) {
        const pony = animalMaking('pony', t.variant, 'near');
        out.set(pony, { making: pony, ready: () => void ponyFor(t.variant, 'near') });
        const who = Math.floor(hash2(id, 9, 3) * carters.length);
        const carter = carterMakings[who];
        if (carter) out.set(carter, { making: carter, ready: () => void carterFor(who, true) });
      }
      return [...out.values()];
    },
    dispose() {
      for (const off of offSpots.splice(0)) off();
      for (const pl of bodies) pl.dispose();
      for (const pp of ponies.values()) eachPool(pp, (pl) => pl.dispose());
      ponies.clear();
      for (const c of carters) c.dispose();
      for (const c of nearCarters) c?.dispose();
      for (const pl of loads.values()) pl.dispose();
      wheels?.dispose();
      material?.dispose();
      material = null;
    },
  };
}
