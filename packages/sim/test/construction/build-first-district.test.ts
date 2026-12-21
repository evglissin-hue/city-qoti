// The season plan's "where to build first" may name a district (docs/build/i4-wave-notes.md, Ruling
// 31): the builders take that district's sites before an older site elsewhere, hand-placed and grown
// alike; a zone id keeps working (test/carrier/construction.test.ts).
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TICKS_PER_HOUR } from '../../src/constants';
import type { Building } from '../../src/contracts';
import { buildsFirst } from '../../src/systems/construction/first';
import { rejection, run } from '../helpers';
import { everyoneToWork, ticksUntil, untilHour, withoutStall } from '../ledger/helpers';

const H = TICKS_PER_HOUR;

function twoSites() {
  const f = withoutStall();
  const s = f.state;
  expect(rejection(run(s, { t: 'build.place', def: 'cottage', x: 84, z: 48, rot: 0 }))).toBeUndefined();
  const older = s.buildings[s.buildings.length - 1]!;
  expect(rejection(run(s, { t: 'build.place', def: 'cottage', x: 88, z: 48, rot: 0 }))).toBeUndefined();
  const inDistrict = s.buildings[s.buildings.length - 1]!;
  // District 2 over the newer site, drawn straight into the layer (a Hamlet has no district brush).
  for (let z = 48; z <= 49; z++) for (let x = 88; x <= 89; x++) s.map.district[z * MAP_SIZE + x] = 2;
  s.districts.list.push({ id: 2, name: 'East Quarter', drawnBy: 0, policy: null, style: null });
  for (const site of [older, inDistrict]) {
    const c = site.rt!.construction!;
    for (let g = 0; g < c.needs.length; g++) {
      c.delivered[g]! += c.needs[g]!;
      c.needs[g] = 0;
    }
  }
  return { f, older, inDistrict };
}

const crewAt = (f: ReturnType<typeof withoutStall>, b: Building): number =>
  f.state.residents.filter((r) => r.activity.kind === 'task' && r.activity.taskId === -b.id).length;

describe('where to build first: a district', () => {
  it('reads the district a site stands in against the plan', () => {
    const { f, older, inDistrict } = twoSites();
    expect(buildsFirst(f.state, inDistrict)).toBe(false);
    f.state.seasonPlan.buildFirst = 'district:2';
    expect(buildsFirst(f.state, inDistrict)).toBe(true);
    expect(buildsFirst(f.state, older)).toBe(false);
    f.state.seasonPlan.buildFirst = 'district:1';
    expect(buildsFirst(f.state, inDistrict)).toBe(false);
    // A finished building is no site to take first.
    f.state.seasonPlan.buildFirst = 'district:2';
    inDistrict.stage = 'built';
    expect(buildsFirst(f.state, inDistrict)).toBe(false);
  });

  it('accepts the plan by command and sends the builders to the district before an older site', () => {
    const { f, older, inDistrict } = twoSites();
    untilHour(f.state, 7);
    f.state.seasonPlan.buildFirst = 'district:2';
    everyoneToWork(f.state);
    ticksUntil(f.state, () => crewAt(f, older) + crewAt(f, inDistrict) > 0, 10 * H);
    expect(crewAt(f, inDistrict)).toBeGreaterThan(0);
    expect(crewAt(f, older)).toBe(0);
  });

  it('keeps placement order when the plan names another district', () => {
    const { f, older, inDistrict } = twoSites();
    untilHour(f.state, 7);
    f.state.seasonPlan.buildFirst = 'district:5';
    everyoneToWork(f.state);
    ticksUntil(f.state, () => crewAt(f, older) + crewAt(f, inDistrict) > 0, 10 * H);
    expect(crewAt(f, older)).toBeGreaterThan(0);
    expect(crewAt(f, inDistrict)).toBe(0);
  });
});
