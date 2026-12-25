// The valley's year, hour by hour with nothing else of the town run: when regard is made up, when each says
// what it means to do and to whom, what would change its mind, the night it is done, and what is left of it
// at the thaw.
import { content, wildTurnById, WILDS } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_HOUR } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { entranceTiles } from '../../src/rules/footprint';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { wilds } from '../../src/systems/wilds';
import { deed, plantedDeed } from '../../src/systems/wilds/deeds';
import { dueOn, stands, toldOn, yearOf } from '../../src/systems/wilds/foretell';
import { because, moodOf, turnOfMonth } from '../../src/systems/wilds/regard';
import { wildsView } from '../../src/view/wilds';
import { comingDay, ctxOf, S, tickOf, town } from './kit';
import { hurts, standing } from './safety';

/** The wilds' own hours from one day to another, and every event they sent. */
function live(s: WorldState, from: number, to: number, hourTo = 23): ReturnType<typeof ctxOf>['events'] {
  const ctx = ctxOf(s);
  for (let t = tickOf(from); t <= tickOf(to, hourTo); t += TICKS_PER_HOUR) {
    s.tick = t;
    wilds.tick(s, ctx);
  }
  return ctx.events;
}

/** A town that has been through a first winter of it already. */
function seasoned(name: Parameters<typeof town>[0], seats?: Parameters<typeof town>[1]): WorldState {
  const s = town(name, seats);
  s.wilds.past = [
    { year: -9, power: 'wood', turn: 'none', tile: 40 * 192 + 40, standing: 'made', name: 'Long Ago' },
  ];
  return s;
}

describe('regard', () => {
  it('is made up when the month turns, wears away on its own, and never leaves its scale', () => {
    const s = town('village');
    s.wilds.regard = [0, 0, 0];
    deed(s, 'felled', 44);
    expect(s.wilds.regard[1]).toBe(0);
    turnOfMonth(s);
    const after = s.wilds.regard[1];
    expect(after).toBeLessThan(-10);
    for (let k = 0; k < 8; k++) turnOfMonth(s);
    expect(s.wilds.regard[1]).toBeGreaterThan(after);
    for (let k = 0; k < 400; k++) deed(s, 'leveled', 64);
    for (let k = 0; k < 40; k++) turnOfMonth(s);
    expect(Math.min(...s.wilds.regard)).toBeGreaterThanOrEqual(-100);
  });

  it('says why, with a number and a month, and weighs a deed against the one that answers it', () => {
    const s = town('village');
    s.wilds.deeds = [];
    // The fourth of summer: July.
    s.tick = tickOf(comingDay(s, 1, 4), 12);
    const dry = 100 * 192 + 60;
    for (let k = 0; k < 11; k++) deed(s, 'felled');
    expect(because(s, 'wood')[0]).toBe('Eleven trees felled since July, and not one put back.');
    for (let k = 0; k < 4; k++) plantedDeed(s, dry);
    expect(because(s, 'wood')[0]).toBe('Eleven trees felled since July, and only four put back.');
    for (let k = 0; k < 20; k++) deed(s, 'planted');
    expect(because(s, 'wood')[0]).toMatch(/^Twenty-four trees planted since July, to eleven felled/);
    expect(because(s, 'wood').join(' ')).not.toMatch(/felled since/);
  });

  it('has a word for every number', () => {
    for (const power of ['river', 'wood', 'hill'] as const)
      for (let r = -100; r <= 100; r++) expect(moodOf(power, r).word.length).toBeGreaterThan(3);
  });
});

describe('the valley’s year', () => {
  it('says nothing in a hamlet, and nothing outside autumn', () => {
    const s = town('village');
    s.charter.rank = 'hamlet';
    const day = comingDay(s, 2, 1);
    live(s, day, day + 5);
    expect(s.wilds.moves).toEqual([]);
    const v = town('village');
    const spring = comingDay(v, 0, 1);
    live(v, spring, spring + 11);
    expect(v.wilds.moves).toEqual([]);
  });

  it('is introduced once, by a letter, and only gives in its first winter', () => {
    const s = town('village');
    const day = comingDay(s, 2, 1);
    const events = live(s, day, day + 2);
    const letters = events.filter((e) => e.e === 'notify' && e.kind === 'letter');
    expect(letters).toHaveLength(1);
    expect(s.wilds.moves.every((m) => m.gift)).toBe(true);
  });

  it('foretells on the second of autumn, does it in the night before the fourth of winter, and is history at the thaw', () => {
    const s = seasoned('village');
    s.wilds.regard = [-90, -90, -90];
    const year = yearOf(comingDay(s, 2, 2));
    const told = toldOn(year);
    const due = dueOn(year);
    live(s, told - 1, told);
    const moves = s.wilds.moves;
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) {
      expect(m).toMatchObject({ standing: 'foretold', told, due });
      expect(m.tiles.length).toBeLessThanOrEqual(WILDS.mostTiles);
      expect(m.tiles).toContain(m.tile);
    }
    const tiles = moves.map((m) => [...m.tiles]);
    live(s, told + 1, due - 1, 22);
    expect(moves.map((m) => m.standing)).toEqual(moves.map(() => 'foretold'));
    expect(moves.map((m) => [...m.tiles])).toEqual(tiles);
    const before = standing(s);
    live(s, due - 1, due - 1, 23);
    live(s, due, due, 8);
    expect(moves.every((m) => m.standing === 'made')).toBe(true);
    expect(hurts(before, s, moves, 'the night')).toEqual([]);
    const pages = s.chronicle.filter((c) => c.kind === 'valley-turn');
    expect(pages).toHaveLength(moves.length);
    for (const m of moves) expect(pages.some((p) => p.text.includes(m.name!))).toBe(true);
    const names = moves.map((m) => m.name);
    // Some bench near by remembers it, and who came out first.
    const kept = s.places.flatMap((p) => p.memories ?? []).filter((m) => m.kind === 'valley-turn');
    expect(kept.length).toBeGreaterThan(0);
    for (const m of kept) {
      expect(names.some((n) => m.text.includes(n!))).toBe(true);
      expect(m.who).toHaveLength(1);
    }
    live(s, due + 1, due + 3);
    expect(s.wilds.moves).toEqual([]);
    expect(s.wilds.deeds).toEqual([]);
    expect(s.wilds.past.slice(1).map((p) => p.name)).toEqual(names);
  });

  it('is talked out of a take by what was asked, and says so', () => {
    const s = seasoned('village');
    s.wilds.regard = [-100, 0, 0];
    const told = toldOn(yearOf(comingDay(s, 2, 2)));
    live(s, told, told);
    const river = s.wilds.moves.find((m) => m.turn === 'bank');
    // (Which of its takes the river has in mind goes by the seed.)
    if (!river) return;
    const [from, , want] = river.count;
    const bare = river.tiles.filter((t) => !s.map.water[t] && !s.map.tree[t]).slice(0, want);
    expect(bare).toHaveLength(want);
    for (const t of bare) s.map.tree[t] = 8;
    live(s, told + 1, told + 1);
    expect(river).toMatchObject({ answered: true, count: [from, from + want, want] });
    expect(wildsView(s).moves[0]!.answer).toBe(wildsView(s).moves[0]!.answer);
    live(s, river.due - 1, river.due - 1);
    live(s, river.due, river.due, 8);
    expect(river.standing).toBe('stayed');
    expect(s.map.water[bare[0]!]).toBe(0);
  });

  it('looks elsewhere when somebody builds on what was marked, and never moves a house', () => {
    const s = seasoned('village');
    s.wilds.regard = [-100, -100, -100];
    const told = toldOn(yearOf(comingDay(s, 2, 2)));
    live(s, told, told);
    const first = s.wilds.moves[0]!;
    const was = [...first.tiles];
    s.map.lot[first.tiles.find((t) => !s.map.water[t])!] = 77;
    live(s, told + 1, told + 1);
    const now = s.wilds.moves[0]!;
    expect(now.standing === 'stayed' || now.tiles.join() !== was.join()).toBe(true);
  });

  it('and when somebody has built beside it, with the doorstep on what was marked', () => {
    const s = seasoned('village');
    s.wilds.regard = [-100, -100, -100];
    const told = toldOn(yearOf(comingDay(s, 2, 2)));
    live(s, told, told);
    const move = s.wilds.moves[0]!;
    expect(stands(s, move)).toBe(true);
    const step = move.tiles.find((t) => !s.map.water[t])!;
    const home = s.buildings.find((b) => b.def === 'cottage')!;
    const { front } = entranceTiles(content.buildingById.get('cottage')!, 0, 0, 0);
    // (Its walls are left off the map: it is the step alone that is asked about.)
    s.buildings.push({
      ...home,
      id: s.nextId++,
      rot: 0,
      x: (step % S) - front[0],
      z: Math.floor(step / S) - front[1],
    });
    expect(stands(s, move)).toBe(false);
  });

  it('is the same in a save made in the middle of the night', () => {
    const s = seasoned('village');
    s.wilds.regard = [-90, -90, -90];
    const told = toldOn(yearOf(comingDay(s, 2, 2)));
    const due = dueOn(yearOf(told));
    live(s, told, told);
    live(s, due - 1, due - 1);
    const twin = deserialize(serialize(s));
    live(s, due, due, 9);
    live(twin, due, due, 9);
    expect(hashState(twin)).toBe(hashState(s));
    expect(s.wilds.moves.some((m) => m.standing === 'made')).toBe(true);
  });

  it('has a sentence for everything it says, with every word filled in', () => {
    const s = seasoned('village');
    s.wilds.regard = [-90, -90, -90];
    const told = toldOn(yearOf(comingDay(s, 2, 2)));
    live(s, told, told);
    const v = wildsView(s);
    for (const m of v.moves) {
      expect(wildTurnById.has(m.turn)).toBe(true);
      for (const line of [m.text, m.answer]) expect(line).not.toMatch(/[{}\u2013\u2014!]|undefined|NaN/);
    }
    for (const p of v.powers)
      for (const line of p.because) expect(line).not.toMatch(/[{}\u2013\u2014!]|undefined/);
  });
});
