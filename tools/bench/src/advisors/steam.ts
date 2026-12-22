// The steam advisor: once the Age of Steam has shown the town a Steam Engine, the Ledger raises an
// engine house beside its windmill or sawmill. Any day's wind may carry the smoke any of eight ways, so
// it goes where a plume would fall on the fewest homes and evening places, all winds taken together.
// Its bunker is the carrier's to fill (an engine's coal is an essential, five days of it, so it is in
// store before the winter shuts the pass) as long as the Fuel rule lets the cart buy.
import { content } from '@qoti/content';
import {
  canPlaceBuilding,
  doorTile,
  familyIndex,
  handlerFor,
  placeableNow,
  placesView,
  worldIndex,
  type Building,
  type Command,
  type Rot4,
  type WorldState,
} from '@qoti/sim';
import { engineTarget, STEAM_MILL } from '../../../../packages/sim/src/systems/steam/api';
import { costOf, type Planner } from '../planner';
import { count, S } from '../town';
import type { Advisor, AdvisorDef } from './types';

/** Engine houses the Ledger raises: one to a mill, and no more than this. */
export const ENGINES_MAX = 2;
/** Days between two looks for a spot that was not there. */
const RETRY_DAYS = 3;
/** What a place under the smoke weighs beside a home: a place loses its evening, a home some charm. */
const PLACE_WEIGHT = 3;

/** What stands where smoke would be felt: homes (1 each) and evening places (PLACE_WEIGHT). */
function feelers(w: WorldState): [x: number, z: number, weight: number][] {
  const out: [number, number, number][] = [];
  for (const b of w.buildings)
    if (content.buildingById.get(b.def)?.housing) {
      const d = doorTile(b);
      out.push([d % S, Math.floor(d / S), 1]);
    }
  for (const p of placesView(w).places) out.push([p.tile % S, Math.floor(p.tile / S), PLACE_WEIGHT]);
  return out;
}

/**
 * How much smoke an engine house here would lay on homes and places over all winds: each within a
 * plume's length counts for its weight, the nearer the more.
 */
export function smokeCost(
  w: WorldState,
  x: number,
  z: number,
  on: readonly (readonly [number, number, number])[] = feelers(w),
): number {
  const reach = content.steam.plumeLength;
  let sum = 0;
  for (const [fx, fz, weight] of on) {
    const d = Math.sqrt((fx - x) * (fx - x) + (fz - z) * (fz - z));
    if (d < reach) sum += (weight * (reach - d)) / reach;
  }
  return sum;
}

class Steam implements Advisor {
  /** The run day a spot was last looked for in vain. */
  private looked = -RETRY_DAYS;

  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  visit({ afternoon }: { afternoon: boolean }): void {
    const w = this.w;
    const def = content.buildingById.get(STEAM_MILL);
    if (afternoon || !def || !placeableNow(w, def)) return;
    if (count(w, STEAM_MILL, true) > 0) this.coal();
    if (count(w, STEAM_MILL) >= ENGINES_MAX || this.p.runDay - this.looked < RETRY_DAYS) return;
    if (w.buildings.some((b) => b.def === STEAM_MILL && b.stage === 'construction')) return;
    const mills = this.undriven();
    // The first engine is what the age is about: it and its mill join a longer queue than the other
    // buildings, and do not wait for spare hands (a Town has more jobs than hands for good).
    const first = count(w, STEAM_MILL) === 0;
    const priority = first ? 8 : 4;
    const want = {
      def: STEAM_MILL,
      priority,
      cost: costOf(STEAM_MILL),
      pressing: first,
      essential: false,
      town: true,
    };
    // An engine drives a mill, and a town that never had the timber for one has none (willow and rowan
    // both reached the Steam Engine without): the windmill goes up first.
    if (mills.length === 0) {
      if (count(w, 'windmill') === 0 && count(w, 'sawmill') === 0)
        this.p.propose({
          def: 'windmill',
          priority,
          cost: costOf('windmill'),
          pressing: first,
          essential: false,
          town: true,
        });
      return;
    }
    if (!this.p.allows(want)) return;
    const at = this.spot(mills);
    if (!at) {
      this.looked = this.p.runDay;
      return;
    }
    this.p.buildAt(`build ${STEAM_MILL} by the ${at.mill.def}`, STEAM_MILL, at.x, at.z, at.rot, true);
  }

  /** Windmills and sawmills no engine drives yet. */
  private undriven(): Building[] {
    const w = this.w;
    const driven = new Set(
      w.buildings.filter((b) => b.def === STEAM_MILL).map((b) => engineTarget(w, b)?.id ?? 0),
    );
    return w.buildings.filter(
      (b) =>
        (b.def === 'windmill' || b.def === 'sawmill') &&
        b.stage === 'built' &&
        !b.rt?.paused &&
        !driven.has(b.id),
    );
  }

  /** The spot in reach of a mill whose smoke would lie on the least, among those the sim would take. */
  private spot(mills: readonly Building[]): { mill: Building; x: number; z: number; rot: Rot4 } | null {
    const w = this.w;
    const def = content.buildingById.get(STEAM_MILL)!;
    const reader = worldIndex(w).reader;
    const on = feelers(w);
    const reach = content.steam.driveRadius;
    const found: { mill: Building; x: number; z: number; rot: Rot4; cost: number }[] = [];
    for (const mill of mills) {
      for (let z = mill.z - reach - 2; z <= mill.z + reach + 3; z++)
        for (let x = mill.x - reach - 2; x <= mill.x + reach + 3; x++)
          for (let rot = 0 as Rot4; rot < 4; rot = (rot + 1) as Rot4)
            if (canPlaceBuilding(reader, def, x, z, rot).ok)
              found.push({ mill, x, z, rot, cost: smokeCost(w, x + 1, z + 1, on) });
    }
    // Least smoke first; then by tile, so the same town always picks the same spot.
    found.sort((a, b) => a.cost - b.cost || a.z - b.z || a.x - b.x || a.rot - b.rot);
    for (const f of found.slice(0, 60)) {
      const cmd: Command = { t: 'build.place', def: STEAM_MILL, x: f.x, z: f.z, rot: f.rot };
      if (handlerFor(cmd)?.validate(w, 0, cmd as never)) continue;
      if (this.p.coversDoor(STEAM_MILL, f.x, f.z, f.rot)) continue;
      return f;
    }
    return null;
  }

  /** An engine with no coal in a valley whose cart may not buy Fuel: let it. */
  private coal(): void {
    const f = familyIndex('fuel');
    const row = this.w.carrier.families[f];
    if (!row || row.rule !== 'never') return;
    this.p.do('fuel bought for the engine', [
      { t: 'carrier.setRule', family: 'fuel', rule: 'essentials', sell: row.sell, places: row.places },
    ]);
  }
}

export const steam: AdvisorDef = {
  id: 'steam',
  lane: 'ledger',
  slot: 46,
  plays: (opts) => !!opts.village && content.buildingById.has(STEAM_MILL),
  create: (p) => new Steam(p),
};
