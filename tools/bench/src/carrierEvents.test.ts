// The carrier's day and the growth night put the same events on the wire, in the same
// order, whatever is cached inside. The expectations were written before the speed-up.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { flatTown } from './residents';
import { marketVillage } from './market';
import {
  GROWTH_NIGHT_HOUR,
  MAP_SIZE,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '../../../packages/sim/src/constants';
import { Road } from '@qoti/sim';
import { insertBuilding } from '../../../packages/sim/src/state/place';
import { createTickCtx } from '../../../packages/sim/src/turn';
import { pipeline } from '../../../packages/sim/src/systems';
import { carrierDay } from '../../../packages/sim/src/systems/carrier';
import { dailyOffset, dayIndex } from '../../../packages/sim/src/systems/economy/time';
import { BOAT_DAYS } from '../../../packages/sim/src/systems/carrier/terms';
import { withTradingPost } from '../../../packages/sim/test/market/helpers';

const S = MAP_SIZE;
type Ev = { e: string };
/** Two FNV-1a passes (different bases) over the JSON, as 16 hex digits: a fingerprint of the events, content and order. */
const sha = (events: unknown[]): string => {
  const text = JSON.stringify(events);
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193) >>> 0;
    b = Math.imul(b ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
};
const kinds = (events: Ev[]): string => {
  const m: Record<string, number> = {};
  for (const e of events) {
    const k = e.e;
    m[k] = (m[k] ?? 0) + 1;
  }
  return JSON.stringify(Object.entries(m).sort());
};

function carrierEvents(): Ev[] {
  const state = marketVillage(300);
  state.charter.rank = 'city';
  state.economy.treasury = 1_000_000_00;
  state.carrier.budget = 1000_00;
  for (const b of state.buildings) b.rt?.store.fill(0);
  const out: Ev[] = [];
  withTradingPost(state, () => {
    const ctx = createTickCtx(state);
    for (let day = 0; day < 4; day++) {
      for (const h of state.households) h.pantry.fill(0);
      for (const b of state.buildings) b.rt?.store.fill(0);
      state.dock.boats.length = 0;
      state.carrier.boatDay = dayIndex(state.tick) - BOAT_DAYS;
      carrierDay(state, ctx);
      out.push(...(ctx.events as Ev[]));
      ctx.events.length = 0;
      state.tick += TICKS_PER_DAY;
    }
  });
  return out;
}

function growthTown(): ReturnType<typeof flatTown> {
  const town = flatTown('r1x-events', 8, 120, 200, 4);
  const { world, ctx } = town;
  world.charter.rank = 'city';
  for (let i = 0; i < S * S; i++) if (world.map.fertility[i]! < 60) world.map.fertility[i] = 60;
  const zones = ['homes-low', 'homes-medium', 'shops', 'crafts', 'farms'];
  for (const z of [120, 128]) {
    for (let x = 2; x < S - 2; x++) world.map.road[z * S + x] = Road.lane;
    for (let x = 4; x < S - 4; x += 18)
      for (let dz = -6; dz <= 8; dz++) world.map.road[(z + dz) * S + x] ||= Road.path;
    for (let x = 10; x + 3 < S - 4; x += 30) {
      const st = insertBuilding(world, null, content.buildingById.get('storehouse')!, x, z + 1, 2, 0, {
        site: false,
      });
      st.rt?.workers.push(world.residents[0]!.id);
    }
    for (let x = 2; x < S - 2; x++)
      for (const dz of [-3, -2, -1, 1, 2, 3]) {
        const i = (z + dz) * S + x;
        if (world.map.road[i] || world.map.occupant[i]) continue;
        world.map.zone[i] = content.zoneById.get(zones[Math.floor(x / 24) % zones.length]!)!.layerValue;
      }
  }
  world.networkVersion += 1;
  world.economy.treasury = 5_000_000;
  for (let g = 0; g < content.goods.length; g++) {
    world.market.demand[g] = 40;
    world.economy.yesterday.consumed[g] = 40;
  }
  pipeline.find((s) => s.id === 'zoning')!.tick(world, ctx);
  ctx.events.length = 0;
  return town;
}

function growthEvents(): Ev[] {
  const { world, ctx } = growthTown();
  const systems = pipeline.filter((s) => ['zoning', 'growth'].includes(s.id));
  world.tick = Math.ceil(world.tick / TICKS_PER_DAY) * TICKS_PER_DAY;
  // The growth system runs on the hour (day passes 09:00 to 16:00); these are the nights' passes.
  world.tick += dailyOffset(GROWTH_NIGHT_HOUR) - TICKS_PER_HOUR;
  const out: Ev[] = [];
  for (let n = 0; n < 3; n++) {
    const end = world.tick + 3 * TICKS_PER_HOUR;
    for (; world.tick < end; world.tick++) {
      for (const s of systems) if (world.tick % (s.every ?? 1) === (s.offset ?? 0)) s.tick(world, ctx);
      out.push(...(ctx.events as Ev[]));
      ctx.events.length = 0;
      ctx.dirty.clear();
    }
    world.tick += TICKS_PER_DAY - 3 * TICKS_PER_HOUR;
  }
  return out;
}

/**
 * Lot views carry the lot fields (frontage, row, kind, corner, frontage2, storeys), grown
 * buildings their storeys, and the town's unlocked ids the brazier. They are dropped here so the fingerprint stays the one written before the
 * speed-up, which is what this test compares against.
 */
function withoutR2Fields(events: Ev[]): Ev[] {
  return events.map((ev) => {
    const e = ev as Ev & { l?: Record<string, unknown>; b?: Record<string, unknown> };
    if ((e.e === 'lot.updated' || e.e === 'lot.added') && e.l) {
      const { frontage, row, kind, corner, frontage2, storeys, ...l } = e.l;
      void [frontage, row, kind, corner, frontage2, storeys];
      return { ...e, l };
    }
    // The Village Charter unlocks the brazier from R2.0 (and the dovecote from P5H, and names
    // builders-by-day from P9C), and town.updated carries the unlocked ids.
    const t = (e as Ev & { t?: { unlocked?: string[] } }).t;
    const later = ['brazier', 'dovecote', 'builders-by-day'];
    if (e.e === 'town.updated' && t?.unlocked?.some((u) => later.includes(u))) {
      return { ...e, t: { ...t, unlocked: t.unlocked.filter((u) => !later.includes(u)) } };
    }
    if ((e.e === 'building.added' || e.e === 'building.updated') && e.b && 'storeys' in e.b) {
      const { storeys, ...b } = e.b;
      void storeys;
      return { ...e, b };
    }
    // Every Balances line says what places drew and whether the carrier buys for them. P12I:
    // the view carries the trade page (`trade`), dropped here as the later fields above are.
    const bal = (e as Ev & { b?: { lines?: Record<string, unknown>[]; trade?: unknown } }).b;
    if (e.e === 'balances.updated' && bal?.lines) {
      const lines = bal.lines.map((line) => {
        const { drawnByPlaces, forPlaces, ...rest } = line;
        void [drawnByPlaces, forPlaces];
        return rest;
      });
      const { trade, ...view } = bal;
      void trade;
      return { ...e, b: { ...view, lines } };
    }
    return ev;
  });
}

const EXPECT = {
  carrier: {
    n: 20,
    kinds:
      '[["balances.updated",4],["budget.updated",4],["notify",4],["town.updated",4],["trade.updated",4]]',
    // The neighbors buy the nine masters' goods now (content neighbors.ts), so the trade view's
    // prices carry them; the same 20 events of the same kinds (was 084126526773b5a0). Then save
    // version 14: the budget lists the new `forfeits` line, and this valley is a City, so Port
    // Amberly trades and the Town's glass and tea are listed in Balances (moving Materials' and
    // Treats' plain-average price); the same 20 events of the same kinds (was aa2f6e768edd6a84).
    sha: 'fa6fe75420bb98fa',
  },
  growth: {
    n: 44,
    kinds:
      '[["building.added",3],["business.updated",2],["demand.updated",3],["lot.updated",33],["tiles.changed",3]]',
    // The autoplayer keeps the winter food back, so the town these nights grow differs. The same 44 events; only the three demand.updated ones changed (a bar's last reason now
    // says where it stands). The other 41 hash as they did on main (3e70e3ef6f193f69 on both).
    sha: '492ca3e0388f1482',
  },
};

describe('R1X events are unchanged by the speed-up', () => {
  it('the carrier days', () => {
    const ev = withoutR2Fields(carrierEvents());
    expect(ev.length).toBeGreaterThan(0);
    expect({ n: ev.length, kinds: kinds(ev), sha: sha(ev) }).toEqual(EXPECT.carrier);
  });
  it('the growth nights', () => {
    const ev = withoutR2Fields(growthEvents());
    expect(ev.length).toBeGreaterThan(0);
    expect({ n: ev.length, kinds: kinds(ev), sha: sha(ev) }).toEqual(EXPECT.growth);
  });
});
