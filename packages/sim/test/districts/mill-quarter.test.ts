// A mill quarter (docs/spec/13-ledger.md, Districts): the hands of the workshops in it work on to
// 19:00 and plan their evening then, as builders and porters do, so the workshop makes more; and the
// porters call at its workshops first. Hands of anything else in the quarter, and of workshops
// outside it, keep the ordinary day.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { BUILD_HOURS, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, Resident, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { deliveryFirst, isWorkshop, worksLate } from '../../src/systems/districts/api';
import { planned } from '../../src/systems/residents/round';
import { goalFor } from '../../src/systems/residents/schedule';
import { at, Block } from '../../src/systems/residents/time';
import { applyTurn, createTickCtx } from '../../src/turn';
import type { VillageFixture } from '../fixtures/village';
import { everyoneToWork, ticks, ticksUntil } from '../ledger/helpers';
import { place, staff } from '../village/helpers';
import { paintDistrict, setPolicy, townFixture } from './helpers';

const H = TICKS_PER_HOUR;
const g = (id: string) => content.goodIndex.get(id)!;
const hour = (h: number) => (h - 6) * H;
/** The bakery (66, 47), the forester's lodge (72, 48) and the two stalls beside them. */
const QUARTER: [number, number, number, number] = [64, 44, 81, 49];

function hands(state: WorldState, b: Building): Resident[] {
  return b.rt!.workers.map((id) => findById(state.residents, id)!);
}

function mill(): VillageFixture {
  const f = townFixture();
  paintDistrict(f.state, 1, QUARTER);
  setPolicy(f.state, 1, 'mill');
  return f;
}

/** The full sim, residents and all, until the clock reads `tick` (the evening runs slower than the turns). */
function playUntil(state: WorldState, tick: number, each?: () => void): void {
  const ctx = createTickCtx(state);
  state.time.desired = [1, 1, 1, 1];
  while (state.tick < tick) {
    const was = state.tick;
    applyTurn(state, { t: state.lastTurn + 1, cmds: [] }, ctx);
    ctx.events.length = 0;
    if (state.tick !== was) each?.();
  }
}

describe('a mill quarter', { timeout: 120_000 }, () => {
  it('keeps the hands of its workshops late, and nobody else', () => {
    const f = mill();
    const s = f.state;
    const bakery = findById(s.buildings, f.b.bakery)!;
    const stall = findById(s.buildings, f.b.stalls[0])!;
    const hall = findById(s.buildings, f.b.townHall)!;
    expect(isWorkshop(bakery)).toBe(true);
    expect(isWorkshop(stall)).toBe(false);
    for (const r of hands(s, bakery)) {
      expect(worksLate(s, r)).toBe(true);
      expect(goalFor(s, r, Block.evening, at(18))).toBe('work');
      expect(goalFor(s, r, Block.evening, at(19))).toBe('outing');
    }
    // A stall keeper in the quarter, and someone with no work, keep the ordinary day.
    for (const r of hands(s, stall)) {
      expect(worksLate(s, r)).toBe(false);
      expect(goalFor(s, r, Block.evening, at(18))).toBe('outing');
    }
    expect(
      worksLate(
        s,
        s.residents.find((r) => r.jobId === 0)!,
      ),
    ).toBe(false);
    // The Town Hall is outside the quarter: its builders' long day is their own, not the policy's.
    for (const r of hands(s, hall)) expect(worksLate(s, r)).toBe(false);
    // Any other policy, or the quarter painted away, and the bakers go home at five.
    setPolicy(s, 1, 'market');
    for (const r of hands(s, bakery)) {
      expect(worksLate(s, r)).toBe(false);
      expect(goalFor(s, r, Block.evening, at(18))).toBe('outing');
    }
    setPolicy(s, 1, 'mill');
    paintDistrict(s, 0, QUARTER);
    for (const r of hands(s, bakery)) expect(worksLate(s, r)).toBe(false);
  });

  /**
   * From 16:30 with the bakery fed and everyone at work: the bread baked and the hours the bakers
   * stood at the bench from 17:00 on, and whether any of them has planned the evening by when.
   */
  function lateShift(late: boolean): {
    bread: number;
    bench: number;
    plannedAt18: boolean;
    plannedAt20: boolean;
  } {
    const f = townFixture();
    const s = f.state;
    if (late) {
      paintDistrict(s, 1, QUARTER);
      setPolicy(s, 1, 'mill');
    }
    for (const fam of s.carrier.families) fam.rule = 'never';
    const bakery = findById(s.buildings, f.b.bakery)!;
    bakery.rt!.input[g('grain')] = 400;
    const bakers = hands(s, bakery);
    s.tick = hour(16) + H / 2;
    everyoneToWork(s);
    const bread = () => bakery.rt!.producedToday[g('bread')] ?? 0;
    playUntil(s, hour(17));
    const at17 = bread();
    let bench = 0;
    const count = () => (bench += bakery.rt!.present);
    playUntil(s, hour(18) + H / 2, count);
    const plannedAt18 = bakers.some((r) => planned(s, r, 'evening'));
    playUntil(s, hour(20), count);
    const plannedAt20 = bakers.some((r) => planned(s, r, 'evening'));
    // A night owl's seven comes after eight: the bench is counted to the end of the evening.
    playUntil(s, hour(21), count);
    return { bread: bread() - at17, bench, plannedAt18, plannedAt20 };
  }

  it('works on after five, and its bakers plan their evening at seven', () => {
    const plain = lateShift(false);
    const late = lateShift(true);
    // The ordinary day: each plans at their own minute of the 17:00 hour and leaves the bench then.
    expect(plain.plannedAt18).toBe(true);
    expect(plain.bench).toBeLessThanOrEqual(2 * H);
    // The late shift: nobody has planned at half past six, somebody has by eight, and the bench was
    // manned an hour or more longer (each baker's seven is by their own clock, early bird or night owl).
    expect(late.plannedAt18).toBe(false);
    expect(late.plannedAt20).toBe(true);
    expect(late.bench, `${late.bench} against ${plain.bench}`).toBeGreaterThanOrEqual(plain.bench + H);
    expect(late.bread).toBeGreaterThanOrEqual(plain.bread);
  });

  it('has the porters call at its workshops first', () => {
    /** Two bakeries out of grain in one storehouse's reach; which the first barrow of grain goes to. */
    const firstCall = (quarter: 'west' | 'east' | null): 'west' | 'east' => {
      const f = townFixture();
      const s = f.state;
      for (const fam of s.carrier.families) fam.rule = 'never';
      // Two new bakeries on the open ground north of the cottages, both in the west storehouse's
      // reach; the fixture's own bakery has all the grain it wants.
      findById(s.buildings, f.b.bakery)!.rt!.input[g('grain')] = 100;
      const west = place(s, 'workshop', 46, 44, 0, 'baker');
      const east = place(s, 'workshop', 54, 44, 0, 'baker');
      staff(s, west, 1);
      staff(s, east, 1);
      for (const b of s.buildings) if (b.rt) b.rt.store[g('grain')] = 0;
      findById(s.buildings, f.b.storehouses[0])!.rt!.store[g('grain')] = 200;
      if (quarter) {
        paintDistrict(s, 1, quarter === 'east' ? [54, 44, 55, 45] : [46, 44, 47, 45]);
        setPolicy(s, 1, 'mill');
      }
      expect(deliveryFirst(s, east)).toBe(quarter === 'east');
      expect(deliveryFirst(s, west)).toBe(quarter === 'west');
      s.tick = hour(9);
      everyoneToWork(s);
      const grain = () =>
        s.logistics.jobs
          .filter((j) => j.good === g('grain') && (j.to === west.id || j.to === east.id))
          .sort((a, b) => a.id - b.id)[0];
      ticksUntil(s, () => !!grain(), 2 * H);
      expect(grain()).toBeDefined();
      return grain()!.to === west.id ? 'west' : 'east';
    };
    // Left alone the porters take the nearer; a mill quarter over the other one turns them round.
    const plain = firstCall(null);
    const other = plain === 'west' ? 'east' : 'west';
    expect(firstCall(other)).toBe(other);
    expect(firstCall(plain)).toBe(plain);
  });

  it('ends its late shift at the hour the content names, which is the builders’ own', () => {
    // `worksLate` rides on the builders' long day (residents/schedule.ts, `keepsLongHours`), so the
    // shift ends at BUILD_HOURS[1] and the evening is planned at PLACES.latePlanHour. The district
    // number says the same hour; tuning it alone would change nothing, so the three are held together.
    expect(content.districts.millLateHour).toBe(BUILD_HOURS[1]);
    expect(content.places.latePlanHour).toBe(BUILD_HOURS[1]);
  });

  it('costs nothing where there is no mill quarter', () => {
    const f = townFixture();
    const s = f.state;
    const bakery = findById(s.buildings, f.b.bakery)!;
    expect(deliveryFirst(s, bakery)).toBe(false);
    expect(hands(s, bakery).some((r) => worksLate(s, r))).toBe(false);
    ticks(s, 1);
  });
});
