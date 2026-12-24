// The bridges: which tiles make one, where its deck lies, who walks on it, and that each is whole.
import { ShapeBuilder } from '@qoti/art';
import { MAP_SIZE, Road } from '@qoti/sim';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { buildBridge } from './bridgeGeometry';
import { bridgeAt, bridgesIn, deckAt, deckY, pierStones, shadeUnder, type Bridge } from './bridges';
import { levelY } from './coords';
import { pickTileFromRay } from './picking';
import { groundY, WATER_Y, type SurfaceReader } from './surface';

/** A river `wide` tiles across running along z from x 60, its banks a level up, roads as given. */
function crossing(
  wide: number,
  kind: number,
  opts: { lines?: number[]; east?: number; turned?: boolean } = {},
): SurfaceReader & { road(x: number, z: number): number } {
  const lines = opts.lines ?? [80];
  const wet = (x: number): boolean => x >= 60 && x < 60 + wide;
  const own = {
    water: (x: number, _z: number) => (wet(x) ? 1 : 0),
    road: (x: number, z: number) => (lines.includes(z) && x >= 57 && x < 63 + wide ? kind : 0),
    height: (x: number, _z: number) => (wet(x) ? 0 : x < 60 ? 1 : (opts.east ?? 1)),
    occupant: () => 0,
  };
  if (!opts.turned) return own;
  return {
    water: (x, z) => own.water(z, x),
    road: (x, z) => own.road(z, x),
    height: (x, z) => own.height(z, x),
    occupant: () => 0,
  };
}

const KINDS = [Road.path, Road.lane, Road.street] as const;

function built(b: Bridge): { tris: Vector3[][]; count: number } {
  const s = new ShapeBuilder();
  buildBridge(s, b);
  const p = s.build(false).getAttribute('position');
  const tris: Vector3[][] = [];
  for (let i = 0; i < p.count; i += 3)
    tris.push([0, 1, 2].map((k) => new Vector3(p.getX(i + k), p.getY(i + k), p.getZ(i + k))));
  return { tris, count: tris.length };
}

/** The highest face over a point, or null. */
function above(tris: readonly Vector3[][], x: number, z: number, below = Infinity): number | null {
  let best: number | null = null;
  for (const [a, b, c] of tris as [Vector3, Vector3, Vector3][]) {
    const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d;
    const v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    const y = u * a.y + v * b.y + (1 - u - v) * c.y;
    if (y < below && (best === null || y > best)) best = y;
  }
  return best;
}

describe('a bridge', () => {
  it('is the run of road over the water, whichever way it goes, and none on land', () => {
    for (const turned of [false, true]) {
      const r = crossing(3, Road.lane, { turned });
      const at = (a: number, c: number): Bridge | null => (turned ? bridgeAt(r, c, a) : bridgeAt(r, a, c));
      for (const a of [60, 61, 62])
        expect(at(a, 80)).toMatchObject({ alongX: !turned, line: 80, from: 60, to: 62 });
      expect(at(59, 80)).toBeNull();
      expect(at(61, 81)).toBeNull();
      expect(bridgesIn(r, 0, 0, MAP_SIZE - 1, MAP_SIZE - 1)).toHaveLength(1);
    }
  });

  it('beside another keeps its own way over, with nothing between the two', () => {
    const r = crossing(3, Road.street, { lines: [80, 81] });
    const all = bridgesIn(r, 50, 70, 75, 90);
    expect(all).toHaveLength(2);
    expect(all.every((b) => b.alongX)).toBe(true);
    expect(all.map((b) => b.joined)).toEqual([
      [false, true],
      [true, false],
    ]);
  });

  it('meets both banks and clears the water between, a level apart or not', () => {
    for (const kind of KINDS)
      for (const wide of [1, 3, 6])
        for (const east of [0, 1, 2]) {
          const b = bridgeAt(crossing(wide, kind, { east }), 60, 80)!;
          expect(deckY(b, 60)).toBeCloseTo(levelY(1), 5);
          expect(deckY(b, 60 + wide)).toBeCloseTo(levelY(east), 5);
          for (let a = 60.6; a < 60 + wide - 0.5; a += 0.1)
            expect(deckY(b, a)).toBeGreaterThan(WATER_Y + 0.2);
        }
  });

  it('carries whoever crosses it, and is picked by its deck', () => {
    const r = crossing(3, Road.street);
    const b = bridgeAt(r, 61, 80)!;
    expect(groundY(r, 61.5, 80.5)).toBeCloseTo(deckY(b, 61.5), 6);
    expect(deckAt(r, 61.5, 82.5)).toBeNull();
    expect(groundY(r, 61.5, 82.5)).toBeLessThan(WATER_Y);
    // Down at a slant onto the middle of the deck: that tile, not the bank or the water behind it.
    const to = new Vector3(61.5, deckY(b, 61.5), 80.5);
    const from = new Vector3(66, 9, 88);
    const hit = pickTileFromRay(r, from, to.clone().sub(from).normalize())!;
    expect([hit.x, hit.z]).toEqual([61, 80]);
  });

  it('stands its piers in the stream, more of them the wider it is, and a footbridge needs none', () => {
    for (const kind of KINDS)
      for (const wide of [3, 6]) {
        const b = bridgeAt(crossing(wide, kind), 61, 80)!;
        if (kind === Road.path && wide === 3) expect(b.piers).toHaveLength(0);
        else expect(b.piers.length).toBeGreaterThan(0);
        for (const a of b.piers) {
          expect(a).toBeGreaterThan(60.5);
          expect(a).toBeLessThan(59.5 + wide);
        }
        expect(pierStones(b)).toHaveLength(b.piers.length * 2);
      }
    const count = (wide: number): number => bridgeAt(crossing(wide, Road.street), 61, 80)!.piers.length;
    expect(count(6)).toBeGreaterThan(count(3));
  });

  it('darkens the water under it and not beside it', () => {
    const b = [bridgeAt(crossing(3, Road.lane), 61, 80)!];
    expect(shadeUnder(b, 61.5, 80.5)).toBe(1);
    expect(shadeUnder(b, 61.5, 81.4)).toBe(0);
    expect(shadeUnder(b, 66, 80.5)).toBe(0);
  });
});

describe("a bridge's shape", () => {
  for (const kind of KINDS)
    it(`${['', 'a path', 'a lane', 'a street'][kind]}: is whole from bank to bank, within its budget`, () => {
      for (const wide of [3, 6]) {
        const b = bridgeAt(crossing(wide, kind), 61, 80)!;
        const { tris, count } = built(b);
        console.log(`${['', 'path', 'lane', 'street'][kind]} over ${wide}: ${count} triangles`);
        expect(count).toBeLessThan(wide === 3 ? 2400 : 3800);
        // A deck underfoot all the way over (between the planks' own gaps), at the height folk walk at.
        let gaps = 0;
        let looks = 0;
        for (let a = 59.8; a <= 60.2 + wide; a += 0.0373)
          for (const c of [-0.18, -0.03, 0.11]) {
            const y = above(tris, a, 80.5 + c, deckY(b, a) + 0.08);
            looks++;
            if (y === null || y < deckY(b, a) - 0.05) gaps++;
          }
        expect(gaps / looks).toBeLessThan(0.12);
        // Nothing of it hangs in the air over the deck but the rails, or stands past its own line of tiles
        // by more than a cutwater.
        for (const t of tris)
          for (const v of t) {
            expect(v.y).toBeLessThan(deckY(b, v.x) + 0.4);
            expect(Math.abs(v.z - 80.5)).toBeLessThan(0.95);
            expect(v.x).toBeGreaterThan(59.3);
            expect(v.x).toBeLessThan(60.7 + wide);
          }
      }
    });
});
