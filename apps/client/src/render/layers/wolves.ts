// The wolf at the forest's edge on the dog's bones (kits/dogs.ts `wolfArt`, dogMotion.ts): a loping trot that gears its
// stride to the speed rather than quickening its feet, the head low and level and the back working under the ruff; and when
// it stands, it stands as wolves do, ears up, looking slowly from one side to the other. The agents layer keeps the wolves'
// places; this poses them and draws them from pools of its own, whose material bends a back and wears fur.
import {
  blendQuadPose,
  dogGait,
  dogGaitFor,
  dogLookFor,
  dogRest,
  dogTurn,
  mixDogLook,
  newDogLook,
  newDogMatrices,
  newDogPose,
  poseDog,
  wolfArt,
  wolfBody,
  wolfMaking,
  WOLF_SCALE,
  WOLF_VARIANTS,
  type DogGait,
} from '@qoti/art';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { CaninePools, type CanineMake } from './caninePools';
import type { LayerContext } from './types';

interface WolfTrack {
  phase: number;
  speed: number;
  /** How fast it is turning (rad a second, eased) and the way it faced; its own clock (seconds). */
  turn: number;
  heading: number;
  clock: number;
  seen: number;
}

/** The loping trot's top cadence (cycles a second): faster than this, the stride lengthens. */
const LOPE: Record<DogGait, number> = { walk: 1.7, trot: 2.2, gallop: 2.6 };

export interface WolfPoser {
  /** Once a frame, before the wolves: also forgets the ones not drawn for a while. */
  begin(ctx: LayerContext | null): void;
  draw(
    id: number,
    x: number,
    y: number,
    z: number,
    heading: number,
    step: number,
    dt: number,
    make: CanineMake,
  ): void;
  finish(): void;
  dispose(): void;
}

export function wolfPoser(): WolfPoser {
  const tracks = new Map<number, WolfTrack>();
  const pools = new Map<number, CaninePools>();
  let ctx: LayerContext | null = null;
  let serial = 0;
  const pose = newDogPose();
  const still = newDogPose();
  const look = newDogLook();
  const alert = newDogLook();
  const mats = newDogMatrices();
  const base = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const size = new Vector3();
  const up = new Vector3(0, 1, 0);
  const poolsOf = (c: LayerContext, v: number): CaninePools => {
    let pl = pools.get(v);
    if (!pl) {
      pl = new CaninePools(
        c.scene,
        c.figures ?? c.material,
        (level) => wolfMaking(v, level),
        () => wolfBody(v),
        (m) => c.ahead?.has(m) ?? true,
      );
      pools.set(v, pl);
    }
    return pl;
  };
  return {
    begin(c) {
      ctx = c;
      serial++;
      if (serial % 120 === 0) for (const [id, t] of tracks) if (serial - t.seen > 120) tracks.delete(id);
      for (const pl of pools.values()) pl.begin();
    },
    draw(id, x, y, z, heading, step, dt, asked) {
      if (!ctx) return;
      const v = id % WOLF_VARIANTS;
      const own = poolsOf(ctx, v);
      const make = own.at(asked);
      if (!make) return;
      const art = wolfArt(v, make === 'near' ? 'near' : 'far');
      const { legs } = art.quad;
      let t = tracks.get(id);
      if (!t) {
        t = { phase: (id * 0.37) % 1, speed: 0, turn: 0, heading, clock: id * 7.3, seen: serial };
        tracks.set(id, t);
      }
      t.seen = serial;
      t.clock += dt;
      const speed = dt > 0 && step < 0.5 ? step / dt : 0;
      t.speed += (speed - t.speed) * Math.min(1, dt * 6);
      const spun = Math.atan2(Math.sin(heading - t.heading), Math.cos(heading - t.heading));
      t.heading = heading;
      t.turn += (Math.max(-4, Math.min(4, dt > 0 ? spun / dt : 0)) - t.turn) * Math.min(1, dt * 5);
      const g = dogGaitFor(legs, t.speed / WOLF_SCALE, LOPE, 'trot');
      t.phase = (t.phase + g.rate * dt) % 1;
      const moving = Math.min(1, t.speed / (1.5 * WOLF_SCALE * legs[0].pivot[1]));
      dogGait(legs, g.gait, t.phase, g.stride, pose);
      dogRest(legs, 'stand', t.clock * 0.3, still);
      blendQuadPose(still, pose, moving, pose);
      dogTurn(pose, 0.07 * t.turn);
      alert.ears = 0.5;
      alert.tailLift = -0.12;
      alert.headYaw = 0.75 * Math.sin(t.clock * 0.55) * Math.abs(Math.sin(t.clock * 0.21));
      alert.headPitch = 0.04 - 0.05 * Math.sin(t.clock * 0.8);
      dogLookFor(g.gait, t.phase, look);
      look.neck += art.carriage.neck;
      look.tailLift += art.carriage.tail;
      // (A wolf at a lope carries its brush still.)
      look.tailYaw *= 0.4;
      look.tailWave *= 0.4;
      look.headYaw += 0.09 * t.turn;
      mixDogLook(alert, look, moving, look);
      q.setFromAxisAngle(up, heading);
      base.compose(p.set(x, y, z), q, size.setScalar(WOLF_SCALE));
      poseDog(art, pose, look, base, mats);
      own.push(make, mats);
    },
    finish() {
      for (const pl of pools.values()) pl.finish();
    },
    dispose() {
      for (const pl of pools.values()) pl.dispose();
      pools.clear();
      tracks.clear();
    },
  };
}
