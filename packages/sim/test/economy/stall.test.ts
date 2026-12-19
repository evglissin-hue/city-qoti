// P7 merge, found by the dead-end hunt: a village project's site (P7I) moves only on a work day the
// players call, and a called day waits out the festival, the County Show and storms by design (hazel's
// bandstand stood 96 hours with its goods in and every work day called at the next visit, and the
// watch called it stalled). site-stalled (view/health.ts) flags a project's site only when its goods
// are in and nobody has called a work day for STALL_TICKS; the builders' queue never stretches that,
// as no builder ever takes the site.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Building, WorldState } from '../../src/contracts';
import { insertBuilding } from '../../src/state/place';
import { dayIndex } from '../../src/systems/economy/time';
import { HealthWatch, STALL_TICKS } from '../../src/view/health';
import { hamletFixture } from '../fixtures/hamlet';

/** The bandstand's site as project.start leaves it, with the stage's goods all in. */
function projectSite(s: WorldState): Building {
  const b = insertBuilding(s, null, content.buildingById.get('bandstand')!, 120, 100, 0, 0, { site: true });
  const c = b.rt!.construction!;
  for (let i = 0; i < c.needs.length; i++) c.needs[i] = 0;
  c.work = 0;
  s.projects.active = {
    def: 'bandstand',
    siteId: b.id,
    startedBy: 0,
    startedTick: s.tick,
    stage: 0,
    workDay: -1,
    calledBy: -1,
    volunteers: [],
  };
  return b;
}

/** Looks every hour for `hours`; returns the hours at which the site was flagged stalled. */
function watch(s: WorldState, site: Building, hours: number, each: () => void): number[] {
  const w = new HealthWatch();
  const flagged: number[] = [];
  const start = s.tick;
  for (let h = 0; h <= hours; h++) {
    s.tick = start + h * TICKS_PER_HOUR;
    each();
    if (w.check(s).some((i) => i.kind === 'site-stalled' && i.id === site.id)) flagged.push(h);
  }
  return flagged;
}

describe('P7 merge: a project site waiting for its called work day is not stalled', () => {
  const stallHours = STALL_TICKS / TICKS_PER_HOUR;

  it('never flags while a work day is called, however long the rest days and storms push it', () => {
    const { state } = hamletFixture();
    for (const r of state.residents) if (r.activity.kind === 'task') r.activity = { kind: 'idle' } as never;
    const site = projectSite(state);
    // Called for four days on, as a Show day, a festival and a storm would leave it.
    state.projects.active!.workDay = dayIndex(state.tick) + 4;
    state.projects.active!.calledBy = 0;
    expect(watch(state, site, 2 * stallHours + 2, () => {})).toEqual([]);
  });

  it('flags at the stall time once nobody calls a day, even with builders busy elsewhere', () => {
    const { state } = hamletFixture();
    const site = projectSite(state);
    const other = insertBuilding(state, null, content.buildingById.get('cottage')!, 126, 100, 0, 0, {
      site: true,
    });
    const builder = state.residents[0]!;
    const flagged = watch(state, site, 2 * stallHours + 2, () => {
      builder.activity = { kind: 'task', taskId: -other.id };
    });
    expect(flagged.length).toBeGreaterThan(0);
    expect(flagged[0]!).toBeGreaterThanOrEqual(stallHours);
    expect(flagged[0]!).toBeLessThan(2 * stallHours);
  });

  it('starts the clock again when a called day is counted short-handed', () => {
    const { state } = hamletFixture();
    for (const r of state.residents) if (r.activity.kind === 'task') r.activity = { kind: 'idle' } as never;
    const site = projectSite(state);
    const p = state.projects.active!;
    p.workDay = dayIndex(state.tick) + 2;
    const start = state.tick;
    // Two days with a day called, then the count leaves it short-handed and uncalled: the clock
    // starts there, so the flag comes a stall time after the count, not after the goods came in.
    const counted = 2 * TICKS_PER_DAY;
    const flagged = watch(state, site, 2 * stallHours + 2, () => {
      if (state.tick - start === counted) {
        p.workDay = -1;
        site.rt!.construction!.workDone = 2;
      }
    });
    expect(flagged[0]).toBe(counted / TICKS_PER_HOUR + stallHours);
  });
});
