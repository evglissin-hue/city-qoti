// Whoever sits stays sitting where they sat down. The sim counts a place's seats, not whose is which: its view deals
// them out afresh with every frame, to the sitters in order of their ids (packages/sim/src/view/agents.ts), so that
// when one gets up everybody with a higher id is on the next bench along, tiles away, book and all. Here a frame is put
// right as it comes in, by the one before it: a sitter keeps the seat they had, and one who has just sat down has
// the seat they were dealt, or the nearest of those left over when somebody is still on it.
import { AGENT_STRIDE, AgentAnim } from '@qoti/sim';

/** Two seats this near are one (tiles). */
const SAME = 0.01;

/** Puts `frame`'s sitters back in the seats they had in `before`, in place. */
export function keepSeats(before: Float32Array, frame: Float32Array): void {
  let sat: Map<number, number> | null = null;
  let moved = false;
  /** Offsets in `frame` of those who have just sat down, and the seats dealt out in it (x, z, heading). */
  const fresh: number[] = [];
  const dealt: [number, number, number][] = [];
  const kept: [number, number][] = [];
  for (let o = 0; o + AGENT_STRIDE <= frame.length; o += AGENT_STRIDE) {
    if (frame[o + 5] !== AgentAnim.sit) continue;
    if (!sat) {
      sat = new Map();
      for (let b = 0; b + AGENT_STRIDE <= before.length; b += AGENT_STRIDE)
        if (before[b + 5] === AgentAnim.sit) sat.set(before[b]!, b);
    }
    dealt.push([frame[o + 1]!, frame[o + 2]!, frame[o + 4]!]);
    const b = sat.get(frame[o]!);
    if (b === undefined) {
      fresh.push(o);
      continue;
    }
    const [x, z] = [before[b + 1]!, before[b + 2]!];
    kept.push([x, z]);
    if (Math.abs(x - frame[o + 1]!) + Math.abs(z - frame[o + 2]!) < SAME) continue;
    moved = true;
    frame[o + 1] = x;
    frame[o + 2] = z;
    frame[o + 3] = before[b + 3]!;
    frame[o + 4] = before[b + 4]!;
  }
  if (!moved || fresh.length === 0) return;
  // The seats dealt out that nobody is on: as many at least as have just sat down.
  for (const [x, z] of kept) {
    const i = dealt.findIndex((d) => Math.abs(d[0] - x) + Math.abs(d[1] - z) < SAME);
    if (i >= 0) dealt.splice(i, 1);
  }
  for (const o of fresh) {
    let best = -1;
    let near = Infinity;
    dealt.forEach(([x, z], i) => {
      const d = Math.hypot(x - frame[o + 1]!, z - frame[o + 2]!);
      if (d < near) {
        near = d;
        best = i;
      }
    });
    if (best < 0) return;
    const [[x, z, heading]] = dealt.splice(best, 1) as [[number, number, number]];
    frame[o + 1] = x;
    frame[o + 2] = z;
    frame[o + 4] = heading;
  }
}
