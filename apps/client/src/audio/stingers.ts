// Stingers (P7.0): a moment's recorded fanfare, one at a time. This is the pure part: which way a
// stinger plays (its recording, or the moment's tuned synth cue) and the queue that keeps two from
// overlapping. The engine plays the recording on its own path (the music slider and mute, no duck).
import type { SoundCueId, StingerId } from './api';

/** The tuned synth cue that plays a moment when its recording cannot. */
export const STINGER_CUES: Readonly<Record<StingerId, SoundCueId>> = {
  charter: 'rank-up',
  master: 'achievement',
  pattern: 'pattern',
  project: 'built',
  rosette: 'achievement',
  season: 'ping',
};

/** Seconds past a stinger's end that the music stays down. */
export const STINGER_TAIL = 0.5;

export interface StingerState {
  /** A stinger track exists for the id. */
  listed: boolean;
  /** Its audio is decoded. */
  ready: boolean;
  /** Its file failed to load or decode. */
  failed: boolean;
  /** The music is muted (the master mute or the music slider at zero). */
  muted: boolean;
  /** The festival band is playing. */
  band: boolean;
}

/** The recording plays when there is one, ready, and the music is audible and not the band's. */
export function stingerWay(s: StingerState): 'recording' | 'cue' {
  return s.listed && s.ready && !s.failed && !s.muted && !s.band ? 'recording' : 'cue';
}

/** One at a time: a second stinger waits for the first. */
export class StingerQueue {
  private busyUntil = 0;
  private playing: { id: StingerId; from: number; to: number }[] = [];

  /**
   * Books a stinger of `seconds` at audio time `now`. It starts when the one before it ends, and the
   * result is when it starts and ends (audio time), so `end - now` is how long until a card may open.
   */
  book(id: StingerId, now: number, seconds: number): { start: number; end: number } {
    const start = Math.max(now, this.busyUntil);
    const end = start + Math.max(0, seconds);
    this.busyUntil = end;
    this.playing.push({ id, from: start, to: end });
    return { start, end };
  }

  /** The id sounding at `now`, or null (stingers booked and finished are forgotten). */
  current(now: number): StingerId | null {
    this.playing = this.playing.filter((p) => p.to > now);
    return this.playing.find((p) => p.from <= now)?.id ?? null;
  }
}
