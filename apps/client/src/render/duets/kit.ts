// For the tests of what takes two: a real grown village with an act's moment in it, and two screens of it,
// each a wire's length from the relay, whose turns do not arrive as evenly as they leave.
import { buildView, type Command, type Duet, type SeatId, type WorldState } from '@qoti/sim';
import v14 from '../../../../../packages/sim/test/golden/v14-grown-village.json';
import { base64ToBytes } from '../../../../../packages/sim/src/state/base64';
import { deserialize } from '../../../../../packages/sim/src/state/serialize';
import { applyTurn, createTickCtx } from '../../../../../packages/sim/src/turn';
import { duetFixture } from '../../app/duetFixture';
import { Mirror } from '../../state/mirror';
import type { WorkerUpdate } from '../../worker/host';
import { DuetClock } from './clock';
import { hash2 } from '../coords';

/** The grown village with the moment of `spec` come (app/duetFixture.ts). */
export function village(spec: string): WorldState {
  const state = deserialize(base64ToBytes(v14.save));
  duetFixture(state, spec);
  state.time.connected = state.seats.map((s) => s.seat);
  state.time.desired = [1, 1, 1, 1];
  return state;
}

export function mirrorOf(state: WorldState): Mirror {
  const m = new Mirror();
  m.load(buildView(state));
  return m;
}

/** One founder at one screen: how far from the relay, and what their hand does about what is on the screen. */
export interface Watcher {
  seat: SeatId;
  /** One way, in milliseconds. */
  wire: number;
  /** Asked every drawn frame; returns what to send, or null. */
  hand(d: Duet, count: number, mirror: Mirror): number | null;
}

const FRAME_MS = 20;
const TURN_MS = 100;

/** Plays an act on two screens until it is over, frame by frame. Returns every act word as the sim took it. */
export function playOnScreens(state: WorldState, watchers: readonly Watcher[], most = 90_000): void {
  const screens = watchers.map((w) => ({
    w,
    mirror: mirrorOf(state),
    clock: new DuetClock(),
    inbox: [] as { at: number; u: WorkerUpdate }[],
  }));
  let post: { at: number; seat: SeatId; cmd: Command }[] = [];
  let turnAt = TURN_MS;
  for (let now = FRAME_MS; now < most && state.duets.now; now += FRAME_MS) {
    if (now >= turnAt) {
      turnAt += TURN_MS;
      const due = post.filter((p) => p.at <= now);
      post = post.filter((p) => p.at > now);
      const ctx = createTickCtx(state);
      const cmds = due.map((p, i) => ({ seat: p.seat, seq: i + 1, cmd: p.cmd }));
      applyTurn(state, { t: state.lastTurn + 1, cmds }, ctx);
      const u = JSON.parse(
        JSON.stringify({ t: state.lastTurn, tick: state.tick, events: ctx.events, patches: [] }),
      ) as WorkerUpdate;
      // A wire is never as even as a clock: up to 40 ms late, and never out of order.
      for (const s of screens) {
        const at = now + s.w.wire + hash2(state.lastTurn, s.w.seat, 5) * 40;
        s.inbox.push({ at: Math.max(at, s.inbox.at(-1)?.at ?? 0), u });
      }
    }
    for (const s of screens) {
      while (s.inbox[0] && s.inbox[0].at <= now) s.mirror.apply(s.inbox.shift()!.u);
      const d = s.mirror.duets.value?.now;
      const count = s.clock.read(s.mirror, now);
      if (!d || d.count < 0) continue;
      const n = s.w.hand(d, count, s.mirror);
      if (n !== null)
        post.push({
          at: now + s.w.wire,
          seat: s.w.seat,
          cmd: { t: 'duet.act', n, at: Math.round(count) },
        });
    }
  }
}
