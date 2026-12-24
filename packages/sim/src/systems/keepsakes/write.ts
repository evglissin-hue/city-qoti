// Writing a memory down (docs/spec/23-two-at-the-table.md, 2): which place it happened at, whether that
// place has room for it, and the one sentence it is kept as. The sentence is made now, with the names
// people have today, and never again: they move to the sea and the sentence stays.
import { content, KEEPSAKES, memoryKindById, memoryWords, type MemoryKindDef } from '@qoti/content';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, MAP_SIZE, SEASON_NAMES } from '../../constants';
import type { EntityId, Place, PlaceId, PlaceMemory, TickCtx, WorldState } from '../../contracts';
import { decorTileX, decorTileZ } from '../../conditions/geo';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { shownName } from '../../state/evenings';
import { isStandard } from '../../state/hamlet';
import { residentName } from '../../view/hamlet';
import { placesView } from '../../view/places';
import { chronicle } from '../chronicle/api';
import { numberWord } from '../chronicle/text';
import { placeIndex } from '../places/index';
import { dayIndex } from '../residents/time';
import { otherHand } from '../table/standIn';
import type { MemoryWords } from './api';
import { memoriesChanged } from './draws';
import { apart, lasts, nearestPlace, rowFor } from './spots';

const S = MAP_SIZE;

/** "the autumn of the second year" for a day, and its parts. */
export function whenWords(day: number): { when: string; season: string; year: string } {
  const W = memoryWords;
  const n = Math.floor(day / DAYS_PER_YEAR);
  const season = SEASON_NAMES[Math.floor((day % DAYS_PER_YEAR) / DAYS_PER_SEASON)]!.toLowerCase();
  const year = W.years[n] ?? W.yearN.replace('{n}', String(n + 1));
  return { when: W.when.replace('{season}', season).replace('{year}', year), season, year };
}

/** The place something happened at: the one named, or else the nearest that will still be there tomorrow. */
function whereItHappened(state: WorldState, where: PlaceId | number): Place | undefined {
  if (typeof where === 'number') return nearestPlace(state, where, KEEPSAKES.reach);
  const place = placeIndex(state).byId.get(where);
  if (!place) return undefined;
  return lasts(state, place) ? place : nearestPlace(state, place.tile, KEEPSAKES.reach);
}

/**
 * The very spot: of a place made of pieces, the one it happened on (the nearest to `at`), a seat rather
 * than a lamp, and rather one that has nothing to remember yet. A building's is its door.
 */
function spotOf(
  state: WorldState,
  place: Place,
  at: number | undefined,
  taken: readonly PlaceMemory[],
): number {
  let best = place.tile;
  let bestRank = Infinity;
  for (const id of place.members) {
    const d = findById(state.decor, id);
    if (!d) continue;
    const tile = decorTileZ(d) * S + decorTileX(d);
    const seat = (content.decorById.get(d.def)?.seats ?? 0) > 0;
    const already = at === undefined ? taken.filter((m) => m.tile === tile).length : 0;
    const rank = (seat ? 0 : 100000) + already * 1000 + apart(tile, at ?? place.tile);
    if (rank < bestRank) {
      best = tile;
      bestRank = rank;
    }
  }
  return best;
}

/** The one that makes way for another: the lightest, and of equals the oldest. */
function lightest(memories: readonly PlaceMemory[]): PlaceMemory {
  const weight = (m: PlaceMemory) => memoryKindById.get(m.kind)?.weight ?? 0;
  return memories.reduce((a, b) => (weight(b) < weight(a) ? b : a));
}

const seasonOf = (day: number) => Math.floor(day / DAYS_PER_SEASON);

/** Who is meant by a `{who}` said a second time: the given name is enough. */
function givenOf(state: WorldState, id: EntityId | undefined, full: string): string {
  const r = id === undefined ? undefined : findById(state.residents, id);
  return r && residentName(r) === full ? r.given : full;
}

function sentence(
  state: WorldState,
  def: MemoryKindDef,
  day: number,
  times: number,
  who: readonly EntityId[],
  words: MemoryWords,
): string {
  const nameOf = (id: EntityId | undefined) => {
    const r = id === undefined ? undefined : findById(state.residents, id);
    return r ? residentName(r) : '';
  };
  const full: Record<string, string> = {
    who: words.who ?? nameOf(who[0]),
    other: words.other ?? nameOf(who[1]),
    thing: words.thing ?? '',
    n: words.n === undefined ? '' : numberWord(words.n),
    ...whenWords(day),
  };
  const short: Record<string, string> = {
    who: givenOf(state, who[0], full.who!),
    other: givenOf(state, who[1], full.other!),
  };
  // Every wording is used once before any comes round again.
  const at = (roll(state, `memory-${def.kind}`, def.says.length) + times) % def.says.length;
  const said = new Set<string>();
  const text = def.says[at]!.replace(/\{(\w+)\}/g, (all, key: string) => {
    const again = said.has(key);
    said.add(key);
    return (again ? short[key] : undefined) ?? full[key] ?? all;
  });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** True while a kind that comes to everybody has been kept somewhere in town too lately to be kept again. */
export function resting(state: WorldState, kind: string): boolean {
  const rest = memoryKindById.get(kind)?.rest;
  if (rest === undefined) return false;
  const last = state.keepsakes.lately.find((l) => l[0] === kind);
  return last !== undefined && dayIndex(state.tick) - last[1] < rest;
}

/** Something of `kind` happened at a place: see `remember` in api.ts, whose body this is. */
export function write(
  state: WorldState,
  ctx: TickCtx,
  where: PlaceId | number,
  kind: string,
  who: readonly EntityId[],
  words: MemoryWords,
  exactly: { tile?: number; day?: number },
): boolean {
  const def = memoryKindById.get(kind);
  if (!def || !isStandard(state) || resting(state, kind)) return false;
  const k = state.keepsakes;
  const day = exactly.day ?? dayIndex(state.tick);
  const last = k.lately.find((l) => l[0] === kind);
  const place = whereItHappened(state, where);
  if (!place) return false;
  const row = rowFor(state, place);
  let kept = row.memories ?? [];
  if (kept.some((m) => m.kind === kind && seasonOf(m.day) === seasonOf(day))) return false;
  if (kept.length >= KEEPSAKES.most) {
    const out = lightest(kept);
    if ((memoryKindById.get(out.kind)?.weight ?? 0) > def.weight) return false;
    kept = kept.filter((m) => m !== out);
  }
  const memory: PlaceMemory = {
    kind,
    day,
    who: [...new Set(who)].sort((a, b) => a - b),
    text: sentence(state, def, day, last?.[2] ?? 0, who, words),
    tile: spotOf(state, place, exactly.tile ?? (typeof where === 'number' ? where : undefined), kept),
  };
  row.memories = [...kept, memory];
  k.written += 1;
  if (last) {
    last[1] = day;
    last[2] += 1;
  } else {
    k.lately.push([kind, day, 1]);
    k.lately.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }
  memoriesChanged(state);
  if (def.chronicle)
    chronicle(state, ctx, 'remembered', {
      text: [
        ['what', memory.text],
        ['place', shownName(row)],
      ],
      refs: memory.who,
      variant: k.written,
    });
  ctx.events.push({
    e: 'notify',
    kind: 'memory',
    // Told away from the spot, so it says where "here" is.
    text: `At ${shownName(row)}: ${memory.text}`,
    at: [memory.tile % S, Math.floor(memory.tile / S)],
  });
  if (k.written === 1) introduce(state, ctx, shownName(row));
  ctx.events.push({ e: 'places.updated', p: placesView(state) });
  return true;
}

/** The first thing a town ever remembers comes with a letter, from whoever has begun to write them down. */
function introduce(state: WorldState, ctx: TickCtx, place: string): void {
  const who = otherHand(state);
  const text = memoryWords.letter
    .replace('{place}', place)
    .replace('{name}', who ? residentName(who) : memoryWords.clerk);
  ctx.events.push({ e: 'notify', kind: 'letter', text });
}
