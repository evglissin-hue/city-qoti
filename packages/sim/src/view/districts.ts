// Districts as the client sees them (docs/spec/13-ledger.md, Districts): each row with its tiles
// counted and the era its style belongs to, for the Districts book and the looks (V5A, V5B).
import { content } from '@qoti/content';
import type { DistrictView, WorldState } from '../contracts';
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
    // I4 stand-in (I4C): a restyle under way shows its style; I4C counts the buildings done and left.
    if (d.restyle) view.restyle = { style: d.restyle.style, done: 0, left: 0 };
    return view;
  });
}
