// Fences and walls as runs: which pieces are one run, what each end does, and that both players and
// every order of the map's pieces see the same.
import { packRunLook, readRunLook, RUN_HANDS, RUN_KINDS, RunEnd } from '@qoti/art';
import { TILE_FP, type DecorView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { runVariant } from './decorVariant';
import { runsOf } from './runs';

const piece = (id: number, def: string, x: number, z: number, rot = 0): DecorView => ({
  id,
  def,
  fx: Math.round(x * TILE_FP),
  fz: Math.round(z * TILE_FP),
  rot,
  builtBy: 0,
});
const dry = { road: () => 0, water: () => 0 } as never;

describe('runs of fence and wall', () => {
  it('tells joined pieces that they are one run, and which of two builds what they share', () => {
    const line = [piece(5, 'fence', 10.5, 10), piece(6, 'fence', 11.5, 10), piece(7, 'fence', 12.5, 10)];
    const runs = runsOf(line);
    expect([runs.get(5)!.left, runs.get(5)!.right]).toEqual([RunEnd.stop, RunEnd.lead]);
    expect([runs.get(6)!.left, runs.get(6)!.right]).toEqual([RunEnd.follow, RunEnd.lead]);
    expect([runs.get(7)!.left, runs.get(7)!.right]).toEqual([RunEnd.follow, RunEnd.stop]);
    expect(new Set(line.map((p) => runs.get(p.id)!.run)).size).toBe(1);
  });

  it('joins a piece that was set down the other way round', () => {
    const runs = runsOf([piece(5, 'low-wall', 10.5, 10), piece(6, 'low-wall', 11.5, 10, 32)]);
    // Turned half round, its +x end is the one that meets the first piece.
    expect(runs.get(5)!.right).toBe(RunEnd.lead);
    expect(runs.get(6)!.right).toBe(RunEnd.follow);
    expect(runs.get(6)!.left).toBe(RunEnd.stop);
  });

  it('knows a corner, and has one piece build it', () => {
    // A quarter turn (rot 16) runs along +z.
    const runs = runsOf([piece(1, 'fence', 10.5, 10), piece(2, 'fence', 11, 10.5, 16)]);
    expect(runs.get(1)!.right).toBe(RunEnd.corner);
    expect(runs.get(2)!.left).toBe(RunEnd.cornerFollow);
    expect(runs.get(1)!.run).toBe(runs.get(2)!.run);
  });

  it('stops at a gate, which wears the run it opens in, and never takes a wall for a fence', () => {
    const runs = runsOf([
      piece(1, 'fence', 10.5, 10),
      piece(2, 'garden-gate', 11.5, 10),
      piece(3, 'low-wall', 9.5, 10),
    ]);
    expect(runs.get(1)!.right).toBe(RunEnd.gate);
    expect(runs.get(1)!.left).toBe(RunEnd.stop);
    expect(runs.get(3)!.right).toBe(RunEnd.stop);
    // The gate wears the fence on its one side, and nothing on the other.
    const gate = runs.get(2)!;
    expect([gate.left, gate.right, gate.opens]).toEqual([RunEnd.gate, RunEnd.stop, 'fence']);
    expect(gate.run).toBe(runs.get(1)!.run);
    const look = readRunLook({
      params: { variant: runVariant(dry, piece(2, 'garden-gate', 11.5, 10), gate) },
    });
    const beside = readRunLook({
      params: { variant: runVariant(dry, piece(1, 'fence', 10.5, 10), runs.get(1)!) },
    });
    expect(look.kind).toBe(beside.kind);
  });

  it('keeps its kind as it is drawn on, whichever way it grows, in any order', () => {
    const first = piece(9, 'fence', 20.5, 20);
    const alone = runsOf([first]).get(9)!.run;
    const grown = [
      first,
      piece(10, 'fence', 19.5, 20),
      piece(11, 'fence', 21.5, 20),
      piece(12, 'fence', 18.5, 20),
    ];
    const a = runsOf(grown);
    const b = runsOf([...grown].reverse());
    for (const p of grown) {
      expect(a.get(p.id)!.run).toBe(alone);
      expect(b.get(p.id)).toEqual(a.get(p.id));
    }
  });

  it('gives a run one kind and its tiles a hand each, and hangs rope only by the water', () => {
    const kinds = new Set<number>();
    for (let k = 0; k < 24; k++) {
      const line = Array.from({ length: 5 }, (_, i) => piece(100 + i, 'fence', 30.5 + i, 30 + k * 3));
      const runs = runsOf(line);
      const looks = line.map((p) =>
        readRunLook({ params: { variant: runVariant(dry, p, runs.get(p.id)!) } }),
      );
      expect(new Set(looks.map((l) => l.kind)).size).toBe(1);
      expect(looks[0]!.kind).not.toBe(4);
      kinds.add(looks[0]!.kind);
    }
    expect(kinds.size).toBe(4);
    const wet = { road: () => 0, water: () => 1 } as never;
    const ropes = Array.from({ length: 24 }, (_, k) => {
      const p = piece(1, 'fence', 30.5, 30 + k * 3);
      return readRunLook({ params: { variant: runVariant(wet, p, runsOf([p]).get(1)!) } }).kind;
    });
    expect(ropes.filter((k) => k === 4).length).toBeGreaterThan(12);
  });

  it('puts a stile where a path crosses a wall, not where a road runs along it', () => {
    const wall = piece(1, 'low-wall', 10.5, 10.5);
    const run = runsOf([wall]).get(1)!;
    const across = { road: (x: number) => (x === 10 ? 1 : 0), water: () => 0 } as never;
    const beside = { road: (_x: number, z: number) => (z === 11 ? 1 : 0), water: () => 0 } as never;
    const crossed = (m: never) => readRunLook({ params: { variant: runVariant(m, wall, run) } }).crossed;
    expect(crossed(across)).toBe(true);
    expect(crossed(beside)).toBe(false);
  });

  it('reads back every look it packs', () => {
    const seen = new Set<number>();
    for (const left of Object.values(RunEnd))
      for (const right of Object.values(RunEnd))
        for (let kind = 0; kind < RUN_KINDS; kind++)
          for (let hand = 0; hand < RUN_HANDS; hand++)
            for (const crossed of [false, true]) {
              const v = packRunLook({ left, right, kind, hand, crossed });
              expect(v).toBeGreaterThan(0);
              expect(seen.has(v)).toBe(false);
              seen.add(v);
              expect(readRunLook({ params: { variant: v } })).toEqual({ left, right, kind, hand, crossed });
            }
    expect(readRunLook().left).toBe(RunEnd.stop);
  });
});
