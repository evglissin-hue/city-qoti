// P6B: the old field system as a pure function of the tile: whole runs with nothing doubled, lines
// that part two fields, hay with a headland, shades that ease to nothing at a boundary.
import { describe, expect, it } from 'vitest';
import { edgePieces, fieldOfTile, fieldTone, hayAmount, PIECE, type EdgePiece } from './patchwork';

function piecesIn(x0: number, z0: number, x1: number, z1: number): EdgePiece[] {
  const out: EdgePiece[] = [];
  for (let z = z0; z < z1; z++)
    for (let x = x0; x < x1; x++) out.push(...edgePieces(x, z).map((p) => ({ ...p })));
  return out;
}

describe('the patchwork', () => {
  const all = piecesIn(0, 0, 96, 96);

  it('gives the same pieces every time, each on the tile that owns it', () => {
    expect(piecesIn(0, 0, 96, 96)).toEqual(all);
    for (let z = 20; z < 40; z++)
      for (let x = 20; x < 40; x++)
        for (const p of edgePieces(x, z)) {
          expect(Math.floor(p.x)).toBe(x);
          expect(Math.floor(p.z)).toBe(z);
        }
  });

  it('lays each line as a run a piece apart, with nothing doubled', () => {
    expect(all.length).toBeGreaterThan(400);
    const lines = new Map<string, EdgePiece[]>();
    for (const p of all) {
      const key = `${p.lo}:${p.hi}`;
      lines.set(key, [...(lines.get(key) ?? []), p]);
    }
    for (const run of lines.values()) {
      run.sort((a, b) => a.k - b.k);
      for (let i = 1; i < run.length; i++) {
        const a = run[i - 1]!;
        const b = run[i]!;
        expect(b.k).not.toBe(a.k);
        // Neighbors along a line stand one piece apart and are turned alike.
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo((b.k - a.k) * PIECE, 5);
        expect(b.yaw).toBeCloseTo(a.yaw, 9);
      }
    }
    // No two pieces of different lines stand on top of each other either.
    const seen = new Set<string>();
    for (const p of all) {
      const key = `${Math.round(p.x * 8)},${Math.round(p.z * 8)},${Math.round(p.yaw * 8)}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('parts two fields wherever a line runs, and has no line inside a field', () => {
    // Step off a piece to either side: the tiles there belong to different fields.
    let parted = 0;
    let tried = 0;
    for (const p of all) {
      if (p.x < 4 || p.z < 4 || p.x > 92 || p.z > 92) continue;
      const nx = Math.sin(p.yaw);
      const nz = Math.cos(p.yaw);
      const a = fieldOfTile(Math.floor(p.x + nx * 1.6), Math.floor(p.z + nz * 1.6));
      const b = fieldOfTile(Math.floor(p.x - nx * 1.6), Math.floor(p.z - nz * 1.6));
      tried++;
      if (a !== b) parted++;
    }
    // All but the pieces at corners, where a third field comes within the step.
    expect(parted / tried).toBeGreaterThan(0.9);
  });

  it('grows hay in about three fields in ten, none at a boundary, and shades fields gently', () => {
    let hay = 0;
    let lit = 0;
    for (let z = 0; z < 96; z++)
      for (let x = 0; x < 96; x++) {
        const h = hayAmount(x, z);
        const t = fieldTone(x, z);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThanOrEqual(1);
        expect(Math.abs(t)).toBeLessThanOrEqual(1);
        if (h > 0.5) hay++;
        if (Math.abs(t) > 0.3) lit++;
      }
    expect(hay / (96 * 96)).toBeGreaterThan(0.1);
    expect(hay / (96 * 96)).toBeLessThan(0.45);
    expect(lit).toBeGreaterThan(96 * 96 * 0.2);
    // On a line's own tile the hay has given way and the shade is close to none.
    for (const p of all.slice(0, 200)) {
      expect(hayAmount(Math.floor(p.x), Math.floor(p.z))).toBeLessThan(0.35);
      expect(Math.abs(fieldTone(Math.floor(p.x), Math.floor(p.z)))).toBeLessThan(0.35);
    }
  });
});
