// P6B: the old field system as a pure function of the tile; P8F: what stands of it is a remnant,
// a third of the old boundaries, wandering, broken by long gaps, walls only in short stretches.
import { describe, expect, it } from 'vitest';
import {
  edgePieces,
  fieldAt,
  fieldTone,
  hayAmount,
  KEEP,
  lineId,
  lineKept,
  PIECE,
  pieceStands,
  SWAY,
  WALL_MAX,
  WALL_MIN,
  type EdgePiece,
} from './patchwork';

function piecesIn(x0: number, z0: number, x1: number, z1: number): EdgePiece[] {
  const out: EdgePiece[] = [];
  for (let z = z0; z < z1; z++)
    for (let x = x0; x < x1; x++) out.push(...edgePieces(x, z).map((p) => ({ ...p })));
  return out;
}

/** Each line's pieces, in order along it. */
function lines(all: readonly EdgePiece[]): EdgePiece[][] {
  const by = new Map<string, EdgePiece[]>();
  for (const p of all) {
    const key = `${p.lo}:${p.hi}`;
    by.set(key, [...(by.get(key) ?? []), p]);
  }
  return [...by.values()].map((run) => run.sort((a, b) => a.k - b.k));
}

/** Runs of consecutive pieces (no k skipped) of one line. */
function runsOf(line: readonly EdgePiece[]): EdgePiece[][] {
  const runs: EdgePiece[][] = [];
  for (const p of line) {
    const last = runs[runs.length - 1];
    if (last && p.k === last[last.length - 1]!.k + 1) last.push(p);
    else runs.push([p]);
  }
  return runs;
}

/**
 * The longest stretch (tiles, end to end) of a run that a ruler could have drawn: every piece
 * between its ends within `tol` tiles of the straight line joining them.
 */
export function longestStraight(run: readonly EdgePiece[], tol = 0.15): number {
  let best = 0;
  for (let i = 0; i < run.length; i++)
    for (let j = i + 2; j < run.length; j++) {
      const a = run[i]!;
      const b = run[j]!;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len <= best) continue;
      let ok = true;
      for (let m = i + 1; m < j && ok; m++) {
        const p = run[m]!;
        const d = Math.abs((b.x - a.x) * (a.z - p.z) - (a.x - p.x) * (b.z - a.z)) / len;
        if (d > tol) ok = false;
      }
      if (ok) best = len;
    }
  return best;
}

const SEEDS: readonly [number, number][] = [
  [0, 0],
  [96, 40],
  [40, 120],
];

describe('the old boundaries', () => {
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

  it('keeps about a third of the old boundaries, and none of the ruled cuts', () => {
    let kept = 0;
    let n = 0;
    for (let lo = 0; lo < 600; lo++)
      for (const d of [1, 64]) {
        n++;
        if (lineKept(lo, lo + d)) kept++;
      }
    expect(kept / n).toBeGreaterThan(KEEP - 0.07);
    expect(kept / n).toBeLessThan(KEEP + 0.07);
    // Every piece stands near an old boundary between two holdings (never inside one, as a cut did).
    for (const p of all) {
      expect(p.hi).toBeGreaterThanOrEqual(0);
      expect(lineKept(p.lo, p.hi)).toBe(true);
      expect(fieldAt(p.x, p.z).edge).toBeLessThan(SWAY + 1.2);
    }
  });

  it('lays each line with nothing doubled, a piece or so apart', () => {
    expect(all.length).toBeGreaterThan(60);
    for (const line of lines(all)) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!;
        const b = line[i]!;
        expect(b.k).not.toBe(a.k);
        if (b.k === a.k + 1) {
          const gap = Math.hypot(b.x - a.x, b.z - a.z);
          expect(gap).toBeGreaterThan(PIECE * 0.75);
          expect(gap).toBeLessThan(PIECE * 1.6);
        }
      }
    }
    const seen = new Set<string>();
    for (const p of all) {
      const key = `${Math.round(p.x * 8)},${Math.round(p.z * 8)}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('has lost about half of every hedge, in long gaps', () => {
    let stands = 0;
    let n = 0;
    let gaps = 0;
    let gapLength = 0;
    for (let lo = 0; lo < 40; lo++) {
      const line = lineId(lo, lo + 1);
      let gap = 0;
      for (let k = -150; k <= 150; k++) {
        n++;
        if (pieceStands(line, k, false)) {
          stands++;
          if (gap > 0) {
            gaps++;
            gapLength += gap;
          }
          gap = 0;
        } else gap++;
      }
    }
    expect(stands / n).toBeGreaterThan(0.38);
    expect(stands / n).toBeLessThan(0.62);
    // Gaps are stretches of field, not holes in a hedge.
    expect(gapLength / gaps).toBeGreaterThan(3);
  });

  it('stands walls only in short stretches of four to ten pieces', () => {
    let runs = 0;
    for (let lo = 0; lo < 60; lo++) {
      const line = lineId(lo, lo + 64);
      // Start in a gap, so the first run counted is whole.
      let k0 = -150;
      while (pieceStands(line, k0, true)) k0++;
      // And end in one, so the last is whole too.
      let k1 = 150;
      while (pieceStands(line, k1, true)) k1++;
      let run = 0;
      for (let k = k0; k <= k1; k++) {
        if (pieceStands(line, k, true)) run++;
        else if (run > 0) {
          expect(run).toBeGreaterThanOrEqual(WALL_MIN);
          expect(run).toBeLessThanOrEqual(WALL_MAX);
          runs++;
          run = 0;
        }
      }
    }
    expect(runs).toBeGreaterThan(40);
  });

  it('runs nothing a ruler could have drawn: no straight stretch longer than about six tiles', () => {
    let longest = 0;
    for (const [x0, z0] of SEEDS)
      for (const line of lines(piecesIn(x0, z0, x0 + 96, z0 + 96)))
        for (const run of runsOf(line)) longest = Math.max(longest, longestStraight(run));
    expect(longest).toBeGreaterThan(0);
    expect(longest).toBeLessThan(6.5);
  });

  it('wanders a tile or more off true', () => {
    let far = 0;
    for (const p of all) if (fieldAt(p.x, p.z).edge > 1) far++;
    expect(far / all.length).toBeGreaterThan(0.15);
  });

  it('grows hay in about three fields in ten, and shades fields gently', () => {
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
  });
});
