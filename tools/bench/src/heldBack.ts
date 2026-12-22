// What holds Settlers households back from their next tier, as `tierProgress` words it, numbers struck
// out and counted by household: the reading `settlers.ts`, the Town outcomes and the report share.
import { tierProgress, type WorldState } from '@qoti/sim';

/** [reason, households] over every Settlers household, most common first. */
export function heldBack(w: WorldState): [reason: string, households: number][] {
  const tally = new Map<string, number>();
  for (const h of w.households) {
    if (h.tier !== 'settler') continue;
    for (const m of tierProgress(w, h)?.missing ?? []) {
      const key = m.replace(/\d+/g, '#');
      tally.set(key, (tally.get(key) ?? 0) + 1);
    }
  }
  return [...tally].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}
