// Wet Paint: a run of homes side by side with walls somebody chose, no two neighbors alike.
import { content } from '@qoti/content';
import type { Building, WorldState } from '../../../contracts';
import { buildingRect } from '../../../conditions/geo';
import { homes } from '../measure';
import type { CardRule } from './rule';

/** A home as a street has it: which way it faces, where its front is, and where it starts and ends along it. */
interface Front {
  b: Building;
  rot: number;
  front: number;
  from: number;
  to: number;
}

function frontOf(b: Building): Front {
  const [x0, z0, x1, z1] = buildingRect(b, content.buildingById.get(b.def));
  // Even turns face along z, odd ones along x: neighbors stand along the other.
  const sideways = b.rot % 2 === 0;
  const front = b.rot === 0 ? z1 : b.rot === 2 ? z0 : b.rot === 1 ? x1 : x0;
  return { b, rot: b.rot, front, from: sideways ? x0 : z0, to: sideways ? x1 : z1 };
}

function wall(b: Building): string | undefined {
  const w = b.custom?.wall;
  return typeof w === 'string' ? w : undefined;
}

/** The longest run of painted homes side by side, no two neighbors alike, the gaps no wider than `gap`. */
export function paintedRow(state: WorldState, gap: number): number {
  const all = homes(state)
    .map(({ b }) => frontOf(b))
    .filter((f) => wall(f.b) !== undefined)
    .sort((a, b) => a.rot - b.rot || a.from - b.from || a.b.id - b.b.id);
  let best = 0;
  // The run that ends at each home: one more than the longest that ends at a neighbor before it.
  const runs = new Array<number>(all.length).fill(1);
  for (let i = 0; i < all.length; i++) {
    const f = all[i]!;
    for (let j = 0; j < i; j++) {
      const e = all[j]!;
      if (e.rot !== f.rot || Math.abs(e.front - f.front) > 1) continue;
      const between = f.from - e.to - 1;
      if (between < 0 || between > gap || wall(e.b) === wall(f.b)) continue;
      runs[i] = Math.max(runs[i]!, runs[j]! + 1);
    }
    best = Math.max(best, runs[i]!);
  }
  return best;
}

/** The longest row there could be here, whatever its colors. */
function longestRow(state: WorldState, gap: number): number {
  const all = homes(state)
    .map(({ b }) => frontOf(b))
    .sort((a, b) => a.rot - b.rot || a.from - b.from || a.b.id - b.b.id);
  let best = 0;
  const runs = new Array<number>(all.length).fill(1);
  for (let i = 0; i < all.length; i++) {
    const f = all[i]!;
    for (let j = 0; j < i; j++) {
      const e = all[j]!;
      if (e.rot !== f.rot || Math.abs(e.front - f.front) > 1) continue;
      const between = f.from - e.to - 1;
      if (between >= 0 && between <= gap) runs[i] = Math.max(runs[i]!, runs[j]! + 1);
    }
    best = Math.max(best, runs[i]!);
  }
  return best;
}

export const wetPaint: CardRule = {
  ask(state, def) {
    const target = Math.max(def.n.homes!, paintedRow(state, def.n.gap!) + 2);
    return longestRow(state, def.n.gap!) < target ? null : { target, data: [] };
  },
  count: (state, _u, def) => paintedRow(state, def.n.gap!),
  live: true,
};
