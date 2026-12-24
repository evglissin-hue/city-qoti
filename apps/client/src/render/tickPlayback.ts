// The tick the picture is at, with its fraction. Whatever is a pure function of the tick (an evening
// walk) is drawn at this and not at the Mirror's whole ticks, on the same steady clock as folk are
// (render/agentPlayback.ts), so the two of you and the people you pass keep step.
import { AGENT_STRIDE, AgentField } from '@qoti/sim';
import { AgentPlayback } from './agentPlayback';

export class TickPlayback {
  private readonly playback = new AgentPlayback();
  private last = Number.NaN;
  private turn = Number.NaN;

  /** Notes that turn `t` ended at `tick` (call it every frame: a turn already heard of is skipped). */
  push(t: number, tick: number): void {
    if (t === this.turn) return;
    // A save opened, a valley changed: the clock has jumped, and nothing glides after it.
    if (Math.abs(tick - this.last) > 60) this.playback.clear();
    this.turn = t;
    const row = new Float32Array(AGENT_STRIDE);
    row[AgentField.x] = tick;
    this.playback.push(t, row, tick !== this.last);
    this.last = tick;
  }

  /** Moves on by `dt` seconds of real time and says what tick it is, or NaN before any turn was heard of. */
  advance(dt: number): number {
    this.playback.advance(dt);
    const s = this.playback.sample();
    if (!s) return this.last;
    const a = s.a.data[AgentField.x]!;
    return a + (s.b.data[AgentField.x]! - a) * s.alpha;
  }
}
