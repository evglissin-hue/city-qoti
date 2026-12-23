import { content, customById, MEETING } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, MAP_SIZE, TILE_FP } from '../../src/constants';
import type { Resident, WorldState } from '../../src/contracts';
import { worldIndex } from '../../src/state/worldIndex';
import { townEffect } from '../../src/systems/effects/api';
import { doorTile } from '../../src/systems/movement/api';
import type { SimCtx } from '../../src/turn';
import { at, lay, meetingVillage, passTo } from './kit';

const FIRST = DAYS_PER_SEASON;

/** Both hands on a custom's side, with the hall open: whatever it does, it does now. */
function settle(state: WorldState, id: string, tile?: number, people?: [Resident, Resident]): SimCtx {
  const { petition, side } = customById.get(id)!;
  const [a, b] = people ?? (state.residents.filter((r) => r.stage === 'adult') as [Resident, Resident]);
  const sides = petition.sides.map((s, i) => ({
    custom: s.custom,
    by: (i === side ? a : b).id,
    name: `${(i === side ? a : b).given} ${(i === side ? a : b).family}`,
    temper: 'warm' as const,
    asks: s.asks.warm,
    facts: [],
  }));
  state.meeting.now = {
    petition: petition.id,
    season: 1,
    posted: FIRST,
    opens: FIRST + 2,
    closes: FIRST + 4,
    sides: [sides[0]!, sides[1]!],
    dealt: [
      [0, 0],
      [1, 1],
    ],
    hands: [],
    words: [],
    ...(tile !== undefined && { tile }),
  };
  state.tick = at(FIRST + 2, 15);
  lay(state, 0, side);
  return lay(state, 1, side);
}

describe('a custom of one day, or of one season', () => {
  it('bends its rule then, and leaves it alone the rest of the time', () => {
    const state = meetingVillage();
    settle(state, 'sixth-day-closed');
    const making = customById.get('sixth-day-closed')!.def.effects.find((e) => e.key === 'making')!;
    expect(townEffect(state, 'making')).toBe(0);
    state.tick = at(FIRST + 5, 9);
    expect(townEffect(state, 'making')).toBe(making.n);
    state.tick = at(FIRST + 6, 9);
    expect(townEffect(state, 'making')).toBe(0);
  });

  it('comes round again with its season', () => {
    const state = meetingVillage();
    settle(state, 'swim-anywhere');
    const mood = customById.get('swim-anywhere')!.def.effects.find((e) => e.key === 'mood')!;
    // Settled in the first summer, and in force every summer after.
    expect(townEffect(state, 'mood')).toBe(mood.n);
    for (const [season, n] of [
      [2, 0],
      [3, 0],
      [4, 0],
      [5, mood.n],
    ] as const) {
      state.tick = at(season * DAYS_PER_SEASON + 2, 12);
      expect(townEffect(state, 'mood'), `season ${season}`).toBe(n);
    }
  });
});

describe('the lane made wider', () => {
  it('takes its tree down as the seal goes on, and says so to the map', () => {
    const state = meetingVillage();
    const tile = 100 * MAP_SIZE + 100;
    state.map.tree[tile] = 5;
    const ctx = settle(state, 'lane-widened', tile);
    expect(state.map.tree[tile]).toBe(0);
    expect(ctx.events).toContainEqual({ e: 'tiles.changed', rect: [100, 100, 100, 100], layers: ['tree'] });
  });

  it('and the tree that stays, stays', () => {
    const state = meetingVillage();
    const tile = 100 * MAP_SIZE + 100;
    state.map.tree[tile] = 5;
    settle(state, 'old-tree-stays', tile);
    expect(state.map.tree[tile]).toBe(5);
  });
});

describe('a bench where two people ask', () => {
  /** Two grown people with a home each, who are friends of each other and of nobody else in town. */
  function twoFriends(state: WorldState): [Resident, Resident] {
    for (const r of state.residents) r.friends = [];
    const homes = new Map(state.households.map((h) => [h.id, h.homeId]));
    const a = state.residents.find((r) => r.stage === 'adult' && homes.get(r.householdId))!;
    const b = state.residents.find(
      (r) => r.stage === 'adult' && homes.get(r.householdId) && r.householdId !== a.householdId,
    )!;
    a.friends = [{ id: b.id, level: 2, points: 60, lastMet: 0 }];
    b.friends = [{ id: a.id, level: 2, points: 60, lastMet: 0 }];
    return [a, b];
  }
  const benches = (state: WorldState) => state.decor.filter((d) => d.def === 'bench');
  const door = (state: WorldState, r: Resident): [number, number] => {
    const home = state.households.find((h) => h.id === r.householdId)!.homeId;
    const b = state.buildings.find((x) => x.id === home)!;
    const t = doorTile(b, content.buildingById.get(b.def));
    return [t % MAP_SIZE, Math.floor(t / MAP_SIZE)];
  };

  it('goes up on the second morning of the next season, for the one who asked and the friend they had in mind', () => {
    const state = meetingVillage();
    const [a, b] = twoFriends(state);
    settle(state, 'bench-where-two-ask', undefined, [
      a,
      state.residents.find((r) => r.id !== a.id && r.id !== b.id)!,
    ]);
    const had = benches(state).length;
    passTo(state, 2 * DAYS_PER_SEASON + 1, 7);
    expect(benches(state)).toHaveLength(had);
    const ctx = passTo(state, 2 * DAYS_PER_SEASON + 1, 9);
    expect(benches(state)).toHaveLength(had + 1);
    const bench = benches(state).at(-1)!;
    // Beside a road, facing it, on nobody's plot, and near half way between their doors.
    const [x, z] = [Math.floor(bench.fx / TILE_FP), Math.floor(bench.fz / TILE_FP)];
    const [dx, dz] = { 0: [0, 1], 16: [-1, 0], 32: [0, -1], 48: [1, 0] }[bench.rot as 0]!;
    expect(state.map.road[(z + dz!) * MAP_SIZE + x + dx!]).toBeGreaterThan(0);
    expect(state.map.road[z * MAP_SIZE + x]).toBe(0);
    expect(state.map.lot[z * MAP_SIZE + x]).toBe(0);
    const [ax, az] = door(state, a);
    const [bx, bz] = door(state, b);
    expect(Math.abs(x - (ax + bx) / 2) + Math.abs(z - (az + bz) / 2)).toBeLessThanOrEqual(
      2 * MEETING.bench.within + 1,
    );
    // The town hears of it, and both names are in the Chronicle.
    const said = ctx.events
      .flatMap((e) => (e.e === 'notify' && e.kind === 'meeting' ? [e.text] : []))
      .join(' ');
    expect(said).toContain(a.given);
    expect(said).toContain(b.given);
    const page = ctx.events.find((e) => e.e === 'chronicle.added' && e.c.kind === 'bench-asked-for');
    expect(page?.e === 'chronicle.added' && page.c.text).not.toMatch(/[{}]/);
    // The world knows of it as of any other bench.
    expect(
      worldIndex(state)
        .reader.decorNear(bench.fx, bench.fz, 10)
        .map((d) => d.id),
    ).toContain(bench.id);
  });

  it('once a season, every season, never two in sight of each other, and none where nobody has settled on it', () => {
    const state = meetingVillage();
    const [a, b] = twoFriends(state);
    const had = benches(state).length;
    passTo(state, DAYS_PER_SEASON + 3, 9);
    expect(benches(state)).toHaveLength(had);
    settle(state, 'bench-where-two-ask', undefined, [a, b]);
    for (let season = 2; season < 6; season++) passTo(state, season * DAYS_PER_SEASON + 5, 23);
    const now = benches(state).slice(had);
    expect(now.length).toBeGreaterThan(1);
    expect(now.length).toBeLessThanOrEqual(4);
    for (const [i, p] of now.entries())
      for (const q of now.slice(i + 1))
        expect(Math.max(Math.abs(p.fx - q.fx), Math.abs(p.fz - q.fz))).toBeGreaterThan(2 * TILE_FP);
  });

  it('waits when there are not two people to ask', () => {
    const state = meetingVillage();
    for (const r of state.residents) r.friends = [];
    settle(state, 'bench-where-two-ask');
    const had = state.decor.length;
    passTo(state, 2 * DAYS_PER_SEASON + 1, 12);
    expect(state.decor).toHaveLength(had);
  });
});
