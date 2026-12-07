// P7A: footsteps at street level (docs/build/cycle-p7a-world-sounds.md, Direction 3). Below the
// street curve the walkers nearest the camera (three at most) are heard stepping, each a loop of
// steps on the surface under them: cobbles and stone on the streets, earth on the paths and lanes,
// grass off them, snow when it lies, hollow planks on a bridge. A loop at an easy pace rather than a
// step in time with each figure: one voice per walker, and at that distance it reads as theirs.
// Pure (the agents' frame and the map in, spots out); the carts' layer publishes it.
import { AGENT_STRIDE, AgentAnim, Road, Terrain } from '@qoti/sim';
import type { SoundSpot, SpotQuery } from '../render/soundSpots';
import { spotRange, streetHearing, streetShare } from './street';

/** Walkers heard at once, most. */
export const MAX_WALKERS = 3;

export type StepSurface = 'stone' | 'earth' | 'grass' | 'snow' | 'wood';

/** The map as the footsteps read it (the Mirror fits). */
export interface StepGround {
  terrain(x: number, z: number): number;
  water(x: number, z: number): number;
  road(x: number, z: number): number;
  occupant(x: number, z: number): number;
}

/** What a walker's feet are on at a point. */
export function surfaceAt(g: StepGround, x: number, z: number, snow: boolean): StepSurface {
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  const road = g.road(tx, tz);
  if (road > 0 && g.water(tx, tz) > 0) return 'wood';
  if (snow) return 'snow';
  if (road >= Road.street) return 'stone';
  if (road > 0) return 'earth';
  if (g.occupant(tx, tz) > 0) return 'stone';
  const t = g.terrain(tx, tz);
  if (t === Terrain.rock || t === Terrain.mountain) return 'stone';
  if (t === Terrain.sand) return 'earth';
  return 'grass';
}

const WALKING = new Set<number>([AgentAnim.walk, AgentAnim.carry, AgentAnim.run]);

/**
 * The footsteps heard now: nothing out of the street; below it, the nearest walkers within the
 * street's hearing, each a loop of steps on its surface, coming up as the camera comes down.
 */
export function footstepSpots(
  frame: Float32Array,
  g: StepGround,
  snow: boolean,
  damp: number,
  q: SpotQuery,
): SoundSpot[] {
  const share = streetShare(q.distance);
  if (share <= 0) return [];
  const reach = streetHearing(q.distance);
  const near: [number, number][] = [];
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
    if (!WALKING.has(frame[o + 5]!)) continue;
    const dx = frame[o + 1]! - q.x;
    const dz = frame[o + 2]! - q.z;
    const d = dx * dx + dz * dz;
    if (d > reach * reach) continue;
    near.push([d, o]);
  }
  near.sort((a, b) => a[0] - b[0] || frame[a[1]]! - frame[b[1]]!);
  const out: SoundSpot[] = [];
  for (const [, o] of near.slice(0, MAX_WALKERS)) {
    const x = frame[o + 1]!;
    const z = frame[o + 2]!;
    const surface = surfaceAt(g, x, z, snow);
    const run = frame[o + 5] === AgentAnim.run;
    out.push({
      key: `steps:${frame[o]}:${surface}`,
      sound: `steps-${surface}`,
      x,
      z,
      play: 'loop',
      gain: (run ? 0.4 : 0.3) * share * damp,
      range: spotRange(8, q.distance),
    });
  }
  return out;
}
