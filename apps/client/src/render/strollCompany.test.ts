// Who falls in with the two of you, and who comes to the door on a lap of honor: planned from the way and
// the day alone, on ground one can stand on, and never somebody the sim has out of doors already.
import { buildView, type Walk } from '@qoti/sim';
import { beforeAll, describe, expect, it } from 'vitest';
import { villageFixture } from '../../../../packages/sim/test/fixtures/village';
import { Mirror } from '../state/mirror';
import { standable } from './doingPoses';
import { dogWith, outOfDoors, placeCompany, planCompany, without } from './strollCompany';
import { StrollPath } from './strollPath';

const S = 192;
let m: Mirror;
/** Lane A of the test village from end to end, past everybody's gate. */
const way = Array.from({ length: 56 }, (_, i) => 50 * S + 36 + i);
const path = new StrollPath(way);
const early = (): number => 18;
const walk = (day: number, lap = false): Pick<Walk, 'day' | 'lap'> => ({ day, ...(lap && { lap: true }) });

beforeAll(() => {
  const v = villageFixture();
  // Every third household has somebody small in it.
  for (const [i, h] of v.state.households.entries()) {
    const r = v.state.residents.find((x) => x.id === h.members[h.members.length - 1])!;
    if (i % 3 === 0 && h.members.length > 1) r.stage = 'child';
  }
  m = new Mirror();
  m.load(buildView(v.state));
  m.weather.value = { today: 'clear', forecast: [], events: [], frozen: false };
});

const none = new Set<number>();

describe('children', () => {
  it('come out of one gate, the same on both screens, and go along where one can walk', () => {
    let any = 0;
    for (let day = 0; day < 12; day++) {
      const plan = planCompany(m, walk(day), path, none, early);
      expect(planCompany(m, walk(day), path, none, early)).toEqual(plan);
      expect(plan.children.length).toBeLessThanOrEqual(2);
      expect(plan.doors).toEqual([]);
      const homes = new Set(plan.children.map((c) => m.residents.get(c.id)!.householdId));
      expect(homes.size).toBeLessThanOrEqual(1);
      for (const c of plan.children) {
        any++;
        expect(m.residents.get(c.id)!.stage).toBe('child');
        const met = c.gate === undefined ? 3 : 6;
        for (let s = c.from + met; s < c.to; s += 0.5) {
          const [at] = placeCompany({ ...plan, children: [c] }, path, s, true);
          expect(standable(m, at!.x, at!.z)).toBe(true);
          // Where a camera behind the two of you has them in the picture.
          const you = path.at(s);
          const ahead = (at!.x - you.x) * Math.sin(you.heading) + (at!.z - you.z) * Math.cos(you.heading);
          expect(ahead).toBeGreaterThan(0.2);
        }
      }
    }
    expect(any).toBeGreaterThan(0);
  });

  it('start at the gate, run to be with you, and at the end stand and wave you off', () => {
    const kinds = new Set<boolean>();
    for (let day = 0; day < 40; day++) {
      const plan = planCompany(m, walk(day), path, none, early);
      const c = plan.children[0];
      if (!c) continue;
      const meets = c.gate !== undefined;
      kinds.add(meets);
      const at = (s: number) => placeCompany({ ...plan, children: [c] }, path, s, true)[0];
      expect(at(c.from - 0.1)).toBeUndefined();
      const first = at(c.from + 0.01)!;
      expect(Math.hypot(first.x - c.door.x, first.z - c.door.z)).toBeLessThan(0.06);
      expect(first).toMatchObject({ running: true, walking: true, wave: -1, lit: false });
      expect(at(c.to - 1)).toMatchObject({ running: false, walking: true });
      const last = at(c.to + 2.4)!;
      expect(last.walking).toBe(false);
      expect(at(c.to + (meets ? 2.4 : 1))!.wave).toBeGreaterThan(0);
      expect(at(c.to + 3)!.x).toBeCloseTo(last.x, 5);
      if (meets) expect(Math.hypot(last.x - c.door.x, last.z - c.door.z)).toBeLessThan(0.02);
      expect(at(c.to + 6)).toBeUndefined();
      // Nobody jumps: from one tenth of a step to the next they go no further than somebody running could.
      let was = first;
      for (let s = c.from + 0.1; s < c.to + 4; s += 0.1) {
        const now = at(s)!;
        expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeLessThan(0.42);
        was = now;
      }
    }
    // Some come out as you go by, some have seen you coming.
    expect(kinds).toEqual(new Set([true, false]));
  });

  it('are called in at eight, and are not there twice when they are out by themselves', () => {
    for (let day = 0; day < 6; day++) {
      expect(planCompany(m, walk(day), path, none, () => 20.2).children).toEqual([]);
      const plan = planCompany(m, walk(day), path, none, early);
      const out = new Set(plan.children.map((c) => c.id));
      expect(without(plan, out).children).toEqual([]);
      expect(without(plan, none)).toBe(plan);
      for (const c of planCompany(m, walk(day), path, out, early).children) expect(out.has(c.id)).toBe(false);
    }
    expect([...outOfDoors(new Float32Array([7, 1, 1, 0, 9, 2, 2, 0]), 4)]).toEqual([7, 9]);
  });
});

it('a dog goes along for a while, at your knee, and then goes home', () => {
  let any = 0;
  for (let day = 0; day < 8; day++) {
    const plan = planCompany(m, walk(day), path, none, early);
    const d = plan.dog;
    if (!d) continue;
    any++;
    expect(dogWith(plan, path, d.from - 1, d.household)).toBeNull();
    expect(dogWith(plan, path, d.from + 4, d.household + 1)).toBeNull();
    const at = dogWith(plan, path, d.from + 4, d.household)!;
    const you = path.at(d.from + 4);
    expect(Math.hypot(at.x - you.x, at.z - you.z)).toBeLessThan(1.3);
    expect(dogWith(plan, path, d.to + 0.1, d.household)).toBeNull();
  }
  expect(any).toBeGreaterThan(0);
});

it('on a lap of honor the street is at its doors with a light, and waves as you go by', () => {
  const plan = planCompany(m, walk(3, true), path, none, early);
  expect(plan.doors.length).toBeGreaterThan(6);
  expect(new Set(plan.doors.map((d) => d.id)).size).toBe(plan.doors.length);
  for (const d of plan.doors) {
    expect(m.residents.get(d.id)!.stage).not.toBe('child');
    expect(standable(m, d.x, d.z)).toBe(true);
  }
  const d = plan.doors.find((x) => x.at > 20 && x.at < 40)!;
  const seen = (s: number) => placeCompany({ ...plan, children: [], doors: [d] }, path, s, true)[0];
  expect(seen(d.at - 16)).toBeUndefined();
  expect(seen(d.at - 8)).toMatchObject({ lit: true, wave: -1, walking: false });
  const waves = Array.from({ length: 90 }, (_, i) => seen(d.at - 4 + i * 0.1)?.wave ?? -1);
  expect(waves.some((w) => w > 0)).toBe(true);
  expect(seen(d.at + 6)).toBeUndefined();
});
