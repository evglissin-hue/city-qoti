// What the Hearth is asked for: seats, light, something kind to look at, wishes, letters and pages. Never
// a thing there is no room for, or no coin for, or no hope of; and done when it is laid.
import { content, TABLE } from '@qoti/content';
import { beforeEach, describe, expect, it } from 'vitest';
import { PENNIES_PER_COIN, RoundFlags, TICKS_PER_DAY } from '../../src/constants';
import type { Gap, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { newPlaceState } from '../../src/state/evenings';
import { makeWish } from '../../src/systems/hearth/wishes';
import { placeIndex } from '../../src/systems/places';
import { gapAsks } from '../../src/systems/table/asks/gap';
import { patternAsks, plainWant } from '../../src/systems/table/asks/pattern';
import { seatAsks } from '../../src/systems/table/asks/seats';
import { storyAsks } from '../../src/systems/table/asks/story';
import { streetAsks } from '../../src/systems/table/asks/street';
import { wishAsks } from '../../src/systems/table/asks/wish';
import { createTickCtx } from '../../src/turn';
import { villageFixture, type VillageFixture } from '../fixtures/village';
import { S } from '../helpers';
import { asked, does, lay, lie, only, words } from './harness';

let f: VillageFixture;
let w: WorldState;
beforeEach(() => {
  f = villageFixture();
  w = f.state;
});

/** Nobody may spend a penny. */
function broke(): void {
  w.economy.treasury = -500 * PENNIES_PER_COIN;
}

describe('people who stood', () => {
  /** `n` people stood at a place last evening. */
  function stood(id: string, n: number): void {
    expect(placeIndex(w).byId.has(id)).toBe(true);
    if (!w.places.some((p) => p.id === id)) w.places.push(newPlaceState(id, 'the bench by the lane', 0));
    w.residents.forEach((r, i) => {
      r.round =
        i < n
          ? [
              {
                place: id,
                kind: 'meet',
                tile: 0,
                draw: 40,
                flags: RoundFlags.arrived | RoundFlags.standing,
                arrived: 1,
              },
            ]
          : [];
    });
  }

  /** A bench on open ground, and the sitting spot it makes. */
  function spot(): string {
    lay(w, 'bench', 50, 58);
    return `seats:${w.decor[w.decor.length - 1]!.id}`;
  }

  it('want seats where they stood, counted only when the place counts them as its own', () => {
    const id = spot();
    stood(id, TABLE.stood - 1);
    expect(asked(w, seatAsks)).toEqual([]);
    stood(id, 9);
    const a = only(w, seatAsks);
    expect(a).toMatchObject({ key: `seats:${id}`, lane: 'hearth', about: 'seats', value: 0, target: 2 });
    expect(a.text).toMatch(/nine/i);
    expect(a.closes).toMatch(/^Two more benches/);
    expect(a.take).toEqual({ tool: 'decor', variant: 'bench' });
    lie(w, a);
    // One across the meadow is a place of its own, and takes nobody in here.
    lay(w, 'bench', 50, 64);
    expect(seatAsks.look(w, a.key)).toMatchObject({ standing: 'open', value: 0, target: 2 });
    lay(w, 'bench', 52, 58);
    expect(seatAsks.look(w, a.key)).toMatchObject({ standing: 'open', value: 1, target: 2 });
    lay(w, 'bench', 50, 60, 0);
    expect(seatAsks.look(w, a.key)).toEqual({ standing: 'done', value: 2, target: 2, by: [0, 1] });
  });

  it('at a well, a stall or a spot that is full are left on their feet: no bench would be theirs', () => {
    lay(w, 'bench', 50, 58);
    stood(`host:${f.b.wells[0]}`, 9);
    expect(asked(w, seatAsks)).toEqual([]);
    const id = `seats:${w.decor[w.decor.length - 1]!.id}`;
    for (const [x, z] of [
      [51, 58],
      [52, 58],
      [50, 59],
    ] as const)
      lay(w, 'bench', x, z);
    stood(id, 9);
    expect(asked(w, seatAsks)).toEqual([]);
  });

  it('are not mentioned to a town that cannot buy a bench, nor when their place has gone', () => {
    const id = spot();
    stood(id, 9);
    broke();
    expect(asked(w, seatAsks)).toEqual([]);
    does(w, { t: 'decor.remove', ids: [Number(id.slice(6))] }, 1);
    expect(seatAsks.look(w, `seats:${id}`).standing).toBe('gone');
  });
});

describe('a town with nothing to sit on', () => {
  const seatless = (): void => {
    w.decor = w.decor.filter((d) => !content.decorById.get(d.def)?.seats);
  };

  it('asks for its first seat, wherever it goes, and never again once there is one', () => {
    seatless();
    const a = only(w, seatAsks);
    expect(a).toMatchObject({ key: 'seats:first', lane: 'hearth', ref: { kind: 'tool', tool: 'decor' } });
    expect(a.text).toContain(w.settings.townName);
    lie(w, a);
    lay(w, 'lantern', 45, 52);
    expect(seatAsks.look(w, a.key).standing).toBe('open');
    lay(w, 'bench', 47, 52, 0);
    expect(seatAsks.look(w, a.key)).toEqual({ standing: 'done', by: [0] });
    expect(asked(w, seatAsks)).toEqual([]);
  });

  it('is not told so while it cannot buy a bench', () => {
    seatless();
    broke();
    expect(asked(w, seatAsks)).toEqual([]);
  });
});

describe('streets', () => {
  beforeEach(() => {
    w.streets = [{ id: w.nextId++, anchor: 50 * S + 50, name: 'Mill Lane' }];
  });
  const walk = (layer: 'footfallEve' | 'footfallDay', n: number): void => {
    for (let x = 40; x < 60; x++) w.map[layer][50 * S + x] = n;
  };

  it('walked in the dark want a lantern, wherever on the dark of it', () => {
    walk('footfallEve', TABLE.darkSteps - 1);
    expect(asked(w, streetAsks)).toEqual([]);
    walk('footfallEve', 14);
    const a = only(w, streetAsks, 'dark');
    expect(a.text).toMatch(/Mill Lane/);
    expect(a.text).toMatch(/fourteen/);
    expect(a.ref).toMatchObject({ kind: 'tile' });
    expect(a.take).toEqual({ tool: 'decor', variant: 'lantern' });
    lie(w, a);
    // One away from the street is not of it.
    lay(w, 'lantern', 50, 58);
    expect(streetAsks.look(w, a.key).standing).toBe('open');
    lay(w, 'lantern', 50, 52);
    expect(streetAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    broke();
    expect(asked(w, streetAsks)).toEqual([]);
  });

  it('with nothing kind on them want three small things', () => {
    walk('footfallDay', 40);
    w.map.charm.fill(0);
    const a = only(w, streetAsks, 'bare');
    expect(a).toMatchObject({ value: 0, target: TABLE.barePieces, about: 'charm' });
    lie(w, a);
    for (const x of [42, 46]) lay(w, 'planter', x, 52);
    expect(streetAsks.look(w, a.key)).toMatchObject({ standing: 'open', value: 2 });
    lay(w, 'planter', 54, 52);
    expect(streetAsks.look(w, a.key)).toMatchObject({ standing: 'done', by: [1] });
    w.streets = [];
    expect(streetAsks.look(w, a.key).standing).toBe('gone');
  });
});

describe('a wish', () => {
  function wish(template: string, who = 0): string {
    const r = findById(w.residents, f.residents[who]!)!;
    const made = makeWish(w, createTickCtx(w), r, content.wishById.get(template)!);
    return `wish:${made.id}.${r.id}.${template}`;
  }

  it('is asked for in its own words with the plainest way to grant it, and is done the moment it is true', () => {
    const key = wish('somewhere-to-sit');
    const a = only(w, wishAsks);
    const r = findById(w.residents, f.residents[0]!)!;
    expect(a).toMatchObject({
      key,
      lane: 'hearth',
      closes: `A bench within three steps of ${r.given}'s door.`,
    });
    expect(a.text).toContain(r.given);
    lie(w, a);
    expect(wishAsks.look(w, key).standing).toBe('open');
    lay(w, 'bench', 43, 46);
    expect(wishAsks.look(w, key).standing).toBe('done');
  });

  it('that wants a building is done when the site is marked out', () => {
    for (const id of f.b.wells) does(w, { t: 'build.remove', ids: [id] });
    const key = wish('a-second-well');
    const a = only(w, wishAsks);
    expect(a.closes).toMatch(/^A well within/);
    lie(w, a);
    does(w, { t: 'build.place', def: 'well', x: 48, z: 52, rot: 2 });
    expect(wishAsks.look(w, key)).toEqual({ standing: 'done', by: [0] });
  });

  it('for a stall asks for the stall and not for a square, and only where one would stand', () => {
    w.buildings = w.buildings.filter((b) => !content.buildingById.get(b.def)?.tags?.includes('market'));
    wish('market-nearer-home');
    const a = only(w, wishAsks);
    expect(a.closes).toMatch(/^A market stall within fourteen steps of/);
    expect(a.take).toEqual({ tool: 'building', variant: 'market-stall' });
    // Every tile for a long way round built up: a wish nobody could grant today is not on the card.
    w.map.occupant.fill(1);
    expect(asked(w, wishAsks)).toEqual([]);
  });

  it('that needs several is counted', () => {
    const key = wish('flowers-on-the-lane');
    const a = only(w, wishAsks);
    expect(a).toMatchObject({ value: 0, target: 3 });
    lie(w, a);
    lay(w, 'flower-bed', 43, 46);
    expect(wishAsks.look(w, key)).toMatchObject({ standing: 'open', value: 1, target: 3 });
  });

  it('that will be let go before tomorrow is left alone, and one with a day to run is pressed', () => {
    const key = wish('somewhere-to-sit');
    const it = w.wishes.find((x) => x.id === Number(key.slice(5).split('.')[0]))!;
    const usual = only(w, wishAsks).weight;
    it.expiresTick = w.tick + TICKS_PER_DAY + 10;
    expect(only(w, wishAsks).weight).toBe(usual + TABLE.weight.wishLast);
    it.expiresTick = w.tick + TICKS_PER_DAY - 10;
    expect(asked(w, wishAsks)).toEqual([]);
  });

  it('for several wants room for them all, and is taken up when the ground is built on', () => {
    const key = wish('flowers-on-the-lane');
    lie(w, only(w, wishAsks));
    expect(wishAsks.look(w, key).standing).toBe('open');
    // Two tiles left by the door, and three flower beds wanted.
    const open = [43, 44].map((x) => 46 * S + x);
    for (let i = 0; i < w.map.occupant.length; i++) if (!open.includes(i)) w.map.occupant[i] = 1;
    expect(asked(w, wishAsks)).toEqual([]);
    expect(wishAsks.look(w, key).standing).toBe('gone');
  });

  it('nobody can promise is left to the Wishes book', () => {
    wish('quiet-please', 0);
    wish('fresh-fish', 4);
    expect(asked(w, wishAsks)).toEqual([]);
  });

  it('let go is gone, and one granted in the same hour is done', () => {
    const key = wish('somewhere-to-sit');
    const [id, who] = key.slice(5).split('.').map(Number);
    lie(w, only(w, wishAsks));
    w.wishes = w.wishes.filter((x) => x.id !== id);
    expect(wishAsks.look(w, key).standing).toBe('gone');
    w.stats.digest.push([who!, 'somewhere-to-sit']);
    expect(wishAsks.look(w, key).standing).toBe('done');
  });
});

describe('a gap', () => {
  const open = (over: Partial<Gap>): Gap => {
    const gap: Gap = {
      id: w.nextId++,
      kind: 'nobodyPasses',
      subject: '',
      tile: 0,
      openedDay: 0,
      n: 0,
      ...over,
    };
    w.gaps.open.push(gap);
    return gap;
  };

  it('about a shop nobody passes is done when a seat stands by its door, and not asked about again', () => {
    const gap = open({ kind: 'nobodyPasses', subject: `building:${f.b.stalls[0]}` });
    const a = only(w, gapAsks);
    expect(a).toMatchObject({ key: `gap:${gap.id}`, lane: 'hearth', about: 'seats' });
    lie(w, a);
    lay(w, 'bench', 77, 46);
    expect(gapAsks.look(w, a.key).standing).toBe('open');
    lay(w, 'bench', 76, 51);
    expect(gapAsks.look(w, a.key)).toEqual({ standing: 'done', by: [1] });
    // The town closes it of an evening, when somebody has come: until then there is nothing more to do.
    expect(asked(w, gapAsks)).toEqual([]);
  });

  it("about a place with nothing to sell is the Ledger's, and a stall by it is the deed", () => {
    const id = `host:${f.b.wells[1]}`;
    w.places.push(newPlaceState(id, 'the lower well', 0));
    const gap = open({ kind: 'nothingToSell', subject: id, tile: 72 * S + 60, n: 9 });
    const a = only(w, gapAsks);
    expect(a.lane).toBe('ledger');
    expect(a.text).toMatch(/lower well/i);
    lie(w, a);
    does(w, { t: 'zone.paint', zone: 'shops', tiles: [[62, 71]] });
    expect(gapAsks.look(w, `gap:${gap.id}`).standing).toBe('done');
  });

  it('about a dark door is done when the lantern is hung, though it light only at dusk', () => {
    const gap = open({ kind: 'darkDoor', subject: `building:${f.b.storehouses[0]}` });
    const a = only(w, gapAsks);
    expect(a.about).toBe('light');
    lie(w, a);
    lay(w, 'lantern', 39, 51);
    expect(gapAsks.look(w, `gap:${gap.id}`).standing).toBe('done');
  });

  it('that closed takes its closers with it, and one dropped is gone', () => {
    const gap = open({ kind: 'nobodyPasses', subject: `building:${f.b.stalls[0]}` });
    lie(w, only(w, gapAsks));
    w.gaps.open = [];
    expect(gapAsks.look(w, `gap:${gap.id}`).standing).toBe('gone');
    w.gaps.closed = [{ ...gap, closedDay: 1, closers: [0] }];
    expect(gapAsks.look(w, `gap:${gap.id}`)).toEqual({ standing: 'done', by: [0] });
  });

  it('has no line in a town that cannot buy a bench', () => {
    open({ kind: 'nobodyPasses', subject: `building:${f.b.stalls[0]}` });
    broke();
    expect(asked(w, gapAsks)).toEqual([]);
  });
});

describe('the Pattern Book', () => {
  it('speaks of a page only once its hint is up, by the hint and never by name, and only of what can be laid', () => {
    const well = findById(w.buildings, f.b.wells[0])!;
    lay(w, 'bench', well.x + 3, well.z);
    lay(w, 'cherry-tree', well.x - 1, well.z + 3);
    w.hearth.hints = [];
    expect(asked(w, patternAsks)).toEqual([]);
    w.hearth.hints = ['well-gathering-place'];
    const a = only(w, patternAsks);
    const def = content.patternById.get('well-gathering-place')!;
    // The hint, as far as its last comma that fits two rows of the card.
    expect(a.text).toBe('Where people fetch water they might linger, given a couple of seats.');
    expect(def.hint.startsWith(a.text.slice(0, -1))).toBe(true);
    expect(words(a)).not.toContain(def.name);
    expect(a.closes).toBe('One more bench beside the well.');
    lie(w, a);
    expect(patternAsks.look(w, a.key).standing).toBe('open');
    w.hearth.discovered.push({ pattern: def.id, tick: 0, seat: 0, together: true, anchor: 0 });
    expect(patternAsks.look(w, a.key)).toEqual({ standing: 'done', by: [0, 1] });
  });

  it('keeps its working to itself', () => {
    expect(plainWant('2 more benches beside the well (1 there now)')).toBe(
      'Two more benches beside the well',
    );
    expect(plainWant('a lit path of 10 steps (the longest runs 4; keep lanterns close)')).toBe(
      'A lit path of ten steps',
    );
  });
});

describe('a letter', () => {
  function story(arc: string, step: number): string {
    const row = w.stories.find((s) => s.arc === arc)!;
    row.residentId = f.residents[0]!;
    row.step = step;
    row.stepTick = 0;
    return `story:${arc}.${step}`;
  }

  it("that wants something laid near a home is the Hearth's, and is done when it is laid", () => {
    const key = story('inventor', 1);
    const a = only(w, storyAsks);
    expect(a).toMatchObject({ key, lane: 'hearth' });
    lie(w, a);
    lay(w, 'lantern', 43, 46);
    expect(storyAsks.look(w, key).standing).toBe('done');
  });

  it('that wants a baker comes down to a mill, then a plot by it, and then to waiting', () => {
    w.buildings = w.buildings.filter((b) => b.trade !== 'baker' && b.def !== 'windmill');
    const key = story('inventor', 0);
    const mill = only(w, storyAsks);
    expect(mill).toMatchObject({
      key,
      lane: 'ledger',
      ref: { kind: 'tool', tool: 'building', variant: 'windmill' },
    });
    lie(w, mill);
    does(w, { t: 'build.place', def: 'windmill', x: 48, z: 58, rot: 0 });
    expect(storyAsks.look(w, key)).toEqual({ standing: 'done', by: [0] });
    w.table.lines = [];
    const plot = only(w, storyAsks);
    expect(plot.closes).toMatch(/windmill.*baker/);
    lie(w, plot);
    const tiles: [number, number][] = [];
    for (let x = 48; x < 54; x++) tiles.push([x, 53]);
    does(w, { t: 'zone.paint', zone: 'crafts', tiles });
    expect(storyAsks.look(w, key).standing).toBe('done');
  });

  it('that waits on a wedding or an invention is left to wait', () => {
    story('inventor', 4);
    story('musician', 2);
    expect(asked(w, storyAsks)).toEqual([]);
  });

  it('answered, or from somebody who has left, is done or gone', () => {
    const key = story('inventor', 1);
    lie(w, only(w, storyAsks));
    w.stories.find((s) => s.arc === 'inventor')!.step = 2;
    expect(storyAsks.look(w, key).standing).toBe('done');
    w.stories.find((s) => s.arc === 'inventor')!.residentId = 0;
    expect(storyAsks.look(w, key).standing).toBe('gone');
  });
});
