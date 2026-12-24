// The town hall's bell (docs/build/cycle-p7d-valley-tune.md). At 08:00 (work), 17:00 (the
// evening round) and 21:00 (bedtime) the hall's bell chimes the valley's own motif (its first two
// bars; the whole of it once the clockmaker's story is finished), then strikes the hour. It is live
// music at the town hall: heard valley-wide, soft at a distance, and the soundtrack gives way for its
// few seconds. Never during the festival, a raid or a storm day.
//
// This file is pure: the schedule, the notes and the spot. `bellSynth.ts` renders the sound on the
// audio side (it registers the synthesized sounds the spot names). Both seats derive the same tune
// from the valley's seed; when it rings is the game clock's, so the seats ring together.
import { content } from '@qoti/content';
import {
  footprintSize,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type BuildingView,
  type FestivalView,
  type MeetingView,
  type RaidView,
  type Rot4,
  type StoryView,
  type ValleySettings,
  type WeatherView,
} from '@qoti/sim';
import { registerSoundSpots, type SoundSpot, type SpotQuery } from '../render/soundSpots';
import { customIn } from '../state/settled';
import { valleyMotif } from './motif';
import { valleySeed } from './settings';

/** The hours the bell chimes. */
export const CHIME_HOURS: readonly number[] = [8, 17, 21];
/** The hours it strikes in a town that settled on the hour, every hour: the last of them is bedtime. */
export const EVERY_HOUR: readonly number[] = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];
/** How late into a chime hour a chime still starts (hours): a player who arrives at 08:20 hears it. */
export const CHIME_WINDOW = 0.5;
/** The chime's tempo, beats a minute, and where the opening ends (beats: the motif's first two bars). */
export const CHIME_BPM = 84;
export const OPENING_BEATS = 8;
/** Seconds from the last chime note to the first stroke, between strokes, and the last stroke's ring. */
export const STRIKE_GAP = 1.5;
export const STRIKE_EVERY = 1.1;
export const STRIKE_RING = 4;
/** The most strokes the hour gets (a twelve-hour clock: 8, 5 and 9 at the chime hours). */
export const STRIKE_CAP = 12;
/** Within this many tiles of the hall the bell is where it is; farther, it sounds from this far off. */
export const BELL_NEAR = 30;
export const BELL_RANGE = 60;
export const BELL_GAIN = 0.9;
export const BELL_FLOOR = 0.08;

/** Which chime: the motif's opening or the whole of it, and how many strokes follow (0: none). */
export interface ChimeKind {
  full: boolean;
  strokes: number;
  /** The hour alone, with no tune before it. */
  bare?: true;
}

/** A chime's synthesized sound id: `bells:chime:<open|full|bare>:<strokes>`. */
export function chimeSound(k: ChimeKind): string {
  return `bells:chime:${k.bare ? 'bare' : k.full ? 'full' : 'open'}:${k.strokes}`;
}

/** Every chime sound a spot may name (the synth side registers these). */
export function chimeSounds(): ChimeKind[] {
  const out: ChimeKind[] = [];
  for (const full of [false, true])
    for (const strokes of [0, ...CHIME_HOURS.map(strokesFor)]) out.push({ full, strokes });
  const hours = new Set(EVERY_HOUR.filter((h) => !CHIME_HOURS.includes(h)).map(strokesFor));
  for (const strokes of [...hours].sort((a, b) => a - b)) out.push({ full: false, strokes, bare: true });
  return out;
}

/** The hour's strokes on a twelve-hour clock (12 at noon and midnight), capped. */
export function strokesFor(hour: number): number {
  const h = ((Math.floor(hour) % 12) + 12) % 12;
  return Math.min(STRIKE_CAP, h === 0 ? 12 : h);
}

/** A chime note: a scale degree of the motif (1 is the tonic), when it starts and how long, in beats. */
export interface ChimeNote {
  degree: number;
  beat: number;
  beats: number;
}

/** The chime's notes for a valley: the motif's opening (to beat 8), or all of it. */
export function chimeNotes(valleySeed: number, full: boolean): ChimeNote[] {
  const m = valleyMotif(valleySeed);
  const out: ChimeNote[] = [];
  let beat = 0;
  m.degrees.forEach((degree, i) => {
    const beats = m.rhythm[i]!;
    if (full || beat < OPENING_BEATS) out.push({ degree, beat, beats });
    beat += beats;
  });
  return out;
}

const SCALES: Record<'major' | 'minor' | 'mixolydian', readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

/** A degree's MIDI note in a key (MIDI, 48 is C) and mode, two octaves above the key's tonic. */
export function degreeMidi(degree: number, key: number, mode: 'major' | 'minor' | 'mixolydian'): number {
  const n = degree - 1;
  const scale = SCALES[mode];
  return key + 24 + scale[((n % 7) + 7) % 7]! + 12 * Math.floor(n / 7);
}

/** Where each part of a chime falls, in seconds from its start. */
export interface ChimeTiming {
  notes: { at: number; seconds: number; degree: number }[];
  strokes: number[];
  /** Its whole length, the last ring included. */
  seconds: number;
}

export function chimeTiming(valleySeed: number, k: ChimeKind): ChimeTiming {
  if (k.bare) {
    const strokes = Array.from({ length: k.strokes }, (_, i) => i * STRIKE_EVERY);
    return { notes: [], strokes, seconds: (k.strokes - 1) * STRIKE_EVERY + STRIKE_RING };
  }
  const spb = 60 / CHIME_BPM;
  const notes = chimeNotes(valleySeed, k.full).map((n) => ({
    at: n.beat * spb,
    seconds: n.beats * spb,
    degree: n.degree,
  }));
  const last = notes[notes.length - 1]!;
  const tuneEnd = last.at + Math.max(last.seconds, 1);
  const strokes: number[] = [];
  for (let i = 0; i < k.strokes; i++) strokes.push(tuneEnd + STRIKE_GAP + i * STRIKE_EVERY);
  const end = strokes.length ? strokes[strokes.length - 1]! + STRIKE_RING : tuneEnd + 2.5;
  return { notes, strokes, seconds: end };
}

/** What the bell reads of the valley (the Mirror fits). */
export interface BellReads {
  readonly tick: { readonly value: number };
  readonly buildings: ReadonlyMap<number, BuildingView>;
  readonly stories: ReadonlyMap<string, StoryView>;
  readonly weather: { readonly value: WeatherView | null };
  readonly festival: { readonly value: FestivalView | null };
  readonly raid: { readonly value: RaidView | null };
  /** What the town has settled about its bell, when the reads have it. */
  readonly meeting?: { readonly value: MeetingView | null };
}

/** The hours the bell rings by itself: three a day, or as the town meeting has settled. */
export function bellHours(r: Pick<BellReads, 'meeting'>): readonly number[] {
  if (customIn(r, 'bell-when-it-matters')) return [];
  return customIn(r, 'bell-on-the-hour') ? EVERY_HOUR : CHIME_HOURS;
}

/** The game's day and hour (fractional) at a tick. */
export function clockAt(tick: number): { day: number; hour: number } {
  const t = tick + START_HOUR * TICKS_PER_HOUR;
  const day = Math.floor(t / TICKS_PER_DAY);
  return { day, hour: (t - day * TICKS_PER_DAY) / TICKS_PER_HOUR };
}

/** The middle of the built town hall (the lowest id's), or null. */
export function hallSpot(r: Pick<BellReads, 'buildings'>): { x: number; z: number } | null {
  let best: BuildingView | null = null;
  for (const b of r.buildings.values())
    if (b.def === 'town-hall' && b.stage === 'built' && (!best || b.id < best.id)) best = b;
  if (!best) return null;
  const def = content.buildingById.get(best.def);
  const [w, d] = def ? footprintSize(def, best.rot as Rot4) : [2, 2];
  return { x: best.x + w / 2, z: best.z + d / 2 };
}

/** Whether the bell may ring now: a hall, and no festival, raid or storm. */
export function bellAllowed(r: BellReads): boolean {
  if (r.festival.value?.live) return false;
  if (r.raid.value !== null) return false;
  if (r.weather.value?.today === 'storm') return false;
  return hallSpot(r) !== null;
}

/** Whether the clockmaker's story is finished (P7H's arc; the whole motif from then on). */
export function clockmakerDone(r: Pick<BellReads, 'stories'>): boolean {
  for (const s of r.stories.values())
    if (s.arc === 'clockmaker' && s.steps > 0 && s.step >= s.steps) return true;
  return false;
}

/** The chime hour a game hour falls in (inside its window), or null. */
export function chimeHourAt(hour: number, hours: readonly number[] = CHIME_HOURS): number | null {
  for (const h of hours) if (hour >= h && hour < h + CHIME_WINDOW) return h;
  return null;
}

interface Ringing {
  key: string;
  sound: string;
  /** Audio seconds it stops being published. */
  until: number;
}

/**
 * The bell's spot, call by call. It latches a chime on the audio clock when the game clock enters a
 * chime hour, and keeps it published for the chime's length in real seconds (whatever the game's
 * speed), so the spot mixer never cuts it short. Per seat state: what it rings is the shared clock's.
 */
export class BellRinger {
  private ringing: Ringing | null = null;
  private rung = '';
  private asked: ChimeKind | null = null;
  private seq = 0;

  constructor(private readonly seed: () => number) {}

  /** Rings a chime now (P7B's proclamation, the debug hook): the opening, or the whole motif, no strokes. */
  ring(full = false): void {
    this.asked = { full, strokes: 0 };
  }

  /** The spot to publish now, if the bell is ringing. */
  spots(r: BellReads, q: Pick<SpotQuery, 'x' | 'z' | 'now'>): SoundSpot[] {
    const hall = hallSpot(r);
    const allowed = bellAllowed(r);
    if (!allowed || !hall) this.ringing = null;
    if (this.ringing && q.now > this.ringing.until) this.ringing = null;
    if (allowed && hall && !this.ringing) {
      const { day, hour } = clockAt(r.tick.value);
      const h = chimeHourAt(hour, bellHours(r));
      const slot = `${day}:${h}`;
      let kind: ChimeKind | null = null;
      let key = '';
      if (h !== null && slot !== this.rung) {
        this.rung = slot;
        kind = CHIME_HOURS.includes(h)
          ? { full: clockmakerDone(r), strokes: strokesFor(h) }
          : { full: false, strokes: strokesFor(h), bare: true };
        key = `bells:chime:${day}:${h}`;
      } else if (this.asked) {
        kind = this.asked;
        key = `bells:asked:${this.seq++}`;
      }
      this.asked = null;
      if (kind) {
        const seconds = chimeTiming(this.seed(), kind).seconds;
        this.ringing = { key, sound: chimeSound(kind), until: q.now + seconds + 1 };
      }
    } else if (!allowed) this.asked = null;
    if (!this.ringing || !hall) return [];
    // Far off, it sounds from BELL_NEAR tiles away on the line to the hall: soft, on the right side.
    const dx = hall.x - q.x;
    const dz = hall.z - q.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    const k = d > BELL_NEAR ? BELL_NEAR / d : 1;
    return [
      {
        key: this.ringing.key,
        sound: this.ringing.sound,
        x: q.x + dx * k,
        z: q.z + dz * k,
        play: 'once',
        every: [30, 30],
        gain: BELL_GAIN,
        range: BELL_RANGE,
        floor: BELL_FLOOR,
        music: true,
        priority: 5,
      },
    ];
  }
}

let bell: BellRinger | null = null;

/**
 * Rings the town hall's bell now (P7B's proclamation): the motif's opening, or the whole of it, with
 * no strokes. Nothing when there is no valley, no hall, or a festival, raid or storm.
 */
export function ringChime(full = false): void {
  bell?.ring(full);
}

/** Publishes the bell's spot for a valley (the watchman layer calls it); returns the undo. */
export function installBell(
  r: BellReads & { readonly settings: { readonly value: ValleySettings } },
): () => void {
  const ringer = new BellRinger(() => valleySeed(r.settings.value.valleyName, r.settings.value.townName));
  bell = ringer;
  const off = registerSoundSpots('bells', (q) => ringer.spots(r, q));
  return () => {
    off();
    if (bell === ringer) bell = null;
  };
}
