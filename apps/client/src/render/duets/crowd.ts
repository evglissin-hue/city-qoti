// Who comes to watch a thing that takes two: a dozen of the town at the most, the nearest first, stood about
// in two loose groups where they can see and are in nobody's way. Worked out from the shared Mirror alone, so
// both screens have the same faces in the same places.
import { MOTION } from '@qoti/art';
import { AgentAnim } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';
import { hash2 } from '../coords';
import { dayOf, isBaby, walkable, type MomentReads } from '../moments';
import { toWorld, type Ground } from './ground';
import type { Player } from './scene';

export interface Watcher {
  id: number;
  x: number;
  z: number;
  heading: number;
  /** A beat of their own, so a crowd does not clap as one. */
  own: number;
}

/** Tiles within which people hear that something is going on. */
const REACH = 26;

/**
 * The watchers for an act worked at `g`: `spots` in the act's own ground (x to the right as its hands face
 * it, z toward them), each looking at `at`, `most` of them. Whoever is in it already is left out.
 */
export function crowd(
  m: Mirror,
  g: Ground,
  spots: readonly (readonly [number, number])[],
  at: readonly [number, number],
  busy: ReadonlySet<number>,
  most = Infinity,
): Watcher[] {
  const near: { id: number; d: number }[] = [];
  for (const r of m.residents.values()) {
    if (busy.has(r.id)) continue;
    const home = m.buildings.get(r.homeId);
    if (!home) continue;
    const d = Math.hypot(home.x - g.x, home.z - g.z);
    // Babies stay in; children come from twice as far as anybody.
    if (d > REACH || isBaby(r, dayOf(m.tick.value))) continue;
    near.push({ id: r.id, d: d * (r.stage === 'child' ? 0.5 : 1) + hash2(r.id, 17, 5) * 6 });
  }
  near.sort((a, b) => a.d - b.d || a.id - b.id);
  const out: Watcher[] = [];
  let k = 0;
  const [lx, lz] = toWorld(g, at[0], at[1]);
  for (const [sx, sz] of spots) {
    const who = near[k];
    if (!who || out.length >= most) break;
    const jx = (hash2(who.id, 3, 71) - 0.5) * 0.16;
    const jz = (hash2(who.id, 5, 73) - 0.5) * 0.16;
    const [x, z] = toWorld(g, sx + jx, sz + jz);
    if (!walkable(m as unknown as MomentReads, x, z)) continue;
    k++;
    out.push({ id: who.id, x, z, heading: Math.atan2(lx - x, lz - z), own: hash2(who.id, 7, 79) });
  }
  return out;
}

/** A watcher as one of an act's people: they stand and look, and clap (or wave) while `claps` says so. */
export function watcher(w: Watcher, claps: (own: number) => boolean): Player {
  const { id, x, z, heading, own } = w;
  return {
    id,
    x,
    z,
    heading,
    pose: () => ({
      x,
      z,
      heading,
      motion: claps(own) ? (own > 0.82 ? MOTION.waveStill : MOTION.clap) : AgentAnim.idle,
      phase: 0,
    }),
  };
}
