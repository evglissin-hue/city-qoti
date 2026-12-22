// Which tune a place plays today, and where the town's musicians stand (docs/build/
// cycle-p7c-musicians.md). The light half of musicians.ts: no audio and no track data, so the render
// side (the musicians' plan and layer) and the audio side share it without the engine's chunk. The
// plan (render/musicians.ts) says who is out and gives each place a `turn` for the day; the track
// table, once the engine is loaded, turns a place and its turn into a track.
import { recordedEra, type Era, type LoopPlace } from './tracks';

/** The places whose musician is seen (the tavern's and the cottage's play indoors). */
export type OutdoorPlace = 'market' | 'green' | 'fields' | 'windmill';
export const OUTDOOR_PLACES: readonly OutdoorPlace[] = ['fields', 'green', 'market', 'windmill'];
export const LOOP_PLACES: readonly LoopPlace[] = [
  'cottage',
  'fields',
  'green',
  'market',
  'tavern',
  'windmill',
];
export const isOutdoor = (p: LoopPlace): p is OutdoorPlace => p !== 'tavern' && p !== 'cottage';

/** What the picker needs of a track. */
export interface TuneInfo {
  id: string;
  kind: string;
  era: string;
  place?: LoopPlace;
}

/**
 * A place's turn on an absolute day: it steps by one each day, so a place with three tunes plays a
 * different one three days running, and the places are out of step with each other.
 */
export function turnOf(place: LoopPlace, day: number): number {
  return Math.max(0, day) + LOOP_PLACES.indexOf(place) * 2;
}

/**
 * The tunes a place plays in an era, by id (`old-loop-market`, `old-loop-market-2`, ...): the era's
 * own, or the nearest earlier era's while that place has none (recordedEra).
 */
export function tunesOf(tracks: readonly TuneInfo[], era: Era, place: LoopPlace): TuneInfo[] {
  const here = tracks.filter((t) => t.kind === 'loop' && t.place === place);
  const from = recordedEra(here, era, 'loop');
  return here.filter((t) => t.era === from).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The tune a place plays on its `turn`, or undefined when it has none. `ok` leaves out a failed file. */
export function tuneOfTurn<T extends TuneInfo>(
  tracks: readonly T[],
  era: Era,
  place: LoopPlace,
  turn: number,
  ok: (t: T) => boolean = () => true,
): T | undefined {
  const list = (tunesOf(tracks, era, place) as T[]).filter(ok);
  return list.length ? list[((turn % list.length) + list.length) % list.length] : undefined;
}

// --- The table and the town, shared between the two sides ------------------------------------------

let book: readonly TuneInfo[] = [];

/** The audio side's track table (musicians.ts sets it when the engine's chunk loads). */
export function setTuneBook(tracks: readonly TuneInfo[]): void {
  book = tracks;
}
export function tuneBook(): readonly TuneInfo[] {
  return book;
}

/** A musician who is out now, in tiles. */
export interface TownMusician {
  place: OutdoorPlace;
  x: number;
  z: number;
}

/** Today's music as the plan has it: each place's turn, and the outdoor musicians out now. */
export interface TownMusic {
  turns: Readonly<Record<LoopPlace, number>>;
  out: readonly TownMusician[];
  /** Where the mix listens from (the camera's ground focus), in tiles. */
  listener: { x: number; z: number };
}

let town: TownMusic | null = null;

/** The musicians layer publishes the plan every mix; null when it is gone (M1's rules then hold). */
export function setTownMusic(t: TownMusic | null): void {
  town = t;
}
export function townMusic(): TownMusic | null {
  return town;
}
