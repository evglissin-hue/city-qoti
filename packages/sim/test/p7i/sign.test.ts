// P7I, the direction check: the village sign end to end on the Village fixture. Started by one seat,
// its three stages' goods come in by the haulers, each stage takes one work day (called by the other
// seat), volunteers turn out at 09:00 and stand at the site, and at 16:00 of the third the sign
// stands, the Chronicle writes it down and the other three projects open.
import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Event, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { createTickCtx, runTick } from '../../src/turn';
import { dayIndex, hourOf } from '../../src/systems/economy/time';
import { materialsIn, startBlocked } from '../../src/systems/projects/api';
import { rejection, run } from '../helpers';
import { villageFixture } from '../fixtures/village';
import { stocked } from '../village/helpers';

export function stockedVillage(): WorldState {
  const { state, b } = villageFixture();
  const store = findById(state.buildings, b.storehouses[0])!;
  stocked(store, 'store', [
    ['stone', 120],
    ['timber', 160],
    ['brick', 60],
    ['firewood', 40],
  ]);
  return state;
}

/** Runs ticks until `done` or `max` ticks, collecting events. */
export function runUntil(state: WorldState, done: () => boolean, max: number, events: Event[] = []): Event[] {
  for (let i = 0; i < max && !done(); i++) {
    const ctx = createTickCtx(state);
    runTick(state, ctx);
    events.push(...ctx.events);
  }
  return events;
}

/** Runs to the given hour of the given day. */
export function runTo(state: WorldState, day: number, hour: number, events: Event[] = []): Event[] {
  const done = (): boolean =>
    dayIndex(state.tick) > day || (dayIndex(state.tick) === day && hourOf(state.tick) >= hour);
  return runUntil(state, done, TICKS_PER_DAY * 30, events);
}

export const SIGN_AT = { x: 40, z: 52, rot: 0 as const };

describe('the village sign, end to end', () => {
  it('is the only project open at first, and the others wait for it', () => {
    const state = stockedVillage();
    expect(state.charter.rank).toBe('village');
    expect(startBlocked(state, 'village-sign')).toBeNull();
    for (const id of ['barn-raising', 'bandstand', 'beacon']) expect(startBlocked(state, id)).toBe('LOCKED');
  });

  it('goes up in three stages over three work days and opens the rest', () => {
    const state = stockedVillage();
    const start = run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0);
    expect(rejection(start)).toBeUndefined();
    const p = state.projects.active!;
    expect(p.def).toBe('village-sign');
    const site = findById(state.buildings, p.siteId)!;
    expect(site.stage).toBe('construction');
    expect(state.chronicle.at(-1)!.kind).toBe('project-started');
    // A second one waits.
    expect(rejection(run(state, { t: 'project.start', def: 'village-sign', x: 44, z: 52, rot: 0 }, 1))).toBe(
      'TOO_MANY',
    );
    // No work day before the goods are in.
    expect(rejection(run(state, { t: 'project.workDay' }, 1))).toBe('NOT_READY');

    const events: Event[] = [];
    const days: number[] = [];
    for (let stage = 0; stage < 3; stage++) {
      runUntil(state, () => materialsIn(site), TICKS_PER_DAY * 3, events);
      expect(materialsIn(site), `stage ${stage} goods`).toBe(true);
      // No builder ever works the site.
      expect(state.residents.some((r) => r.activity.kind === 'task' && r.activity.taskId === -site.id)).toBe(
        false,
      );
      expect(rejection(run(state, { t: 'project.workDay' }, 1))).toBeUndefined();
      const day = state.projects.active!.workDay;
      expect(day).toBeGreaterThan(dayIndex(state.tick));
      days.push(day);
      runTo(state, day, 11, events);
      const vols = state.projects.active!.volunteers;
      expect(vols.length).toBeGreaterThanOrEqual(
        content.projectById.get('village-sign')!.stages[stage]!.volunteers,
      );
      // They are out at the site, not at work.
      runTo(state, day, 13, events);
      const out = vols.filter((id) => findById(state.residents, id)!.activity.kind === 'leisure');
      expect(out.length).toBe(vols.length);
      runTo(state, day, 17, events);
      if (stage < 2) expect(state.projects.active!.stage).toBe(stage + 1);
    }
    expect(state.projects.active).toBeNull();
    expect(site.stage).toBe('built');
    expect(state.projects.done.map((d) => d.def)).toEqual(['village-sign']);
    expect(events.some((e) => e.e === 'project.done')).toBe(true);
    expect(state.chronicle.some((c) => c.kind === 'project-done')).toBe(true);
    for (const id of ['barn-raising', 'bandstand', 'beacon']) expect(startBlocked(state, id)).toBeNull();
    expect(startBlocked(state, 'village-sign')).toBe('NOT_READY');
    console.log(
      'work days',
      days,
      'finished on day',
      dayIndex(state.tick),
      'started',
      dayIndex(p.startedTick),
    );
  });
});
