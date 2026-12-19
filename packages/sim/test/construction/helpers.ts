// P12G test helpers: a village short of cider and candles alike, an Orchard Path to call a cider maker,
// and what one growth pass grows.
import { content } from '@qoti/content';
import { MAP_SIZE } from '../../src/constants';
import type { Lot, PatternSite, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { growthPass } from '../../src/systems/growth';
import { createTickCtx } from '../../src/turn';
import { villageFixture } from '../fixtures/village';
import { lotsIn, paintZone, zoneNow } from '../growth/helpers';

const g = (id: string) => content.goodIndex.get(id)!;

/**
 * The village fixture well fed, a row of four Workshops lots on lane A (the first two equally
 * desirable), and the town short of cider and of candles alike (`cider`: false leaves cider wanting
 * nothing), so the chandler and the cider maker tie on every lot but a called one.
 */
export function town(cider = true): { s: WorldState; lots: Lot[] } {
  const f = villageFixture();
  const s = f.state;
  s.market.demand.fill(0);
  s.economy.yesterday.consumed.fill(0);
  const store = findById(s.buildings, f.b.storehouses[0])!.rt!.store;
  for (const id of [
    'bread',
    'vegetables',
    'fish',
    'cheese',
    'grain',
    'cider',
    'honey',
    'candles',
    'cloth',
    'fruit',
  ])
    store[g(id)] = 400;
  paintZone(s, 'crafts', [83, 44, 95, 49]);
  zoneNow(s);
  const lots = lotsIn(s, [83, 44, 95, 49]).sort((a, b) => a.x - b.x);
  s.market.demand[g('candles')] = 40;
  if (cider) s.market.demand[g('cider')] = 40;
  for (const b of s.buildings) {
    if (!b.rt) continue;
    b.rt.store[g('candles')] = 0;
    if (cider) b.rt.store[g('cider')] = 0;
  }
  return { s, lots };
}

/** An Orchard Path site anchored on the lane, `gap` tiles west of the lot. */
export function orchardPath(s: WorldState, lot: Lot, gap: number): PatternSite {
  const site: PatternSite = {
    pattern: 'orchard-path',
    anchor: (lot.z + lot.d) * MAP_SIZE + (lot.x - gap),
    members: [],
    tiles: [],
    seats: [1],
    tick: 0,
  };
  s.hearth.sites.push(site);
  return site;
}

/** What grew on each lot in one growth pass, by lot id (0 for nothing). */
export function grown(s: WorldState, lots: readonly Lot[]): (string | 0)[] {
  growthPass(s, createTickCtx(s));
  return lots.map((l) => {
    const now = findById(s.lots, l.id)!;
    return now.buildingId ? (findById(s.buildings, now.buildingId)?.trade ?? 0) : 0;
  });
}
