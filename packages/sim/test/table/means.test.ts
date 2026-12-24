// What the town can do today: whether there is ground for a building with a rule about where it stands,
// and that the question is a quick one, since the larder asks it every hour of a hungry day.
import { beforeEach, describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { Deposit, Water } from '../../src/map/layers';
import { hasSpot } from '../../src/systems/table/means';
import { does, morning } from './harness';

const at = (x: number, z: number) => z * MAP_SIZE + x;

/** Processor time, which a busy machine does not add to (the sim's tests know nothing of Node's types). */
type Usage = { user: number; system: number };
const cpu = (globalThis as unknown as { process: { cpuUsage(from?: Usage): Usage } }).process;

/** The ground of a kind in a box, both corners in. */
function fill(layer: { [i: number]: number }, box: [number, number, number, number], v: number): void {
  for (let z = box[1]; z <= box[3]; z++) for (let x = box[0]; x <= box[2]; x++) layer[at(x, z)] = v;
}

let w: WorldState;
beforeEach(() => {
  w = morning();
  w.map.water.fill(Water.none);
  w.map.deposit.fill(0);
  w.map.tree.fill(0);
  w.economy.treasury = 100_000;
  does(w, { t: 'build.place', def: 'well', x: 90, z: 90, rot: 0 });
});

describe('ground for a building', () => {
  it('is anywhere for a building with no rule about it', () => {
    expect(hasSpot(w, 'school')).toBe(true);
    expect(hasSpot(w, 'no-such-thing')).toBe(false);
  });

  it('is a bank for a fishery, and there is none without a river', () => {
    expect(hasSpot(w, 'fishery')).toBe(false);
    fill(w.map.water, [100, 60, 103, 120], Water.river);
    expect(hasSpot(w, 'fishery')).toBe(true);
  });

  it('is stone enough under a quarry', () => {
    fill(w.map.deposit, [80, 80, 80, 80], Deposit.stone);
    expect(hasSpot(w, 'quarry')).toBe(false);
    fill(w.map.deposit, [78, 78, 83, 83], Deposit.stone);
    expect(hasSpot(w, 'quarry')).toBe(true);
  });

  it('is looked for about the town, not at the far end of the valley', () => {
    fill(w.map.deposit, [2, 2, 8, 8], Deposit.stone);
    expect(hasSpot(w, 'quarry')).toBe(false);
  });

  it('may have to lie within so many steps of open water besides', () => {
    fill(w.map.deposit, [78, 78, 83, 83], Deposit.stone);
    fill(w.map.water, [100, 60, 103, 120], Water.river);
    expect(hasSpot(w, 'quarry', 4)).toBe(false);
    expect(hasSpot(w, 'quarry', 20)).toBe(true);
  });

  it('is taken where something stands', () => {
    fill(w.map.deposit, [78, 78, 83, 83], Deposit.stone);
    fill(w.map.road, [78, 78, 83, 83], 1);
    expect(hasSpot(w, 'quarry')).toBe(false);
  });

  // It once walked the whole valley and took a second and a half to say no, every hour of a hungry day.
  // The limit is fifty times what it takes now.
  it('says no as quickly as it says yes', () => {
    const spent = (ask: () => void): number => {
      ask();
      const from = cpu.cpuUsage();
      for (let i = 0; i < 10; i++) ask();
      const u = cpu.cpuUsage(from);
      return (u.user + u.system) / 1000 / 10;
    };
    expect(spent(() => hasSpot(w, 'fishery'))).toBeLessThan(20);
    // Water all about and not a dry spot beside it that is free: the dearest no there is.
    fill(w.map.water, [100, 60, 103, 120], Water.river);
    fill(w.map.road, [96, 56, 99, 124], 1);
    fill(w.map.road, [104, 56, 107, 124], 1);
    expect(spent(() => hasSpot(w, 'fishery'))).toBeLessThan(20);
  });
});
