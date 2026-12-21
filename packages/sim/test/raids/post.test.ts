// A posted Watch member holds its door (docs/build/i4-wave-notes.md, Ruling 49). A guard point is
// the player's promise that a door is watched: two members to each point keep it through the raid,
// meet the raider who comes within two tiles of it and walk no farther, so a raider who reaches the
// door finds it kept. The members beyond them intercept as before, and a tower's crew keeps its tower.
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { Raider, WorldState } from '../../src/contracts';
import { findById } from '../../src/state/entities';
import {
  guardTile,
  POST_HOLDERS,
  POST_REACH,
  postOf,
  towerCrews,
  watchGoal,
} from '../../src/systems/raids/run';
import { frontOf } from '../../src/systems/threats/api';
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
