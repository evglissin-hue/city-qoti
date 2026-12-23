// What the page "What happened here" says of each memory: the small thing it left, its day, who tells it
// and in what words. The sim says who tells and how they know (`PlaceView.told`); the words are theirs by
// temper (`tellingOf`), the same on both screens.
import { memoryKindById, memoryWords, tellingOf, temperOf, type KeepsakeShape } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  DAYS_PER_YEAR,
  SEASON_NAMES,
  type MemoryTeller,
  type PlaceMemory,
  type PlaceView,
  type ResidentView,
} from '@qoti/sim';
import type { Mirror } from '../../state/mirror';

export interface ToldMemory {
  memory: PlaceMemory;
  /** What it left on the spot, and what a label on that would say. */
  shape: KeepsakeShape;
  leaves: string;
  /** The two whose initials they are, while both live here. */
  letters?: string;
  /** Season index, "Autumn 3", and "the second year". */
  season: number;
  day: string;
  year: string;
  teller?: ResidentView;
  line: string;
}

/** The season index, the day of it and the year, as the page dates a memory. */
export function dated(day: number): { season: number; day: string; year: string } {
  const season = Math.floor((day % DAYS_PER_YEAR) / DAYS_PER_SEASON);
  const n = Math.floor(day / DAYS_PER_YEAR);
  return {
    season,
    day: `${SEASON_NAMES[season]} ${(day % DAYS_PER_SEASON) + 1}`,
    year: memoryWords.years[n] ?? memoryWords.yearN.replace('{n}', String(n + 1)),
  };
}

export function lineOf(
  m: Pick<Mirror, 'residents'>,
  memory: Pick<PlaceMemory, 'kind' | 'day'>,
  teller: MemoryTeller | null | undefined,
): { teller?: ResidentView; line: string } {
  const who = teller ? m.residents.get(teller.by) : undefined;
  if (!who || !teller) return { line: memoryWords.nobody };
  return { teller: who, line: tellingOf(memory.kind, teller.as, temperOf(who.traits), memory.day + who.id) };
}

function lettersOf(m: Pick<Mirror, 'residents'>, memory: PlaceMemory): string | undefined {
  const [a, b] = memory.who.map((id) => m.residents.get(id));
  return a && b ? `${a.given.charAt(0)} & ${b.given.charAt(0)}` : undefined;
}

/** A place's memories as its page tells them, oldest first. */
export function toldAt(m: Pick<Mirror, 'residents'>, p: Pick<PlaceView, 'memories' | 'told'>): ToldMemory[] {
  return (p.memories ?? []).map((memory, i) => {
    const kind = memoryKindById.get(memory.kind);
    const letters = kind?.keepsake === 'initials' ? lettersOf(m, memory) : undefined;
    return {
      memory,
      shape: kind?.keepsake ?? 'pebble',
      leaves: kind?.leaves ?? '',
      ...(letters && { letters }),
      ...dated(memory.day),
      ...lineOf(m, memory, p.told?.[i]),
    };
  });
}
