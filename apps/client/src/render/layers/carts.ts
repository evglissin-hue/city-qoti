// C4E: carts on the lanes (docs/spec/13-ledger.md, Streets and traffic). Carts ride in the agent
// frames as rows with anim AgentAnim.cart and their first load good. Each is drawn as a body in one
// of a few paints, two wheels that turn with the distance covered, the load on the bed, a carter
// standing at the front board and a pony between the shafts whose legs walk in step with the ground
// it covers. The sim moves carts a tile at a time; here they glide on a damped follow and turn at a
// pony's pace, tilting with the slope, so they feel calm and heavy rather than skating.
import {
  animalArt,
  cartBodyGeometry,
  cartLoadGeometry,
  cartWheelGeometry,
  CARTER_SEAT,
  kitById,
  PONY_OFFSET,
  WHEEL_RADIUS,
  WHEEL_X,
  usePatternLocal,
  type AnimalArt,
} from '@qoti/art';
import { content } from '@qoti/content';
import { AGENT_STRIDE, AgentAnim } from '@qoti/sim';
import { footstepSpots } from '../../audio/footsteps';
import { spotRange, wetDamp } from '../../audio/street';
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
import { hash2 } from '../coords';
import { createWorldEnv } from '../env';
import { createWorldMaterial } from '../material';
import { FramePool } from '../pool';
import { animalNear } from './animals';
import { groundY } from '../surface';
import { blobChannel, type BlobChannel } from './blobs';
import type { LayerContext, RenderLayer } from './types';

const VARIANTS = 3;
/** How quickly a cart's drawn position follows the frames (per second), and its fastest turn. */
const FOLLOW = 5;
const TURN_RATE = 2.4;
const CARTERS = ['badger', 'otter', 'rabbit'];

/** P7A: carts heard at once, most (the nearest rolling ones). */
export const MAX_CARTS_HEARD = 3;

/**
 * P7A: the carts' sound spots (docs/build/cycle-p7a-world-sounds.md): the nearest few carts that are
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
  gait: number;
  speed: number;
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
  /** P6G: ponies and carters within this many tiles are drawn in the near make; 0 turns it off. */
  setNear(distance: number): void;
  /** P6G: where a cart is right now, [x, z, yaw] (debug shots). */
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
  const ponyParts: { body: FramePool; head: FramePool; leg: FramePool; art: AnimalArt }[] = [];
  const carters: FramePool[] = [];
  // P6G: the ponies' and the carters' near make, built when a cart first comes that close.
  const nearPonies: ((typeof ponyParts)[number] | undefined)[] = [];
  const nearCarters: (FramePool | undefined)[] = [];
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

  function nearPony(v: number): (typeof ponyParts)[number] {
    let pp = nearPonies[v];
    if (!pp) {
      const art = animalArt('pony', v, 'near');
      const mat = material ?? ctx!.material;
      pp = {
        art,
        body: new FramePool(ctx!.scene, art.body.clone(), mat),
        head: new FramePool(ctx!.scene, art.head.clone(), mat),
        leg: new FramePool(ctx!.scene, art.leg.clone(), mat),
      };
      nearPonies[v] = pp;
    }
    return pp;
  }

  /** P6G: the carter at the near make (the resident kit's near figure, its small things all there). */
  function nearCarter(i: number): FramePool {
    let c = nearCarters[i];
    if (!c) {
      const g = kitById
        .get('resident')!
        .build({ params: { species: CARTERS[i]!, look: 41 + i * 13, level: 'near' } });
      c = new FramePool(ctx!.scene, g.scale(1.3, 1.3, 1.3), material ?? ctx!.material);
      nearCarters[i] = c;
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
    for (const pp of ponyParts) {
      pp.body.begin();
      pp.head.begin();
      pp.leg.begin();
    }
    for (const c of carters) c.begin();
    for (const pp of nearPonies) {
      pp?.body.begin();
      pp?.head.begin();
      pp?.leg.begin();
    }
    for (const c of nearCarters) c?.begin();
    camPos.setFromMatrixPosition(ctx.camera.matrixWorld);
    for (const pl of loads.values()) pl.begin();
    wheels.begin();
    drawn = 0;
    const follow = 1 - Math.exp(-dt * FOLLOW);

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
      t.heading += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, turn));
      t.wheel += dist / WHEEL_RADIUS;

      const h = t.heading;
      const fx = Math.sin(h);
      const fz = Math.cos(h);
      const cy = groundY(mirror, t.x, t.z);
      const ponyX = t.x + fx * PONY_OFFSET[2];
      const ponyZ = t.z + fz * PONY_OFFSET[2];
      const py = groundY(mirror, ponyX, ponyZ);
      const pitch = -Math.atan2(py - cy, PONY_OFFSET[2]);

      const v = t.variant;
      const close = animalNear(t.x - camPos.x, t.z - camPos.z, camPos.y, near);
      const pony = close ? nearPony(v) : ponyParts[v]!;
      const art = pony.art;
      t.gait += (dist / art.stride) * Math.PI * 2;
      const walking = t.speed > 0.05;
      const bob = walking ? Math.abs(Math.sin(t.gait)) * 0.018 : Math.sin(clock * 1.3 + id) * 0.003;

      // The cart: body, wheels, load and the carter on the board.
      e.set(pitch, h, 0);
      q.setFromEuler(e);
      p.set(t.x, cy + bob * 0.3, t.z);
      base.compose(p, q, one);
      bodies[v]!.push(base);
      for (const wx of [-WHEEL_X, WHEEL_X]) wheels.push(at(base, wx, WHEEL_RADIUS, 0, t.wheel, m));
      if (carry > 0) loadPool(carry - 1)?.push(base);
      const who = Math.floor(hash2(id, 9, 3) * carters.length);
      (close ? nearCarter(who) : carters[who]!).push(
        at(base, CARTER_SEAT[0], CARTER_SEAT[1] - 0.06 + bob * 0.5, CARTER_SEAT[2], 0, m),
      );

      // The pony: legs in diagonal pairs, the head nodding with the step.
      e.set(0, h, 0);
      q.setFromEuler(e);
      p.set(ponyX, py, ponyZ);
      base.compose(p, q, one);
      pony.body.push(at(base, 0, bob, 0, 0, m));
      const nod = walking ? Math.sin(t.gait * 2) * 0.06 : Math.sin(clock * 0.7 + id) * 0.05;
      const [nx0, ny0, nz0] = art.neck;
      at(base, nx0, ny0 + bob, nz0, nod, m);
      pony.head.push(m.multiply(part.makeTranslation(-nx0, -ny0, -nz0)));
      art.hips.forEach(([hx, hy, hz], i) => {
        const diag = i === 0 || i === 3 ? 0 : Math.PI;
        const swing = walking ? Math.sin(t.gait + diag) * 0.45 : 0;
        pony.leg.push(at(base, hx, hy + bob, hz, swing, m));
      });
      // V1C: one long soft blob under the cart and its pony (render/layers/blobs.ts).
      blobs?.push(
        (t.x + ponyX) / 2,
        (cy + py) / 2,
        (t.z + ponyZ) / 2,
        0.26,
        0.2 + Math.abs(PONY_OFFSET[2]) * 0.55,
        h,
      );
      drawn++;
    }
    blobs?.end();

    for (const pl of bodies) pl.finish();
    for (const pp of ponyParts) {
      pp.body.finish();
      pp.head.finish();
      pp.leg.finish();
    }
    for (const c of carters) c.finish();
    for (const pp of nearPonies) {
      pp?.body.finish();
      pp?.head.finish();
      pp?.leg.finish();
    }
    for (const c of nearCarters) c?.finish();
    for (const pl of loads.values()) pl.finish();
    wheels.finish();
    if (serial % 120 === 0) for (const [id, t] of tracks) if (t.seen < serial - 600) tracks.delete(id);
    return drawn > 0;
  }

  return {
    id: 'carts',
    motion: 'moving',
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
      // V2X: a carts-only twin of the shared kit material, its patterns laid from local position so
      // wood grain, paint, iron and cloth ride along instead of sliding. It reads the same env
      // uniforms (season, snow, sway, night, lamp light, wall AO, patterns), which is how the
      // shared one follows the look; the renderer never pushes hooks to a single material.
      const mat = createWorldMaterial(c.env ?? createWorldEnv(new PerspectiveCamera()));
      usePatternLocal(mat);
      material = mat;
      blobs = blobChannel(c, 'carts');
      for (let v = 0; v < VARIANTS; v++) {
        bodies.push(new FramePool(c.scene, cartBodyGeometry(v), mat));
        const art = animalArt('pony', v);
        ponyParts.push({
          art,
          body: new FramePool(c.scene, art.body.clone(), mat),
          head: new FramePool(c.scene, art.head.clone(), mat),
          leg: new FramePool(c.scene, art.leg.clone(), mat),
        });
      }
      wheels = new FramePool(c.scene, cartWheelGeometry(), mat);
      // P7A: the carts' wheels and hooves, and (the agent frames being read here) the footsteps.
      const damp = () => wetDamp(c.mirror.weather.value?.today);
      offSpots.push(
        registerSoundSpots('carts', (q) => cartSoundSpots(tracks, serial, damp(), q)),
        registerSoundSpots('footsteps', (q) =>
          footstepSpots(
            c.mirror.agents.latest,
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
    dispose() {
      for (const off of offSpots.splice(0)) off();
      for (const pl of bodies) pl.dispose();
      for (const pp of ponyParts) {
        pp.body.dispose();
        pp.head.dispose();
        pp.leg.dispose();
      }
      for (const c of carters) c.dispose();
      for (const pp of nearPonies) {
        pp?.body.dispose();
        pp?.head.dispose();
        pp?.leg.dispose();
      }
      for (const c of nearCarters) c?.dispose();
      for (const pl of loads.values()) pl.dispose();
      wheels?.dispose();
      material?.dispose();
      material = null;
    },
  };
}
