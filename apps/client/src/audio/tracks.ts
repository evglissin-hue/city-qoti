// Recorded music (M1): pieces, festival sets and town musicians produced with ElevenLabs on the
// owner's account. Each is listed with its provenance and analysis in tools/audio/tracks.json;
// `npm run audio:tracks` measures the files and writes tracks.data.ts from it. The director picks a
// track for the valley's era, the time of day and the season (director.ts), the player plays it past the
// music EQ and the room (music.ts, recorded.ts), and the town musicians play in the quiet between
// pieces (musicians.ts). docs/build/cycle-m1-old-age-music.md, Direction.
import type { Era } from '@qoti/content';
import type { SoundCueId, StingerId } from './api';
import type { Phase } from './director';
import type { AmbienceId } from './synth/ambience';
import type { CueMode } from './synth/cues';

export type { Era };

/**
 * `piece`: everyday music for a time of day. `festival`: a festival band's set. `ending`: a set's
 * separately generated ending clip (only when its own closing bars do not splice). `loop`: a town
 * musician, played from a place in the valley. `bed`: a recorded ambience loop standing in for the
 * synthesized one of the same id. `shot`: a recorded one-off standing in for a synthesized cue
 * (sounds.ts; docs/build/cycle-m1-old-age-music.md, the recorded sounds).
 *
 * docs/build/cycle-p7-voice-and-village.md: `spot`: the sound of a thing the player can
 * see, played from where it is (render/soundSpots.ts, audio/spots.ts); it loops when it has
 * `loopStart` and `loopEnd`, and matches no synth. `stinger`: a moment's fanfare (`stinger()`).
 * `theme`: the title's theme (the title path, never the valley's soundtrack). `moment`: a piece for
 * one of the village's moments, played as live music from where it happens.
 */
export type TrackKind =
  'piece' | 'festival' | 'ending' | 'loop' | 'bed' | 'shot' | 'spot' | 'stinger' | 'theme' | 'moment';

/** A time of day has a brighter and a softer piece; wet weather favors the softer. */
export type TrackEnergy = 'bright' | 'gentle';

export type PitchClass = 'C' | 'C#' | 'D' | 'Eb' | 'E' | 'F' | 'F#' | 'G' | 'Ab' | 'A' | 'Bb' | 'B';

export const PITCH_CLASSES: readonly PitchClass[] = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

/** Where a town musician plays (Direction 10). */
export type LoopPlace = 'tavern' | 'market' | 'green' | 'fields' | 'windmill' | 'cottage';

/** One recorded file and what the game needs to know about it. Times are seconds into the file. */
export interface Track {
  id: string;
  kind: TrackKind;
  era: Era;
  /** The file under TRACK_BASE, e.g. 'old/old-afternoon-bright.m4a'. */
  file: string;
  /** Its size in bytes (the budget check). */
  bytes: number;

  /** A piece: its time of day. */
  phase?: Phase;
  /** A piece: the season it belongs to (0 spring to 3 winter); absent, every season. */
  season?: number;
  /**
   * A dated piece, played only on this day of its season (1 to 6) and chosen first that day (the
   * first snow's harp miniature: winter, day 2, morning).
   */
  day?: number;
  /** A piece: brighter or softer. */
  energy?: TrackEnergy;
  /** A festival set: the ranks whose festival it plays (0 hamlet, 1 village, ...). */
  ranks?: readonly number[];
  /** A festival set: the id of its separate ending clip, when it has one. */
  ending?: string;
  /** A loop: where it plays. */
  place?: LoopPlace;
  /** A loop: the hours it plays, [from, to) on the 24 h clock (wraps past midnight when from > to). */
  hours?: readonly [number, number];
  /** A loop: the seasons it plays in (absent, every season). */
  seasons?: readonly number[];
  /** A loop: heard through walls (muffled and a little quieter). */
  indoor?: boolean;
  /** A bed or a shot: the ambience loop or the cue it stands in for. */
  sound?: AmbienceId | SoundCueId;
  /** A stinger, the moment it plays for. */
  stinger?: StingerId;

  /** The file's length. */
  seconds: number;
  /** Where the sound begins (the silence before it is skipped). */
  lead: number;
  /** Where playback stops: after the final chord has rung out, before the silence. */
  tail: number;
  /** Linear gain that brings it to its loudness target (night sits under day). */
  gain: number;
  /** Integrated loudness of the file as made, LUFS. */
  lufs: number;
  /** True peak of the file as made, dBTP. */
  truePeak: number;
  /** Beats a minute (a jig counts dotted quarters, so a bar is two beats). */
  bpm: number;
  /** The first downbeat. */
  downbeat: number;
  beatsPerBar: number;
  /** The tonic and mode, from the analysis (the model does not hold the key a prompt asks for). */
  key: PitchClass;
  mode: CueMode;
  /** A festival set: phrase ends, every 8 bars from the first downbeat. */
  cuts?: readonly number[];
  /** A festival set: the downbeat two bars before its final chord (its own ending starts here). */
  outro?: number;
  /** A loop or a bed: the stretch that repeats (a short crossfade hides the seam). */
  loopStart?: number;
  loopEnd?: number;
}

/** Where the music's files are served from. */
export const TRACK_BASE = '/audio/music/';
/** Where the recorded sounds' files are served from (beds and shots). */
export const SOUND_BASE = '/audio/sound/';

/** A spot is a sound too (served beside the beds and shots). */
export const isSound = (t: Pick<Track, 'kind'>): boolean =>
  t.kind === 'bed' || t.kind === 'shot' || t.kind === 'spot';

export function trackUrl(t: Pick<Track, 'file'> & Partial<Pick<Track, 'kind'>>): string {
  return (t.kind !== undefined && isSound({ kind: t.kind }) ? SOUND_BASE : TRACK_BASE) + t.file;
}

const ERA_ORDER: readonly Era[] = ['old', 'steam', 'bright'];

/**
 * The era whose recordings of a kind the valley hears in `era`: that era when `tracks` holds one of
 * its own, else the nearest earlier era that does (the Age of Steam keeps the Old Age's recordings
 * until it has its own), else `era` itself, which finds nothing. Pass a narrower list (one place's
 * loops, one sound's takes) to fall back for that alone.
 */
export function recordedEra(
  tracks: readonly { era: string; kind: string }[],
  era: Era,
  kind: TrackKind,
): Era {
  for (let i = ERA_ORDER.indexOf(era); i >= 0; i--) {
    const e = ERA_ORDER[i]!;
    if (tracks.some((t) => t.kind === kind && t.era === e)) return e;
  }
  return era;
}

/** The tonic as the player's `key` (MIDI, 48 is C; `keyShift` takes it the short way round). */
export function tonicMidi(key: PitchClass): number {
  return 48 + PITCH_CLASSES.indexOf(key);
}

/** Seconds of a track that play, from its lead to its tail. */
export function playSeconds(t: Pick<Track, 'lead' | 'tail'>): number {
  return t.tail - t.lead;
}

/**
 * Loads and decodes recorded tracks (recorded.ts). A track decodes once and is kept until released;
 * at most three are decoded at once (Direction 8). A file that fails is not tried again this session.
 */
export interface TrackLoader {
  /** Starts loading a track, once. */
  want(t: Track): void;
  /** Its decoded audio, once loaded. */
  get(t: Track): AudioBuffer | undefined;
  /** Whether its file could not be loaded or decoded. */
  failed(t: Track): boolean;
  /** Lets its decoded audio go (it loads again if wanted again). */
  release(t: Track): void;
}
