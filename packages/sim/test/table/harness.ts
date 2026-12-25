// The deal with its sources held still: every source silent but the ones a test gives a voice to, so the
// rules of choosing are tested apart from what a town is really short of.
import { vi } from 'vitest';
import type { Ask, Command, SeatId, SimEvent, TableLine, WorldState } from '../../src/contracts';
import { TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../../src/constants';
import { askSources } from '../../src/systems/table/asks';
import { table } from '../../src/systems/table';
import { tableDay } from '../../src/systems/table/lines';
import type { AskLook, AskSource } from '../../src/systems/table/source';
import { applyTurn, createTickCtx, type SimCtx } from '../../src/turn';
import { flatWorld } from '../helpers';

/** What the fakes say: asks by source id, and how each key stands. */
export interface Voices {
  asks: Map<string, Ask[]>;
  looks: Map<string, AskLook>;
  offer(ask: Partial<Ask> & { key: string }): Ask;
  /** Takes an ask back. */
  hush(key: string): void;
  look(key: string, look: AskLook): void;
}

/** Silences every source and hands back the strings to pull. Call `vi.restoreAllMocks()` afterward. */
export function voices(): Voices {
  const asks = new Map<string, Ask[]>();
  const looks = new Map<string, AskLook>();
  for (const s of askSources) {
    vi.spyOn(s, 'asks').mockImplementation(() => asks.get(s.id) ?? []);
    vi.spyOn(s, 'look').mockImplementation((_state, key) => looks.get(key) ?? { standing: 'open' });
  }
  return {
    asks,
    looks,
    offer(a) {
      const id = a.key.slice(0, a.key.indexOf(':'));
      const ask: Ask = {
        lane: 'hearth',
        weight: 50,
        text: `${a.key} is wanted.`,
        closes: 'This would do it.',
        ...a,
      };
      const list = (asks.get(id) ?? []).filter((x) => x.key !== ask.key);
      asks.set(id, [...list, ask]);
      return ask;
    },
    hush(key) {
      const id = key.slice(0, key.indexOf(':'));
      asks.set(
        id,
        (asks.get(id) ?? []).filter((x) => x.key !== key),
      );
    },
    look(key, look) {
      looks.set(key, look);
    },
  };
}

/** A standard valley at six in the morning of `day`, with the first days guide over. */
export function morning(day = 0): WorldState {
  const w = flatWorld();
  w.settings.mode = 'standard';
  w.tick = day * TICKS_PER_DAY;
  return w;
}

/** Runs the table's own pass at `hour`:00 of `day` (hours past midnight belong to the card of that day). */
export function strike(w: WorldState, day: number, hour: number): SimCtx {
  w.tick = day * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR + 1;
  const ctx = createTickCtx(w);
  table.tick(w, ctx);
  return ctx;
}

export function keys(w: WorldState): string[] {
  return w.table.lines.map((l) => l.key);
}

export function line(w: WorldState, key: string): TableLine {
  const l = w.table.lines.find((x) => x.key === key);
  if (!l) throw new Error(`no line ${key}: ${keys(w).join(', ')}`);
  return l;
}

/** Puts a line away as a seat would, through a turn; the reason it was refused, or null. */
export function setAside(w: WorldState, lane: Ask['lane'], key?: string, seat: SeatId = 0): string | null {
  const ctx = createTickCtx(w);
  // The clock stands still, so that nothing but the command is seen to happen.
  w.time.desired = [0, 0, 0, 0];
  applyTurn(
    w,
    {
      t: w.lastTurn + 1,
      cmds: [{ seat, seq: 1, cmd: { t: 'table.setAside', lane, ...(key !== undefined && { key }) } }],
    },
    ctx,
  );
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  return no && no.e === 'command.rejected' ? no.reason : null;
}

export function sent(ctx: SimCtx): Extract<SimEvent, { e: 'table.updated' }>[] {
  return ctx.events.filter((e): e is Extract<SimEvent, { e: 'table.updated' }> => e.e === 'table.updated');
}

// --- The sources, for real ------------------------------------------------------------------------

/** What a source would put on the card this morning, by key. */
export function asked(w: WorldState, source: AskSource): string[] {
  return source.asks(w).map((a) => a.key);
}

/** The one ask a source makes, or the one whose key begins so. */
export function only(w: WorldState, source: AskSource, begins = ''): Ask {
  const list = source.asks(w).filter((a) => a.key.startsWith(`${source.id}:${begins}`));
  if (list.length !== 1)
    throw new Error(`${source.id} asks for ${list.map((a) => a.key).join(', ') || 'nothing'}`);
  return list[0]!;
}

/** Lays an ask on the card as the deal does, so that `look` can tell what was done since. */
export function lie(w: WorldState, a: Ask): TableLine {
  const l: TableLine = { ...a, day: tableDay(w.tick), since: w.tick, from: w.nextId };
  w.table.lines.push(l);
  return l;
}

/** A seat's command, with the clock standing still. Throws when it is refused. */
export function does(w: WorldState, cmd: Command, seat: SeatId = 0): void {
  const was = [...w.time.desired] as typeof w.time.desired;
  w.time.desired = [0, 0, 0, 0];
  const ctx = createTickCtx(w);
  applyTurn(w, { t: w.lastTurn + 1, cmds: [{ seat, seq: 1, cmd }] }, ctx);
  w.time.desired = was;
  const no = ctx.events.find((e) => e.e === 'command.rejected');
  if (no && no.e === 'command.rejected') throw new Error(`${cmd.t} was refused: ${no.reason}`);
}

/** The words of an ask, for reading in an assertion. */
export function words(a: Ask): string {
  return `${a.text} / ${a.closes}`;
}

/** The clock at an hour of a day of the calendar (year and season from 0, day from 1). */
export function clock(year: number, season: number, day: number, hour: number): number {
  return ((year * 4 + season) * 6 + day - 1) * TICKS_PER_DAY + (hour - 6) * TICKS_PER_HOUR;
}

/** A piece of decor in the middle of a tile. */
export function lay(w: WorldState, def: string, x: number, z: number, seat: SeatId = 1): void {
  does(
    w,
    { t: 'decor.place', def, fx: x * TILE_FP + TILE_FP / 2, fz: z * TILE_FP + TILE_FP / 2, rot: 0 },
    seat,
  );
}
