import {
  buildView,
  createWorld,
  defaultSettings,
  SHOW_YEARS_KEPT,
  type ShowResultView,
  type SimEvent,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from './mirror';

// P7.0: the Mirror keeps the Village project, the finished projects and the County Show's results.
function mirror(): Mirror {
  const m = new Mirror();
  m.load(buildView(createWorld('p7-mirror', defaultSettings())));
  return m;
}
const apply = (m: Mirror, events: SimEvent[]) => m.apply({ t: m.lastTurn.value + 1, events, patches: [] });

const result = (year: number, value = 0): ShowResultView => ({
  year,
  tick: year * 1000,
  classes: [{ cls: 'veg', raw: value, value, rosette: 0 }],
});

describe('the Mirror keeps the P7 slices', () => {
  it('starts with none', () => {
    const m = mirror();
    expect(m.project.value).toBeNull();
    expect(m.projectsDone.value).toEqual([]);
    expect(m.show.value).toEqual([]);
  });

  it('sets the project on project.updated, and clears it on null', () => {
    const m = mirror();
    const p = {
      def: 'x',
      siteId: 3,
      x: 4,
      z: 5,
      rot: 0 as const,
      startedBy: 0 as const,
      stage: 0,
      workDay: -1,
      calledBy: -1 as const,
      volunteers: 0,
    };
    apply(m, [{ e: 'project.updated', p }]);
    expect(m.project.value).toBe(p);
    apply(m, [{ e: 'project.updated', p: null }]);
    expect(m.project.value).toBeNull();
  });

  it('appends finished projects in order', () => {
    const m = mirror();
    apply(m, [
      { e: 'project.done', d: { def: 'a', siteId: 1, tick: 10 } },
      { e: 'project.done', d: { def: 'b', siteId: 2, tick: 20 } },
    ]);
    expect(m.projectsDone.value.map((d) => d.def)).toEqual(['a', 'b']);
  });

  it('puts a judging in the show: replaces its year, keeps the newest eight, oldest first', () => {
    const m = mirror();
    for (let y = 0; y < SHOW_YEARS_KEPT + 3; y++) apply(m, [{ e: 'show.judged', r: result(y) }]);
    expect(m.show.value).toHaveLength(SHOW_YEARS_KEPT);
    expect(m.show.value[0]!.year).toBe(3);
    expect(m.show.value.at(-1)!.year).toBe(SHOW_YEARS_KEPT + 2);
    apply(m, [{ e: 'show.judged', r: result(5, 9) }]);
    expect(m.show.value).toHaveLength(SHOW_YEARS_KEPT);
    expect(m.show.value.find((r) => r.year === 5)!.classes[0]!.value).toBe(9);
    expect(m.show.value.map((r) => r.year)).toEqual([3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('loads them from a snapshot and drops them when a snapshot has none', () => {
    const m = mirror();
    const view = buildView(createWorld('p7-mirror', defaultSettings()));
    m.load({
      ...view,
      projectsDone: [{ def: 'a', siteId: 1, tick: 10 }],
      show: [result(0), result(1)],
    });
    expect(m.projectsDone.value).toHaveLength(1);
    expect(m.show.value).toHaveLength(2);
    const { project: _p, projectsDone: _d, show: _s, ...bare } = view;
    m.load(bare);
    expect(m.project.value).toBeNull();
    expect(m.projectsDone.value).toEqual([]);
    expect(m.show.value).toEqual([]);
  });
});
