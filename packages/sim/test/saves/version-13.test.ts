// Saves (docs/spec/21-networking-and-saves.md, Version changes): the 13-to-14 migration run on a
// real version 13 Village sixty days in.
//
// The fixture packages/sim/test/golden/v13-willow-day60.json is a real version 13 valley, written at
// 0bd03536 (the last commit before I4.0's bump) by the autoplayer's tune run:
//   TUNE_SAVE=<file> npm run tune -w @qoti/bench 60 willow
// (seed willow, 60 days, then wrapped as { format, commit, save }): a Village whose First Winter is
// weathered, with masters, Town Book pages and lit lamps.
import { content } from '@qoti/content';
import { gunzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { LEDGER_CATEGORIES, MAP_SIZE, TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { trialPassed } from '../../src/conditions/code';
import { base64ToBytes } from '../../src/state/base64';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { migrate13to14 } from '../../src/state/migrate14';
import { deserialize, serialize } from '../../src/state/serialize';
import { SAVE_VERSION, type SaveObject } from '../../src/state/version';
import { advanceTo, createTickCtx } from '../../src/turn';
import { buildView } from '../../src/view';
import v13 from '../golden/v13-willow-day60.json';

const bytes13 = (): Uint8Array => base64ToBytes(v13.save);
const parse13 = (): SaveObject => JSON.parse(strFromU8(gunzipSync(bytes13()))) as SaveObject;
const GOODS_BEFORE = 25;
const NO_ERA = { now: 'old', since: 0 };
const NO_AGREEMENTS = { list: [], next: 1, kept: 0, short: 0 };
const NO_GUESTS = { guests: [], next: 1, season: { guests: 0, pennies: 0 } };

type Obj = Record<string, unknown>;

function runTo(state: WorldState, target: number): void {
  state.time.connected = [0, 1];
  const ctx = createTickCtx(state);
  let guard = 0;
  while (state.tick < target) {
    advanceTo(state, state.lastTurn + 1, ctx);
    if (++guard > 1_000_000) throw new Error('time does not pass');
  }
}

describe('the version 13 fixture', () => {
  it('is a real version 13 Village with its First Winter weathered, and none of the Town fields', () => {
    const raw = parse13();
    expect(raw.saveVersion).toBe(13);
    expect(raw.era).toBeUndefined();
    expect(raw.districts).toBeUndefined();
    expect(raw.agreements).toBeUndefined();
    expect(raw.tourism).toBeUndefined();
    expect((raw.map as Obj).district).toBeUndefined();
    expect((raw.charter as Obj).rank).toBe('village');
    expect((raw.charter as Obj).sealed).toBeUndefined();
    expect(raw.trial).toMatchObject({ charter: 'village', status: 'passed' });
    expect((raw.market as Obj).prices).toHaveLength(GOODS_BEFORE);
    expect((raw.residents as unknown[]).length).toBeGreaterThan(100);
    expect(bytes13().length).toBeLessThanOrEqual(250 * 1024);
  });
});

describe('migration 13 to 14 (the Town)', () => {
  it('takes version 14', () => {
    expect(SAVE_VERSION).toBeGreaterThanOrEqual(14);
  });

  it('declares the Town fields empty, the Old Age since founding, and the sealed Village', () => {
    const migrated = migrate13to14(parse13());
    expect(migrated.saveVersion).toBe(14);
    expect(migrated.era).toEqual(NO_ERA);
    expect(migrated.districts).toEqual({ list: [] });
    expect(migrated.agreements).toEqual(NO_AGREEMENTS);
    expect(migrated.tourism).toEqual(NO_GUESTS);
    expect((migrated.charter as Obj).sealed).toEqual(['village']);
    const layer = base64ToBytes((migrated.map as Record<string, string>).district!);
    expect(layer).toHaveLength(MAP_SIZE * MAP_SIZE);
    expect(layer.every((v) => v === 0)).toBe(true);
  });

  it('grows every per-good array by the three goods, with the right fill', () => {
    const raw = parse13();
    const migrated = migrate13to14(JSON.parse(JSON.stringify(raw)) as SaveObject);
    const n = content.goods.length;
    const market = migrated.market as Obj;
    const prices = market.prices as number[];
    expect(prices).toHaveLength(n);
    // The twenty-five keep their prices; the three start at their base price.
    expect(prices.slice(0, GOODS_BEFORE)).toEqual((raw.market as Obj).prices);
    for (let g = GOODS_BEFORE; g < n; g++) expect(prices[g]).toBe(content.goods[g]!.basePrice);
    for (const k of ['demand', 'demandToday', 'cover', 'bought', 'boughtToday'])
      if (Array.isArray(market[k])) expect(market[k]).toHaveLength(n);
    for (const h of migrated.households as Obj[]) {
      expect(h.pantry).toHaveLength(n);
      if (Array.isArray(h.seen)) expect((h.seen as number[]).slice(GOODS_BEFORE)).toEqual([-1, -1, -1]);
    }
    for (const b of migrated.buildings as Obj[]) {
      const rt = b.rt as Obj | undefined;
      if (rt) for (const k of ['input', 'output', 'store']) expect(rt[k]).toHaveLength(n);
    }
    const economy = migrated.economy as Obj;
    expect(economy.everProduced).toHaveLength(n);
    expect(((economy.today as Obj).money as unknown[]).length).toBe(LEDGER_CATEGORIES.length);
    const carrier = migrated.carrier as Obj;
    expect(carrier.shipped).toHaveLength(n);
    for (const day of carrier.bought as unknown[]) if (Array.isArray(day)) expect(day).toHaveLength(n);
  });

  it('adds Port Amberly last and the three innovations locked in sorted place', () => {
    const migrated = migrate13to14(parse13());
    const neighbors = (migrated.trade as Obj).neighbors as Obj[];
    expect(neighbors.at(-1)).toEqual({
      id: 'port-amberly',
      drift: new Array(content.goods.length).fill(1000),
      impact: new Array(content.goods.length).fill(1000),
    });
    // Every neighbor keeps its place: its content index seeds its drift.
    expect(neighbors.map((nb) => nb.id)).toEqual(content.neighbors.map((nb) => nb.id));
    const ids = (migrated.innovations as Obj[]).map((i) => i.id as string);
    expect(ids).toEqual([...ids].sort());
    for (const id of ['glassworks', 'printing-press', 'steam-engine'])
      expect((migrated.innovations as Obj[]).find((i) => i.id === id)).toEqual({
        id,
        progress: 0,
        counter: 0,
        unlockedTick: -1,
      });
  });

  it('is idempotent, and keeps the Town fields already there', () => {
    const once = migrate13to14(parse13());
    const twice = migrate13to14({ ...(JSON.parse(JSON.stringify(once)) as SaveObject), saveVersion: 13 });
    expect(twice).toEqual(once);
    const era = { now: 'steam', since: 40 };
    const districts = { list: [{ id: 1, name: 'Upper End', drawnBy: 0, policy: null, style: null }] };
    const kept = migrate13to14({
      ...parse13(),
      era,
      districts,
      charter: { rank: 'town', sealed: ['village'] },
    });
    expect(kept.era).toEqual(era);
    expect(kept.districts).toEqual(districts);
    expect((kept.charter as Obj).sealed).toEqual(['village']);
  });

  it('leaves sealed out when no trial was weathered', () => {
    const raw = parse13();
    const unsealed = migrate13to14({ ...raw, trial: { ...(raw.trial as Obj), status: 'running' } });
    expect((unsealed.charter as Obj).sealed).toBeUndefined();
  });

  it('loads the real valley, which plays on with the Town Charter on the board, saves and loads to the same hash', () => {
    const state = deserialize(bytes13());
    expect(state.saveVersion).toBe(SAVE_VERSION);
    expect(state.era).toEqual(NO_ERA);
    expect(state.charter.sealed).toEqual(['village']);
    expect(trialPassed(state, {}, [], 'village')).toBe(true);
    expect(state.map.district).toHaveLength(MAP_SIZE * MAP_SIZE);
    const view = buildView(state);
    expect(view.era?.era).toBe('old');
    expect(view.districts).toEqual([]);
    expect(view.agreements).toEqual([]);
    expect(view.tourism?.guests).toBe(0);
    // Sealed before the Town existed: the board is bare as it loads.
    expect(state.charter.charter).toBe('');
    runTo(state, state.tick + TICKS_PER_DAY);
    // The Village was sealed already, so the Town Charter goes up on the first hourly pass; the
    // rank and the era are the Village's until the Town is claimed and sealed.
    expect(state.charter.rank).toBe('village');
    expect(state.charter.charter).toBe('town');
    expect(state.charter.progress).toHaveLength(content.charterById.get('town')!.goals.length);
    expect(state.era.now).toBe('old');
    const again = deserialize(serialize(state));
    expect(again.saveVersion).toBe(SAVE_VERSION);
    expect(hashState(again)).toBe(hashState(state));
  });

  it('a migrated valley and a fresh one hold the same Town fields', () => {
    const fresh = createWorld('willow', { ...defaultSettings(), mode: 'standard' });
    const old = deserialize(bytes13());
    expect(old.era).toEqual(fresh.era);
    expect(old.districts).toEqual(fresh.districts);
    expect(old.agreements).toEqual(fresh.agreements);
    expect(old.tourism).toEqual(fresh.tourism);
    expect(old.map.district.length).toBe(fresh.map.district.length);
    expect(old.innovations.map((i) => i.id)).toEqual(fresh.innovations.map((i) => i.id));
    expect(old.trade.neighbors.map((nb) => nb.id)).toEqual(fresh.trade.neighbors.map((nb) => nb.id));
    expect(old.market.prices).toHaveLength(fresh.market.prices.length);
  });
});
