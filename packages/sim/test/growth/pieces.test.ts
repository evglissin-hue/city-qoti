// Trades make pieces (docs/build/cycle-p12-one-valley.md, P12G). A carpenter makes settles, a
// weaver awnings, a chandler candle stands: locked from founding, open for good the first time a
// business of the trade reaches level 2, and each costs TRADE_PIECE_GOODS of the trade's good from
// the town's stores, given back when removed. Nothing free or open before this track is locked or
// priced now (decor-before.json is main's content, taken before the track began).
import { content, TRADE_PIECE_GOODS, type Cost } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TILE_FP } from '../../src/constants';
import type { Building, BusinessCounters, WorldState } from '../../src/contracts';
import { Road } from '../../src/map/layers';
import { entranceTiles } from '../../src/rules/footprint';
import { findById, removeById } from '../../src/state/entities';
import { emptyCounters } from '../../src/state/zones';
import { TRADE_PIECES_LEVEL } from '../../src/systems/growth/trades';
import { levels, LEVEL_UP_DAYS } from '../../src/systems/levels';
import { createTickCtx } from '../../src/turn';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hamletFixture } from '../fixtures/hamlet';
import { rejection, run } from '../helpers';
import before from './decor-before.json';

const good = (id: string): number => content.goodIndex.get(id)!;
const PIECES: [trade: string, piece: string, good: string][] = [
  ['carpenter', 'settle', 'furniture'],
  ['chandler', 'candle-stand', 'candles'],
  ['weaver', 'awning', 'cloth'],
];

/** The hamlet fixture's bakery turned to another trade, at level 1 with a lane at its door. */
function business(trade: string): { state: WorldState; b: Building; storehouse: number } {
  const f = hamletFixture();
  const b = findById(f.state.buildings, f.b.bakery)!;
  b.trade = trade;
  b.counters = emptyCounters();
  const def = content.buildingById.get(b.def)!;
  const { front } = entranceTiles(def, b.x, b.z, b.rot);
  f.state.map.road[front[1] * MAP_SIZE + front[0]] = Road.lane;
  return { state: f.state, b, storehouse: f.b.storehouse };
}

/** Good days at the levels pass until the business climbs a level. */
function climb(state: WorldState, b: Building): void {
  for (let d = 0; d < LEVEL_UP_DAYS; d++) {
    const today: Partial<BusinessCounters> = {
      madeToday: 10,
      soldToday: 9,
      customersToday: 0,
      shortToday: false,
    };
    Object.assign((b.counters ??= emptyCounters()), today);
    levels.tick(state, createTickCtx(state));
  }
}

let seq = 1;
/** Places a piece on the first free tile it fits on near (60, 52); the rejection or undefined. */
function placePiece(state: WorldState, def: string): string | undefined {
  let last: string | undefined = 'OCCUPIED';
  for (let tz = 52; tz < 60; tz++)
    for (let tx = 56; tx < 64; tx++) {
      const ctx = run(
        state,
        { t: 'decor.place', def, fx: tx * TILE_FP + 128, fz: tz * TILE_FP + 128, rot: 0 },
        0,
        seq++,
      );
      last = rejection(ctx);
      if (last === undefined || last === 'LOCKED' || last === 'CANNOT_AFFORD') return last;
    }
  return last;
}

function stored(state: WorldState, id: string): number {
  let n = 0;
  for (const b of state.buildings) n += b.rt?.store[good(id)] ?? 0;
  return n;
}

describe('the trade pieces', () => {
  it('are real decor of each trade, locked, costing TRADE_PIECE_GOODS of its good', () => {
    // The whole class: every trade's unlocks, not only the three.
    const listed = content.trades.flatMap((t) => (t.unlocks ?? []).map((u) => [t.id, u] as const));
    expect(listed.map(([t, u]) => [t, u]).sort()).toEqual(PIECES.map(([t, p]) => [t, p]).sort());
    for (const [tradeId, piece] of listed) {
      const t = content.tradeById.get(tradeId)!;
      const d = content.decorById.get(piece);
      expect(d, piece).toBeDefined();
      expect(d!.locked, piece).toBe(true);
      expect(d!.cost?.goods, piece).toEqual([[t.makes, TRADE_PIECE_GOODS]]);
      // A trade's piece is opened by its trade alone (no pattern, charter or master shares it).
      expect(content.patterns.some((p) => p.unlocks.includes(piece))).toBe(false);
      expect(content.charters.some((c) => c.unlocks.includes(piece))).toBe(false);
    }
    // The settle seats like a bench and counts for places; the candle stand lights like a lantern.
    expect(content.decorById.get('settle')!.seats).toBe(content.decorById.get('bench')!.seats);
    expect(content.decorById.get('candle-stand')!.supply).toEqual(content.decorById.get('lantern')!.supply);
    expect(content.decorById.get('candle-stand')!.tags).toContain('lantern');
  });

  it('leaves everything free or open before the track as it was', () => {
    const was = new Map(
      (before as unknown as { id: string; locked: boolean; cost: Cost | null }[]).map(
        (d) => [d.id, d] as const,
      ),
    );
    const ids = [...was.keys()].sort();
    expect(ids.length).toBeGreaterThan(70);
    for (const id of ids) {
      const d = content.decorById.get(id);
      expect(d, id).toBeDefined();
      expect(!!d!.locked, `${id} locked`).toBe(was.get(id)!.locked);
      expect(d!.cost ?? null, `${id} cost`).toEqual(was.get(id)!.cost);
    }
    // And of the pieces new since, only the three carry a price (other P12 tracks add pieces of their
    // own: the leans' landmarks, the memorials). What the valley leaves is nobody's to place: what is written
    // on it is what clearing it away gives.
    const priced = content.decor
      .filter((d) => !was.has(d.id) && d.cost && !d.tags.includes('valley-own'))
      .map((d) => d.id);
    // The Town's pieces (the Age of Steam's three, the seven pages' unlocks and Old Town's two) are priced too.
    const town = ['gas-lamp', 'iron-bench', 'iron-railing', 'hanging-basket', 'garden-gate', 'festival-pole'];
    town.push('cold-frame', 'rowing-boat', 'deck-chairs', 'owl-box', 'heritage-plaque', 'old-town-lantern');
    expect(priced.sort()).toEqual([...PIECES.map(([, p]) => p), ...town].sort());
  });

  it('are locked at founding, open when a business of the trade first reaches level 2, and stay open', () => {
    for (const [tradeId, piece] of PIECES) {
      const fresh = createWorld('hazel', { ...defaultSettings(), mode: 'standard' });
      expect(fresh.hearth.unlocked, piece).not.toContain(piece);
      const { state, b } = business(tradeId);
      expect(state.hearth.unlocked).not.toContain(piece);
      expect(placePiece(state, piece)).toBe('LOCKED');
      climb(state, b);
      expect(b.level).toBe(TRADE_PIECES_LEVEL);
      expect(state.hearth.unlocked, piece).toContain(piece);
      // Only its own trade's piece.
      for (const [, other] of PIECES) if (other !== piece) expect(state.hearth.unlocked).not.toContain(other);
      // The business goes: the piece stays open.
      removeById(state.buildings, b.id);
      levels.tick(state, createTickCtx(state));
      expect(state.hearth.unlocked).toContain(piece);
    }
  });

  it('take two of the trade’s good when placed, give them back when removed, and are refused without', () => {
    for (const [tradeId, piece, goodId] of PIECES) {
      const { state, b, storehouse } = business(tradeId);
      climb(state, b);
      const store = findById(state.buildings, storehouse)!.rt!.store;
      for (const x of state.buildings) if (x.rt) x.rt.store[good(goodId)] = 0;
      // None in the stores: refused, with nothing taken.
      expect(placePiece(state, piece), piece).toBe('CANNOT_AFFORD');
      store[good(goodId)] = 5;
      const treasury = state.economy.treasury;
      expect(placePiece(state, piece), piece).toBeUndefined();
      expect(stored(state, goodId)).toBe(5 - TRADE_PIECE_GOODS);
      // No coins on top of the goods.
      expect(state.economy.treasury).toBe(treasury);
      const placed = state.decor.find((d) => d.def === piece)!;
      run(state, { t: 'decor.remove', ids: [placed.id] }, 0, seq++);
      expect(stored(state, goodId)).toBe(5);
    }
  });

  it('are paid for from the maker’s own shelf when the storehouses hold none, storehouses first', () => {
    const { state, b, storehouse } = business('carpenter');
    climb(state, b);
    const g = good('furniture');
    for (const x of state.buildings) {
      if (!x.rt) continue;
      x.rt.store[g] = 0;
      x.rt.output[g] = 0;
    }
    expect(placePiece(state, 'settle')).toBe('CANNOT_AFFORD');
    // Three on the carpenter's shelf, one in the storehouse: the storehouse's goes first.
    b.rt!.output[g] = 3;
    findById(state.buildings, storehouse)!.rt!.store[g] = 1;
    expect(placePiece(state, 'settle')).toBeUndefined();
    expect(findById(state.buildings, storehouse)!.rt!.store[g]).toBe(0);
    expect(b.rt!.output[g]).toBe(3 - (TRADE_PIECE_GOODS - 1));
  });

  it('cost nothing in a sandbox valley', () => {
    const { state } = business('carpenter');
    state.settings.mode = 'sandbox';
    for (const x of state.buildings) if (x.rt) x.rt.store[good('furniture')] = 0;
    expect(placePiece(state, 'settle')).toBeUndefined();
  });
});
