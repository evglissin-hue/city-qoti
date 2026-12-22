// Allotments: `beds` (4) or more garden beds, each within `spread` (6) tiles of another of them, a
// path or lane touching `pathBeds` (2) or more of them, and a tool rack, a rain barrel and a bench
// each within `reach` (3) tiles of a bed. Beds chain into one plot of allotments; anchored on the
// smallest tile of its beds, so a plot that grows keeps its anchor.
import { MAP_SIZE } from '../../../../constants';
import type { Building, EntityId, Rect, WorldState } from '../../../../contracts';
import { buildingRect, decorInRect, rectGap2, tileGap2, within } from '../../../../conditions/geo';
import { buildingHasTag, type Detector, hasTag, param, type SiteCandidate, tileOf } from '../shared';

const S = MAP_SIZE;

/** One plot of allotments, as the page measures it. */
export interface AllotmentPlot {
  beds: Building[];
  /** Beds with a path or lane beside them. */
  onPath: number;
  racks: EntityId[];
  barrels: EntityId[];
  benches: EntityId[];
  /** The beds' footprint tiles, ascending. */
  tiles: number[];
}

/** True when a path or lane runs along a side of the rect (not its corners). */
function touchesPath(state: WorldState, r: Rect): boolean {
  const road = state.map.road;
  const lane = (x: number, z: number) => {
    if (x < 0 || z < 0 || x >= S || z >= S) return false;
    const v = road[z * S + x]!;
    return v > 0 && v <= 2;
  };
  for (let x = r[0]; x <= r[2]; x++) if (lane(x, r[1] - 1) || lane(x, r[3] + 1)) return true;
  for (let z = r[1]; z <= r[3]; z++) if (lane(r[0] - 1, z) || lane(r[2] + 1, z)) return true;
  return false;
}

/** Every plot of garden beds (one bed or more) and what stands by it. */
export function allotmentPlots(state: WorldState, spread: number, reach: number): AllotmentPlot[] {
  const beds: { b: Building; r: Rect }[] = [];
  for (const b of state.buildings)
    if (b.stage === 'built' && buildingHasTag(b.def, 'garden-bed')) beds.push({ b, r: buildingRect(b) });
  const out: AllotmentPlot[] = [];
  const used = new Set<number>();
  for (let i = 0; i < beds.length; i++) {
    if (used.has(i)) continue;
    // Chain on every bed within reach of one already in the plot.
    const plot = [i];
    used.add(i);
    for (let h = 0; h < plot.length; h++) {
      const a = beds[plot[h]!]!.r;
      for (let j = 0; j < beds.length; j++) {
        if (used.has(j) || !within(rectGap2(a, beds[j]!.r), spread)) continue;
        used.add(j);
        plot.push(j);
      }
    }
    const rects = plot.map((k) => beds[k]!.r);
    let onPath = 0;
    for (const r of rects) if (touchesPath(state, r)) onPath++;
    const area: Rect = [S, S, -1, -1];
    const tiles: number[] = [];
    for (const r of rects) {
      area[0] = Math.min(area[0], r[0]);
      area[1] = Math.min(area[1], r[1]);
      area[2] = Math.max(area[2], r[2]);
      area[3] = Math.max(area[3], r[3]);
      for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) tiles.push(z * S + x);
    }
    tiles.sort((a, b) => a - b);
    const racks: EntityId[] = [];
    const barrels: EntityId[] = [];
    const benches: EntityId[] = [];
    const near = decorInRect(state, [area[0] - reach, area[1] - reach, area[2] + reach, area[3] + reach]);
    near.sort((a, b) => a.id - b.id);
    for (const d of near) {
      const rack = hasTag(d.def, 'garden-tools');
      const barrel = hasTag(d.def, 'rain');
      const bench = hasTag(d.def, 'bench');
      if (!rack && !barrel && !bench) continue;
      const t = tileOf(d);
      const x = t % S;
      const z = (t - x) / S;
      if (!rects.some((r) => within(tileGap2(x, z, r), reach))) continue;
      if (rack) racks.push(d.id);
      else if (barrel) barrels.push(d.id);
      else benches.push(d.id);
    }
    out.push({ beds: plot.map((k) => beds[k]!.b), onPath, racks, barrels, benches, tiles });
  }
  return out;
}

export const allotments: Detector = (state, def) => {
  const need = param(def, 'beds', 4);
  const needPath = param(def, 'pathBeds', 2);
  const out: SiteCandidate[] = [];
  for (const p of allotmentPlots(state, param(def, 'spread', 6), param(def, 'reach', 3))) {
    if (p.beds.length < need || p.onPath < needPath) continue;
    if (!p.racks.length || !p.barrels.length || !p.benches.length) continue;
    out.push({
      anchor: p.tiles[0]!,
      members: [...p.beds.map((b) => b.id), ...p.racks, ...p.barrels, ...p.benches],
      tiles: p.tiles,
    });
  }
  return out;
};
