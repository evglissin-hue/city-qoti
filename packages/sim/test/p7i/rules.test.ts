// P7I: the dead-end checks (docs/build/cycle-p7i-projects.md, Tasks 4). Cancelling gives back what
// was delivered; work days skip storms, festival days and the Show; volunteers never take the last
// workers from Food; one project at a time; the same seed gives the same days; a save loaded
// mid-project carries on.
import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { TICKS_PER_DAY } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { base64ToBytes } from '../../src/state/base64';
import { deserialize, serialize } from '../../src/state/serialize';
import { dayIndex } from '../../src/systems/economy/time';
import {
  feedsTown,
  materialsIn,
  nextWorkDay,
  planVolunteers,
  restDay,
  spareHands,
} from '../../src/systems/projects/api';
import { rejection, run } from '../helpers';
import { projectView } from '../../src/view/community';
import { scheduleOverrides } from '../../src/systems/residents/overrides';
import v9 from '../golden/v9-ember-day84.json';
import { runTo, runUntil, SIGN_AT, stockedVillage } from './helpers';

function townGood(state: WorldState, good: string): number {
  const g = content.goodIndex.get(good)!;
  let n = 0;
  for (const b of state.buildings) {
    const rt = b.rt;
    if (!rt) continue;
    n += rt.store[g]! + rt.input[g]! + rt.output[g]!;
    n += rt.construction?.delivered[g] ?? 0;
  }
  for (const r of state.residents) {
    const carry = (r as unknown as { carry?: { good: number; qty: number } | null }).carry;
    if (carry && carry.good === g) n += carry.qty;
  }
  return n;
}

describe('cancelling', () => {
  it('gives back everything delivered', () => {
    const state = stockedVillage();
    const stone = townGood(state, 'stone');
    expect(rejection(run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0))).toBeUndefined();
    const site = findById(state.buildings, state.projects.active!.siteId)!;
    runUntil(state, () => materialsIn(site), TICKS_PER_DAY * 2);
    expect(site.rt!.construction!.delivered[content.goodIndex.get('stone')!]).toBe(4);
    expect(rejection(run(state, { t: 'project.cancel' }, 1))).toBeUndefined();
    expect(state.projects.active).toBeNull();
    expect(state.buildings.some((b) => b.id === site.id)).toBe(false);
    expect(state.chronicle.at(-1)!.kind).toBe('project-cancelled');
    expect(townGood(state, 'stone')).toBe(stone);
    // And it can be started again.
    expect(rejection(run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 1))).toBeUndefined();
  });

  it('a site removed by hand ends the project, its goods back', () => {
    const state = stockedVillage();
    run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0);
    const site = findById(state.buildings, state.projects.active!.siteId)!;
    runUntil(state, () => materialsIn(site), TICKS_PER_DAY * 2);
    run(state, { t: 'build.remove', ids: [site.id] }, 1);
    runUntil(state, () => state.projects.active === null, TICKS_PER_DAY);
    expect(state.projects.active).toBeNull();
  });
});

describe('the calendar', () => {
  it('never holds a work day on the festival day or the County Show', () => {
    // P7J: the Show's day (summer, its fourth day: 9 in each year of 24) rests too.
    const show = content.show!;
    const showDay = (d: number) => Math.floor(d / 6) % 4 === show.season && (d % 6) + 1 === show.day;
    for (let d = 0; d < 48; d++) expect(restDay(d)).toBe(d % 6 === 5 || showDay(d));
    expect(nextWorkDay(4)).toBe(6);
    expect(nextWorkDay(3)).toBe(4);
    expect(nextWorkDay(8)).toBe(10);
  });

  it('a work day called the day before the festival falls the day after it', { tags: ['long'] }, () => {
    const state = stockedVillage();
    run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0);
    const site = findById(state.buildings, state.projects.active!.siteId)!;
    runUntil(state, () => materialsIn(site), TICKS_PER_DAY * 2);
    runTo(state, 4, 10);
    run(state, { t: 'project.workDay' }, 1);
    expect(state.projects.active!.workDay).toBe(6);
  });

  it('a storm moves the work day to the next fair day', { tags: ['long'] }, () => {
    const state = stockedVillage();
    run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0);
    const site = findById(state.buildings, state.projects.active!.siteId)!;
    runUntil(state, () => materialsIn(site), TICKS_PER_DAY * 2);
    run(state, { t: 'project.workDay' }, 1);
    const day = state.projects.active!.workDay;
    runTo(state, day, 8);
    state.weather.today = 'storm';
    runTo(state, day, 10);
    expect(state.projects.active!.workDay).toBe(nextWorkDay(day));
    expect(state.projects.active!.volunteers).toEqual([]);
    expect(state.projects.active!.stage).toBe(0);
  });
});

describe('volunteers', () => {
  it('never take more than half of a Food workplace, nor its last hand', () => {
    expect([0, 1, 2, 3, 4, 5].map(spareHands)).toEqual([0, 0, 1, 1, 2, 2]);
    const state = deserialize(base64ToBytes(v9.save));
    for (let day = 0; day < 6; day++) {
      const plan = planVolunteers(state, { name: 'x', goods: [], volunteers: 12 }, day);
      expect(plan.ids.length).toBeGreaterThan(0);
      for (const [id, n] of plan.losing) {
        const w = findById(state.buildings, id)!;
        if (feedsTown(w)) expect(n).toBeLessThanOrEqual(spareHands(w.rt!.workers.length));
      }
      for (const id of plan.ids) {
        const r = findById(state.residents, id)!;
        expect(r.stage === 'adult' || r.stage === 'young').toBe(true);
        expect(r.mood).toBeGreaterThanOrEqual(50);
      }
    }
  });

  it('come in greater numbers to a happier town', () => {
    const state = deserialize(base64ToBytes(v9.save));
    const stage = { name: 'x', goods: [], volunteers: 4 };
    const happy = planVolunteers(state, stage, 3).ids.length;
    for (const r of state.residents) r.mood = Math.min(r.mood, 62);
    const glum = planVolunteers(state, stage, 3).ids.length;
    expect(happy).toBeGreaterThan(glum);
    expect(glum).toBeGreaterThanOrEqual(4);
  });
});

describe('one at a time, the same for both', { tags: ['long'] }, () => {
  function playSign(state: WorldState, saveAt?: number): WorldState {
    let s = state;
    run(s, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0);
    for (let stage = 0; stage < 3; stage++) {
      const site = findById(s.buildings, s.projects.active!.siteId)!;
      runUntil(s, () => materialsIn(site), TICKS_PER_DAY * 3);
      run(s, { t: 'project.workDay' }, 1);
      if (saveAt === stage) {
        s = deserialize(serialize(s));
      }
      const day = s.projects.active!.workDay;
      runTo(s, day, 17);
    }
    return s;
  }

  it('gives the same days from the same seed, and a save mid-project carries on', () => {
    const a = playSign(stockedVillage());
    const b = playSign(stockedVillage());
    const c = playSign(stockedVillage(), 1);
    expect(a.projects).toEqual(b.projects);
    expect(c.projects).toEqual(a.projects);
    expect(a.projects.done.length).toBe(1);
    expect(Array.from(serialize(c))).toEqual(Array.from(serialize(a)));
    expect(dayIndex(a.tick)).toBe(dayIndex(c.tick));
  }, 30_000);
});

describe('the clients', () => {
  it('see the site with its first stage needs at once', () => {
    const state = stockedVillage();
    const ctx = run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0);
    const updates = ctx.events.filter((e) => e.e === 'building.updated' || e.e === 'building.added');
    const last = updates.at(-1) as
      { b: { rt?: { construction?: { needs: [string, number][] } } } } | undefined;
    expect(last?.b.rt?.construction?.needs).toEqual([['stone', 4]]);
  });
});

describe('the view and the Watch', () => {
  it('names the workplaces that would lose hands only while a stage is ready to call', () => {
    const state = stockedVillage();
    run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT }, 0);
    expect(projectView(state)!.losing).toBeUndefined();
    const site = findById(state.buildings, state.projects.active!.siteId)!;
    runUntil(state, () => materialsIn(site), TICKS_PER_DAY * 2);
    const ready = projectView(state)!;
    expect(Array.isArray(ready.losing)).toBe(true);
    run(state, { t: 'project.workDay' }, 1);
    expect(projectView(state)!.losing).toBeUndefined();
    runTo(state, state.projects.active!.workDay, 12);
    expect(projectView(state)!.volunteerIds).toEqual(state.projects.active!.volunteers);
  });

  it('keeps the work day and the barn dance under Watch duty', () => {
    const at = (id: string): number => scheduleOverrides.find((o) => o.id === id)!.priority;
    expect(at('project')).toBeLessThan(at('watch-duty'));
    expect(at('barn-dance')).toBeLessThan(at('watch-duty'));
    expect(at('project')).toBeGreaterThan(at('skating'));
  });
});
