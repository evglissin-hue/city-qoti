// The Town's rows and the columns they share, from records made by hand; and one scripted scene played.
import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { startingTown } from './hamlet';
import { heldBackWords, rowClaimDay, rowMoney, sceneRows, townRows, unionRows } from './townOutcomes';
import { NO_FLOWS, NO_TOWN, PORT, TOWN_COLUMNS, TOWN_FEATS, TOWN_PAGES, TownWatcher } from './townRecord';
import { playScene, TOWN_SCENES } from './townScenes';

const PORT_SOLD = 12_000;

describe('the Town outcomes', () => {
  it('reports the claim day, or what holds the households back when it never came', () => {
    expect(rowClaimDay('willow', { ...NO_TOWN, claimDay: 61 }, 70)).toMatchObject({
      measured: 'day 61',
      verdict: 'PASS',
    });
    const heldBack: [string, number][] = [
      ['a little more put by', 34],
      ['good evenings out', 10],
      ['fuel', 4],
      ['a herbalist nearby', 1],
    ];
    const row = rowClaimDay('oak', { ...NO_TOWN, heldBack }, 70);
    expect(row.verdict).toBe('N/A');
    expect(row.measured).toBe('not in 70 days: a little more put by 34, good evenings out 10, fuel 4');
    expect(heldBackWords({ heldBack: [] })).toBe('');
  });

  it('names each flow with its sign, and misses a town past its credit line', () => {
    const flows = { ...NO_FLOWS, contracts: 5_000, forfeits: 700, portSold: PORT_SOLD, coal: 2_500 };
    const t = { ...NO_TOWN, residents: 100, owed: 1900, creditLine: 2000, flows };
    expect(rowMoney('willow', t)).toMatchObject({
      measured: '19.0 (1900 of 2000); contracts +50, forfeits -7, the port +120, coal -25',
      verdict: 'PASS',
    });
    expect(rowMoney('oak', { ...t, owed: 2001 }).verdict).toBe('MISS');
  });

  it("reads the Town's year: a standing Town with nothing in it misses, and the era may not turn again", () => {
    const bare = townRows(NO_TOWN);
    expect(bare.find((r) => r.outcome === 'The era turns once')!.verdict).toBe('PASS');
    expect(bare.find((r) => r.outcome === 'Engines at work')!.verdict).toBe('MISS');
    expect(townRows({ ...NO_TOWN, eraTurns: 1 })[0]!.verdict).toBe('MISS');
  });

  it('names the pages and feats no run has reached', () => {
    const [pages, feats] = unionRows([{ ...NO_TOWN, pages: TOWN_PAGES.slice(1) }, NO_TOWN]);
    expect(pages!.verdict).toBe('MISS');
    expect(pages!.measured).toContain(content.patternById.get(TOWN_PAGES[0]!)!.name);
    expect(feats!.measured).toMatch(new RegExp(`^0 of ${TOWN_FEATS.length}; not yet `));
    const all = unionRows([{ ...NO_TOWN, pages: [...TOWN_PAGES], featsMoving: [...TOWN_FEATS] }]);
    expect(all.map((r) => r.verdict)).toEqual(['PASS', 'PASS']);
  });

  it('prints a miss, not a crash, for a scene that throws', () => {
    const rows = playScene({
      id: 'broken',
      run: () => {
        throw new Error('no such valley');
      },
    });
    expect(sceneRows(rows)[0]).toMatchObject({
      seed: 'scene',
      verdict: 'MISS',
      measured: 'Error: no such valley',
    });
  });

  it('lists its scenes sorted, one line each', () => {
    const ids = TOWN_SCENES.map((s) => s.id);
    expect(ids).toEqual([...ids].sort());
  });
});

describe('the Town recorder', () => {
  it('counts each trade once, the port and the coal apart, and a contract by what was sent', () => {
    const w = startingTown('willow').world;
    const town = new TownWatcher();
    const coal = content.goodIndex.get('coal')!;
    const tea = content.goodIndex.get('tea')!;
    const cider = content.goodIndex.get('cider')!;
    const at = (tick: number, neighbor: string, good: number, qty: number, pennies: number) =>
      w.trade.log.push({ tick, neighbor, good, qty, pennies });
    at(10, 'port-amberly', cider, -10, PORT_SOLD);
    at(10, 'port-amberly', coal, 5, 2_500);
    town.onHour(w);
    // A second entry on a tick already read, and one later: each counted once, the old ones never again.
    at(10, 'port-amberly', tea, 2, 900);
    at(60, 'millhaven', cider, -4, 400);
    town.onHour(w);
    town.onHour(w);
    expect(town.rec.flows).toMatchObject({ portSold: PORT_SOLD, coal: 2_500, portBought: 900 });

    w.agreements.list = [
      {
        id: 1,
        neighbor: 'millhaven',
        good: cider,
        amount: 20,
        price: 300,
        fee: 150,
        offeredDay: 0,
        deadline: 8,
        status: 'accepted',
        delivered: 5,
      },
    ];
    town.onHour(w);
    w.agreements.list[0]!.delivered = 20;
    town.onHour(w);
    expect(town.rec.flows.contracts).toBe(20 * 300);
  });

  it('counts nothing a resumed valley did before the run', () => {
    const w = startingTown('willow').world;
    w.charter.rank = 'town';
    w.charter.history.push({ rank: 'town', tick: 0, seats: [0] });
    w.era = { now: 'steam', since: 70 };
    w.agreements.kept = 2;
    const cider = content.goodIndex.get('cider')!;
    const sale = (tick: number) => ({ tick, neighbor: PORT, good: cider, qty: -10, pennies: PORT_SOLD });
    w.trade.log.push(sale(0), sale(10));
    const town = new TownWatcher(w);
    town.onHour(w);
    expect(town.rec).toMatchObject({ claimDay: 1, eraDay: 70, eraTurns: 0, trials: [] });
    expect(town.rec.flows.portSold).toBe(0);
    w.trade.log.push(sale(10), sale(20));
    w.agreements.kept = 3;
    town.onHour(w);
    town.onDay(w, { day: 1 });
    expect(town.rec.flows.portSold).toBe(2 * PORT_SOLD);
    expect(town.rec.kept).toBe(1);
  });

  it('sees the claim and the era turning, once each', () => {
    const w = startingTown('willow').world;
    const town = new TownWatcher();
    town.onHour(w);
    expect(town.rec).toMatchObject({ claimDay: 0, eraTurns: 0 });
    w.charter.rank = 'town';
    w.era = { now: 'steam', since: 0 };
    town.onHour(w);
    town.onHour(w);
    expect(town.rec).toMatchObject({ claimDay: 1, eraDay: 1, eraTurns: 1 });
    expect(TOWN_COLUMNS.find((c) => c.head === 'town')!.get(town.rec)).toBe('1');
  });
});
