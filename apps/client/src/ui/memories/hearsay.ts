// Overheard: once an evening, at a place with something to tell, a regular tells somebody who does not
// know it yet (`memory.told`), and whoever is standing near enough hears it. Only one is heard at a time,
// for as long as it takes to read twice, and nothing piles up: what was said while another spoke, or on
// the other side of town, was not said to you.
import { signal } from '@preact/signals';
import { memoryKindById, type KeepsakeShape } from '@qoti/content';
import { MAP_SIZE, type EntityId, type MemoryTeller, type PlaceId } from '@qoti/sim';
import type { Mirror } from '../../state/mirror';
import { lineOf } from './telling';

/** Milliseconds a telling hangs over the place it is told at. */
export const HEARD_MS = 9000;

export interface Told {
  place: PlaceId;
  teller: MemoryTeller;
  listener: EntityId;
  kind: string;
  day: number;
}

export interface Heard {
  place: PlaceId;
  /** The tile it is told at: the memory's own spot. */
  tile: [x: number, z: number];
  shape: KeepsakeShape;
  line: string;
  teller: string;
  listener: string;
}

export const overheard = signal<Heard | null>(null);

/** A telling as it would be heard, or null when anybody or anything in it has gone meanwhile. */
export function heardFrom(m: Pick<Mirror, 'places' | 'residents'>, t: Told): Heard | null {
  const memory = m.places.get(t.place)?.memories?.find((v) => v.kind === t.kind && v.day === t.day);
  const { teller, line } = lineOf(m, t, t.teller);
  const listener = m.residents.get(t.listener);
  if (!memory || !teller || !listener) return null;
  return {
    place: t.place,
    tile: [memory.tile % MAP_SIZE, Math.floor(memory.tile / MAP_SIZE)],
    shape: memoryKindById.get(t.kind)?.keepsake ?? 'pebble',
    line,
    teller: `${teller.given} ${teller.family}`,
    listener: listener.given,
  };
}

let hush: ReturnType<typeof setTimeout> | undefined;

/** Says the first of them that is within earshot, unless somebody is speaking already. */
export function overhear(
  m: Pick<Mirror, 'places' | 'residents'>,
  told: readonly Told[],
  near: (tile: [number, number]) => boolean,
): void {
  if (overheard.peek()) return;
  for (const t of told) {
    const heard = heardFrom(m, t);
    if (!heard || !near(heard.tile)) continue;
    overheard.value = heard;
    clearTimeout(hush);
    hush = setTimeout(() => (overheard.value = null), HEARD_MS);
    return;
  }
}
