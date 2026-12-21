// The district commands validate and store: painting, policy, style, rename and remove.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Command, WorldState } from '../../src/contracts';
import { hamletFixture } from '../fixtures/hamlet';
import { flatWorld, rejection, run } from '../helpers';

function town(): WorldState {
  const state = hamletFixture().state;
  state.charter.rank = 'town';
  return state;
}

const at = (state: WorldState, x: number, z: number): number => state.map.district[z * MAP_SIZE + x]!;
const eventNames = (state: WorldState, cmd: Command, seat: 0 | 1 = 0): string[] =>
  run(state, cmd, seat).events.map((e) => e.e);
const tryCmd = (state: WorldState, cmd: unknown): string | undefined => rejection(run(state, cmd as Command));
const paint = (state: WorldState, id: number, tiles: [number, number][]): string | undefined =>
  tryCmd(state, { t: 'district.paint', id, tiles });

describe('district.paint', () => {
  it('creates district 1 on a new id, drawn by the seat, and pushes the event', () => {
    const state = town();
    const ctx = run(
      state,
      {
        t: 'district.paint',
        id: 1,
        tiles: [
          [50, 50],
          [51, 50],
        ],
      },
      1,
    );
    expect(rejection(ctx)).toBeUndefined();
    expect(state.districts.list).toEqual([
      { id: 1, name: 'Green Quarter', drawnBy: 1, policy: null, style: null },
    ]);
    expect(at(state, 50, 50)).toBe(1);
    expect(at(state, 51, 50)).toBe(1);
    const names = ctx.events.map((e) => e.e);
    expect(names).toContain('districts.updated');
    expect(names).toContain('tiles.changed');
    const updated = ctx.events.find((e) => e.e === 'districts.updated');
    expect(updated).toMatchObject({ d: [{ id: 1, tiles: 2 }] });
  });

  it('repaints a tile into another district and clears with id 0', () => {
    const state = town();
    paint(state, 1, [
      [50, 50],
      [51, 50],
    ]);
    paint(state, 2, [[52, 50]]);
    expect(paint(state, 2, [[51, 50]])).toBeUndefined();
    expect(at(state, 50, 50)).toBe(1);
    expect(at(state, 51, 50)).toBe(2);
    expect(
      paint(state, 0, [
        [50, 50],
        [51, 50],
      ]),
    ).toBeUndefined();
    expect(at(state, 50, 50)).toBe(0);
    expect(at(state, 51, 50)).toBe(0);
    expect(at(state, 52, 50)).toBe(2);
    // Clearing leaves the rows alone.
    expect(state.districts.list.map((d) => d.id)).toEqual([1, 2]);
  });

  it('takes only the lowest free id for a new district and keeps the list sorted', () => {
    const state = town();
    expect(paint(state, 2, [[50, 50]])).toBe('INVALID');
    expect(paint(state, 1, [[50, 50]])).toBeUndefined();
    expect(paint(state, 3, [[51, 50]])).toBe('INVALID');
    expect(paint(state, 2, [[51, 50]])).toBeUndefined();
    expect(paint(state, 3, [[52, 50]])).toBeUndefined();
    run(state, { t: 'district.remove', id: 2 });
    expect(paint(state, 4, [[53, 50]])).toBe('INVALID');
    expect(paint(state, 2, [[53, 50]])).toBeUndefined();
    expect(state.districts.list.map((d) => d.id)).toEqual([1, 2, 3]);
  });

  it('refuses ids past the max, bad ids and bad tiles, and changes nothing', () => {
    const state = town();
    const max = content.districts.max;
    for (let id = 1; id <= max; id++) expect(paint(state, id, [[40 + id, 40]])).toBeUndefined();
    expect(paint(state, max + 1, [[70, 70]])).toBe('INVALID');
    expect(paint(state, -1, [[70, 70]])).toBe('INVALID');
    expect(paint(state, 1.5, [[70, 70]])).toBe('INVALID');
    expect(paint(state, 1, [])).toBe('INVALID');
    expect(paint(state, 1, [[MAP_SIZE, 0]])).toBe('OUT_OF_BOUNDS');
    expect(tryCmd(state, { t: 'district.paint', id: 1, tiles: 'x' })).toBe('INVALID');
    expect(at(state, 70, 70)).toBe(0);
    expect(state.districts.list).toHaveLength(max);
  });

  it('is locked below Town rank in a standard valley, open in a sandbox', () => {
    const state = hamletFixture().state;
    expect(paint(state, 1, [[50, 50]])).toBe('LOCKED');
    expect(state.districts.list).toEqual([]);
    expect(at(state, 50, 50)).toBe(0);
    const sandbox = flatWorld();
    expect(paint(sandbox, 1, [[50, 50]])).toBeUndefined();
    expect(at(sandbox, 50, 50)).toBe(1);
  });

  it('pushes no district event when it rejects', () => {
    const state = town();
    const names = eventNames(state, { t: 'district.paint', id: 5, tiles: [[50, 50]] });
    expect(names).toContain('command.rejected');
    expect(names).not.toContain('districts.updated');
    expect(names).not.toContain('tiles.changed');
  });
});

describe('district.setPolicy', () => {
  it('sets and clears a policy and pushes the event', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    const id = content.districtPolicies[0]!.id;
    expect(eventNames(state, { t: 'district.setPolicy', id: 1, policy: id })).toContain('districts.updated');
    expect(state.districts.list[0]!.policy).toBe(id);
    expect(tryCmd(state, { t: 'district.setPolicy', id: 1, policy: null })).toBeUndefined();
    expect(state.districts.list[0]!.policy).toBeNull();
  });

  it('refuses an unknown district or policy and a locked valley', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    expect(tryCmd(state, { t: 'district.setPolicy', id: 2, policy: null })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'district.setPolicy', id: 'x', policy: null })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.setPolicy', id: 1, policy: 'nonsense' })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.setPolicy', id: 1, policy: 7 })).toBe('INVALID');
    expect(state.districts.list[0]!.policy).toBeNull();
    const low = hamletFixture().state;
    expect(tryCmd(low, { t: 'district.setPolicy', id: 1, policy: null })).toBe('LOCKED');
  });
});

describe('district.setStyle', () => {
  const oldStyle = 'brick';
  // Brick Terrace, a Steam style.
  const steamStyle = 'terrace';

  it('sets a style, clearing any restyle under way', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    state.tick = 40;
    expect(eventNames(state, { t: 'district.setStyle', id: 1, style: oldStyle, restyle: true })).toContain(
      'districts.updated',
    );
    expect(state.districts.list[0]).toMatchObject({
      style: oldStyle,
      restyle: { style: oldStyle, startedTick: 40 },
    });
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: oldStyle })).toBeUndefined();
    expect(state.districts.list[0]!.restyle).toBeUndefined();
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: null })).toBeUndefined();
    expect(state.districts.list[0]!.style).toBeNull();
  });

  it('holds a Steam style until the Age of Steam', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    state.era.now = 'old';
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: steamStyle })).toBe('LOCKED');
    expect(state.districts.list[0]!.style).toBeNull();
    state.era.now = 'steam';
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: steamStyle })).toBeUndefined();
    expect(state.districts.list[0]!.style).toBe(steamStyle);
  });

  it('refuses a missing district, an unknown style, bad flags and a restyle with no style', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    expect(tryCmd(state, { t: 'district.setStyle', id: 3, style: null })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: 'nope' })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: 4 })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: oldStyle, restyle: 'yes' })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.setStyle', id: 1, style: null, restyle: true })).toBe('INVALID');
    expect(state.districts.list[0]!.style).toBeNull();
    const low = hamletFixture().state;
    expect(tryCmd(low, { t: 'district.setStyle', id: 1, style: null })).toBe('LOCKED');
  });
});

describe('district.rename', () => {
  it('names it, records the seat and pushes the event', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    expect(eventNames(state, { t: 'district.rename', id: 1, name: '  Mill   Row ' }, 1)).toContain(
      'districts.updated',
    );
    expect(state.districts.list[0]).toMatchObject({ name: 'Mill Row', renamedBy: 1, drawnBy: 0 });
  });

  it('refuses an empty, long or non-string name and a missing district', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    expect(tryCmd(state, { t: 'district.rename', id: 1, name: '   ' })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.rename', id: 1, name: 'x'.repeat(200) })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.rename', id: 1, name: 5 })).toBe('INVALID');
    expect(tryCmd(state, { t: 'district.rename', id: 2, name: 'Fine' })).toBe('NOT_FOUND');
    expect(state.districts.list[0]!.name).toBe('Green Quarter');
    expect(state.districts.list[0]!.renamedBy).toBeUndefined();
    const low = hamletFixture().state;
    expect(tryCmd(low, { t: 'district.rename', id: 1, name: 'Fine' })).toBe('LOCKED');
  });

  it("brings back the generated name with '' and lets it follow the district again", () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    const generated = state.districts.list[0]!.name;
    expect(tryCmd(state, { t: 'district.rename', id: 1, name: 'Mill Row' })).toBeUndefined();
    expect(state.districts.list[0]).toMatchObject({ name: 'Mill Row', renamedBy: 0 });
    expect(eventNames(state, { t: 'district.rename', id: 1, name: '' }, 1)).toContain('districts.updated');
    expect(state.districts.list[0]!.name).toBe(generated);
    expect(state.districts.list[0]!.renamedBy).toBeUndefined();
  });
});

describe('district.remove', () => {
  it('clears its tiles and row, leaving other districts alone', () => {
    const state = town();
    paint(state, 1, [
      [50, 50],
      [51, 50],
    ]);
    paint(state, 2, [[52, 50]]);
    const names = eventNames(state, { t: 'district.remove', id: 1 });
    expect(names).toContain('districts.updated');
    expect(names).toContain('tiles.changed');
    expect(names).not.toContain('balances.updated');
    expect(state.districts.list.map((d) => d.id)).toEqual([2]);
    expect(at(state, 50, 50)).toBe(0);
    expect(at(state, 51, 50)).toBe(0);
    expect(at(state, 52, 50)).toBe(2);
  });

  it('clears the season plan when it named the district, and pushes the balances', () => {
    const state = town();
    paint(state, 1, [[50, 50]]);
    paint(state, 2, [[51, 50]]);
    state.seasonPlan.buildFirst = 'district:1';
    expect(eventNames(state, { t: 'district.remove', id: 2 })).not.toContain('balances.updated');
    expect(state.seasonPlan.buildFirst).toBe('district:1');
    expect(eventNames(state, { t: 'district.remove', id: 1 })).toContain('balances.updated');
    expect(state.seasonPlan.buildFirst).toBeNull();
  });

  it('refuses a missing district and a locked valley', () => {
    const state = town();
    expect(tryCmd(state, { t: 'district.remove', id: 1 })).toBe('NOT_FOUND');
    expect(tryCmd(state, { t: 'district.remove', id: 0.5 })).toBe('INVALID');
    expect(tryCmd(hamletFixture().state, { t: 'district.remove', id: 1 })).toBe('LOCKED');
  });
});
