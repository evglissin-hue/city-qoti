// The civic advisor: what a Town builds beyond a Village's services. The Ledger raises the clinic
// and the post office (the neighbors' contracts come by it) and an inn for guests, the Hearth a
// library and a theater for the evenings (what goes round them is the places advisor's). One site at a time,
// in the order a town misses them, each where the most homes can walk to it. None of it is urgent, so it
// waits for coins the way everything that can wait does (planner.ts).
import { content } from '@qoti/content';
import {
  canPlaceBuilding,
  doorTile,
  handlerFor,
  isStandard,
  onFloodplain,
  placeableNow,
  rankAtLeast,
  townReachesDoor,
  worldIndex,
  type Building,
  type Command,
  type Rot4,
  type WorldState,
} from '@qoti/sim';
import { doorShut, shutTiles } from '../hamlet';
import { costOf, type Planner } from '../planner';
import { count, idx, S } from '../town';
import type { Advisor, AdvisorDef } from './types';

/** What a Town raises, in order, and whose it is (0 the Ledger, 1 the Hearth). */
export const CIVIC: readonly (readonly [def: string, seat: 0 | 1])[] = [
  ['post-office', 0],
  ['clinic', 0],
  ['inn', 0],
  ['school', 0],
  ['library', 1],
  ['theater', 1],
];
/** A site joins a queue no longer than this. */
const QUEUE = 4;
/** Homes within this many tiles are near a civic building. */
const NEAR = 14;
/** Days before a def that found no spot is looked for again. */
const RETRY_DAYS = 4;

class Civic implements Advisor {
  /** Run day each def last found no spot. */
  private readonly looked = new Map<string, number>();

  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  visit({ afternoon }: { afternoon: boolean }): void {
    const w = this.w;
    if (afternoon || !rankAtLeast(w, 'town')) return;
    if (CIVIC.some(([def]) => w.buildings.some((b) => b.def === def && b.stage === 'construction'))) return;
    for (const [def, seat] of CIVIC) {
      const d = content.buildingById.get(def);
      if (!d || count(w, def) > 0 || !placeableNow(w, d)) continue;
      if (this.p.runDay - (this.looked.get(def) ?? -RETRY_DAYS) < RETRY_DAYS) continue;
      // The first one still missing is the one the town saves for.
      const want = { def, priority: QUEUE, cost: costOf(def), pressing: false, essential: false, town: true };
      if (!this.p.allows(want)) return;
      const at = this.spot(def);
      if (!at) {
        this.looked.set(def, this.p.runDay);
        continue;
      }
      if (this.p.do(`build ${def}`, [{ t: 'build.place', def, x: at[0], z: at[1], rot: at[2] }], seat))
        this.p.connect(w.buildings[w.buildings.length - 1]!);
      return;
    }
  }

  /** The spot off every zoned lot with the most homes near it, among those the sim would take. */
  private spot(def: string): [x: number, z: number, rot: Rot4] | null {
    const w = this.w;
    const d = content.buildingById.get(def)!;
    const reader = worldIndex(w).reader;
    const homes: [number, number][] = [];
    for (const b of w.buildings) {
      if (b.stage !== 'built' || !content.buildingById.get(b.def)?.housing) continue;
      const t = doorTile(b);
      homes.push([t % S, Math.floor(t / S)]);
    }
    if (homes.length === 0) return null;
    const x0 = Math.max(1, Math.min(...homes.map((h) => h[0])) - 6);
    const x1 = Math.min(S - 5, Math.max(...homes.map((h) => h[0])) + 6);
    const z0 = Math.max(1, Math.min(...homes.map((h) => h[1])) - 6);
    const z1 = Math.min(S - 5, Math.max(...homes.map((h) => h[1])) + 6);
    const found: [score: number, x: number, z: number][] = [];
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        if (w.map.occupant[idx(x, z)] || w.map.water[idx(x, z)] || w.map.road[idx(x, z)]) continue;
        let score = 0;
        for (const [hx, hz] of homes) {
          const far = Math.max(Math.abs(hx - x), Math.abs(hz - z));
          if (far <= NEAR) score += NEAR + 1 - far;
        }
        if (score > 0) found.push([score, x, z]);
      }
    found.sort((a, b) => b[0] - a[0] || a[2] - b[2] || a[1] - b[1]);
    let shut: ReadonlySet<number> | undefined;
    for (const [, x, z] of found)
      for (let rot = 0 as Rot4; rot < 4; rot = (rot + 1) as Rot4) {
        if (!canPlaceBuilding(reader, d, x, z, rot).ok) continue;
        if (onFloodplain(w, x, z, d.size[0], d.size[1])) continue;
        // On a zoned lot it would take a home's plot.
        if (w.map.zone[idx(x, z)]) continue;
        if (w.map.water[doorTile({ def, x, z, rot } as Building, d)]) continue;
        if (!townReachesDoor(w, { def, x, z, rot }) || this.p.coversDoor(def, x, z, rot)) continue;
        if (isStandard(w) && doorShut(w, def, x, z, rot, (shut ??= shutTiles(w)))) continue;
        const cmd: Command = { t: 'build.place', def, x, z, rot };
        if (handlerFor(cmd)?.validate(w, 0, cmd as never)) continue;
        return [x, z, rot];
      }
    return null;
  }
}

export const civic: AdvisorDef = {
  id: 'civic',
  lane: 'both',
  slot: 48,
  plays: (opts) => !!opts.village && content.buildingById.has('post-office'),
  create: (p) => new Civic(p),
};
