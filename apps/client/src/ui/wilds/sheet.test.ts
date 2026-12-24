// The page's sketch map: the same ground drawn twice, as it lay and as it lies, and a line that goes round
// what it is asked to go round.
import { MAP_SIZE, Terrain, Water, type TileWas } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { outline, roofs, SHEET_H, SHEET_W, sheetOf, ways, type SheetReader } from './sheet';

const S = MAP_SIZE;
const X = 100;
const Z = 80;
const tile = (x: number, z: number): number => z * S + x;

/** Grass, with a river three wide down it, a lane across the top and a house. */
const reader: SheetReader = {
  terrain: (x) => (x >= X && x < X + 3 ? Terrain.water : Terrain.grass),
  water: (x) => (x >= X && x < X + 3 ? Water.river : 0),
  tree: (x, z) => (x === X + 6 && z === Z ? 11 : 0),
  road: (_x, z) => (z === Z - 5 ? 2 : 0),
  occupant: (x, z) => (x >= X - 8 && x < X - 6 && z >= Z && z < Z + 3 ? 7 : 0),
};
const GRASS: TileWas = [Terrain.grass, 0, 1, 11, 0, 0];

describe('the sketch map', () => {
  it('is centered on the move, and draws its tiles as they were when it is asked to', () => {
    const move = { tiles: [tile(X + 1, Z)], was: [GRASS] };
    const now = sheetOf(reader, move, false);
    const then = sheetOf(reader, move, true);
    expect(now.tiles).toHaveLength(SHEET_W * SHEET_H);
    const at = (s: typeof now) => s.tiles.find((t) => t.tile === move.tiles[0])!;
    expect(at(now)).toMatchObject({ ground: 'water', tree: 0 });
    expect(at(then)).toMatchObject({ ground: 'grass', tree: 4 });
    expect(Math.abs(at(now).x - SHEET_W / 2)).toBeLessThan(2);
    // Nothing else on the sheet is any different.
    const rest = (s: typeof now) => s.tiles.filter((t) => t.tile !== move.tiles[0]);
    expect(rest(then)).toEqual(rest(now));
  });

  it('goes round the water in one line, and nowhere far from it', () => {
    const s = sheetOf(reader, { tiles: [tile(X + 1, Z)] }, false);
    const d = outline(s, (t) => t.ground === 'water');
    expect(d.match(/M/g)).toHaveLength(d.match(/Z/g)!.length);
    const xs = [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[1]));
    const left = X - s.x0;
    expect(Math.min(...xs)).toBeGreaterThan(left - 0.6);
    expect(Math.max(...xs)).toBeLessThan(left + 3.6);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2.4);
  });

  it('draws nothing for nothing, and the whole sheet for everything', () => {
    const s = sheetOf(reader, { tiles: [tile(X, Z)] }, false);
    expect(outline(s, () => false)).toBe('');
    const all = [...outline(s, () => true).matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)];
    // (Its edge is out of sight, past the paper's.)
    for (const [, x, z] of all) {
      const onPaper = Number(x) >= 0 && Number(x) <= SHEET_W && Number(z) >= 0 && Number(z) <= SHEET_H;
      expect(onPaper).toBe(false);
    }
    expect(all.length).toBeGreaterThan(100);
  });

  it('finds the houses and the lanes', () => {
    const s = sheetOf(reader, { tiles: [tile(X, Z)] }, false);
    expect(roofs(s)).toEqual([{ id: 7, x: X - 8 - s.x0, z: Z - s.z0, w: 2, d: 3 }]);
    expect(ways(s).lane.length).toBeGreaterThan(20);
    expect(ways(s).path).toBe('');
  });
});
