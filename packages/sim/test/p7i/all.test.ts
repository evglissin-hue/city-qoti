// P7I: every project can finish from where it starts (the sign first, then the three it opens), each
// in three to five days of work in the Village fixture, and the great barn holds its autumn dance.
import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE, TICKS_PER_DAY } from '../../src/constants';
import type { Rot4, WorldState } from '../../src/contracts';
import { start } from '../../src/commands/projects';
import { findById } from '../../src/state/entities';
import { dayIndex } from '../../src/systems/economy/time';
import { BARN_DANCE, materialsIn } from '../../src/systems/projects/api';
import { rejection, run } from '../helpers';
import { runTo, runUntil, stockedVillage } from './sign.test';

/** The first spot (scanning the fixture's open ground) where the project's site may go. */
function spotFor(state: WorldState, def: string): { x: number; z: number; rot: Rot4 } {
  for (let z = 51; z < 66; z++)
    for (let x = 34; x < 96; x++)
      for (const rot of [0, 1, 2, 3] as const)
        if (start.validate(state, 0, { t: 'project.start', def, x, z, rot }) === null) return { x, z, rot };
  throw new Error(`no spot for ${def}`);
}

/** Starts a project and plays it to the end: returns [work days called, days from start to finish]. */
export function playProject(state: WorldState, def: string): [number, number] {
  expect(rejection(run(state, { t: 'project.start', def, ...spotFor(state, def) }, 0))).toBeUndefined();
  const began = dayIndex(state.tick);
  let calls = 0;
  for (let guard = 0; guard < 20 && state.projects.active; guard++) {
    const site = findById(state.buildings, state.projects.active.siteId)!;
    runUntil(state, () => materialsIn(site), TICKS_PER_DAY * 4);
    expect(materialsIn(site), `${def} stage ${state.projects.active.stage} goods`).toBe(true);
    expect(rejection(run(state, { t: 'project.workDay' }, 1))).toBeUndefined();
    calls++;
    runTo(state, state.projects.active.workDay, 17);
  }
  expect(state.projects.active).toBeNull();
  return [calls, dayIndex(state.tick) - began];
}

describe('every project', () => {
  it('finishes from where it starts, one after another', () => {
    const state = stockedVillage();
    const table: Record<string, [number, number]> = {};
    for (const def of ['village-sign', 'barn-raising', 'bandstand', 'beacon']) {
      table[def] = playProject(state, def);
      const p = content.projectById.get(def)!;
      // One work day a stage in a town this happy, so three to five days of work each.
      expect(table[def]![0]).toBe(p.stages.length);
      const built = findById(state.buildings, state.projects.done.at(-1)!.siteId)!;
      expect(built.def).toBe(p.building);
      expect(built.stage).toBe('built');
    }
    expect(state.projects.done.map((d) => d.def)).toEqual([
      'village-sign',
      'barn-raising',
      'bandstand',
      'beacon',
    ]);
    expect(state.hearth.unlocked).toContain('bandstand-green');
    expect(table).toMatchSnapshot();
  }, 30_000);

  it('the great barn holds a dance on its autumn evening', () => {
    const state = stockedVillage();
    playProject(state, 'village-sign');
    playProject(state, 'barn-raising');
    let day = dayIndex(state.tick) + 1;
    while (
      Math.floor(day / DAYS_PER_SEASON) % 4 !== BARN_DANCE.season ||
      (day % DAYS_PER_SEASON) + 1 !== BARN_DANCE.day
    )
      day++;
    runTo(state, day, 20);
    const barn = findById(state.buildings, state.projects.done[1]!.siteId)!;
    const near = state.residents.filter((r) => {
      if (r.activity.kind !== 'leisure') return false;
      const x = r.activity.tile % MAP_SIZE;
      const z = Math.floor(r.activity.tile / MAP_SIZE);
      return x >= barn.x - 3 && x <= barn.x + 7 && z >= barn.z - 3 && z <= barn.z + 6;
    });
    expect(near.length).toBeGreaterThan(8);
    expect(state.chronicle.some((c) => c.kind === 'barn-dance')).toBe(true);
  }, 30_000);
});
