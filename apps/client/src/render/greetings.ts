// P9J: greeting in passing (docs/build/cycle-p9-people-and-plenty.md, P9J, doing 8). Two folk who
// know each other and cross paths in the street turn their heads, lift a hand and walk on. Pure:
// the sim's frame (who is walking where) and a hash of the pair and the quarter hour, so both seats
// see the same two greet. Who knows whom is the agents layer's rule for a wave (`knows`): not
// family (they walk together), and about a third of the town's pairs by a stable hash (the Mirror
// carries no friendships). The agents layer turns the walker toward the other and lifts the hat, or
// nods for a bare head (`GREET`).
import { AgentAnim, TICKS_PER_HOUR, type ResidentView } from '@qoti/sim';
import { hash2 } from './coords';
import type { FrameRow } from './leisure';

/** A greeting holds for a quarter hour's slot; a pair greets at most once in it. */
export const GREET_SLOT = Math.round(TICKS_PER_HOUR * 0.25);
/** Two walkers this close (tiles) greet. */
export const GREET_NEAR = 1.6;
/** At most this many pairs greet at once. */
export const GREET_CAP = 4;

/** One half of a greeting: who, and whom they greet. */
export interface GreetPlan {
  id: number;
  other: number;
}

/** Whether two residents know each other well enough to greet in the street. */
export function acquainted(a: ResidentView, b: ResidentView): boolean {
  if (a.householdId === b.householdId || a.partner === b.id) return false;
  return hash2(Math.min(a.id, b.id), Math.max(a.id, b.id), 41) < 0.33;
}

/** The greetings at `tick`, by id (into `out`, cleared first); `busy` are staged elsewhere. */
export function planGreetings(
  residents: ReadonlyMap<number, ResidentView>,
  rows: ReadonlyMap<number, FrameRow>,
  tick: number,
  busy: { has(id: number): boolean },
  out: Map<number, GreetPlan>,
): void {
  out.clear();
  const walkers = [...rows.values()]
    .filter((r) => (r.anim === AgentAnim.walk || r.anim === AgentAnim.carry) && !busy.has(r.id))
    .sort((a, b) => a.id - b.id);
  if (walkers.length < 2) return;
  const slot = Math.floor(tick / GREET_SLOT);
  const grid = new Map<number, FrameRow[]>();
  for (const w of walkers) {
    const k = Math.floor(w.x / 2) * 4096 + Math.floor(w.z / 2);
    let list = grid.get(k);
    if (!list) grid.set(k, (list = []));
    list.push(w);
  }
  let pairs = 0;
  for (const a of walkers) {
    if (pairs >= GREET_CAP) break;
    if (out.has(a.id)) continue;
    const ra = residents.get(a.id);
    if (!ra) continue;
    const gx = Math.floor(a.x / 2);
    const gz = Math.floor(a.z / 2);
    let best: FrameRow | null = null;
    let bd = GREET_NEAR * GREET_NEAR;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++)
        for (const b of grid.get((gx + dx) * 4096 + gz + dz) ?? []) {
          if (b.id <= a.id || out.has(b.id)) continue;
          const d = (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
          if (d >= bd) continue;
          const rb = residents.get(b.id);
          if (!rb || !acquainted(ra, rb)) continue;
          if (hash2(a.id * 7919 + b.id, slot, 701) >= 0.5) continue;
          bd = d;
          best = b;
        }
    if (!best) continue;
    out.set(a.id, { id: a.id, other: best.id });
    out.set(best.id, { id: best.id, other: a.id });
    pairs++;
  }
}
