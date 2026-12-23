// Who comes most to a place that remembers, and the telling of an evening.
import { KEEPSAKES } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Resident, WorldState } from '../../src/contracts';
import { recordVisit } from '../../src/systems/places/api';
import { pairPoints } from '../../src/systems/residents/friends';
import { countRegular } from '../../src/systems/keepsakes/regulars';
import { placeById } from '../../src/systems/places/api';
import { placeView } from '../../src/view/places';
import {
  at,
  bench,
  benchPlace,
  DAY,
  happened,
  hourPass,
  passTo,
  rememberingVillage,
  rowOf,
  sit,
} from './kit';

/** Grown-ups of different families who do not know each other. */
function strangers(s: WorldState, n: number): Resident[] {
  const out: Resident[] = [];
  for (const r of s.residents)
    if (r.stage === 'adult' && !out.some((o) => o.householdId === r.householdId)) out.push(r);
  for (const r of out) r.friends = [];
  return out.slice(0, n);
}

function loved() {
  const s = rememberingVillage();
  const id = benchPlace(bench(s, 50, 58));
  happened(s, id);
  return { s, id };
}

describe('the regulars', () => {
  it('are counted from the first evening after the first thing happened, the most faithful first', () => {
    const s = rememberingVillage();
    const id = benchPlace(bench(s, 50, 58));
    const [a, b, c, d] = strangers(s, 4);
    recordVisit(s, id, a!, 0);
    expect(rowOf(s, id).regulars).toBeUndefined();
    happened(s, id);
    for (const r of [a, b, b, c, b, a, d]) recordVisit(s, id, r!, 0);
    expect(rowOf(s, id).regulars).toEqual([
      [b!.id, 3],
      [a!.id, 2],
      [c!.id, 1],
      [d!.id, 1],
    ]);
    const view = placeView(s, placeById(s, id)!);
    expect(view.regulars).toEqual([b!.id, a!.id, c!.id]);
    // Gone to the sea: nobody shows them, and the next morning nobody counts them.
    s.residents = s.residents.filter((r) => r.id !== b!.id);
    expect(placeView(s, placeById(s, id)!).regulars).toEqual([a!.id, c!.id, d!.id]);
    passTo(s, DAY + 1, 6);
    expect(rowOf(s, id).regulars!.map((r) => r[0])).toEqual([a!.id, c!.id, d!.id]);
  });

  it('are a list that stays short: a crowd wears away whoever comes least and never the faithful', () => {
    const { s, id } = loved();
    const row = rowOf(s, id);
    for (let evening = 0; evening < 20; evening++) {
      countRegular(row, 1);
      countRegular(row, 2);
      for (let k = 0; k < 30; k++) countRegular(row, 100 + ((evening * 7 + k) % 90));
    }
    expect(row.regulars!.length).toBe(KEEPSAKES.regularsKept);
    expect(row.regulars!.slice(0, 2)).toEqual([
      [1, 20],
      [2, 20],
    ]);
  });

  it('count for half at the turn of the year', () => {
    const { s, id } = loved();
    const [a, b] = strangers(s, 2);
    rowOf(s, id).regulars = [
      [a!.id, 9],
      [b!.id, 1],
    ];
    s.tick = at(47, 23);
    passTo(s, 48, 6);
    expect(rowOf(s, id).regulars).toEqual([[a!.id, 4]]);
  });
});

describe('who tells what', () => {
  it('is whoever was in it, then who saw it, in turn, and who only heard of it says so', () => {
    const { s, id } = loved();
    const [a, b, c] = strangers(s, 3);
    happened(s, id, 'proposal', [b!.id, c!.id], {});
    happened(s, id, 'raid-turned', [c!.id], { n: 5, other: 'Bo' });
    for (const r of [a, b]) r!.history = [{ day: 2, kind: 'arrived' }];
    expect(placeView(s, placeById(s, id)!).told).toEqual([
      null,
      { by: b!.id, as: 'mine' },
      { by: c!.id, as: 'mine' },
    ]);
    rowOf(s, id).regulars = [
      [a!.id, 5],
      [b!.id, 2],
    ];
    expect(placeView(s, placeById(s, id)!).told).toEqual([
      { by: a!.id, as: 'saw' },
      { by: b!.id, as: 'mine' },
      { by: a!.id, as: 'saw' },
    ]);
    // Somebody who came since has it from the others.
    a!.history = [{ day: DAY + 3, kind: 'arrived' }];
    expect(placeView(s, placeById(s, id)!).told![2]).toEqual({ by: a!.id, as: 'heard' });
  });
});

describe('of an evening', () => {
  it('a regular tells one to somebody beside them they do not know, once, as if they had met twice', () => {
    const { s, id } = loved();
    const [a, b, c] = strangers(s, 3);
    rowOf(s, id).regulars = [
      [a!.id, 5],
      [b!.id, 2],
    ];
    s.tick = at(DAY, 18);
    sit(s, id, [b!.id, a!.id, c!.id]);
    // Those two are friends already.
    a!.friends = [{ id: b!.id, level: 1, points: 12, lastMet: DAY }];
    b!.friends = [{ id: a!.id, level: 1, points: 12, lastMet: DAY }];
    const told = hourPass(s).events.filter((e) => e.e === 'memory.told');
    expect(told).toEqual([
      {
        e: 'memory.told',
        place: id,
        teller: { by: a!.id, as: 'saw' },
        listener: c!.id,
        kind: 'picnic',
        day: DAY,
      },
    ]);
    expect(a!.friends.find((f) => f.id === c!.id)!.points).toBe(pairPoints(a!, c!) * 2);
    expect(c!.friends.find((f) => f.id === a!.id)!.points).toBe(pairPoints(a!, c!) * 2);
    // Once an evening, whoever else sits down.
    s.tick = at(DAY, 19);
    sit(s, id, [a!.id, c!.id]);
    expect(hourPass(s).events.some((e) => e.e === 'memory.told')).toBe(false);
    s.tick = at(DAY + 1, 18);
    sit(s, id, [a!.id, c!.id]);
    expect(hourPass(s).events.some((e) => e.e === 'memory.told')).toBe(true);
  });

  it('nobody tells anything by day, alone, or where nothing happened', () => {
    const { s, id } = loved();
    const [a, b] = strangers(s, 2);
    rowOf(s, id).regulars = [[a!.id, 5]];
    const tells = () => hourPass(s).events.some((e) => e.e === 'memory.told');
    s.tick = at(DAY, 14);
    sit(s, id, [a!.id, b!.id]);
    expect(tells()).toBe(false);
    s.tick = at(DAY, 18);
    sit(s, id, [a!.id]);
    expect(tells()).toBe(false);
    delete rowOf(s, id).memories;
    sit(s, id, [a!.id, b!.id]);
    expect(tells()).toBe(false);
  });
});
