// Decor that blocks walking may not shut a door in (P7 dead-end hunt, door finding): build.place,
// decor.place, decor.placeRun (both forms) and decor.move answer CUT_OFF, in standard valleys only.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TILE_FP } from '../src/constants';
import type { Rot4, WorldState } from '../src/contracts';
import { footprintTiles } from '../src/rules/footprint';
import { decorClosed, doorFront } from '../src/rules/reach';
import { insertBuilding } from '../src/state/place';
import { reachOf, townReachesDoor } from '../src/state/reach';
import { rejection, run } from './helpers';
import { villageFixture } from './fixtures/village';

const S = MAP_SIZE;
const mid = (t: number) => t * TILE_FP + TILE_FP / 2;

function put(s: WorldState, def: string, x: number, z: number, rot: Rot4 = 0, site = false) {
  return insertBuilding(s, null, content.buildingById.get(def)!, x, z, rot, 0, { site });
}

/** The open tiles round a door's step, outside the building: the ways a walker can come onto it. */
function ways(def: string, x: number, z: number, rot: Rot4): [number, number][] {
  const front = doorFront({ def, x, z, rot });
  const fx = front % S;
  const fz = Math.floor(front / S);
  const own = new Set(footprintTiles(content.buildingById.get(def)!, x, z, rot).map(([a, b]) => b * S + a));
  return (
    [
      [fx + 1, fz],
      [fx - 1, fz],
      [fx, fz + 1],
      [fx, fz - 1],
    ] as [number, number][]
  ).filter(([a, b]) => !own.has(b * S + a));
}

const hedge = (s: WorldState, [x, z]: [number, number]) =>
  run(s, { t: 'decor.place', def: 'hedge', fx: mid(x), fz: mid(z), rot: 0 });

function sandboxed(s: WorldState): WorldState {
  s.settings.mode = 'sandbox';
  return s;
}

describe('a hedge may not shut a door in', () => {
  it('decor.place: the last way onto a built home is CUT_OFF, an earlier one and a lantern are fine', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    put(s, 'cottage', 50, 90);
    const w = ways('cottage', 50, 90, 0);
    expect(w.length).toBeGreaterThanOrEqual(3);
    for (const t of w.slice(0, -1)) expect(rejection(hedge(s, t))).toBeUndefined();
    const last = w[w.length - 1]!;
    expect(rejection(hedge(s, last))).toBe('CUT_OFF');
    expect(
      rejection(run(s, { t: 'decor.place', def: 'lantern', fx: mid(last[0]), fz: mid(last[1]), rot: 0 })),
    ).toBeUndefined();
    // The same hedge elsewhere is fine.
    expect(rejection(hedge(s, [70, 95]))).toBeUndefined();
  });

  it('decor.place: the same for a construction site', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    put(s, 'cottage', 50, 90, 0, true);
    const w = ways('cottage', 50, 90, 0);
    for (const t of w.slice(0, -1)) expect(rejection(hedge(s, t))).toBeUndefined();
    expect(rejection(hedge(s, w[w.length - 1]!))).toBe('CUT_OFF');
  });

  it('a sandbox valley is unchanged', () => {
    const s = sandboxed(villageFixture().state);
    s.economy.treasury = 1e9;
    put(s, 'cottage', 50, 90);
    for (const t of ways('cottage', 50, 90, 0)) expect(rejection(hedge(s, t))).toBeUndefined();
  });

  it('decor.placeRun: a fence run that rings a door is CUT_OFF; with a gap it is fine', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    put(s, 'cottage', 50, 90);
    const front = doorFront({ def: 'cottage', x: 50, z: 90, rot: 0 });
    const fx = front % S;
    const fz = Math.floor(front / S);
    const ring = ways('cottage', 50, 90, 0);
    const pieces = ring.map(([x, z]) => ({ def: 'hedge', fx: mid(x), fz: mid(z), rot: 0 }));
    expect(
      rejection(run(s, { t: 'decor.placeRun', def: 'hedge', from: [fx, fz], to: [fx, fz], pieces })),
    ).toBe('CUT_OFF');
    expect(
      rejection(
        run(s, { t: 'decor.placeRun', def: 'hedge', from: [fx, fz], to: [fx, fz], pieces: pieces.slice(1) }),
      ),
    ).toBeUndefined();
  });

  it('decor.placeRun: a segment run across the only way is CUT_OFF', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    put(s, 'cottage', 50, 90);
    const ring = ways('cottage', 50, 90, 0);
    for (const t of ring.slice(1)) hedge(s, t);
    const [x, z] = ring[0]!;
    expect(
      rejection(run(s, { t: 'decor.placeRun', def: 'hedge', from: [mid(x), mid(z)], to: [mid(x), mid(z)] })),
    ).toBe('CUT_OFF');
  });

  it('decor.move: into the last way is CUT_OFF; out of a ring opens the door again', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    const b = put(s, 'cottage', 50, 90);
    const ring = ways('cottage', 50, 90, 0);
    for (const t of ring.slice(1)) hedge(s, t);
    expect(rejection(hedge(s, [70, 95]))).toBeUndefined();
    const away = s.decor[s.decor.length - 1]!;
    const [x, z] = ring[0]!;
    expect(rejection(run(s, { t: 'decor.move', id: away.id, fx: mid(x), fz: mid(z), rot: 0 }))).toBe(
      'CUT_OFF',
    );
    // Moving a ring piece out and then back in: out opens, back in is refused as the last way.
    const piece = s.decor[0]!;
    const old = { fx: piece.fx, fz: piece.fz };
    expect(
      rejection(run(s, { t: 'decor.move', id: piece.id, fx: mid(70), fz: mid(97), rot: 0 })),
    ).toBeUndefined();
    expect(townReachesDoor(s, b)).toBe(true);
    expect(
      rejection(run(s, { t: 'decor.move', id: away.id, fx: mid(x), fz: mid(z), rot: 0 })),
    ).toBeUndefined();
    expect(rejection(run(s, { t: 'decor.move', id: piece.id, fx: old.fx, fz: old.fz, rot: 0 }))).toBe(
      'CUT_OFF',
    );
  });
});

describe('pieces sharing a tile', () => {
  it('decor.move: moving one of two barrels off a shared tile onto the last gap is CUT_OFF', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    put(s, 'cottage', 50, 90);
    const [a, b, c] = ways('cottage', 50, 90, 0);
    expect(rejection(hedge(s, c!))).toBeUndefined();
    const barrel = (x: number, dx: number, z: number) =>
      run(s, { t: 'decor.place', def: 'barrels', fx: mid(x) + dx, fz: mid(z), rot: 0 });
    expect(rejection(barrel(a![0], -40, a![1]))).toBeUndefined();
    expect(rejection(barrel(a![0], 40, a![1]))).toBeUndefined();
    const moving = s.decor[s.decor.length - 1]!;
    expect(
      rejection(run(s, { t: 'decor.move', id: moving.id, fx: mid(b![0]), fz: mid(b![1]), rot: 0 })),
    ).toBe('CUT_OFF');
  });
});

describe('build.place and the neighbor rule count blocking decor', () => {
  it('build.place: CUT_OFF when every way onto the door holds a hedge; fine when one is open or the decor is a lantern', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    const w = ways('cottage', 50, 90, 0);
    // Decor first (no building there yet), then the building.
    for (const t of w.slice(1)) expect(rejection(hedge(s, t))).toBeUndefined();
    expect(rejection(run(s, { t: 'build.place', def: 'cottage', x: 50, z: 90, rot: 0 }))).toBeUndefined();
    const s2 = villageFixture().state;
    s2.economy.treasury = 1e9;
    for (const t of w) expect(rejection(hedge(s2, t))).toBeUndefined();
    expect(rejection(run(s2, { t: 'build.place', def: 'cottage', x: 50, z: 90, rot: 0 }))).toBe('CUT_OFF');
    const s3 = villageFixture().state;
    s3.economy.treasury = 1e9;
    for (const [x, z] of w) run(s3, { t: 'decor.place', def: 'lantern', fx: mid(x), fz: mid(z), rot: 0 });
    expect(rejection(run(s3, { t: 'build.place', def: 'cottage', x: 50, z: 90, rot: 0 }))).toBeUndefined();
  });

  it('a building that closes the last gap a hedge ring left round a neighbor is CUT_OFF', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    put(s, 'cottage', 50, 90);
    const ring = ways('cottage', 50, 90, 0);
    for (const t of ring.slice(1)) expect(rejection(hedge(s, t))).toBeUndefined();
    // A second cottage whose footprint covers the one open way.
    const [gx, gz] = ring[0]!;
    const res = run(s, { t: 'build.place', def: 'cottage', x: gx, z: gz, rot: 0 });
    expect(rejection(res)).toBe('CUT_OFF');
  });
});

describe('the reach cache follows the decor', () => {
  it('after a hedge is placed and removed, townReachesDoor answers for the current decor', () => {
    const s = villageFixture().state;
    s.economy.treasury = 1e9;
    const b = put(s, 'cottage', 50, 90);
    const [x, z] = ways('cottage', 50, 90, 0)[0]!;
    expect(townReachesDoor(s, b)).toBe(true);
    expect(reachOf(s)[z * S + x]).toBe(1);
    expect(rejection(hedge(s, [x, z]))).toBeUndefined();
    expect(reachOf(s)[z * S + x]).toBe(0);
    expect(decorClosed(s.decor).has(z * S + x)).toBe(true);
    run(s, { t: 'decor.remove', ids: [s.decor[s.decor.length - 1]!.id] });
    expect(reachOf(s)[z * S + x]).toBe(1);
    expect(townReachesDoor(s, b)).toBe(true);
  });
});
