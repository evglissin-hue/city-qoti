// P8H: filling a pond back in (terrain.fill): its rules, its money, and that a dig then a fill gives
// back walkable grass. Also the class check: every command that reshapes terrain has an inverse or
// is listed as one-way with a reason.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, PENNIES_PER_COIN } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { fillBlocked, POND_FILL_COST, pondFillCost } from '../../src/commands/pond';
import { Road, Terrain, Water } from '../../src/map/layers';
import { hashState } from '../../src/state/hash';
import { walkable } from '../../src/systems/movement/grid';
import { applyTurn, createTickCtx } from '../../src/turn';
import { rejection, run } from '../helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { addDecorAt } from '../fixtures/seasonsPlace';
import { EX, EZ, natureFixture } from '../fixtures/nature';

const S = MAP_SIZE;

function lowland(): WorldState {
  const s = natureFixture().state;
  for (let z = EZ; z < EZ + 16; z++) {
    for (let x = EX; x < EX + 16; x++) {
      s.map.height[z * S + x] = 1;
      s.map.fertility[z * S + x] = 60;
    }
  }
  applyTurn(s, { t: s.lastTurn + 1, cmds: [] }, createTickCtx(s));
  return s;
}

const T = (x: number, z: number): [number, number] => [EX + x, EZ + z];
const at = (x: number, z: number) => (EZ + z) * S + EX + x;

describe('terrain.fill', () => {
  it('dig then fill gives back walkable grass, and the ledger shows both', () => {
    const s = lowland();
    const snap = moneySnapshot(s);
    const treasury = s.economy.treasury;
    const tiles = [T(4, 4), T(5, 4), T(4, 5), T(5, 5)];
    expect(rejection(run(s, { t: 'terrain.pond', tiles }))).toBeUndefined();
    expect(rejection(run(s, { t: 'terrain.fill', tiles }))).toBeUndefined();
    for (const [x, z] of tiles) {
      const i = z * S + x;
      expect(s.map.water[i]).toBe(Water.none);
      expect(s.map.terrain[i]).toBe(Terrain.grass);
      expect(s.map.height[i]).toBe(1);
      expect(s.map.fertility[i]).toBe(60);
      expect(walkable(s, i)).toBe(true);
    }
    expect(treasury - s.economy.treasury).toBe((3 + POND_FILL_COST) * PENNIES_PER_COIN * tiles.length);
    expectMoneyInvariant(snap, s);
  });

  it('takes the lowest land neighbor, at most 1; level 0 with none', () => {
    const s = lowland();
    expect(rejection(run(s, { t: 'terrain.pond', tiles: [T(4, 4)] }))).toBeUndefined();
    s.map.height[at(3, 4)] = 0;
    expect(rejection(run(s, { t: 'terrain.fill', tiles: [T(4, 4)] }))).toBeUndefined();
    expect(s.map.height[at(4, 4)]).toBe(0);
    // A pond tile with no land around it at all fills to level 0.
    const big: [number, number][] = [];
    for (let z = 8; z < 11; z++) for (let x = 8; x < 11; x++) big.push(T(x, z));
    expect(rejection(run(s, { t: 'terrain.pond', tiles: big }))).toBeUndefined();
    expect(rejection(run(s, { t: 'terrain.fill', tiles: [T(9, 9)] }))).toBeUndefined();
    expect(s.map.height[at(9, 9)]).toBe(0);
  });

  it('refuses river, canal, dry land, buildings, decor, roads, frozen water and a thin purse', () => {
    const s = lowland();
    const fill = (x: number, z: number) => rejection(run(s, { t: 'terrain.fill', tiles: [T(x, z)] }));
    expect(fill(1, 1)).toBe('NOT_ALLOWED');
    for (const [k, w] of [Water.river, Water.riverDeep, Water.canal].entries()) {
      s.map.water[at(2 + k, 2)] = w;
      s.map.terrain[at(2 + k, 2)] = Terrain.water;
      expect(fill(2 + k, 2)).toBe('NOT_ALLOWED');
    }
    s.map.water[at(6, 6)] = Water.pond;
    s.map.road[at(6, 6)] = Road.path;
    expect(fill(6, 6)).toBe('OCCUPIED');
    s.map.road[at(6, 6)] = Road.none;
    addDecorAt(s, 'bench', EX + 6.5, EZ + 6.5);
    expect(fill(6, 6)).toBe('OCCUPIED');
    s.map.water[at(7, 7)] = Water.pond;
    s.map.occupant[at(7, 7)] = 99;
    expect(fill(7, 7)).toBe('OCCUPIED');
    s.map.occupant[at(7, 7)] = 0;
    s.map.water[at(9, 9)] = Water.pond;
    s.weather.river = { frozen: true, frozenTick: s.tick };
    expect(fill(9, 9)).toBe('FROZEN');
    s.weather.river = { frozen: false, frozenTick: 0 };
    s.economy.leanTimes = true;
    expect(fillBlocked(s, [T(9, 9)])).toBe('LEAN_TIMES');
    const many: [number, number][] = [];
    for (let k = 0; k < 65; k++) many.push(T(k % 16, Math.floor(k / 16)));
    expect(fillBlocked(s, many)).toBe('TOO_MANY');
  });

  it('is deterministic: the same commands twice give the same hash', () => {
    const play = () => {
      const s = lowland();
      run(s, { t: 'terrain.pond', tiles: [T(4, 4), T(5, 4), T(4, 5), T(5, 5)] });
      run(s, { t: 'terrain.fill', tiles: [T(5, 5), T(4, 4)] });
      return hashState(s);
    };
    expect(play()).toBe(play());
  });

  it('costs a coin a tile', () => {
    expect(pondFillCost(5)).toBe(5 * PENNIES_PER_COIN);
  });
});

describe('terrain commands and undo', () => {
  const TERRAIN_COMMANDS = ['terrain.fill', 'terrain.lower', 'terrain.pond', 'terrain.raise'];
  /** One-way on purpose: undoing a fill would dig again and cost the dig's price a second time. */
  const ONE_WAY: Record<string, string> = { 'terrain.fill': 'the dig would cost again' };

  it('lists every terrain.* command in the contract', () => {
    const src = readFileSync(new URL('../../src/contracts/commands.ts', import.meta.url), 'utf8');
    const found = [...src.matchAll(/t: '(terrain\.[a-z]+)'/g)].map((m) => m[1]).sort();
    expect(found).toEqual([...TERRAIN_COMMANDS].sort());
  });

  it('every terrain command has an undo inverse or is listed one-way with a reason', () => {
    const src = readFileSync(
      new URL('../../../../apps/client/src/state/undo.ts', import.meta.url),
      'utf8',
    );
    for (const t of TERRAIN_COMMANDS) {
      const inverted = src.includes(`case '${t}'`);
      expect(inverted || ONE_WAY[t], t).toBeTruthy();
    }
  });
});
