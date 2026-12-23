// What is asked of both: the things that want a word between you, the troubles with a date on them, and
// now and then a picnic.
import { content, TABLE } from '@qoti/content';
import { beforeEach, describe, expect, it } from 'vitest';
import { PENNIES_PER_COIN } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { newPlaceState } from '../../src/state/evenings';
import { insertBuilding } from '../../src/state/place';
import { flavorsOnOffer } from '../../src/systems/market/balances';
import { charterAsks } from '../../src/systems/table/asks/charter';
import { civicAsks } from '../../src/systems/table/asks/civic';
import { commissionAsks } from '../../src/systems/table/asks/commission';
import { dangerAsks } from '../../src/systems/table/asks/danger';
import { eveningAsks } from '../../src/systems/table/asks/evenings';
import { festivalAsks } from '../../src/systems/table/asks/festival';
import { nameAsks } from '../../src/systems/table/asks/names';
import { outingAsks } from '../../src/systems/table/asks/outing';
import { projectAsks } from '../../src/systems/table/asks/project';
import { waterAsks } from '../../src/systems/table/asks/water';
import { waterServed } from '../../src/systems/residents/needs';
import { frontOf } from '../../src/systems/threats/api';
import { createTickCtx } from '../../src/turn';
import { threatFixture } from '../fixtures/threat';
import { villageFixture, type VillageFixture } from '../fixtures/village';
import { S } from '../helpers';
import { asked, clock, does, lay, lie, only, words } from './harness';

let f: VillageFixture;
let w: WorldState;
beforeEach(() => {
  f = villageFixture();
  w = f.state;
});

describe('the festival', () => {
  it('with no site is brought up from day 4, and louder every day', () => {
    const at = (day: number): number => {
      w.tick = clock(0, 0, day, 6);
      return festivalAsks.asks(w)[0]?.weight ?? 0;
    };
    expect(at(TABLE.festivalFrom - 1)).toBe(0);
    expect([4, 5, 6].map(at)).toEqual([...TABLE.weight.festival]);
    w.tick = clock(0, 0, 6, 19);
    expect(asked(w, festivalAsks)).toEqual([]);
  });

  it('is done when it has a site, by whoever chose it, and a plan with no site is no plan', () => {
    w.tick = clock(0, 0, 4, 6);
    const a = only(w, festivalAsks);
    expect(a.lane).toBe('both');
    expect(a.text).toMatch(/Blossom Fair/);
    lie(w, a);
    does(w, { t: 'festival.plan', site: null, menu: [] }, 0);
    expect(festivalAsks.look(w, a.key).standing).toBe('open');
    does(w, { t: 'festival.plan', site: { rect: [46, 56, 52, 62] }, menu: [] }, 1);
    expect(festivalAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    expect(asked(w, festivalAsks)).toEqual([]);
    w.tick = clock(0, 1, 1, 6);
    expect(festivalAsks.look(w, a.key).standing).toBe('gone');
  });

  it("is asked for its stars while the Town's Charter wants them", () => {
    w.charter.charter = 'town';
    w.charter.progress = content.charterById.get('town')!.goals.map(() => 0);
    w.tick = clock(0, 0, 4, 6);
    expect(only(w, festivalAsks).text).toMatch(/three stars|counts stars/);
  });
});

describe('the Charter', () => {
  it('that is ready is a thing to sign, and signing it is done', () => {
    w.charter.charter = 'town';
    w.charter.progress = content.charterById.get('town')!.goals.map((g) => g.target);
    w.charter.ready = true;
    const a = only(w, charterAsks);
    expect(a).toMatchObject({ key: 'charter:town.ready', lane: 'both', weight: TABLE.weight.charterReady });
    expect(a.closes).toMatch(/together/);
    lie(w, a);
    does(w, { t: 'charter.claim' });
    expect(charterAsks.look(w, a.key).standing).toBe('done');
    w.seats.pop();
    w.charter.charter = 'town';
    w.charter.ready = true;
    w.charter.progress = content.charterById.get('town')!.goals.map((g) => g.target);
    expect(only(w, charterAsks).closes).not.toMatch(/together/);
  });

  it('asks both for the goal furthest behind: a Watch House, and then for volunteers', () => {
    w.charter.charter = 'town';
    const goals = content.charterById.get('town')!.goals;
    w.charter.progress = goals.map((g) => (g.id === 'watch' ? 0 : g.target));
    const house = only(w, charterAsks);
    expect(house).toMatchObject({
      lane: 'both',
      ref: { kind: 'tool', tool: 'building', variant: 'watch-house' },
    });
    lie(w, house);
    does(w, { t: 'build.place', def: 'watch-house', x: 48, z: 52, rot: 2 });
    expect(charterAsks.look(w, house.key).standing).toBe('done');
    w.table.lines = [];
    const ask = only(w, charterAsks);
    expect(ask.ref).toEqual({ kind: 'panel', panel: 'watch' });
    lie(w, ask);
    does(w, { t: 'watch.setTarget', size: 6 });
    expect(charterAsks.look(w, ask.key).standing).toBe('done');
  });
});

describe("the Village's Charter in a hamlet", () => {
  const goals = content.charterById.get('village')!.goals;
  const open = (...ids: string[]): void => {
    w.charter.charter = 'village';
    w.charter.progress = goals.map((g) => (ids.includes(g.id) ? 0 : g.target));
    w.charter.ready = false;
  };

  it('counts the kinds of supper while it is kinds that are wanted, in the words and in the number', () => {
    open('food');
    const kinds = flavorsOnOffer(w, 0);
    expect(kinds).toBeLessThan(3);
    const a = only(w, charterAsks);
    expect(a).toMatchObject({ key: 'charter:village.food', lane: 'ledger', value: kinds, target: 3 });
    lie(w, a);
    expect(charterAsks.look(w, a.key)).toEqual({ standing: 'open', value: kinds, target: 3 });
    const tiles = [48, 49, 50].flatMap((x) => [51, 52, 53].map((z): [number, number] => [x, z]));
    does(w, { t: 'zone.paint', zone: 'farms', tiles });
    expect(charterAsks.look(w, a.key)).toMatchObject({ standing: 'done', target: 3 });
  });

  it('says nothing of its evenings while there is hardly anybody to go out', () => {
    open('evenings');
    expect(asked(w, charterAsks)).toEqual(['charter:village.evenings']);
    w.residents = w.residents.slice(0, TABLE.eveningPeople - 1);
    expect(asked(w, charterAsks)).toEqual([]);
  });
});

describe("evenings the town's homes wait on", () => {
  beforeEach(() => {
    // Past the free households, on evenings nobody went out.
    while (w.households.length < (content.places.growthFreeHouseholds ?? 0))
      w.households.push({ ...w.households[0]!, id: w.nextId++, members: [] });
    w.evenings.history = [{ ...w.evenings.tonight, day: 0, weather: 'fair', grownups: 40, out: 4 }];
  });

  it('want a place to sit from one of you and somewhere to buy from the other, and are counted by halves', () => {
    const a = only(w, eveningAsks);
    expect(a).toMatchObject({ lane: 'both', value: 0, target: 2 });
    expect(a.closes).toMatch(/one of you/);
    lie(w, a);
    lay(w, 'bench', 50, 55, 1);
    expect(eveningAsks.look(w, a.key)).toMatchObject({ standing: 'open', value: 1 });
    does(w, { t: 'zone.paint', zone: 'shops', tiles: [[50, 52]] }, 0);
    expect(eveningAsks.look(w, a.key)).toMatchObject({ standing: 'done', value: 2 });
  });

  it('are no trouble once half the town goes out', () => {
    lie(w, only(w, eveningAsks));
    w.evenings.history[0]!.out = 30;
    expect(asked(w, eveningAsks)).toEqual([]);
    expect(eveningAsks.look(w, 'evenings:newcomers')).toEqual({ standing: 'done', by: [] });
    w.seats.pop();
    w.evenings.history[0]!.out = 4;
    w.table.lines = [];
    expect(only(w, eveningAsks).closes).not.toMatch(/one of you|the other/);
  });
});

describe('the village project', () => {
  it('is suggested when there is none, and starting one is done', () => {
    const a = only(w, projectAsks);
    expect(a.key).toBe('project:sign');
    lie(w, a);
    does(w, { t: 'project.start', def: 'village-sign', x: 50, z: 55, rot: 0 }, 1);
    expect(projectAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    // The porters have it in hand.
    expect(asked(w, projectAsks)).toEqual([]);
  });

  it('with its goods in waits for somebody to call a day', () => {
    does(w, { t: 'project.start', def: 'village-sign', x: 50, z: 55, rot: 0 }, 1);
    findById(w.buildings, w.projects.active!.siteId)!.rt!.construction!.needs.fill(0);
    const a = only(w, projectAsks);
    expect(a.key).toMatch(/^project:day\./);
    expect(words(a)).toMatch(/village sign/);
    lie(w, a);
    does(w, { t: 'project.workDay' }, 0);
    expect(projectAsks.look(w, a.key)).toEqual({ standing: 'done', by: [0] });
    expect(asked(w, projectAsks)).toEqual([]);
    does(w, { t: 'project.cancel' });
    expect(projectAsks.look(w, a.key).standing).toBe('gone');
  });
});

describe('trouble with a date on it', () => {
  it('a gang whose tracks were seen wants a door kept and lit, and the two of you halve it', () => {
    const t = threatFixture();
    w = t.state;
    w.threats.scheduled = {
      season: 0,
      year: 0,
      day: 3,
      side: 'n',
      band: 'gang' as never,
      strength: 4,
      telegraphTick: 0,
      signs: [],
    };
    w.settings.threat = 'standard' as never;
    w.tick = clock(0, 0, 2, 8);
    expect(asked(w, dangerAsks)).toEqual([]);
    w.threats.scheduled.signs = ['tracks'];
    const a = only(w, dangerAsks);
    expect(a.lane).toBe('both');
    expect(a.weight).toBeGreaterThanOrEqual(TABLE.urgent);
    expect(a.text).toMatch(/the north/);
    lie(w, a);
    const at = findById(w.buildings, a.base!)!;
    const front = frontOf(at);
    const door: [number, number] = [front % S, Math.floor(front / S)];
    if (a.target === 2) {
      does(w, { t: 'watch.setPosture', guards: [door] }, 0);
      expect(dangerAsks.look(w, a.key)).toMatchObject({ standing: 'open', value: 1 });
      lay(w, 'lantern', door[0] + 1, door[1] + 1, 1);
    } else if (a.ref?.kind === 'building') lay(w, 'lantern', door[0] + 1, door[1] + 1, 1);
    else does(w, { t: 'turnOut.call', kind: 'raid' }, 0);
    expect(dangerAsks.look(w, a.key).standing).toBe('done');
    w.threats.scheduled = null;
    expect(dangerAsks.look(w, a.key).standing).toBe('gone');
  });

  it('a frost over standing corn wants a turn-out, and a town that has had its one is told nothing', () => {
    w.tick = clock(0, 2, 2, 8);
    w.weather.events = [
      { id: 1, event: 'early-frost', start: clock(0, 2, 4, 3), end: clock(0, 2, 4, 8), forecastTick: 0 },
    ];
    expect(asked(w, dangerAsks)).toEqual([]);
    for (let x = 40; x < 50; x++) {
      w.map.fieldOwner[60 * S + x] = 1;
      w.map.crop[60 * S + x] = 3;
    }
    const a = only(w, dangerAsks);
    expect(a.key).toMatch(/^danger:frost\./);
    lie(w, a);
    does(w, { t: 'turnOut.call', kind: 'frost' }, 1);
    expect(dangerAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    expect(asked(w, dangerAsks)).toEqual([]);
  });
});

describe('the lighter things', () => {
  it('a name for a place folk have taken to, once a season at the most', () => {
    const id = `host:${f.b.wells[0]}`;
    const row = newPlaceState(id, 'the well by the lane', 0);
    row.visitors = [TABLE.nameVisitors - 1];
    w.places = [row];
    expect(asked(w, nameAsks)).toEqual([]);
    row.visitors = [11];
    const a = only(w, nameAsks);
    expect(a.closes).toMatch(/between you/);
    lie(w, a);
    does(w, { t: 'place.rename', id, name: 'The Bucket' }, 1);
    expect(nameAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    delete row.custom;
    w.table.aside = [['name:elsewhere', 99]];
    expect(asked(w, nameAsks)).toEqual([]);
  });

  it('a picnic, on a day with the weather and the larder for it, and not again for a while', () => {
    const bread = content.goodIndex.get('bread')!;
    const store = findById(w.buildings, f.b.granary)!;
    w.tick = clock(1, 0, 2, 6);
    for (const b of w.buildings) b.rt?.store.fill(0);
    expect(asked(w, outingAsks)).toEqual([]);
    store.rt!.store[bread] = 600;
    w.tick += 1;
    const a = only(w, outingAsks);
    expect(a.lane).toBe('both');
    lie(w, a);
    w.weather.today = 'rain';
    expect(outingAsks.look(w, a.key).standing).toBe('gone');
    expect(asked(w, outingAsks)).toEqual([]);
    w.weather.today = 'clear';
    does(w, { t: 'gathering.host', kind: a.key.endsWith('tea') ? 'tea' : 'picnic', x: 50, z: 58 }, 1);
    expect(outingAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    w.gatherings.list = [];
    w.gatherings.last = [['picnic', 25]];
    expect(asked(w, outingAsks)).toEqual([]);
    w.tick = clock(1, 3, 2, 6);
    expect(asked(w, outingAsks)).toEqual([]);
  });

  it('an ask from away is a thing to say yes or no to', () => {
    w.commissions.list = [
      {
        id: 7,
        def: 'stonecross-timber',
        from: 'Stonecross',
        status: 'offered',
        offeredTick: 0,
        deadlineTick: 0,
        progress: 0,
      },
    ];
    const a = only(w, commissionAsks);
    expect(a.text).toMatch(/timber for the Stonecross scaffolds/);
    lie(w, a);
    does(w, { t: 'commission.decline', id: 7 });
    expect(commissionAsks.look(w, a.key).standing).toBe('done');
    w.commissions.list[0]!.status = 'expired';
    expect(commissionAsks.look(w, a.key).standing).toBe('gone');
  });

  it('a tavern, of a town that misses one, can pay for it and has the timber', () => {
    const a = only(w, civicAsks);
    expect(a.key).toBe('civic:tavern');
    lie(w, a);
    w.economy.treasury = 10 * PENNIES_PER_COIN;
    expect(asked(w, civicAsks)).toEqual([]);
    w.economy.treasury = 500 * PENNIES_PER_COIN;
    for (const b of w.buildings) b.rt?.store.fill(0);
    expect(asked(w, civicAsks)).toEqual([]);
    insertBuilding(w, createTickCtx(w), content.buildingById.get('tavern')!, 48, 52, 2, 1, { site: true });
    expect(civicAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    expect(asked(w, civicAsks).includes('civic:tavern')).toBe(false);
  });

  it('a well, where most of those who go without one live', () => {
    const all = w.households;
    const served = waterServed(w);
    w.households = all.filter((h) => served.has(h.id));
    expect(asked(w, waterAsks)).toEqual([]);
    w.households = all;
    const a = only(w, waterAsks);
    lie(w, a);
    does(w, { t: 'build.place', def: 'well', x: 48, z: 52, rot: 2 }, 1);
    expect(waterAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    expect(asked(w, waterAsks)).toEqual([]);
  });
});
