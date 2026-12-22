// Wishes, more and rotating (docs/build/cycle-p7g-wishes.md). The seasons in data, leaving
// with the season, the town-wide rest, the freshness weight, and every target reachable.
import { content, type WishTemplate } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { hashState } from '../../src/state/hash';
import { seasonAt } from '../../src/state/seasons';
import {
  checkWishes,
  generateWishes,
  inSeason,
  isResting,
  makeWish,
  pickWeight,
  seasonEndDay,
  WISH_FRESH_DAYS,
  WISH_MIN_SEASON_DAYS,
  wishMemoryOf,
} from '../../src/systems/hearth/wishes';
import { writeDigest } from '../../src/systems/chronicle';
import { achievable, goodAvailable } from '../../src/systems/hearth/wishes/achievable';
import { createTickCtx } from '../../src/turn';
import { hamletFixture } from '../fixtures/hamlet';
import { build, decor, events, runHours } from './helpers';

const SEASON = DAYS_PER_SEASON * TICKS_PER_DAY;
const wish = (id: string): WishTemplate => content.wishById.get(id)!;
const NEW = content.wishes.filter(
  (t) =>
    ![
      'a-bench-by-the-pond',
      'a-garden-plot',
      // The Town's own wish (a library for the Bookish), not one of the seasonal repertoire.
      'a-library-near-home',
      'a-pond-in-sight',
      'a-proper-path',
      'a-second-well',
      'a-well-closer',
      'bakery-nearby',
      'flowers-on-the-lane',
      'fresh-fish',
      'lantern-on-my-way-home',
      'neighbors',
      'quiet-please',
      'river-bench',
      'somewhere-for-the-ducks',
      'somewhere-to-sit',
      'tree-by-my-window',
    ].includes(t.id),
);

/** 06:00 on day `day` (1 to 6) of `season` in year one. */
function at(s: WorldState, season: number, day = 1): void {
  s.tick = (season * DAYS_PER_SEASON + day - 1) * TICKS_PER_DAY;
}

describe('the repertoire', () => {
  it('has at least twenty new templates, about half for each lane', () => {
    expect(NEW.length).toBeGreaterThanOrEqual(20);
    const hearth = NEW.filter((t) => t.lane === 'hearth').length;
    expect(Math.abs(hearth - (NEW.length - hearth))).toBeLessThanOrEqual(2);
  });

  it('gives every season at least four seasonal templates, and some for any season', () => {
    for (let season = 0; season < 4; season++)
      expect(
        NEW.filter((t) => t.seasons?.includes(season)).length,
        `season ${season}`,
      ).toBeGreaterThanOrEqual(4);
    expect(NEW.filter((t) => !t.seasons).length).toBeGreaterThanOrEqual(3);
  });

  it('writes two to four asks, two or three letters and the digest phrases for each', () => {
    for (const t of NEW) {
      expect(t.text.length, t.id).toBeGreaterThanOrEqual(2);
      expect(t.text.length, t.id).toBeLessThanOrEqual(4);
      expect(t.thanks.length, t.id).toBeGreaterThanOrEqual(2);
      expect(t.thanks.length, t.id).toBeLessThanOrEqual(3);
      expect(t.digest?.length, t.id).toBeGreaterThanOrEqual(2);
      for (const line of [...t.text, ...t.thanks, ...(t.digest ?? [])])
        expect(line, t.id).not.toMatch(/\u2014| {2}/);
      for (const line of t.text) expect(line, t.id).toContain('{name}');
    }
  });

  it('names seasons as sets of 0 to 3, and has a kind word for every seasonal template', () => {
    for (const t of content.wishes) {
      if (!t.seasons) {
        expect(t.gone, t.id).toBeUndefined();
        continue;
      }
      expect(t.seasons.length, t.id).toBeGreaterThan(0);
      expect(t.seasons.length, t.id).toBeLessThan(4);
      for (const season of t.seasons) expect([0, 1, 2, 3], t.id).toContain(season);
      expect(new Set(t.seasons).size, t.id).toBe(t.seasons.length);
      expect(t.gone?.length, t.id).toBeGreaterThanOrEqual(1);
      // Each finishes a sentence: lowercase start, no full stop, no placeholder.
      for (const line of t.gone ?? []) expect(line, t.id).toMatch(/^[a-z][^{}.]*$/);
    }
  });

  it('keeps the season checks in data: no template asks the calendar in a condition', () => {
    for (const t of content.wishes) {
      const text = JSON.stringify([t.when, t.target]);
      expect(text, t.id).not.toMatch(/seasonIs|riverFrozen/);
    }
    expect(wish('neighbors').seasons).toEqual([0, 1]);
    expect(wish('fresh-fish').seasons).toEqual([0, 1, 2]);
  });
});

describe('seasons', () => {
  it('knows where a run of seasons ends, round the turn of the year too', () => {
    const f = hamletFixture();
    const s = f.state;
    at(s, 3, 2);
    // Winter only: the day after winter's last.
    expect(seasonEndDay(wish('a-bird-table'), s.tick)).toBe(4 * DAYS_PER_SEASON);
    // Winter and spring: through to the end of next spring.
    expect(seasonEndDay(wish('something-for-the-cough'), s.tick)).toBe(5 * DAYS_PER_SEASON);
    // Out of season, or no seasons at all.
    expect(seasonEndDay(wish('a-swing'), s.tick)).toBe(-1);
    expect(seasonEndDay(wish('a-hedge'), s.tick)).toBe(-1);
  });

  it('never offers a seasonal template out of season', () => {
    for (const t of content.wishes) {
      if (!t.seasons) continue;
      for (let season = 0; season < 4; season++) {
        if (t.seasons.includes(season)) continue;
        const f = hamletFixture();
        const s = f.state;
        s.charter.rank = 'village';
        s.hearth.unlocked.push('brazier', 'dovecote');
        // A home out on its own, so that most of what could be wanted is.
        findById(s.households, f.households[2])!.homeId = build(s, 'cottage', 140, 140).id;
        at(s, season, 2);
        expect(inSeason(t, s.tick), t.id).toBe(false);
        expect(generateWishes(s, createTickCtx(s), [t]), `${t.id} in season ${season}`).toBe(0);
      }
    }
  });

  it('does not offer one with under two days of its season left, and caps the wish at the season', () => {
    const t = wish('a-bird-table');
    expect(WISH_MIN_SEASON_DAYS).toBe(2);
    const late = hamletFixture();
    at(late.state, 3, DAYS_PER_SEASON);
    expect(generateWishes(late.state, createTickCtx(late.state), [t])).toBe(0);
    const f = hamletFixture();
    const s = f.state;
    at(s, 3, DAYS_PER_SEASON - 1);
    expect(generateWishes(s, createTickCtx(s), [t])).toBe(1);
    // It lasts until midnight at the end of winter, not the usual six days.
    const w = s.wishes[0]!;
    expect(seasonAt(w.expiresTick - 1).season).toBe(3);
    expect(seasonAt(w.expiresTick).season).toBe(0);
    expect(w.expiresTick - w.createdTick).toBeLessThan(2 * TICKS_PER_DAY);
    // A two-season template asked in its first season runs its usual length.
    const g = hamletFixture();
    at(g.state, 2, 1);
    const lamp = makeWish(
      g.state,
      createTickCtx(g.state),
      g.state.residents[0]!,
      wish('candles-for-the-dark'),
    );
    expect(lamp.expiresTick - lamp.createdTick).toBe(6 * TICKS_PER_DAY);
  });

  it('lets a seasonal wish leave with its season: no penalty, not counted as let go, and it rests', () => {
    const f = hamletFixture();
    const s = f.state;
    const t = wish('a-swing');
    at(s, 1, 3);
    expect(generateWishes(s, createTickCtx(s), [t])).toBe(1);
    const w = s.wishes[0]!;
    const r = findById(s.residents, w.residentId)!;
    const mood = r.mood;
    // The last hour of summer: still open.
    s.tick = w.expiresTick - 1;
    expect(checkWishes(s, createTickCtx(s))).toEqual([0, 0]);
    expect(s.wishes).toHaveLength(1);
    // Autumn: gone, kindly.
    s.tick = w.expiresTick;
    expect(seasonAt(s.tick).season).toBe(2);
    const ctx = createTickCtx(s);
    expect(checkWishes(s, ctx)).toEqual([0, 0]);
    expect(s.wishes).toHaveLength(0);
    expect(events(ctx, 'wish.expired').map((e) => e.id)).toEqual([w.id]);
    // The kind word waits for the week's digest; nothing is said on the spot.
    expect(events(ctx, 'notify')).toHaveLength(0);
    expect(s.stats.digestGone).toEqual([[r.id, t.id]]);
    expect(r.wishId).toBe(0);
    expect(r.mood).toBe(mood);
    expect(r.modifiers).toHaveLength(0);
    expect(s.stats.wishesExpired).toBe(0);
    expect(s.stats.wishesGranted).toBe(0);
    expect(isResting(s, t)).toBe(true);
  });

  it('grants a seasonal wish in its last hour as any other', () => {
    const f = hamletFixture();
    const s = f.state;
    at(s, 1, 3);
    const r = s.residents[0]!;
    const w = makeWish(s, createTickCtx(s), r, wish('a-swing'));
    const home = findById(s.buildings, w.home)!;
    decor(s, 'swing', home.x, home.z - 1);
    s.tick = w.expiresTick - 1;
    expect(checkWishes(s, createTickCtx(s))).toEqual([1, 0]);
  });
});

describe('the kind word in the digest', () => {
  it('adds a sentence to the week of granted wishes', () => {
    const f = hamletFixture();
    const s = f.state;
    const ids = s.residents.map((r) => r.id);
    s.stats.digest = [[ids[0]!, 'somewhere-to-sit']];
    s.stats.digestGone = [
      [ids[1]!, 'skating-lantern'],
      [ids[3]!, 'a-swing'],
    ];
    writeDigest(s, createTickCtx(s));
    const entry = s.chronicle.at(-1)!;
    expect(entry.kind).toBe('wishes-digest');
    expect(entry.text).toMatch(/one wish/);
    expect(entry.text).toMatch(
      /(Meanwhile|Elsewhere|And, for the record), the skating wish went out with the thaw and the swing wish went in with the long evenings\.$/,
    );
    expect(entry.text).not.toMatch(/[{}]/);
    expect(entry.refs).toEqual([ids[0], ids[1], ids[3]]);
    expect(s.stats.digest).toHaveLength(0);
    expect(s.stats.digestGone).toHaveLength(0);
  });

  it('writes the entry in a week when no wish came true', () => {
    const f = hamletFixture();
    const s = f.state;
    s.stats.digestGone = [[s.residents[0]!.id, 'skating-lantern']];
    const digests = (): number => s.chronicle.filter((c) => c.kind === 'wishes-digest').length;
    writeDigest(s, createTickCtx(s));
    expect(digests()).toBe(1);
    const entry = s.chronicle.at(-1)!;
    expect(entry.kind).toBe('wishes-digest');
    expect(entry.text).toMatch(/the skating wish went out with the thaw\.$/);
    expect(entry.text).not.toMatch(/[{}]|came true: /);
    expect(s.stats.digestGone).toHaveLength(0);
    // And nothing at all in a week with neither.
    writeDigest(s, createTickCtx(s));
    expect(digests()).toBe(1);
  });

  it('says a word once for two wishes of one template, and names three at most', () => {
    const f = hamletFixture();
    const s = f.state;
    const id = s.residents[0]!.id;
    s.stats.digestGone = [
      [id, 'skating-lantern'],
      [id, 'skating-lantern'],
      [id, 'a-swing'],
      [id, 'cider-for-the-evenings'],
      [id, 'spring-greens'],
    ];
    writeDigest(s, createTickCtx(s));
    const text = s.chronicle.at(-1)!.text;
    expect(text.match(/skating wish/g)).toHaveLength(1);
    expect(text).toMatch(/swing wish/);
    expect(text).toMatch(/cider wish/);
    expect(text).not.toMatch(/spring greens/);
  });
});

describe('rest', () => {
  it('rests a granted template town-wide for a season, then offers it again', () => {
    const f = hamletFixture();
    const s = f.state;
    const t = wish('a-hedge');
    expect(generateWishes(s, createTickCtx(s), [t])).toBe(1);
    const w = s.wishes[0]!;
    const home = findById(s.buildings, w.home)!;
    decor(s, 'hedge', home.x, home.z - 1);
    decor(s, 'hedge', home.x + 1, home.z - 1);
    s.tick += TICKS_PER_HOUR;
    const granted = s.tick;
    expect(checkWishes(s, createTickCtx(s))).toEqual([1, 0]);
    expect(wishMemoryOf(s, t.id)).toEqual({
      template: t.id,
      offeredTick: w.createdTick,
      restsUntil: granted + SEASON,
    });
    // No other home asks while it rests, to the last tick.
    for (const tick of [granted + 1, granted + TICKS_PER_DAY, granted + SEASON - 1]) {
      s.tick = tick;
      expect(isResting(s, t)).toBe(true);
      expect(generateWishes(s, createTickCtx(s), [t])).toBe(0);
    }
    s.tick = granted + SEASON;
    expect(isResting(s, t)).toBe(false);
    expect(generateWishes(s, createTickCtx(s), [t])).toBe(1);
    expect(s.wishes[0]!.home).not.toBe(w.home);
  });

  it('rests a template that was let go, for its own `rest` when it names one', () => {
    const f = hamletFixture();
    const s = f.state;
    const t: WishTemplate = { ...wish('a-hedge'), rest: 2 };
    const w = makeWish(s, createTickCtx(s), s.residents[0]!, t);
    s.tick = w.expiresTick;
    expect(checkWishes(s, createTickCtx(s))).toEqual([0, 1]);
    // checkWishes reads the template from content: the default season.
    expect(wishMemoryOf(s, t.id)!.restsUntil).toBe(s.tick + SEASON);
    expect(generateWishes(s, createTickCtx(s), [t])).toBe(0);
  });

  it('does not rest a template whose wisher left the valley', () => {
    const f = hamletFixture();
    const s = f.state;
    const t = wish('a-hedge');
    const w = makeWish(s, createTickCtx(s), s.residents[0]!, t);
    s.residents.splice(s.residents.indexOf(findById(s.residents, w.residentId)!), 1);
    expect(checkWishes(s, createTickCtx(s))).toEqual([0, 1]);
    expect(isResting(s, t)).toBe(false);
  });

  it('keeps the memory sorted by template id, one row each', () => {
    const f = hamletFixture();
    const s = f.state;
    for (let day = 0; day < 20; day++) {
      s.tick = day * TICKS_PER_DAY + 1;
      generateWishes(s, createTickCtx(s));
      for (const w of [...s.wishes]) if (day % 3 === 0) w.expiresTick = s.tick;
      checkWishes(s, createTickCtx(s));
    }
    const ids = s.wishMemory.map((m) => m.template);
    expect(ids.length).toBeGreaterThan(3);
    expect(ids).toEqual([...new Set(ids)].sort());
    for (const m of s.wishMemory) expect(content.wishById.has(m.template)).toBe(true);
  });
});

describe('freshness', () => {
  it('weighs a template its own weight to twice that, by the days since it was last offered', () => {
    const f = hamletFixture();
    const s = f.state;
    const t = wish('somewhere-to-sit');
    const own = t.weight ?? 1;
    expect(WISH_FRESH_DAYS).toBe(2 * DAYS_PER_SEASON);
    // Never offered: double.
    expect(pickWeight(s, t)).toBe(own * 2 * WISH_FRESH_DAYS);
    makeWish(s, createTickCtx(s), s.residents[0]!, t);
    const offered = s.tick;
    // Just offered: its own weight. Then a twelfth more each day, to double at two seasons, and no more.
    expect(pickWeight(s, t)).toBe(own * WISH_FRESH_DAYS);
    s.tick = offered + 3 * TICKS_PER_DAY;
    expect(pickWeight(s, t)).toBe(own * (WISH_FRESH_DAYS + 3));
    s.tick = offered + DAYS_PER_SEASON * TICKS_PER_DAY;
    expect(pickWeight(s, t) * 2).toBe(own * WISH_FRESH_DAYS * 3);
    s.tick = offered + 2 * DAYS_PER_SEASON * TICKS_PER_DAY;
    expect(pickWeight(s, t)).toBe(own * 2 * WISH_FRESH_DAYS);
    s.tick = offered + 9 * DAYS_PER_SEASON * TICKS_PER_DAY;
    expect(pickWeight(s, t)).toBe(own * 2 * WISH_FRESH_DAYS);
  });

  it('picks the long-unheard of two equal templates more often', () => {
    // Two copies of one template under two ids: one heard this morning, one two seasons ago.
    const base = wish('a-hedge');
    const heard: WishTemplate = { ...base, id: 'heard' };
    const fresh: WishTemplate = { ...base, id: 'unheard' };
    let picks = 0;
    const runs = 60;
    for (let k = 0; k < runs; k++) {
      const f = hamletFixture();
      const s = f.state;
      // A different roll each time: the stream moves on k draws first.
      const warm = createTickCtx(s).rng('wishes');
      for (let i = 0; i < k; i++) warm.int(1000);
      s.tick = 2 * SEASON;
      s.wishMemory.push(
        { template: 'heard', offeredTick: s.tick - 1, restsUntil: 0 },
        { template: 'unheard', offeredTick: 0, restsUntil: 0 },
      );
      for (const r of s.residents.slice(1)) r.bond = 5;
      generateWishes(s, createTickCtx(s), [heard, fresh]);
      if (s.wishes[0]?.template === 'unheard') picks++;
    }
    // Two to one: about forty of sixty.
    expect(picks).toBeGreaterThan(runs / 2 + 3);
    expect(picks).toBeLessThan(runs - 5);
  });
});

describe('no wish for what cannot be done', () => {
  it('holds the Village wishes until the Charter', () => {
    const f = hamletFixture();
    const s = f.state;
    for (const id of [
      'a-dovecote',
      'a-hot-bath',
      'a-winter-fire',
      'bees-for-the-garden',
      'something-for-the-cough',
      'the-fiddle',
      'the-school-bell',
    ]) {
      const t = wish(id);
      expect(achievable(s, t.target), id).toBe(false);
      if (t.seasons) at(s, t.seasons[0]!, 2);
      expect(generateWishes(s, createTickCtx(s), [t]), id).toBe(0);
    }
  });

  it('finds every target achievable in a Village with its Charter pieces', () => {
    const f = hamletFixture();
    const s = f.state;
    s.charter.rank = 'village';
    // What the Village Charter unlocks for the Hearth (content/charters.ts).
    const charter = content.charters.find((c) => c.id === 'village') ?? content.charters[0]!;
    for (const id of charter.unlocks) if (content.decorById.has(id)) s.hearth.unlocked.push(id);
    // A Town's wish waits for the Town: its building cannot be placed before.
    const TOWN = ['a-library-near-home'];
    for (const t of content.wishes) expect(achievable(s, t.target), t.id).toBe(!TOWN.includes(t.id));
    s.charter.rank = 'town';
    for (const id of TOWN) expect(achievable(s, wish(id).target), id).toBe(true);
  });

  it('asks for a good on a stall only once the town holds it or can make it', () => {
    const f = hamletFixture();
    const s = f.state;
    // Bread: a baker stands. Fish: a Fishery can be placed. Honey: bees could be kept on farmland.
    for (const good of [
      'bread',
      'fish',
      'honey',
      'candles',
      'cider',
      'cheese',
      'cloth',
      'fruit',
      'vegetables',
    ])
      expect(goodAvailable(s, good), good).toBe(true);
    // Nobody in a Hamlet makes soap or coats (the masters bring them), and none is in store.
    for (const good of ['soap', 'coats', 'nonsense']) expect(goodAvailable(s, good), good).toBe(false);
    expect(achievable(s, { code: 'shelfInReach', ref: 'soap' })).toBe(false);
    const soap = content.goodIndex.get('soap')!;
    findById(s.buildings, f.b.storehouse)!.rt!.store[soap] = 1;
    expect(achievable(s, { code: 'shelfInReach', ref: 'soap' })).toBe(true);
  });
});

describe('determinism', { tags: ['long'] }, () => {
  it('gives the same wishes and the same memory for the same seed', () => {
    const one = hamletFixture();
    const two = hamletFixture();
    for (const f of [one, two]) {
      for (let day = 0; day < 4; day++) runHours(f.state, 24);
    }
    expect(one.state.wishMemory.length).toBeGreaterThan(0);
    expect(one.state.wishes).toEqual(two.state.wishes);
    expect(one.state.wishMemory).toEqual(two.state.wishMemory);
    expect(hashState(one.state)).toBe(hashState(two.state));
  });
});
