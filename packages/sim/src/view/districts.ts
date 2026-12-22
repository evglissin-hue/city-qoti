// Districts as the client sees them (docs/spec/13-ledger.md, Districts): each row with its tiles
// counted, the era its style belongs to and how far a restyle has come, for the Districts book and
// the looks (V5A, V5B).
import { content } from '@qoti/content';
import type { DistrictView, WorldState } from '../contracts';
import { builderReach, nextRestyle, restyleCounts, type RestyleCount } from '../systems/districts/restyle';
import { valleyEra } from '../systems/era/api';

/** `districts.updated` and the snapshot's districts: every district, sorted by id. */
export function districtViews(state: WorldState): DistrictView[] {
  const list = state.districts.list;
  if (list.length === 0) return [];
  const tiles = new Array<number>(256).fill(0);
  const layer = state.map.district;
  for (let i = 0; i < layer.length; i++) {
    const id = layer[i]!;
    if (id !== 0) tiles[id]! += 1;
  }
  const era = valleyEra(state);
  let counts: Map<number, RestyleCount> | null = null;
  // Where the builders can walk, read once and only when a restyle waits.
  let reach: Uint8Array | null | undefined;
  return list.map((d) => {
    const view: DistrictView = {
      id: d.id,
      name: d.name,
      drawnBy: d.drawnBy,
      policy: d.policy,
      style: d.style,
      era: (d.style !== null ? content.styleById.get(d.style)?.era : undefined) ?? era,
      tiles: tiles[d.id] ?? 0,
    };
    if (d.renamedBy !== undefined) view.renamedBy = d.renamedBy;
    if (d.restyle) {
      counts ??= restyleCounts(state);
      const c = counts.get(d.id);
      view.restyle = { style: d.restyle.style, done: c?.done ?? 0, left: c?.left.length ?? 0 };
      // What the next building waits for, when no job is open: a good, coins, or builders.
      if (c && !d.restyle.jobs) {
        if (reach === undefined) reach = builderReach(state);
        const { short } = nextRestyle(state, d, c.left, reach);
        if (short) view.restyle.short = short;
      }
    }
    return view;
  });
}
