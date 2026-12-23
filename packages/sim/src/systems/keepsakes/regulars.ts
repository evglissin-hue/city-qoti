// Who comes most to a place that remembers (docs/spec/23-two-at-the-table.md, 2), and what they do about
// it: once an evening a regular sitting beside somebody who is not a friend yet tells them one of the
// things that happened there, and the two gain what an evening's meeting twice over would give them.
//
// Counted only where there is something to tell, from the evenings after the first of it, and only as many
// as the card could ever show with a few in waiting: when the list is full, somebody new wears away the one
// who comes least. At the year's turn everyone's count is halved, so last year's faces make room.
import { KEEPSAKES } from '@qoti/content';
import { RoundFlags } from '../../constants';
import type {
  EntityId,
  MemoryTeller,
  PlaceMemory,
  PlaceState,
  Resident,
  TickCtx,
  WorldState,
} from '../../contracts';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { hourOf } from '../economy/time';
import { stopNow } from '../places/occupancy';
import { befriend, canBefriend, pairPoints } from '../residents/friends';
import { dayIndex } from '../residents/time';

function byVisits(a: [EntityId, number], b: [EntityId, number]): number {
  return b[1] - a[1] || a[0] - b[0];
}

/** One more evening here for a resident (recordVisit). */
export function countRegular(row: PlaceState, id: EntityId): void {
  if (!row.memories) return;
  const list = (row.regulars ??= []);
  const mine = list.find((r) => r[0] === id);
  if (mine) mine[1] += 1;
  else if (list.length < KEEPSAKES.regularsKept) list.push([id, 1]);
  else {
    const least = list[list.length - 1]!;
    least[1] -= 1;
    if (least[1] <= 0) list[list.length - 1] = [id, 1];
  }
  list.sort(byVisits);
}

/** Daily: those who have moved away are off every list, and at the year's turn every count is halved. */
export function tidyRegulars(state: WorldState, yearTurned: boolean): void {
  for (const row of state.places) {
    if (!row.regulars) continue;
    const left = row.regulars
      .map(([id, n]): [EntityId, number] => [id, yearTurned ? n >> 1 : n])
      .filter(([id, n]) => n > 0 && findById(state.residents, id) !== undefined);
    if (left.length > 0) row.regulars = left.sort(byVisits);
    else delete row.regulars;
  }
}

/** The regulars a card shows: still in town, the most faithful first. */
export function regularsShown(state: WorldState, row: Pick<PlaceState, 'regulars'>): EntityId[] {
  return (row.regulars ?? [])
    .filter(([id]) => findById(state.residents, id) !== undefined)
    .slice(0, KEEPSAKES.regularsShown)
    .map(([id]) => id);
}

/** The day somebody came to live here, or was born here. */
export function cameOn(state: WorldState, r: Resident): number {
  if (r.parents) return r.bornDay;
  for (let i = r.history.length - 1; i >= 0; i--)
    if (r.history[i]!.kind === 'arrived') return r.history[i]!.day;
  // So much has happened to them since that it has scrolled away.
  const home = findById(state.households, r.householdId)?.arrivedDay ?? 0;
  return Math.min(home, r.history[0]?.day ?? home);
}

/** How somebody can tell a memory: as theirs, as something they saw, or as it was told to them. */
export function tells(state: WorldState, r: Resident, m: PlaceMemory): MemoryTeller {
  const as = m.who.includes(r.id) ? 'mine' : cameOn(state, r) <= m.day ? 'saw' : 'heard';
  return { by: r.id, as };
}

const RANK = { mine: 0, saw: 1, heard: 2 } as const;

/**
 * Who tells each of a place's memories: a regular who was in it, or else the regulars in turn, those who
 * saw it before those who only heard. Where nobody comes yet, somebody it happened to.
 */
export function tellersOf(state: WorldState, row: PlaceState): (MemoryTeller | null)[] {
  const grown = (ids: readonly EntityId[]) =>
    ids.map((id) => findById(state.residents, id)).filter((r) => r !== undefined && r.stage !== 'child');
  const regulars = grown(regularsShown(state, row)) as Resident[];
  const turns = new Map<EntityId, number>();
  return (row.memories ?? []).map((m) => {
    const pool = regulars.length > 0 ? regulars : (grown(m.who) as Resident[]);
    const ways = pool
      .map((r) => tells(state, r, m))
      .sort(
        (a, b) =>
          Number(b.as === 'mine') - Number(a.as === 'mine') ||
          (turns.get(a.by) ?? 0) - (turns.get(b.by) ?? 0) ||
          RANK[a.as] - RANK[b.as],
      );
    const first = ways[0];
    if (!first) return null;
    turns.set(first.by, (turns.get(first.by) ?? 0) + 1);
    return first;
  });
}

function friends(a: Resident, id: EntityId): boolean {
  return a.friends.some((f) => f.id === id && f.level >= 1);
}

/** Who is sitting at each place that remembers right now, in id order. */
function seatedAt(state: WorldState, ids: ReadonlySet<string>): Map<string, Resident[]> {
  const out = new Map<string, Resident[]>();
  for (const r of state.residents) {
    const stop = stopNow(state, r);
    if (!stop || !(stop.flags & RoundFlags.seated) || !ids.has(stop.place)) continue;
    const list = out.get(stop.place);
    if (list) list.push(r);
    else out.set(stop.place, [r]);
  }
  return out;
}

/** On the hour, of an evening: the places where one is told now. */
export function tellMemories(state: WorldState, ctx: TickCtx): void {
  if (!(KEEPSAKES.tellHours as readonly number[]).includes(hourOf(state.tick))) return;
  const today = dayIndex(state.tick);
  const rows = state.places.filter((r) => r.memories && r.regulars && r.told !== today);
  if (rows.length === 0) return;
  const seated = seatedAt(state, new Set(rows.map((r) => r.id)));
  for (const row of rows) {
    const here = seated.get(row.id);
    if (!here || here.length < 2) continue;
    const pair = whoTells(row, here);
    if (!pair) continue;
    const [teller, listener] = pair;
    row.told = today;
    const memory = row.memories![roll(state, 'told', row.memories!.length, today, teller.id)]!;
    befriend(state, teller, listener, pairPoints(teller, listener) * KEEPSAKES.tellCounts);
    ctx.events.push({
      e: 'memory.told',
      place: row.id,
      teller: tells(state, teller, memory),
      listener: listener.id,
      kind: memory.kind,
      day: memory.day,
    });
  }
}

/** The regular who comes most of those sitting here, and somebody beside them they do not know yet. */
function whoTells(row: PlaceState, here: readonly Resident[]): [Resident, Resident] | null {
  for (const [id] of row.regulars!) {
    const teller = here.find((r) => r.id === id);
    if (!teller) continue;
    const listener = here.find((r) => r !== teller && canBefriend(teller, r) && !friends(teller, r.id));
    if (listener) return [teller, listener];
  }
  return null;
}
