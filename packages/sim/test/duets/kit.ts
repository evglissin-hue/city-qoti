// Helpers for the things that take two: a village with an act's moment in it, and a pair (or a founder and
// somebody from the town) playing it over a wire. The wire is the relay as it is: what a player sees is the
// sim as it stood `wire` milliseconds ago, and what they do lands in the first turn that leaves the relay
// after as long again.
import { SEASON_NAMES, TICKS_PER_DAY, TICKS_PER_HOUR } from '../../src/constants';
import type { Command, Duet, SeatId, SimEvent, WorldState } from '../../src/contracts';
import { lookForMoments } from '../../src/systems/duets';
import { callLength, FRAME_AT } from '../../src/systems/duets/acts/frame';
import { applyTurn, createTickCtx, type SimCtx } from '../../src/turn';
import { run } from '../helpers';
import { runUntil, SIGN_AT, stockedVillage } from '../projects/sign';

export { callLength, FRAME_AT, SEASON_NAMES };

/** The tick of `hour`:00 on a day index. */
export const at = (day: number, hour: number): number => day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR;

export function seat(state: WorldState, names: readonly string[]): void {
  state.seats = names.map((name, i) => ({
    seat: i as SeatId,
    name,
    color: 0xd9822b,
    lens: i === 0 ? 'hearth' : 'ledger',
    lastSeenTick: 0,
  }));
  state.time.connected = state.seats.map((s) => s.seat);
  state.time.desired = [1, 1, 1, 1];
}

/** A Village with the sign's posts cut and on the grass, at nine in the morning, and the guide put away. */
export function framedVillage(names: readonly string[] = ['Ada', 'Bo']): WorldState {
  const state = stockedVillage();
  seat(state, names);
  state.guide.over = true;
  run(state, { t: 'project.start', def: 'village-sign', ...SIGN_AT });
  const p = state.projects.active!;
  p.stage = 1;
  const site = state.buildings.find((b) => b.id === p.siteId)!;
  site.rt!.construction!.needs.fill(0);
  site.rt!.construction!.workDone = 0;
  for (const r of state.residents) r.bond = r.id % 5;
  state.tick = at(1, 9);
  return state;
}

/** The hour's look for moments, now. */
export function look(state: WorldState): SimCtx {
  const ctx = createTickCtx(state);
  lookForMoments(state, ctx);
  return ctx;
}

/** One command through a turn; returns what it was refused for, or null. */
export function does(state: WorldState, cmd: Command, who: SeatId = 0): string | null {
  const ctx = run(state, cmd, who);
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  return no?.e === 'command.rejected' ? no.reason : null;
}

export function begun(state: WorldState, act: string): Duet {
  look(state);
  const first = does(state, { t: 'duet.begin', act });
  if (first) throw new Error(`begin was refused: ${first}`);
  if (state.duets.now!.count < 0) {
    const other = does(state, { t: 'duet.join' }, 1);
    if (other) throw new Error(`join was refused: ${other}`);
  }
  return state.duets.now!;
}

/** Somebody at a screen: how far from the relay, and what they do about what they see there (null: nothing). */
export interface Player {
  seat: SeatId;
  /** One way, in milliseconds. */
  wire: number;
  /** The act as their screen shows it; returns what their hand does. Asked every turn. */
  hand(seen: Duet): number | null;
}

/** Somebody who pulls `off(k)` counts from the k-th call's beat, once a call. */
export function puller(who: SeatId, wire: number, off: (k: number) => number | null = () => 0): Player {
  let pulled = 0;
  return {
    seat: who,
    wire,
    hand(seen) {
      const made = seen.data[FRAME_AT.made]!;
      if (seen.call < 0 || made === pulled) return null;
      const by = off(made - 1);
      if (by === null || seen.count < seen.call + by) return null;
      pulled = made;
      return 1;
    },
  };
}

/** Plays turns until the act is over, or `most` of them; returns every event on the way. */
export function playOn(
  state: WorldState,
  players: readonly Player[],
  most = 1200,
  also?: (turn: number) => { seat: SeatId; cmd: Command }[],
): SimEvent[] {
  const events: SimEvent[] = [];
  const seen: (Duet | null)[] = [JSON.parse(JSON.stringify(state.duets.now)) as Duet | null];
  const mail: { due: number; seat: SeatId; cmd: Command }[] = [];
  for (let k = 1; k <= most && state.duets.now; k++) {
    const cmds = mail.filter((m) => m.due === k).map((m) => ({ seat: m.seat, seq: k, cmd: m.cmd }));
    for (const m of also?.(k) ?? []) cmds.push({ seat: m.seat, seq: k, cmd: m.cmd });
    const ctx = createTickCtx(state);
    applyTurn(state, { t: state.lastTurn + 1, cmds }, ctx);
    events.push(...ctx.events);
    seen.push(JSON.parse(JSON.stringify(state.duets.now)) as Duet | null);
    for (const p of players) {
      if (!state.time.connected.includes(p.seat)) continue;
      const late = Math.ceil(p.wire / 100);
      const view = seen[k - late];
      if (!view || view.count < 0) continue;
      const n = p.hand(view);
      if (n !== null)
        mail.push({ due: k + late + 1, seat: p.seat, cmd: { t: 'duet.act', n, at: view.count } });
    }
  }
  return events;
}

export const refused = (events: readonly SimEvent[]): string[] =>
  events.flatMap((e) => (e.e === 'command.rejected' ? [e.reason] : []));

export const said = (events: readonly SimEvent[], kind?: string): string[] =>
  events.flatMap((e) => (e.e === 'notify' && (!kind || e.kind === kind) ? [e.text] : []));

export { runUntil };
