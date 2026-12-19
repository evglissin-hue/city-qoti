// P7J: the County Show's judging (docs/build/cycle-p7j-county-show.md). Every summer day 4 at 21:00,
// the same on both seats; thresholds rise with rank and with last year's show; nothing is judged
// twice, and a save loaded on the day judges once; a storm does not stop it.
import { content, showBar, showDefend, showNotes, type ShowDef } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { ShowClassResult, SimEvent, WorldState } from '../../src/contracts';
import { createValley, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { calendar } from '../../src/systems/clock/calendar';
import { baseThresholds, judgeShow, rosetteFor, thresholdsFor } from '../../src/systems/show';
import { advanceTo, createTickCtx } from '../../src/turn';

const def = content.show!;

/** The tick at `hour`:00 on the show's day of year `year` (0 the first). */
function showDay(year: number, hour: number): number {
  const day = year * 4 * DAYS_PER_SEASON + def.season * DAYS_PER_SEASON + def.day - 1;
  return day * TICKS_PER_DAY + (hour - START_HOUR) * TICKS_PER_HOUR;
}

/** A standard hamlet with its clock moved to `tick` (both seats connected). */
function valleyAt(tick: number, seed = 'showfolk'): WorldState {
  const s = createValley(seed, { ...defaultSettings(), mode: 'standard' });
  s.time.connected = [0, 1];
  s.tick = tick;
  s.lastTurn = tick;
  return s;
}

/** Runs to `tick`, collecting the show's events. */
function runTo(s: WorldState, tick: number): SimEvent[] {
  const ctx = createTickCtx(s);
  const out: SimEvent[] = [];
  while (s.tick < tick) {
    ctx.events.length = 0;
    advanceTo(s, s.lastTurn + 1, ctx);
    for (const e of ctx.events) if (e.e === 'show.judged') out.push(e);
  }
  return out;
}

describe('the show content', () => {
  it('has six to eight classes, both lanes and one together, thresholds rising with rank', () => {
    expect(def.classes.length).toBeGreaterThanOrEqual(6);
    expect(def.classes.length).toBeLessThanOrEqual(8);
    const lanes = def.classes.map((c) => c.lane);
    expect(lanes.filter((l) => l === 'shared')).toHaveLength(1);
    expect(lanes.filter((l) => l === 'ledger').length).toBeGreaterThanOrEqual(3);
    expect(lanes.filter((l) => l === 'hearth').length).toBeGreaterThanOrEqual(3);
    for (const c of def.classes) {
      let prev = [0, 0, 0, 0];
      for (const [, t] of c.thresholds) {
        for (let k = 0; k < 4; k++) {
          if (k > 0) expect(t[k]).toBeGreaterThan(t[k - 1]!);
          expect(t[k]).toBeGreaterThanOrEqual(prev[k]!);
        }
        prev = t;
      }
    }
    // Best Village is judged on the classes before it, so it comes last.
    expect(def.classes[def.classes.length - 1]!.measure.what).toBe('showPoints');
    for (const p of def.prizes) expect(content.decorById.get(p)?.locked).toBe(true);
  });

  it('has a note for every class and every band', () => {
    for (const c of def.classes) {
      const n = showNotes.find((x) => x.cls === c.id);
      expect(n, c.id).toBeTruthy();
      for (const band of [n!.top, n!.mid, n!.none]) expect(band.length).toBeGreaterThan(0);
    }
  });
});

describe('the bar', () => {
  const harvest = def.classes.find((c) => c.id === 'harvest')!;
  const prev = (value: number, rosette: ShowClassResult['rosette'] = 4): ShowClassResult => ({
    cls: 'harvest',
    raw: value,
    value,
    rosette,
  });

  it('rises with rank', () => {
    const h = baseThresholds(harvest, 'hamlet');
    const v = baseThresholds(harvest, 'village');
    for (let k = 0; k < 4; k++) expect(v[k]).toBeGreaterThan(h[k]!);
    // A rank not listed uses the last below it.
    expect(baseThresholds(harvest, 'city')).toEqual(baseThresholds(harvest, 'marketTown'));
  });

  it("rises with last year's show, and a first needs better than last year", () => {
    const base = baseThresholds(harvest, 'village');
    expect(thresholdsFor(harvest, 'village', prev(10))).toEqual(base);
    const big = 4000;
    const bar = thresholdsFor(harvest, 'village', prev(big));
    for (let k = 0; k < 3; k++)
      expect(bar[k]).toBe(Math.max(base[k]!, Math.floor((big * showBar[k]!) / 100)));
    // The champion must beat the year it won; a class that slipped back takes first by matching it.
    expect(bar[3]).toBe(Math.floor((big * showDefend) / 100));
    expect(rosetteFor(big, bar)).toBeLessThan(4);
    expect(rosetteFor(bar[3], bar)).toBe(4);
    expect(rosetteFor(big, thresholdsFor(harvest, 'village', prev(big, 3)))).toBe(4);
    expect(rosetteFor(0, base)).toBe(0);
  });
});

describe('the judging', () => {
  it('comes every summer day 4 at 21:00 and not before', () => {
    const s = valleyAt(showDay(0, 20));
    expect(runTo(s, showDay(0, 21) - 1)).toHaveLength(0);
    const events = runTo(s, showDay(0, 22));
    expect(events).toHaveLength(1);
    expect(s.show.results).toHaveLength(1);
    const r = s.show.results[0]!;
    expect(r.year).toBe(0);
    expect(calendar(r.tick)).toMatchObject({ season: 1, day: 4, hour: 21, minute: 0 });
    expect(r.classes.map((c) => c.cls)).toEqual(def.classes.map((c) => c.id));
    expect(s.chronicle.some((c) => c.kind.startsWith('show'))).toBe(true);
    // The next year's show comes the next summer.
    s.tick = showDay(1, 20);
    s.lastTurn = s.tick;
    expect(runTo(s, showDay(1, 22))).toHaveLength(1);
    expect(s.show.results.map((x) => x.year)).toEqual([0, 1]);
  });

  it('is the same on both seats', () => {
    const a = valleyAt(showDay(0, 20));
    const b = deserialize(serialize(a));
    runTo(a, showDay(0, 22));
    runTo(b, showDay(0, 22));
    expect(hashState(b)).toBe(hashState(a));
    expect(b.show).toEqual(a.show);
  });

  it('judges nothing twice', () => {
    const s = valleyAt(showDay(0, 21));
    const ctx = createTickCtx(s);
    expect(judgeShow(s, ctx, def)).not.toBeNull();
    expect(judgeShow(s, ctx, def)).toBeNull();
    expect(s.show.results).toHaveLength(1);
  });

  it('judges once when a save is loaded on the day, before or after the results', () => {
    const before = deserialize(serialize(valleyAt(showDay(0, 18))));
    expect(runTo(before, showDay(0, 23))).toHaveLength(1);
    const after = deserialize(serialize(before));
    // Back over the results hour again (a seat that loads a save taken before the judging is the case
    // above; this is the save taken after it, run through the hour once more).
    after.tick = showDay(0, 20);
    after.lastTurn = after.tick;
    expect(runTo(after, showDay(0, 23))).toHaveLength(0);
    expect(after.show.results).toHaveLength(1);
  });

  it('still judges in a storm', () => {
    const s = valleyAt(showDay(0, 20));
    s.weather.today = 'storm';
    runTo(s, showDay(0, 22));
    expect(s.show.results).toHaveLength(1);
  });

  it('gives the prize for Best Village, one a year in turn', () => {
    // A made-up show every class wins (every bar at 0), so Best Village takes first each year.
    const easy: ShowDef = {
      ...def,
      classes: def.classes.map((c) => ({ ...c, thresholds: [['hamlet', [0, 0, 0, 0]]] })),
    };
    const s = valleyAt(showDay(0, 21));
    const ctx = createTickCtx(s);
    const r = judgeShow(s, ctx, easy)!;
    const best = r.classes[r.classes.length - 1]!;
    expect(best.value).toBe((def.classes.length - 1) * 4);
    expect(best.rosette).toBe(4);
    expect(r.prize).toBe(def.prizes[0]);
    expect(s.hearth.unlocked).toContain(def.prizes[0]);
    // A perfect year cannot be beaten, so the next year is a second and no prize; the year after, a
    // first again and the next prize in turn.
    s.tick = showDay(1, 21);
    const y1 = judgeShow(s, ctx, easy)!;
    expect(y1.classes[y1.classes.length - 1]!.rosette).toBe(3);
    expect(y1.prize).toBeUndefined();
    s.tick = showDay(2, 21);
    expect(judgeShow(s, ctx, easy)!.prize).toBe(def.prizes[1 % def.prizes.length]);
  });
});
