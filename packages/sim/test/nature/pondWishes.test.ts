// P8H: the water wishes are offered only where a pond can be dug, and only to a town of a few homes.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE } from '../../src/constants';
import { evaluate } from '../../src/conditions';
import { achievable } from '../../src/systems/hearth/wishes/achievable';
import { generateWishes } from '../../src/systems/hearth/wishes';
import { createTickCtx } from '../../src/turn';
import { type HamletFixture, hamletFixture } from '../fixtures/hamlet';
import { decor } from '../hearth/helpers';
import { Terrain, Water } from '../../src/map/layers';

const S = MAP_SIZE;
const wish = (id: string) => content.wishById.get(id)!;

function lowGround(f: HamletFixture): void {
  for (let z = 36; z <= 44; z++) {
    for (let x = 48; x <= 62; x++) {
      f.state.map.height[z * S + x] = 1;
      f.state.map.fertility[z * S + x] = 60;
    }
  }
}

function pond(f: HamletFixture, xs: number[], z: number): void {
  for (const x of xs) {
    f.state.map.water[z * S + x] = Water.pond;
    f.state.map.terrain[z * S + x] = Terrain.water;
    f.state.map.height[z * S + x] = 0;
  }
}

function offered(f: HamletFixture, id: string): number {
  return generateWishes(f.state, createTickCtx(f.state), [wish(id)]);
}

describe('water wishes: offered only where a pond can be dug', () => {
  it('are not offered on ground too high for a pond, and are on low good ground', () => {
    const high = hamletFixture();
    expect(offered(high, 'a-pond-in-sight')).toBe(0);
    const low = hamletFixture();
    lowGround(low);
    expect(offered(low, 'a-pond-in-sight')).toBeGreaterThanOrEqual(1);
  });

  it('are not offered on poor soil or while the water is frozen', () => {
    const poor = hamletFixture();
    lowGround(poor);
    poor.state.map.fertility.fill(5);
    expect(offered(poor, 'a-pond-in-sight')).toBe(0);
    const cold = hamletFixture();
    lowGround(cold);
    cold.state.weather.river = { frozen: true, frozenTick: cold.state.tick };
    expect(offered(cold, 'a-pond-in-sight')).toBe(0);
    expect(achievable(cold.state, wish('a-pond-in-sight').target)).toBe(false);
  });

  it('wait for a few households (a duck pond for four)', () => {
    const f = hamletFixture();
    lowGround(f);
    expect(offered(f, 'somewhere-for-the-ducks')).toBe(0);
  });

  it('the bench waits for a pond, and a bench that is far from it does not count', () => {
    const f = hamletFixture();
    lowGround(f);
    expect(offered(f, 'a-bench-by-the-pond')).toBe(0);
    pond(f, [56, 57], 44);
    const home = f.state.buildings.find((b) => b.id === f.b.cottages[2])!;
    const bind = { home: home.id };
    const target = wish('a-bench-by-the-pond').target;
    decor(f.state, 'bench', 56, 38);
    expect(evaluate(f.state, target, bind)).toBe(false);
    decor(f.state, 'bench', 56, 43);
    expect(evaluate(f.state, target, bind)).toBe(true);
  });

  it('a pond of the wished size is one piece, within reach of home', () => {
    const f = hamletFixture();
    lowGround(f);
    const home = f.state.buildings.find((b) => b.id === f.b.cottages[0])!;
    const bind = { home: home.id };
    const ducks = wish('somewhere-for-the-ducks').target;
    pond(f, [50, 51, 52], 40);
    pond(f, [56, 57, 58], 44);
    // Two ponds of three are not one of six.
    expect(evaluate(f.state, ducks, bind)).toBe(false);
    pond(f, [53, 54, 55], 44);
    expect(evaluate(f.state, ducks, bind)).toBe(true);
    // Far from home it does not count.
    const far = hamletFixture();
    pond(far, [100, 101, 102, 103, 104, 105], 100);
    expect(evaluate(far.state, ducks, { home: far.b.cottages[0] })).toBe(false);
  });
});
