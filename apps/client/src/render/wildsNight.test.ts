// The night the valley takes its turn: the mist is thickest when the ground changes under it, it is gone again
// by the end of the hour, and it is the same mist on both laptops.
import { tickOfTurn, WILD_HOUR, type WildMove } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { inItsHour, lightAt, mistAt, NIGHT_CORNERS, NightAir, type Facing } from './wildsNight';

const due = 45;
const moves = (['foretold', 'stayed', 'made'] as const).map((standing) => ({ due, standing }));
const face: Facing = { right: [1, 0, 0], up: [0, 1, 0] };
const tiles = Array.from({ length: 12 }, (_, k) => 90 * 192 + 60 + (k % 4) + Math.floor(k / 4) * 192);
const move = (power: string) => ({ power, tiles, tile: tiles[5]! }) as unknown as WildMove;
const make = () =>
  new NightAir(new Float32Array(NIGHT_CORNERS * 3), new Float32Array(NIGHT_CORNERS * 4), () => 0);

describe('the mist', () => {
  it('has the hour of whoever is at it, and nobody else has one', () => {
    expect(inItsHour(moves, tickOfTurn(moves, 0))).toEqual({ k: 0, u: 0 });
    expect(inItsHour(moves, tickOfTurn(moves, 2) - WILD_HOUR / 2)).toEqual({ k: 2, u: -0.5 });
    expect(inItsHour(moves, tickOfTurn(moves, 1))).toBeNull();
    expect(inItsHour(moves, tickOfTurn(moves, 0) + WILD_HOUR)).toBeNull();
  });

  it('is up by the hour, over the moment itself, and gone when it is over', () => {
    expect(mistAt(-1)).toBe(0);
    expect(mistAt(-0.1)).toBe(1);
    expect(mistAt(0.1)).toBe(1);
    expect(mistAt(1)).toBe(0);
    expect(lightAt(-0.6)).toBeGreaterThan(mistAt(-0.6));
    expect(lightAt(0.7)).toBeGreaterThan(mistAt(0.7));
  });

  it('is the same on both laptops, fits what was made for it, and stands still when it is asked to', () => {
    for (const power of ['river', 'wood', 'hill']) {
      const [a, b] = [make(), make()];
      for (const u of [-0.9, -0.3, 0, 0.05, 0.4, 0.9]) {
        a.hour(move(power), u, 1000 + u * 100, face);
        b.hour(move(power), u, 1000 + u * 100, face);
        expect(a.n).toBe(b.n);
        expect(a.n).toBeLessThanOrEqual(NIGHT_CORNERS);
        expect(a.pos.every(Number.isFinite)).toBe(true);
        expect(a.pos).toEqual(b.pos);
      }
      a.hour(move(power), -0.3, 1000, face, true);
      b.hour(move(power), -0.3, 1050, face, true);
      expect(a.pos).toEqual(b.pos);
    }
  });
});
