// How an act is seen off (docs/spec/23-two-at-the-table.md, 8, Afterward): its plate is up, and the two whose
// hands they were walk over and stand either side of it, for as long as anybody looks.
import { MOTION, PLAQUE_FACES } from '@qoti/art';
import { AgentAnim, type Duet } from '@qoti/sim';
import { Matrix4, Vector3 } from 'three';
import type { StageShot } from '../../input/camera';
import type { Mirror } from '../../state/mirror';
import { decorMatrix } from '../kitGeometry';
import type { StagedPose } from '../poses';

/** A plate's middle in the world, and the way it faces (x, z). */
export interface PlateSpot {
  at: [number, number, number];
  out: [number, number];
}

const place = new Matrix4();
const v = new Vector3();

export function plateAt(m: Mirror, id: number, act: string): PlateSpot | null {
  const d = m.decor.get(id);
  const face = PLAQUE_FACES[`plaque-${act}`];
  if (!d || !face) return null;
  decorMatrix(m, d.fx, d.fz, d.rot, place, d.def);
  v.set(...face.at).applyMatrix4(place);
  const at: PlateSpot['at'] = [v.x, v.y, v.z];
  v.set(0, 0, 1).transformDirection(place);
  return { at, out: [v.x, v.z] };
}

/** Ways of reading a plate with whoever is beside it: square on, or from a little to one side of whatever is there. */
export function plateShots(p: PlateSpot): StageShot[] {
  const out: StageShot[] = [];
  for (const far of [1.32, 1.05])
    for (const turn of [0, 0.4, -0.4, 0.75, -0.75]) {
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      const [ox, oz] = [p.out[0] * c + p.out[1] * s, p.out[1] * c - p.out[0] * s];
      out.push({
        eye: [p.at[0] + ox * far, p.at[1] + 0.28, p.at[2] + oz * far],
        look: [p.at[0], p.at[1] - 0.005, p.at[2]],
        ease: 1,
      });
    }
  return out;
}

/** The plate of the act that has just been done, once it stands. */
export function plateOf(m: Mirror, d: Duet): PlateSpot | null {
  const row = m.duets.value?.done.at(-1);
  return row?.act === d.act && row.tile === d.tile && row.plaque ? plateAt(m, row.plaque, d.act) : null;
}

/** Where somebody was when it was done. */
export interface Stood {
  x: number;
  z: number;
  heading: number;
}

/** Tiles a second they walk over at, tiles a pair of steps covers, and how far either side of the plate they stand. */
export const PACE = 0.95;
export const STRIDE = 0.36;
const BESIDE = 0.43;

/** Whether somebody would be standing between a plate and whoever is reading it: they go home first. */
export function inTheLight(p: PlateSpot | null, at: { x: number; z: number }): boolean {
  if (!p) return false;
  const [ox, oz] = p.out;
  const [dx, dz] = [at.x - p.at[0], at.z - p.at[2]];
  const out = dx * ox + dz * oz;
  return out > -0.3 && out < 2 && Math.abs(dx * oz - dz * ox) < 0.95;
}

/** Which side of a plate each of two people ends up on: whichever they are nearer, so nobody crosses. */
export function sidesOf(p: PlateSpot, a: Stood, b: Stood): [-1 | 1, -1 | 1] {
  const along = (s: Stood): number => (s.x - p.at[0]) * p.out[1] - (s.z - p.at[2]) * p.out[0];
  return along(a) <= along(b) ? [-1, 1] : [1, -1];
}

/** Somebody on the way to their side of the plate and then beside it, `t` seconds after setting off. */
export function seeOff(p: PlateSpot, from: Stood, side: -1 | 1, t: number): StagedPose {
  const [ox, oz] = p.out;
  const to = {
    x: p.at[0] + oz * side * BESIDE + ox * 0.03,
    z: p.at[2] - ox * side * BESIDE + oz * 0.03,
  };
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const far = Math.hypot(dx, dz);
  const gone = Math.min(far, Math.max(0, t) * PACE);
  if (far > 0.05 && gone < far)
    return {
      x: from.x + (dx * gone) / far,
      z: from.z + (dz * gone) / far,
      heading: Math.atan2(dx, dz),
      motion: AgentAnim.walk,
      phase: (gone / STRIDE) * Math.PI * 2,
    };
  // Out toward whoever is looking, and a little toward the plate.
  const after = t - far / PACE;
  return {
    ...to,
    heading: Math.atan2(ox, oz) - side * 0.3,
    motion: after > 0.9 && after < 3.6 ? MOTION.waveStill : AgentAnim.idle,
    phase: 0,
  };
}
