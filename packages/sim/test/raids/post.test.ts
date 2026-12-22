// A posted Watch member holds its door (docs/build/i4-wave-notes.md, Ruling 49). A guard point is
// the player's promise that a door is watched: two members to each point keep it through the raid,
// meet the raider who comes to within a tile of it and walk no farther, so a raider who reaches the
// door finds it kept. The members beyond them intercept as before, and a tower's crew keeps its tower.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Raider, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import { insertBuilding } from '../../src/state/place';
import { movement } from '../../src/systems/movement';
import { moveResident } from '../../src/systems/movement/api';
import { pathFor } from '../../src/systems/movement/paths';
import {
  guardTile,
  POST_HOLDERS,
  POST_REACH,
  postOf,
  raidTick,
  towerCrews,
  watchGoal,
} from '../../src/systems/raids/run';
import { frontOf } from '../../src/systems/threats/api';
import { createTickCtx } from '../../src/turn';
import { raidAtDusk, type ThreatFixture } from '../fixtures/threat';

const S = MAP_SIZE;
const at = (x: number, z: number): number => z * S + x;

/** The raid at dusk with the fixture's watchtower gone, so all five members stand at guard points. */
function raid(): ThreatFixture & { raiders: number[]; s: WorldState; door: number } {
  const f = raidAtDusk();
  const s = f.state;
  s.buildings = s.buildings.filter((b) => b.id !== f.watchtower);
  const storeA = findById(s.buildings, f.village.b.storehouses[0])!;
  const door = frontOf(storeA);
  s.watch.posture = [door, at(76, 50)];
  return { ...f, s, door };
}

function put(r: Raider, tile: number): void {
  r.tile = tile;
  r.move = null;
}

/** Stands a member on a tile, outdoors. */
function stand(s: WorldState, id: number, tile: number): void {
  const r = findById(s.residents, id)!;
  r.tile = tile;
  r.inside = 0;
  r.move = null;
}

/** Plays the raid and everybody's feet on, `ticks` long (or to its end). */
function play(s: WorldState, ticks: number, each?: () => void): void {
  const ctx = createTickCtx(s);
  for (let t = 0; t < ticks && s.raid; t++) {
    s.tick++;
    raidTick(s, ctx);
    movement.tick(s, ctx);
    each?.();
  }
}

describe('who keeps a post', () => {
  it('two members to each guard point, counted off round the points; the rest are spare', () => {
    const { s, watch, door } = raid();
    expect(towerCrews(s)).toHaveLength(0);
    const posts = watch.map((id) => postOf(s, id));
    expect(posts).toEqual([door, at(76, 50), door, at(76, 50), null]);
    expect(posts.filter((p) => p !== null)).toHaveLength(2 * POST_HOLDERS);
  });

  it("a tower's crew keeps the tower and takes no door's place", () => {
    const f = raidAtDusk();
    const s = f.state;
    const crew = towerCrews(s).flatMap(([, c]) => c);
    expect(crew.length).toBeGreaterThan(0);
    for (const id of crew) expect(postOf(s, id)).toBeNull();
    // Both points still have a holder from the members left.
    const held = f.watch.map((id) => postOf(s, id)).filter((p) => p !== null);
    expect(new Set(held).size).toBe(s.watch.posture.length);
  });

  it('a tower has its crew from the members beyond two to a point: building it never empties a door', () => {
    const f = raidAtDusk();
    const s = f.state;
    const crews = () => towerCrews(s).flatMap(([, c]) => c).length;
    const holders = () => f.watch.filter((id) => postOf(s, id) !== null).length;
    // Five members and one tower. Two points take four of them, and the fifth climbs the tower.
    expect([crews(), holders()]).toEqual([1, 4]);
    // Three points want six: nobody climbs, and every door has somebody.
    s.watch.posture = [...s.watch.posture, at(20, 20)];
    expect([crews(), holders()]).toEqual([0, 5]);
    // With no point set a tower takes its crew as it always did.
    s.watch.posture = [];
    expect([crews(), holders()]).toEqual([1, POST_HOLDERS]);
  });

  it('a spare member steps up when a holder is shaken', () => {
    const { s, watch, door } = raid();
    expect(postOf(s, watch[4]!)).toBeNull();
    s.raid!.watch.find((w) => w.resident === watch[0])!.state = 'shaken';
    expect(postOf(s, watch[0]!)).toBeNull();
    const posts = watch.slice(1).map((id) => postOf(s, id));
    expect(posts.filter((p) => p === door)).toHaveLength(POST_HOLDERS);
    expect(posts.every((p) => p !== null)).toBe(true);
  });

  it('with no posture the first two keep the richest door, as the Watch gathers there', () => {
    const { s, watch } = raid();
    s.watch.posture = [];
    const point = guardTile(s, 0);
    expect(watch.map((id) => postOf(s, id))).toEqual([point, point, null, null, null]);
  });

  it('a guard point set on a building means its door front', () => {
    const { s, door, village } = raid();
    const storeA = findById(s.buildings, village.b.storehouses[0])!;
    s.watch.posture = [at(storeA.x + 1, storeA.z + 1)];
    expect(guardTile(s, 0)).toBe(door);
    // Open ground is taken as it is.
    s.watch.posture = [at(20, 20)];
    expect(guardTile(s, 0)).toBe(at(20, 20));
  });
});

describe('a posted member holds the door', () => {
  it('stays on the post while the gang is within sight but not at the door', () => {
    const { s, watch, door } = raid();
    for (const id of watch) stand(s, id, postOf(s, id) ?? door);
    // Every raider five tiles down the lane from storehouse A's door: inside intercept range.
    for (const r of s.raid!.raiders) put(r, door - 5);
    expect(watchGoal(s, watch[0]!)).toBe(door);
    expect(watchGoal(s, watch[2]!)).toBe(door);
    // The spare member walks out to meet them, as before.
    stand(s, watch[4]!, door);
    expect(watchGoal(s, watch[4]!)).toBe(door - 5);
  });

  it('meets the raider who comes within reach of the door, and goes no farther', () => {
    const { s, watch, door } = raid();
    for (const id of watch) stand(s, id, postOf(s, id) ?? door);
    const [first, second] = s.raid!.raiders;
    for (const r of s.raid!.raiders) put(r, door - 6);
    put(first!, door - POST_REACH);
    expect(watchGoal(s, watch[0]!)).toBe(door - POST_REACH);
    // One step outside the reach is left to the spare members.
    put(first!, door - POST_REACH - 1);
    expect(watchGoal(s, watch[0]!)).toBe(door);
    // At the door itself, the holder stands on it.
    put(first!, door);
    put(second!, door - 1);
    expect(watchGoal(s, watch[0]!)).toBe(door);
    // And the other point's holders do not leave theirs for it.
    expect(watchGoal(s, watch[1]!)).toBe(at(76, 50));
  });

  it('turns round at once from a walk begun for a raider who has gone by', () => {
    const { s, watch, door } = raid();
    for (const id of watch) stand(s, id, postOf(s, id) ?? door);
    for (const r of s.raid!.raiders) put(r, door - 40);
    // The Watch is looked at every ten ticks. On the door at a look, but with an old walk to finish, a
    // holder used to be left to it till the next, two tiles off.
    s.tick += 9 - (s.tick % 10);
    const holder = findById(s.residents, watch[0]!)!;
    expect(moveResident(s, holder, door - 8, 'watch')).toBe('walking');
    let farthest = 0;
    play(s, 40, () => (farthest = Math.max(farthest, Math.abs((holder.tile % S) - (door % S)))));
    expect(farthest).toBeLessThanOrEqual(1);
    expect(holder.tile).toBe(door);
  });

  it('with another holds it against three from either side; one alone does not, so no tower takes the second', () => {
    /** Goods lost from storehouse A with this many of the Watch at its door and three raiders after it. */
    const lost = (holders: number, sides: readonly number[], gap: number): number => {
      const { s, door } = raid();
      s.watch.posture = [door];
      s.raid!.watch.splice(holders);
      for (const w of s.raid!.watch) stand(s, w.resident, door);
      const storeA = s.buildings.find((b) => frontOf(b) === door)!;
      s.raid!.raiders.splice(3);
      s.raid!.raiders.forEach((r, i) => {
        put(r, door + sides[i]! * (10 + i * gap));
        r.target = storeA.id;
      });
      const stock = () => storeA.rt!.store.reduce((a, b) => a + b, 0);
      const before = stock();
      play(s, 1200);
      return before - stock();
    };
    for (const sides of [
      [-1, -1, -1],
      [-1, 1, -1],
    ])
      for (const gap of [0, 3, 7]) {
        expect(lost(POST_HOLDERS, sides, gap), `two, from ${sides}, ${gap} apart`).toBe(0);
        expect(lost(1, sides, gap), `one, from ${sides}, ${gap} apart`).toBeGreaterThan(0);
      }
  });

  it('keeps two doors a few tiles apart: a raider between them draws neither pair off its own', () => {
    /** Goods lost from two stores whose doors stand `apart` tiles from each other, five raiders after them. */
    const lost = (apart: number, from: number): number => {
      const { s, watch, door } = raid();
      const storeA = s.buildings.find((b) => frontOf(b) === door)!;
      const def = content.buildingById.get(storeA.def)!;
      const storeB = insertBuilding(s, null, def, storeA.x + apart, storeA.z, storeA.rot, 0, { site: false });
      storeA.rt!.store.forEach((n, i) => (storeB.rt!.store[i] = n));
      s.networkVersion++;
      expect(frontOf(storeB)).toBe(door + apart);
      s.watch.posture = [door, door + apart];
      s.raid!.watch.splice(2 * POST_HOLDERS);
      for (const w of s.raid!.watch) stand(s, w.resident, postOf(s, w.resident)!);
      expect(new Set(watch.slice(0, 4).map((id) => postOf(s, id))).size).toBe(2);
      // They come up the lane one behind another, so those for the far door pass the near one.
      s.raid!.raiders.forEach((r, i) => {
        put(r, door + (from < 0 ? -10 - 3 * i : apart + 10 + 3 * i));
        r.target = (i % 2 ? storeB : storeA).id;
      });
      const stock = () => [storeA, storeB].reduce((n, b) => n + b.rt!.store.reduce((x, y) => x + y, 0), 0);
      const before = stock();
      play(s, 1400);
      return before - stock();
    };
    for (const apart of [3, 4, 5])
      for (const from of [-1, 1]) expect(lost(apart, from), `${apart} apart, from ${from}`).toBe(0);
  });

  it('has the key to a gate the bell shut, and nobody else does', () => {
    const { s, watch, door } = raid();
    // A closed ring round storehouse A and the tile before its door, with one gate in it.
    const storeA = s.buildings.find((b) => frontOf(b) === door)!;
    s.buildings = s.buildings.filter((b) => !['palisade', 'gate'].includes(b.def));
    s.map.occupant.forEach((id, i) => {
      if (id && !s.buildings.some((b) => b.id === id)) s.map.occupant[i] = 0;
    });
    const [x0, x1, z0, z1] = [storeA.x - 1, storeA.x + 3, storeA.z - 1, Math.floor(door / S) + 1];
    let gate = 0;
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        if (x > x0 && x < x1 && z > z0 && z < z1) continue;
        const isGate = z === z1 && x === x0 + 2;
        const b = insertBuilding(
          s,
          null,
          content.buildingById.get(isGate ? 'gate' : 'palisade')!,
          x,
          z,
          0,
          0,
          { site: false },
        );
        b.rt!.hp = 100;
        if (isGate) {
          b.rt!.open = false;
          gate = at(x, z);
        }
      }
    s.networkVersion++;
    const outside = at(x0 + 2, z1 + 4);
    expect(pathFor(s, outside, door, 'walk')).toBeNull();
    expect(pathFor(s, outside, door, 'watch')).toContain(gate);
    // Played: the holder caught outside when the bell rang walks in and keeps the door.
    for (const r of s.raid!.raiders) put(r, door - 40);
    for (const id of watch) stand(s, id, outside);
    play(s, 200);
    expect(findById(s.residents, watch[0]!)!.tile).toBe(door);
    expect(s.buildings.find((b) => b.def === 'gate')!.rt!.open).toBe(false);
  });

  it('a raider who runs past finds the door kept', () => {
    const { s, watch, door } = raid();
    for (const id of watch) stand(s, id, postOf(s, id) ?? door);
    // The gang runs the lane from the west to the door; at every step the holders' goal is within
    // reach of the door, so they are on it or beside it when the first raider arrives.
    for (let d = 8; d >= 0; d--) {
      for (const r of s.raid!.raiders) put(r, door - d);
      for (const id of [watch[0]!, watch[2]!]) {
        const goal = watchGoal(s, id)!;
        expect(Math.abs((goal % S) - (door % S))).toBeLessThanOrEqual(POST_REACH);
        expect(Math.floor(goal / S)).toBe(Math.floor(door / S));
        stand(s, id, goal);
      }
    }
    for (const id of [watch[0]!, watch[2]!]) expect(findById(s.residents, id)!.tile).toBe(door);
  });
});
