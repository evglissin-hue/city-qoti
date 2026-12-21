// Arcade Street: `buildings` (3) or more side by side on one street, each carrying the arcade
// module: facing one way, fronts on one line, at most `gap` (1) tile between neighbors, with
// `lights` (2) lanterns or lamp posts within 1 tile of the run's fronts. Anchored on the smallest
// tile of the line in front of the run, so a run that grows at its far end keeps its anchor.
import { MAP_SIZE } from '../../../../constants';
import type { Building, EntityId, WorldState } from '../../../../contracts';
import { buildingRect } from '../../../../conditions/geo';
import { type Detector, param, type SiteCandidate } from '../shared';
import { isLight, piecesNear } from './town';

const S = MAP_SIZE;
/** The module the page asks for, and the slot it goes in. */
const ARCADE = 'arcade';
/** Tiles from the fronts a lantern may stand and still light the arcade. */
const LIGHT_REACH = 1;

/** One run of arcaded buildings side by side, as the page measures it. */
export interface ArcadeRun {
  buildings: Building[];
  /** Light pieces by the fronts, by id. */
  lights: EntityId[];
  /** The line of tiles just in front of the run, ascending. */
  front: number[];
}

function hasArcade(b: Building): boolean {
  const mods = b.rt?.modules;
  if (!mods) return false;
  for (const [, m] of mods) if (m === ARCADE) return true;
  return false;
}

/**
 * Every run of arcaded buildings (of one or more), whatever it lacks. A building faces where its
 * entrance does (rot 0 south, 1 west, 2 north, 3 east); its front line is the row or column just
 * past its footprint on that side.
 */
export function arcadeRuns(state: WorldState, gap: number): ArcadeRun[] {
  // Keyed by facing and front line; each entry the buildings' span along that line.
  const lines = new Map<number, { b: Building; from: number; to: number }[]>();
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !hasArcade(b)) continue;
    const [x0, z0, x1, z1] = buildingRect(b);
    const line = b.rot === 0 ? z1 + 1 : b.rot === 2 ? z0 - 1 : b.rot === 1 ? x0 - 1 : x1 + 1;
    const along = b.rot % 2 === 0;
    const key = b.rot * (S + 2) + line + 1;
    let list = lines.get(key);
    if (!list) lines.set(key, (list = []));
    list.push({ b, from: along ? x0 : z0, to: along ? x1 : z1 });
  }
  const out: ArcadeRun[] = [];
  const keys = [...lines.keys()].sort((a, b) => a - b);
  for (const key of keys) {
    const rot = Math.floor(key / (S + 2));
    const line = (key % (S + 2)) - 1;
    const list = lines.get(key)!.sort((a, b) => a.from - b.from || a.b.id - b.b.id);
    let i = 0;
    while (i < list.length) {
      let j = i;
      while (j + 1 < list.length && list[j + 1]!.from - list[j]!.to - 1 <= gap) j++;
      const members = list.slice(i, j + 1);
      const front: number[] = [];
      if (line >= 0 && line < S) {
        for (let k = members[0]!.from; k <= members[members.length - 1]!.to; k++)
          front.push(rot % 2 === 0 ? line * S + k : k * S + line);
      }
      front.sort((a, b) => a - b);
      const lights = piecesNear(state, front, LIGHT_REACH, (d) => isLight(d.def)).map((d) => d.id);
      out.push({ buildings: members.map((m) => m.b), lights, front });
      i = j + 1;
    }
  }
  return out;
}

export const arcadeStreet: Detector = (state, def) => {
  const need = param(def, 'buildings', 3);
  const needLights = param(def, 'lights', 2);
  const out: SiteCandidate[] = [];
  for (const run of arcadeRuns(state, param(def, 'gap', 1))) {
    if (run.buildings.length < need || run.lights.length < needLights || run.front.length === 0) continue;
    out.push({
      anchor: run.front[0]!,
      members: [...run.buildings.map((b) => b.id), ...run.lights],
      tiles: run.front,
    });
  }
  return out;
};
