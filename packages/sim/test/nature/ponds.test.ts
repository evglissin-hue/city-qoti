// Ponds: where they may be dug, what they cost, that walkers go round them, that charm sees the
// water and the habitats the wetland, and that they freeze with the river.
import { describe, expect, it } from 'vitest';
import { HABITAT_IDS, MAP_SIZE } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { Road, Terrain, Water } from '../../src/map/layers';
import { POND_MAX_TILES, pondCost } from '../../src/commands/pond';
import { isFrozen } from '../../src/systems/seasons/api';
import { walkable } from '../../src/systems/movement/grid';
import { recomputeDirty } from '../../src/systems/hearth/charm';
import { scoreChunks } from '../../src/systems/nature/habitats';
import { applyTurn, createTickCtx } from '../../src/turn';
import { rejection, run } from '../helpers';
import { expectMoneyInvariant, moneySnapshot } from '../money';
import { doorFront } from '../../src/rules/reach';
import { addDecorAt, placeFree } from '../fixtures/seasonsPlace';
import { EMPTY_CHUNK, EX, EZ, natureFixture } from '../fixtures/nature';

const S = MAP_SIZE;

/** Low, fertile grass across the empty chunk. */
function lowland(): WorldState {
  const s = natureFixture().state;
  for (let z = EZ; z < EZ + 16; z++) {
    for (let x = EX; x < EX + 16; x++) {
      s.map.height[z * S + x] = 1;
      s.map.fertility[z * S + x] = 60;
    }
  }
  // The fixture stands at 10:00, when the carrier calls; let its visit pass first, so the
  // treasury below moves only for the pond.
  applyTurn(s, { t: s.lastTurn + 1, cmds: [] }, createTickCtx(s));
  return s;
}

const T = (x: number, z: number): [number, number] => [EX + x, EZ + z];

describe('ponds', () => {
  it('dig fertile low grass to level 0 and fill it, for coins booked as terraforming', () => {
    const s = lowland();
    const before = moneySnapshot(s);
    const treasury = s.economy.treasury;
    const net = s.networkVersion;
    const tiles = [T(4, 4), T(5, 4), T(4, 5), T(5, 5)];
    expect(rejection(run(s, { t: 'terrain.pond', tiles }))).toBeUndefined();
    for (const [x, z] of tiles) {
      const i = z * S + x;
      expect(s.map.water[i]).toBe(Water.pond);
      expect(s.map.terrain[i]).toBe(Terrain.water);
      expect(s.map.height[i]).toBe(0);
      expect(walkable(s, i)).toBe(false);
    }
    expect(s.networkVersion).toBeGreaterThan(net);
    expect(treasury - s.economy.treasury).toBe(pondCost(4));
    expect(scoreChunks(s, [EMPTY_CHUNK])[0]![HABITAT_IDS.indexOf('wetland')]).toBeGreaterThan(0);
    expectMoneyInvariant(before, s);
  });

  it('refuse high, poor, built-on, paved and frozen ground, and ponds past the cap', () => {
    const s = lowland();
    const at = (x: number, z: number) => rejection(run(s, { t: 'terrain.pond', tiles: [T(x, z)] }));
    s.map.height[(EZ + 1) * S + EX + 1] = 2;
    expect(at(1, 1)).toBe('TOO_STEEP');
    s.map.fertility[(EZ + 2) * S + EX + 2] = 5;
    expect(at(2, 2)).toBe('NEEDS_FERTILITY');
    s.map.road[(EZ + 3) * S + EX + 3] = Road.path;
    expect(at(3, 3)).toBe('OCCUPIED');
    addDecorAt(s, 'bench', EX + 6.5, EZ + 6.5);
    expect(at(6, 6)).toBe('OCCUPIED');
    s.map.terrain[(EZ + 7) * S + EX + 7] = Terrain.sand;
    expect(at(7, 7)).toBe('NOT_ALLOWED');
    const big: [number, number][] = [];
    for (let k = 0; k < POND_MAX_TILES; k++) big.push(T(k % 12, 10 + Math.floor(k / 12)));
    expect(rejection(run(s, { t: 'terrain.pond', tiles: big }))).toBeUndefined();
    expect(at(0, 12)).toBe('TOO_MANY');
    s.weather.river = { frozen: true, frozenTick: s.tick };
    expect(at(14, 1)).toBe('FROZEN');
    expect(isFrozen(s)).toBe(true);
  });

  it('never leave a door nobody can walk to', () => {
    const s = lowland();
    // A cottage on the empty grass, a few steps from the storehouse whose porters call there.
    placeFree(s, 'storehouse', EX + 1, EZ + 1);
    const home = placeFree(s, 'cottage', EX + 8, EZ + 6);
    const step = doorFront(home);
    const [x, z] = [step % S, Math.floor(step / S)];
    const beside = [step - 1, step + 1, step - S, step + S].filter((t) => !s.map.occupant[t]);
    const [way, ...rest] = beside as [number, ...number[]];
    const dig = (t: number) => rejection(run(s, { t: 'terrain.pond', tiles: [[t % S, Math.floor(t / S)]] }));
    expect(dig(step), 'the step itself').toBe('CUT_OFF');
    // With hedge on every other side of the step there is one way left onto it.
    for (const t of rest) addDecorAt(s, 'hedge', (t % S) + 0.5, Math.floor(t / S) + 0.5);
    s.networkVersion += 1;
    expect(dig(way), 'the last way to it').toBe('CUT_OFF');
    // Where there is another way round, it is only a pond. So it is where there is nobody to be shut in.
    expect(dig(z * S + x + 4 * S)).toBeUndefined();
    s.settings.mode = 'sandbox';
    expect(dig(way)).toBeUndefined();
  });

  it('count as water in view for charm', () => {
    const s = lowland();
    const near = (EZ + 6) * S + EX + 4;
    recomputeDirty(s, null);
    const before = s.map.charmView[near]!;
    run(s, { t: 'terrain.pond', tiles: [T(4, 4), T(5, 4)] });
    recomputeDirty(s, null);
    expect(s.map.charmView[near]!).toBeGreaterThan(before);
  });
});
