import { AGENT_STRIDE, AgentAnim } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { keepSeats } from './keepSeats';

/** A bench's seats in the order the sim deals them out (packages/sim/src/view/agents.ts). */
const SEATS = [
  [10.5, 20.2, 0],
  [12.5, 20.2, 0],
  [14.5, 22.8, 3],
] as const;

/** A frame as the sim makes it: those who sit have the seats by the order of their ids, the rest stand about. */
function frame(sits: readonly number[], stands: readonly number[] = []): Float32Array {
  const rows = [
    ...[...sits].sort((a, b) => a - b).map((id, i) => [id, ...SEATS[i]!, AgentAnim.sit]),
    ...stands.map((id) => [id, 30 + id, 40, 1, AgentAnim.walk]),
  ].sort((a, b) => a[0]! - b[0]!);
  const f = new Float32Array(rows.length * AGENT_STRIDE);
  rows.forEach(([id, x, z, heading, anim], k) =>
    f.set([id!, x!, z!, 0, heading!, anim!, 0, 0], k * AGENT_STRIDE),
  );
  return f;
}

const seatOf = (f: Float32Array, id: number): number[] => {
  for (let o = 0; o < f.length; o += AGENT_STRIDE)
    if (f[o] === id) return [f[o + 1]!, f[o + 2]!, f[o + 4]!].map((v) => Math.round(v * 10) / 10);
  return [];
};

describe('those who sit', () => {
  it('stay on their seats when somebody before them gets up', () => {
    const before = frame([3, 5, 8]);
    const after = frame([5, 8], [3]);
    // The sim has everybody a bench along.
    expect(seatOf(after, 5)).toEqual([...SEATS[0]]);
    keepSeats(before, after);
    expect(seatOf(after, 5)).toEqual([...SEATS[1]]);
    expect(seatOf(after, 8)).toEqual([...SEATS[2]]);
    expect(seatOf(after, 3)).toEqual([33, 40, 1]);
  });

  it('keep them when somebody comes to sit with them, who has one of the others', () => {
    const before = frame([5, 8], [3]);
    const after = frame([3, 5, 8]);
    keepSeats(before, after);
    expect(seatOf(after, 5)).toEqual([...SEATS[0]]);
    expect(seatOf(after, 8)).toEqual([...SEATS[1]]);
    expect(seatOf(after, 3)).toEqual([...SEATS[2]]);
  });

  it('have the seats they are dealt when nobody was there before', () => {
    const after = frame([3, 5], [8]);
    const dealt = Float32Array.from(after);
    keepSeats(frame([], [3, 5, 8]), after);
    expect(after).toEqual(dealt);
    keepSeats(new Float32Array(0), after);
    expect(after).toEqual(dealt);
  });

  it('are never two on one seat, whoever comes and goes', () => {
    let was = frame([5]);
    for (const sits of [[3, 5], [3, 5, 8], [5, 8], [2, 8], [2, 3, 8], [3], [1, 3, 9], [9]]) {
      const now = frame(sits);
      keepSeats(was, now);
      const seats = sits.map((id) => seatOf(now, id).join());
      expect(new Set(seats).size).toBe(sits.length);
      was = now;
    }
  });
});
