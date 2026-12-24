// The deal (docs/spec/23-two-at-the-table.md, 1). At six in the morning the sources are asked what the town
// could do with, and the heaviest in each lane goes on the card: one line for the Hearth, one for the
// Ledger, one for both. A hand on the scale keeps the days from repeating each other, and no two lines of a
// card are about one thing. After that the card is left alone. A line stays until it is done, a done line
// keeps its place with its stamp on it until morning, and only what cannot wait (hunger, a gang at the gate)
// may turn a line out in the middle of a day.
import { TABLE } from '@qoti/content';
import { TABLE_LANES } from '../../constants';
import type { Ask, SeatId, TableLane, TableLine, TickCtx, WorldState } from '../../contracts';
import { cyrb128 } from '../../rng/cyrb128';
import { rollBits } from '../../rng/roll';
import { tableView } from '../../view/table';
import { hourOf } from '../economy/time';
import { askSourceOf, askSources } from './asks';
import { walkAsks } from './asks/walk';
import { openFeatures } from './features';
import { introduce } from './letter';
import { openLine, sourceId, tableDay, tableSeason, topicOf } from './lines';
import type { AskLook } from './source';

/** Longest a row of `lately` matters: past it a kind weighs what it weighs. */
const MEMORY = TABLE.again.length;

// --- What rests ------------------------------------------------------------------------------------

function restDays(key: string, usual: number): number {
  return Math.max(usual, askSourceOf(key)?.rest ?? 0);
}

/** Puts an ask away until `day` plus a few (kept sorted by key, so the saved list is one order). */
function putAway(state: WorldState, key: string, until: number): void {
  const list = state.table.aside;
  let i = 0;
  while (i < list.length && list[i]![0] < key) i++;
  if (list[i]?.[0] === key) list[i]![1] = Math.max(list[i]![1], until);
  else list.splice(i, 0, [key, until]);
}

function resting(state: WorldState, key: string): boolean {
  return state.table.aside.some(([k]) => k === key);
}

// --- What weighs -----------------------------------------------------------------------------------

/** Notes what lies in a lane today: the source, and what its line is about. */
function note(state: WorldState, line: TableLine, day: number): void {
  const add = (kind: string): void => {
    const has = state.table.lately.some(([l, k, d]) => l === line.lane && k === kind && d === day);
    if (!has) state.table.lately.push([line.lane, kind, day]);
  };
  add(sourceId(line.key));
  add(topicOf(line));
}

/** What an ask weighs today: less when its like lay in the lane in the last few days, unless it cannot wait. */
function heft(state: WorldState, a: Ask, day: number): number {
  if (a.weight >= TABLE.urgent) return a.weight;
  let last = -1;
  for (const [lane, kind, d] of state.table.lately) {
    if (lane === a.lane && d < day && d > last && (kind === sourceId(a.key) || kind === topicOf(a))) last = d;
  }
  const ago = last < 0 ? MEMORY : day - last - 1;
  return a.weight - (TABLE.again[ago] ?? 0);
}

/** Every ask the town would make today, but for those put away and those of a kind that is on the card. */
function gather(state: WorldState, day: number, urgent = false): { ask: Ask; heft: number; roll: number }[] {
  const out: { ask: Ask; heft: number; roll: number }[] = [];
  for (const source of askSources) {
    if (urgent && !source.urgent) continue;
    for (const ask of source.asks(state, urgent)) {
      if (resting(state, ask.key)) continue;
      out.push({
        ask,
        heft: heft(state, ask, day),
        roll: rollBits(state, 'card', cyrb128(ask.key)[0] | 0, day),
      });
    }
  }
  return out.sort((a, b) => b.heft - a.heft || a.roll - b.roll || (a.ask.key < b.ask.key ? -1 : 1));
}

// --- Dealing --------------------------------------------------------------------------------------

function laneIndex(lane: TableLane): number {
  return TABLE_LANES.indexOf(lane);
}

/** Two asks of one kind, or about one thing. */
function alike(a: Ask, b: Ask): boolean {
  return sourceId(a.key) === sourceId(b.key) || topicOf(a) === topicOf(b);
}

/** Puts a line among the others, in the lanes' order. */
function put(state: WorldState, line: TableLine): void {
  const lines = state.table.lines;
  let i = 0;
  while (i < lines.length && laneIndex(lines[i]!.lane) <= laneIndex(line.lane)) i++;
  lines.splice(i, 0, line);
}

/** Lays an ask down as a line. False when a look at it says there is nothing to do after all. */
function lay(state: WorldState, a: Ask, day: number): boolean {
  const line: TableLine = { ...a, day, since: state.tick, from: state.nextId };
  put(state, line);
  const seen = askSourceOf(a.key)?.look(state, a.key);
  if (seen?.standing !== 'open') {
    take(state, line);
    return false;
  }
  recount(line, seen);
  note(state, line, day);
  return true;
}

const fromWalk = (l: TableLine): boolean => sourceId(l.key) === walkAsks.id;

/** Something noticed on a walk lies on the card: it is what was noticed, and little else. */
function walked(state: WorldState): boolean {
  return state.table.lines.some(fromWalk);
}

/** The lanes a line may be dealt to as the card stands. */
function lanesDealt(state: WorldState): readonly TableLane[] {
  return walked(state) ? TABLE.afterWalk : TABLE_LANES;
}

/**
 * Fills the lanes that lie empty, the heaviest first. A lane that would have nothing takes a second line of
 * a kind the card has already, so long as it is about another thing: a hamlet's first days are the Charter's.
 * Whether anything was laid.
 */
function fill(
  state: WorldState,
  day: number,
  but?: Ask,
  lanes: readonly TableLane[] = lanesDealt(state),
): boolean {
  const lines = state.table.lines;
  const empty = (): boolean => lanes.some((lane) => !lines.some((l) => l.lane === lane));
  if (!empty()) return false;
  const before = lines.length;
  const all = gather(state, day);
  for (const second of [false, true]) {
    if (!empty()) break;
    for (const { ask } of all) {
      if (!lanes.includes(ask.lane) || lines.some((l) => l.lane === ask.lane)) continue;
      if (but && alike(but, ask)) continue;
      const kin = lines.filter((l) => alike(l, ask));
      if (second ? kin.length > 1 || kin.some((l) => topicOf(l) === topicOf(ask)) : kin.length > 0) continue;
      lay(state, ask, day);
    }
  }
  return lines.length > before;
}

function take(state: WorldState, line: TableLine): void {
  const i = state.table.lines.indexOf(line);
  if (i >= 0) state.table.lines.splice(i, 1);
}

/**
 * The morning after a walk the card is what was noticed on it, by lane, with the town's own line in the lanes
 * of `TABLE.afterWalk`, and in the others only what has a day on it (`TABLE.overWalk`).
 */
function layWalk(state: WorldState, asks: readonly Ask[], day: number): void {
  const lying = state.table.lines.splice(0);
  for (const l of lying)
    if (TABLE.afterWalk.includes(l.lane) && !fromWalk(l)) {
      put(state, l);
      note(state, l, day);
    }
  for (const a of asks.slice(0, TABLE.walkLines)) {
    const was = lying.find((l) => l.key === a.key && l.done === undefined);
    if (!was) lay(state, a, day);
    else {
      freshen(was, a);
      put(state, was);
      note(state, was, day);
    }
  }
  const lain = (key: string): TableLine | undefined =>
    lying.find((l) => l.key === key && l.done === undefined);
  const all = gather(state, day).map((a) => a.ask);
  // What was said yesterday goes on being said, before anything else that would do.
  for (const ask of [...all.filter((a) => lain(a.key)), ...all]) {
    if (ask.weight < TABLE.overWalk || TABLE.afterWalk.includes(ask.lane)) continue;
    if (state.table.lines.some((l) => (l.lane === ask.lane && !fromWalk(l)) || alike(l, ask))) continue;
    const was = lain(ask.key);
    if (!was) lay(state, ask, day);
    else {
      freshen(was, ask);
      put(state, was);
      note(state, was, day);
    }
  }
}

/** A line that lies another day says what is true this morning, in the words it had. */
function freshen(line: TableLine, a: Ask): void {
  line.text = a.text;
  line.closes = a.closes;
  line.weight = a.weight;
  if (a.ref) line.ref = a.ref;
  if (a.take) line.take = a.take;
  if (a.about !== undefined) line.about = a.about;
}

function recount(line: TableLine, seen: AskLook): boolean {
  if (seen.value === undefined || seen.target === undefined) return false;
  if (line.value === seen.value && line.target === seen.target) return false;
  line.value = seen.value;
  line.target = seen.target;
  return true;
}

// --- The day --------------------------------------------------------------------------------------

/**
 * Reads how every open line stands and stamps those that are done, with whoever did it: the seats the
 * source names, else `actor`, whose command it came of, else nobody. Lines that have gone are taken off.
 * Whether anything changed.
 */
export function readLines(state: WorldState, actor: SeatId | null): { changed: boolean; gone: boolean } {
  let changed = false;
  let gone = false;
  for (const line of [...state.table.lines]) {
    if (line.done !== undefined) continue;
    const seen = askSourceOf(line.key)?.look(state, line.key) ?? { standing: 'gone' as const };
    if (seen.standing === 'gone') {
      take(state, line);
      changed = gone = true;
      continue;
    }
    if (recount(line, seen)) changed = true;
    if (seen.standing !== 'done') continue;
    line.done = state.tick;
    line.by = seen.by ?? (actor === null ? [] : [actor]);
    state.table.stamped += 1;
    changed = true;
    countClear(state);
  }
  return { changed, gone };
}

/** Everything on the card is stamped, and there was something on it. */
function stampedAll(state: WorldState): boolean {
  return state.table.lines.length > 0 && state.table.lines.every((l) => l.done !== undefined);
}

/** The last open line was stamped: a clear table, counted once a day. */
function countClear(state: WorldState): void {
  const t = state.table;
  if (t.cleared === t.day || !stampedAll(state)) return;
  t.cleared = t.day;
  t.clear += 1;
  const season = tableSeason(t.day);
  if (t.clearSeason.season !== season) t.clearSeason = { season, days: 0 };
  t.clearSeason.days += 1;
}

/** What yesterday leaves behind: stamps go in the drawer, and a line nobody has got to is let go in time. */
function tidy(state: WorldState, day: number): void {
  const t = state.table;
  for (const line of [...t.lines]) {
    if (line.done !== undefined) {
      putAway(state, line.key, day + restDays(line.key, TABLE.restDays));
      take(state, line);
    } else if (day - line.day >= TABLE.lies && line.weight < TABLE.urgent) {
      putAway(state, line.key, day + restDays(line.key, TABLE.letGoDays));
      take(state, line);
    }
  }
  t.aside = t.aside.filter(([, until]) => until > day);
  t.lately = t.lately.filter(([, , d]) => day - d <= MEMORY);
}

/** The morning's deal: also the first one a valley ever gets, whatever the hour. */
export function deal(state: WorldState, ctx: TickCtx): void {
  const t = state.table;
  const day = tableDay(state.tick);
  const first = t.day < 0;
  readLines(state, null);
  tidy(state, day);
  openFeatures(state, day);
  t.day = day;
  const season = tableSeason(day);
  if (t.clearSeason.season !== season) t.clearSeason = { season, days: 0 };

  const noticed = walkAsks.asks(state).filter((a) => !resting(state, a.key));
  if (noticed.length > 0) {
    layWalk(state, noticed, day);
    fill(state, day);
  } else {
    const all = gather(state, day);
    for (const line of [...t.lines]) {
      const a = all.find((c) => c.ask.key === line.key)?.ask;
      if (a) freshen(line, a);
      // Something that weighs far more has come up: the line goes back in the pack, not in the drawer.
      const over = all.find((c) => c.ask.lane === line.lane && c.ask.key !== line.key);
      const least = Math.min(line.weight + TABLE.outweighs, TABLE.urgent);
      if (
        over &&
        line.weight < TABLE.urgent &&
        over.heft >= least &&
        !others(state, line).some((l) => alike(l, over.ask))
      )
        take(state, line);
      else note(state, line, day);
    }
    fill(state, day, undefined, TABLE_LANES);
  }
  if (first) introduce(state, ctx);
  tell(state, ctx);
}

function others(state: WorldState, line: TableLine): TableLine[] {
  return state.table.lines.filter((l) => l !== line);
}

/** On the hour: how the lines stand, and whether something has come up that cannot wait. */
export function hour(state: WorldState, ctx: TickCtx): void {
  const t = state.table;
  const day = tableDay(state.tick);
  const { changed, gone } = readLines(state, null);
  let turned = false;
  for (const { ask } of gather(state, day, true)) {
    if (ask.weight < TABLE.urgent) break;
    if (t.lines.some((l) => l.key === ask.key || alike(l, ask))) continue;
    const lying = t.lines.filter((l) => l.lane === ask.lane);
    // A stamped line keeps its place until morning, whatever comes.
    if (lying.some((l) => l.done !== undefined || l.weight >= TABLE.urgent)) continue;
    for (const l of lying) take(state, l);
    if (lay(state, ask, day)) turned = true;
    else for (const l of lying) put(state, l);
  }
  // A line that went for reasons of its own leaves room for another, and a lane that had nothing in the
  // morning is looked at once more at noon. One that was done does not: a clear table stays clear.
  const again = hourOf(state.tick) === TABLE.lookAgain && !stampedAll(state);
  let filled = false;
  if ((gone || again) && !turned) filled = fill(state, day);
  if (changed || turned || filled) tell(state, ctx);
}

/** After a seat's command: what it did may be what a line was waiting for. */
export function afterCommand(state: WorldState, ctx: TickCtx, seat: SeatId): void {
  if (state.table.day < 0 || state.table.lines.length === 0) return;
  if (readLines(state, seat).changed) tell(state, ctx);
}

/** "Not tonight": the line goes in the drawer for a few days and the next one is dealt. */
export function putLineAway(state: WorldState, ctx: TickCtx, lane: TableLane, key?: string): void {
  const line = openLine(state, lane, key);
  if (!line) return;
  const day = tableDay(state.tick);
  putAway(state, line.key, day + restDays(line.key, TABLE.asideDays));
  take(state, line);
  // The morning after a walk nothing else is dealt until what was noticed is put right.
  if (sourceId(line.key) !== walkAsks.id || walked(state)) fill(state, day, line);
  tell(state, ctx);
}

function tell(state: WorldState, ctx: TickCtx): void {
  ctx.events.push({ e: 'table.updated', t: tableView(state) });
}
