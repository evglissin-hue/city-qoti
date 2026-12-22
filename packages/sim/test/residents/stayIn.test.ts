// Homes that stay in while a raid's signs are out (systems/residents/evening.ts). The threat
// fixture is a Village on Autumn day 2 with a raid telegraphed for day 4 (signs out), lanterns along
// lane A (z 51) and a back row of eight households at z 70, eighteen tiles from watched ground.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { EVENINGS_NEED } from '../../src/state/evenings';
import { MAP_SIZE, WATCHED_TONIGHT } from '../../src/constants';
import type { Household, Resident, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { deserialize, serialize } from '../../src/state/serialize';
import { hashState } from '../../src/state/hash';
import { gaps } from '../../src/systems/gaps';
import {
  closeEvening,
  eveningCounts,
  keepDoorsShut,
  keptInLine,
  keptInWhy,
  signsOut,
  STAY_IN_DISTANCE,
  stayInTonight,
} from '../../src/systems/residents/evening';
import { householdKeptIn, KEPT_IN, keptIn } from '../../src/systems/residents/keptIn';
import { doorOf, isWorkingAge } from '../../src/systems/residents/places';
import { bumpPlaceInputs } from '../../src/systems/places/inputs';
import { startEvening } from '../../src/systems/residents/round';
import { invalidateWatched, watchedDistance } from '../../src/systems/threats/watched';
import { createTickCtx, runTick } from '../../src/turn';
import { eveningView } from '../../src/view/evening';
import { residentDetail } from '../../src/view/residentDetail';
import { addDecorAt, tickAt } from '../fixtures/seasonsPlace';
import { threatFixture } from '../fixtures/threat';

const S = MAP_SIZE;
/** The back row's first household (door 35, 70). */
const FAR = 73;

function members(state: WorldState, h: Household): Resident[] {
  return h.members.map((id) => findById(state.residents, id)!).filter((r) => r && isWorkingAge(r));
}

function household(state: WorldState, id: number): Household {
  return findById(state.households, id)!;
}

/** Lanterns up from lane A to the door at (x, z), one every three tiles, so the light runs unbroken. */
function lanternLine(state: WorldState, x: number, fromZ: number, toZ: number): void {
  for (let z = fromZ; z <= toZ; z += 3) addDecorAt(state, 'lantern', x + 0.5, z + 0.5);
  bumpPlaceInputs(state);
  invalidateWatched(state);
}

/** 17:00 on the day: the evening starts and the doors are judged, as the residents system does it. */
function startAt(state: WorldState, day: number): void {
  state.tick = tickAt(0, 2, day, 17);
  startEvening(state, createTickCtx(state));
  keepDoorsShut(state);
}

/** Runs the sim from `fromHour` on the day to 21:05, a real evening. */
function playEvening(state: WorldState, day: number, fromHour = 16): void {
  state.tick = tickAt(0, 2, day, fromHour);
  const ctx = createTickCtx(state);
  const end = tickAt(0, 2, day, 21) + 10;
  while (state.tick < end) {
    runTick(state, ctx);
    ctx.events.length = 0;
  }
}

describe('homes that stay in', () => {
  it('judges the back row: over six tiles from watched ground, farthest first, never more than half', () => {
    const { state } = threatFixture();
    expect(signsOut(state)).toBe(true);
    const kept = stayInTonight(state);
    const housed = state.households.filter((h) => doorOf(state, h.homeId) >= 0).length;
    expect(kept.length).toBe(Math.floor(housed / 2));
    for (const k of kept) {
      expect(watchedDistance(state, k.door, WATCHED_TONIGHT, STAY_IN_DISTANCE)).toBeGreaterThan(
        STAY_IN_DISTANCE,
      );
    }
    // Eight qualify and seven may stay in: ties go by household id, so the last of the row goes out.
    expect(kept.map((k) => k.household)).toEqual([73, 78, 83, 88, 93, 98, 103]);
  });

  it('every qualifying household left out is no farther than the nearest kept in (the whole class)', () => {
    const { state } = threatFixture();
    // Light the middle of the back row: four of the eight are now near a lantern.
    lanternLine(state, 49, 54, 69);
    const kept = stayInTonight(state);
    const keptIds = new Set(kept.map((k) => k.household));
    const nearest = Math.min(...kept.map((k) => k.distance));
    for (const h of state.households) {
      const door = doorOf(state, h.homeId);
      const d = watchedDistance(state, door, WATCHED_TONIGHT, 40);
      if (keptIds.has(h.id)) expect(d).toBeGreaterThan(STAY_IN_DISTANCE);
      else if (d > STAY_IN_DISTANCE) expect(d).toBeLessThanOrEqual(nearest);
    }
    expect(kept.length).toBeLessThanOrEqual(Math.floor(state.households.length / 2));
  });

  it('a household ten tiles out stays in; a lantern line to its door brings it out the next evening', () => {
    const { state } = threatFixture();
    // A lantern ten tiles above the first door of the back row: its light ends ten tiles short.
    addDecorAt(state, 'lantern', 35.5, 59.5);
    bumpPlaceInputs(state);
    invalidateWatched(state);
    const h = household(state, FAR);
    const door = doorOf(state, h.homeId);
    expect(door).toBe(70 * S + 35);
    expect(watchedDistance(state, door, WATCHED_TONIGHT, 40)).toBe(10);
    startAt(state, 2);
    expect(householdKeptIn(state, h)).toBe(true);
    for (const r of members(state, h)) {
      expect(keptIn(state, r)).toBe(true);
      expect(r.round![r.roundEvening!]!.place).toBe(KEPT_IN);
    }

    // The lantern line reaches the door; the next evening they plan a round like anyone else.
    lanternLine(state, 35, 62, 68);
    expect(watchedDistance(state, door, WATCHED_TONIGHT, 40)).toBeLessThanOrEqual(1);
    startAt(state, 3);
    expect(householdKeptIn(state, h)).toBe(false);
  });

  it('with no signs out, or on Peaceful, nobody stays in', () => {
    const a = threatFixture().state;
    a.threats.scheduled!.signs = [];
    expect(signsOut(a)).toBe(false);
    expect(stayInTonight(a)).toEqual([]);
    startAt(a, 2);
    for (const h of a.households) expect(householdKeptIn(a, h)).toBe(false);

    const b = threatFixture().state;
    b.settings.threat = 'peaceful';
    expect(stayInTonight(b)).toEqual([]);
    const c = threatFixture().state;
    c.threats.scheduled = null;
    expect(stayInTonight(c)).toEqual([]);
  });

  it('a kept-in night leaves the evenings need where a storm night would', () => {
    // Kept in: their need, their evening and tonight's sum are left alone at 21:00.
    const { state } = threatFixture();
    startAt(state, 2);
    const h = household(state, FAR);
    const kept = members(state, h);
    expect(kept.length).toBeGreaterThan(0);
    for (const r of kept) r.needs[EVENINGS_NEED] = 37;
    const before = kept.map((r) => JSON.stringify(r.evening ?? null));
    state.tick = tickAt(0, 2, 2, 21);
    for (const r of kept) expect(eveningCounts(state, r)).toBe(false);
    const sumBefore = state.evenings.tonight.scoreSum;
    closeEvening(state, createTickCtx(state));
    for (const r of kept) expect(r.needs[EVENINGS_NEED]).toBe(37);
    expect(kept.map((r) => JSON.stringify(r.evening ?? null))).toEqual(before);
    // The others were scored, so the sum moved by theirs alone.
    const others = state.residents.filter((r) => r.stage !== 'child' && !keptIn(state, r)).length;
    expect(others).toBeGreaterThan(0);
    expect(state.evenings.tonight.scoreSum).toBeGreaterThan(sumBefore);

    // A storm night, for comparison: nobody's need moves either.
    const storm = threatFixture().state;
    storm.weather.today = 'storm';
    startAt(storm, 2);
    const r0 = members(storm, household(storm, FAR))[0]!;
    r0.needs[EVENINGS_NEED] = 37;
    storm.tick = tickAt(0, 2, 2, 21);
    expect(eveningCounts(storm, r0)).toBe(false);
    closeEvening(storm, createTickCtx(storm));
    expect(r0.needs[EVENINGS_NEED]).toBe(37);
    // Nobody is marked kept in on a storm night: the storm keeps them in already.
    expect(householdKeptIn(storm, household(storm, FAR))).toBe(false);
  });

  it('in a real evening the kept-in stay home, are not counted, and the edition says why', () => {
    const { state } = threatFixture();
    const h = household(state, FAR);
    const kept = members(state, h);
    for (const r of kept) r.needs[EVENINGS_NEED] = 41;
    playEvening(state, 2);
    for (const r of kept) {
      expect(keptIn(state, r)).toBe(true);
      expect(r.round!.slice(r.roundEvening!).every((s) => s.arrived < 0)).toBe(true);
      expect(r.needs[EVENINGS_NEED]).toBe(41);
    }
    // Not counted among tonight's grown-ups, so the share who went out is the others' share.
    const grownups = state.residents.filter((r) => isWorkingAge(r)).length;
    const keptCount = state.residents.filter((r) => isWorkingAge(r) && keptIn(state, r)).length;
    expect(state.evenings.tonight.grownups).toBe(grownups - keptCount);
    const line = keptInLine(state)!;
    const keptHouseholds = state.households.filter((x) => householdKeptIn(state, x)).length;
    const housed = state.households.filter((x) => doorOf(state, x.homeId) >= 0).length;
    expect(keptHouseholds).toBeGreaterThan(1);
    expect(keptHouseholds).toBeLessThanOrEqual(Math.floor(housed / 2));
    expect(line.text).toMatch(/^[A-Z][a-z]+ households kept their doors shut\. /);
    expect(line.text).toContain('a long way from a lantern');
    expect(line.text).not.toMatch(/partner|both of you|\u2014/);
    expect(eveningView(state)!.lines.map((l) => l.text)).toContain(line.text);
  });

  it(
    'played out: lanterns laid that evening are lit by the night, and the next evening the household goes out',
    { tags: ['long'] },
    () => {
      const { state } = threatFixture();
      // Candles in the storehouses, so the lamplighter has something to light the lanterns with.
      for (const b of state.buildings.filter((x) => x.def === 'storehouse'))
        b.rt!.store[content.goodIndex.get('candles')!] = 200;
      addDecorAt(state, 'lantern', 35.5, 59.5);
      bumpPlaceInputs(state);
      const h = household(state, FAR);
      // Day 2: judged at 17:00 and kept in; the line goes down at 17:05, before the 17:30 settling.
      state.tick = tickAt(0, 2, 2, 16);
      const ctx = createTickCtx(state);
      const run = (until: number) => {
        while (state.tick < until) {
          runTick(state, ctx);
          ctx.events.length = 0;
        }
      };
      run(tickAt(0, 2, 2, 17) + 20);
      expect(householdKeptIn(state, h)).toBe(true);
      lanternLine(state, 35, 62, 68);
      // And somewhere to sit by it, so the evening does not hang on one friend being in.
      for (const x of [32, 38]) {
        addDecorAt(state, 'bench', x + 0.5, 66.5);
        addDecorAt(state, 'flower-bed', x + 1.5, 66.5);
        addDecorAt(state, 'lantern', x - 0.5, 66.5);
      }
      bumpPlaceInputs(state);
      // Day 3, straight through the night: the lamplighter lit the line, and they go out.
      run(tickAt(0, 2, 3, 21) + 10);
      const door = doorOf(state, h.homeId);
      expect(watchedDistance(state, door, WATCHED_TONIGHT, 40)).toBeLessThanOrEqual(STAY_IN_DISTANCE);
      expect(householdKeptIn(state, h)).toBe(false);
      const day3 = 2 * 6 + 2;
      const rounds = members(state, h).map((r) =>
        r.roundDay === day3 && r.roundEvening !== undefined ? r.round!.slice(r.roundEvening) : [],
      );
      expect(rounds.some((stops) => stops.length > 0)).toBe(true);
      expect(rounds.some((stops) => stops.some((s) => s.arrived >= 0 && s.kind !== 'shop'))).toBe(true);
    },
  );

  it('the inspector says why, while the evening is on', () => {
    const { state } = threatFixture();
    startAt(state, 2);
    const r = members(state, household(state, FAR))[0]!;
    state.tick = tickAt(0, 2, 2, 19);
    r.activity = { kind: 'home' };
    expect(keptInWhy(state, r)).toMatch(/^Staying in tonight, door bolted\./);
    expect(residentDetail(state, r.id)!.doing).toBe(keptInWhy(state, r));
    // The marking stop is never shown as a stop.
    expect((residentDetail(state, r.id)!.round ?? []).some((s) => s.place === KEPT_IN)).toBe(false);
    state.tick = tickAt(0, 2, 2, 22);
    expect(keptInWhy(state, r)).toBeNull();
  });

  it('a kept-in household is not a street with nowhere to go', () => {
    const { state } = threatFixture();
    startAt(state, 2);
    state.tick = tickAt(0, 2, 2, 21) + 20;
    gaps.tick(state, createTickCtx(state));
    expect(state.gaps.streaks.filter((s) => s.kind === 'nowhereToGo')).toEqual([]);
  });

  it('a seat that joins mid-evening reads the same kept-in households', () => {
    const { state } = threatFixture();
    playEvening(state, 2, 16);
    const partner = deserialize(serialize(state));
    expect(hashState(partner)).toBe(hashState(state));
    for (const h of state.households)
      expect(householdKeptIn(partner, findById(partner.households, h.id)!)).toBe(householdKeptIn(state, h));
  });
});
