// P9I: gatherings as the client sees them (src/contracts/gatherings.ts, GatheringView).
import { content, gatheringById } from '@qoti/content';
import type { Gathering, GatheringView, WorldState } from '../contracts';

export function gatheringView(g: Gathering): GatheringView {
  const def = gatheringById.get(g.kind);
  return {
    id: g.id,
    kind: g.kind,
    x: g.x,
    z: g.z,
    day: g.day,
    from: def?.from ?? 0,
    to: def?.to ?? 0,
    state: g.stage,
    guests: [...g.guests],
    by: g.by,
    food: g.food.map(([good, qty]) => [content.goods[good]?.id ?? '', qty]),
    ...(g.off && { off: g.off }),
  };
}

/** Every gathering set out, under way or just over, sorted by id. */
export function gatheringsView(state: WorldState): GatheringView[] {
  return state.gatherings.list.map(gatheringView);
}
