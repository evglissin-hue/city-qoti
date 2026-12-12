// P11G: the wolf at the forest's edge on the dog's bones (kits/dogs.ts `wolfArt`, dogMotion.ts): its
// body (the head and the tail on it) one piece, the legs jointed near and one piece further, in a
// loping trot that gears its stride to the speed rather than quickening its feet. The agents layer
// keeps the wolves' place and pools; this only poses them.
import {
  blendQuadPose,
  dogGait,
  dogRest,
  dogGaitFor,
  newDogLook,
  newDogMatrices,
  newQuadPose,
  poseDog,
  wolfArt,
  wolfBody,
  WOLF_SCALE,
  type DogGait,
} from '@qoti/art';
import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';

/** Pushes a matrix into the agents layer's pool by key, made on first use. */
export type WolfPush = (key: string, make: () => BufferGeometry, m: Matrix4) => void;

interface WolfTrack {
  phase: number;
  speed: number;
  seen: number;
}

/** The loping trot's top cadence (cycles a second): faster than this, the stride lengthens. */
const LOPE: Record<DogGait, number> = { walk: 1.7, trot: 2.2, gallop: 2.6 };

export function wolfPoser(): {
  draw(
    push: WolfPush,
    id: number,
    x: number,
    y: number,
    z: number,
    heading: number,
    step: number,
    dt: number,
    legs: 'jointed' | 'whole' | 'none',
  ): void;
  sweep(): void;
} {
  const tracks = new Map<number, WolfTrack>();
  let serial = 0;
  const pose = newQuadPose();
  const still = newQuadPose();
  const look = newDogLook();
  const mats = newDogMatrices();
  const base = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const one = new Vector3(1, 1, 1);
  const up = new Vector3(0, 1, 0);
  return {
    draw(push, id, x, y, z, heading, step, dt, legs) {
      const v = id % 3;
      const art = wolfArt(v, 'far');
      let t = tracks.get(id);
      if (!t) {
        t = { phase: (id * 0.37) % 1, speed: 0, seen: serial };
        tracks.set(id, t);
      }
      t.seen = serial;
      const speed = dt > 0 && step < 0.5 ? step / dt : 0;
      t.speed += (speed - t.speed) * Math.min(1, dt * 6);
      const g = dogGaitFor(art.quad.legs, t.speed / WOLF_SCALE, LOPE, 'trot');
      t.phase = (t.phase + g.rate * dt) % 1;
      const moving = Math.min(1, t.speed / (1.5 * WOLF_SCALE * art.quad.legs[0].pivot[1]));
      dogGait(art.quad.legs, g.gait, t.phase, g.stride, pose);
      dogRest(art.quad.legs, 'stand', 0, still);
      blendQuadPose(still, pose, moving, pose);
      look.headPitch = 0.12;
      q.setFromAxisAngle(up, heading);
      base.compose(p.set(x, y, z), q, one.setScalar(WOLF_SCALE));
      poseDog(art, pose, look, base, mats);
      push(`wolf:body:${v}`, () => wolfBody(v), mats.body);
      const limbs = art.quad.limbs;
      if (legs === 'jointed')
        for (let i = 0; i < 4; i++) {
          push(`wolf:upper:${v}`, () => limbs.upperFore, mats.upper[i]!);
          push(`wolf:lower:${v}`, () => limbs.lower, mats.lower[i]!);
        }
      else if (legs === 'whole')
        for (let i = 0; i < 4; i++) push(`wolf:whole:${v}`, () => limbs.whole, mats.whole[i]!);
    },
    /** Once a frame, after the wolves: forgets the ones not drawn for a while. */
    sweep() {
      serial++;
      if (serial % 120 === 0) for (const [id, t] of tracks) if (serial - t.seen > 120) tracks.delete(id);
    },
  };
}
