// The town's musicians (M1, Direction 9 to 11): a fiddle and lute in the tavern, a busker at the
// market, a recorder on the green, a shepherd's pipe over the fields, a miller whistling at the
// windmill, a fiddle by a cottage fire. Each is a 30 s recorded loop heard from where it plays, and
// only in the soundtrack's quiet gaps: two tunes never sound at once. This file is the pure part
// (who plays, how loud, when it fades, how the loop is stitched) plus a small loader and a loop
// voice that take the audio context as an argument, so it is all tested without sound.
import { clamp, distanceGain, panOf, zoomGain, type AmbienceScene } from './ambience';
import { seededRand, type Rand } from './rng';
import { TRACKS } from './tracks.data';
import { trackUrl, type Era, type Track } from './tracks';
import { isOutdoor, LOOP_PLACES, setTuneBook, townMusic, tuneOfTurn, type TownMusic } from './tunes';

// The render side's plan names tracks through the light half (tunes.ts) once this chunk is in.
setTuneBook(TRACKS);

/** Seconds a musician fades in over at the start of a gap, and out over before it ends. */
export const FADE_IN = 3;
export const FADE_OUT = 3;
/** No musician starts with less quiet than this left. */
export const MIN_QUIET = 8;
/** A change of musician (the camera moved) crossfades over this long. */
export const SWITCH_FADE = 4.5;
/** A gap cut short (the festival, a piece called early) fades the musician out this fast. */
export const ABRUPT_FADE = 0.4;
/** Indoor sources: a lowpass around this, and this much quieter (4 dB). */
export const INDOOR_LOWPASS_HZ = 1200;
export const INDOOR_GAIN = Math.pow(10, -4 / 20);
/** The loop's seam: an equal-power crossfade this long. */
export const SEAM = 0.5;
/** The level of one musician at the camera's feet, before its loop's own gain. */
export const BASE_GAIN = 0.55;
/** Presence below this is not heard. */
export const MIN_STRENGTH = 0.06;
/** A new musician must be this much stronger than the one playing, for this long (seconds), to take over from them. */
const SWITCH_MARGIN = 1.25;
export const SWITCH_AFTER = 2.5;

export const loopTracks = (tracks: readonly Track[] = TRACKS): Track[] =>
  tracks.filter((t) => t.kind === 'loop');

/** Whether `hour` is in [from, to) on the 24 h clock, wrapping past midnight. */
export function inHours(hour: number, hours: readonly [number, number]): boolean {
  const [from, to] = hours;
  if (from === to) return true;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}

export interface MusicianConditions {
  /** 0 to 24 with minutes. */
  hour: number;
  /** 0 spring to 3 winter. */
  season: number;
  /** The festival is on (no musicians: the band plays). */
  festival: boolean;
  /** Camera distance and yaw, as for the ambience. */
  zoom: number;
  yaw: number;
  /** The valley's era, which picks the tracks (tunesOf). */
  era: Era;
}

export interface Candidate {
  track: Track;
  /** 0 to 1 after presence, distance and zoom. */
  strength: number;
  pan: number;
}

/**
 * The musicians that could be heard here and now, strongest first, ignoring the soundtrack: the
 * place is around the camera, the hour and season are the loop's, the era is the valley's (or, for a
 * place with no tune of its own yet, an earlier one). `usable`
 * leaves out a file that failed to load.
 *
 * One tune a place. With the musicians' plan (`town`, published by the render layer), a place
 * plays the tune of its turn today; an outdoor place is heard only while its musician is out, from
 * where they stand (the plan keeps their hours and the weather), and the tavern and the cottage as
 * before. Without a plan each place plays its first tune by M1's rules.
 */
export function candidates(
  scene: AmbienceScene,
  c: MusicianConditions,
  tracks: readonly Track[] = loopTracks(),
  usable: (t: Track) => boolean = () => true,
  town: TownMusic | null = townMusic(),
): Candidate[] {
  if (c.festival || !scene.places) return [];
  const near = zoomGain(c.zoom);
  const out: Candidate[] = [];
  for (const place of LOOP_PLACES) {
    const track = tuneOfTurn(tracks, c.era, place, town?.turns[place] ?? 0, usable);
    if (!track) continue;
    let p = scene.places[place];
    if (town && isOutdoor(place)) {
      const who = town.out.find((m) => m.place === place);
      if (!who) continue;
      p = { amount: 1, dx: who.x - town.listener.x, dz: who.z - town.listener.z };
    } else {
      if (!track.hours || !inHours(c.hour, track.hours)) continue;
      if (track.seasons && !track.seasons.includes(c.season)) continue;
    }
    const strength = clamp(p.amount, 0, 1) * distanceGain(p, scene.radius) * near;
    if (strength < MIN_STRENGTH) continue;
    out.push({ track, strength, pan: panOf(p.dx, p.dz, c.yaw, scene.radius) });
  }
  out.sort((a, b) => b.strength - a.strength || (a.track.id < b.track.id ? -1 : 1));
  return out;
}

/**
 * The loudness a candidate plays at, a gain: its strength, 4 dB down indoors, at most BASE_GAIN, times
 * the loop's own gain. That one brings the file to its loudness (quiet loops need far more than 1;
 * the library tool keeps its peaks under the ceiling at BASE_GAIN), so it stays out of the clamp.
 */
export function musicianGain(cand: Candidate): number {
  const level = clamp(BASE_GAIN * cand.strength * (cand.track.indoor ? INDOOR_GAIN : 1), 0, BASE_GAIN);
  return level * cand.track.gain;
}

/**
 * One musician's presence in the mix. `envAt(v, t)` is its fade, 0 to 1, at audio time t: the fade
 * in from the moment it began, the fade out that ends at the gap's end, and the crossfade when it
 * gives way.
 */
export interface MusicianVoice {
  track: Track;
  pan: number;
  /** Its level at full fade: the loop's gain, its strength and 4 dB less indoors. */
  gain: number;
  /** 0 to 1 after presence, distance and zoom. */
  strength: number;
  /** Audio time the fade in began. */
  since: number;
  /** Audio time the gap ends (its fade out ends here). */
  until: number;
  /** Audio time it began giving way (or -1), how long that takes, and the fade it had then. */
  leaving: number;
  leaveFor: number;
  hold: number;
}

export const envAt = (v: MusicianVoice, t: number): number => {
  const fade = Math.min(clamp((t - v.since) / FADE_IN, 0, 1), clamp((v.until - t) / FADE_OUT, 0, 1));
  return v.leaving < 0 ? fade : v.hold * clamp(1 - (t - v.leaving) / v.leaveFor, 0, 1);
};

/** The voice's gain at audio time t. */
export const gainAt = (v: MusicianVoice, t: number): number => v.gain * envAt(v, t);

export interface MusicianMix {
  /** The one playing, and any still crossfading out. */
  voices: MusicianVoice[];
  /** The tavern's musicians' level, 0 to 1, for the murmur to give way. */
  tavernMusic: number;
}

/**
 * Decides who plays, tick by tick. The soundtrack tells it when its quiet ends (`quietUntil`, audio
 * time, or null while a piece plays or waits); the rules (Direction 9):
 * - only while a gap lasts and the festival is not on;
 * - fades in over 3 s from when it begins, and its fade out starts 3 s before the gap ends;
 * - nothing starts with under 8 s of quiet left;
 * - never two at once: a change of musician crossfades over 4.5 s, and only when the new one has been the
 *   stronger for a while;
 * - whoever one comes back to while they are still dying away has not stopped: the same tune, from where it is.
 */
export class MusicianDirector {
  private current: MusicianVoice | null = null;
  private leaving: MusicianVoice[] = [];
  /** The one about to take over, and since when it has been the stronger. */
  private rival: { id: string; since: number } | null = null;

  step(
    now: number,
    quietUntil: number | null,
    cands: readonly Candidate[],
    festival: boolean,
    /** Whether a track's audio is decoded (a musician whose file is not loaded stays silent). */
    loaded: (t: Track) => boolean = () => true,
    /** The quiet is over because a tune in the street has begun, which comes in as gently as this one goes. */
    gently = false,
  ): MusicianMix {
    this.leaving = this.leaving.filter((v) => now < v.leaving + v.leaveFor);
    if (quietUntil === null || festival) {
      // No gap (or the band's on): anyone playing bows out at once.
      this.retire(now, gently && !festival ? SWITCH_FADE / 2 : ABRUPT_FADE);
      this.rival = null;
      return this.mix(now);
    }
    for (const v of [this.current, ...this.leaving]) if (v) v.until = quietUntil;
    const best = cands.find((c) => loaded(c.track)) ?? null;
    const cur = this.current;
    const same = cur ? cands.find((c) => c.track.id === cur.track.id) : undefined;
    if (cur && same) {
      cur.gain = musicianGain(same);
      cur.strength = same.strength;
      cur.pan = same.pan;
      // Keep the one playing unless another is clearly stronger, and stays so (the camera moved and is there).
      if (best && best.track.id !== cur.track.id && best.strength > same.strength * SWITCH_MARGIN) {
        if (this.rival?.id !== best.track.id) this.rival = { id: best.track.id, since: now };
        if (now - this.rival.since >= SWITCH_AFTER) this.switchTo(now, quietUntil, best);
      } else this.rival = null;
    } else if (cur) {
      // The one playing is out of range or out of hours.
      if (best && quietUntil - now >= MIN_QUIET) this.switchTo(now, quietUntil, best);
      else this.retire(now, SWITCH_FADE);
    } else if (best && quietUntil - now >= MIN_QUIET) {
      this.current = this.begin(now, quietUntil, best);
    }
    return this.mix(now);
  }

  private begin(now: number, until: number, c: Candidate): MusicianVoice {
    this.rival = null;
    // Still dying away: up again from the level it has, and from the bar it is at.
    const k = this.leaving.findIndex((v) => v.track.id === c.track.id);
    if (k >= 0) {
      const [back] = this.leaving.splice(k, 1);
      const has = envAt(back!, now);
      return Object.assign(back!, {
        pan: c.pan,
        gain: musicianGain(c),
        strength: c.strength,
        since: now - has * FADE_IN,
        until,
        leaving: -1,
        hold: 1,
      });
    }
    return {
      track: c.track,
      pan: c.pan,
      gain: musicianGain(c),
      strength: c.strength,
      since: now,
      until,
      leaving: -1,
      leaveFor: SWITCH_FADE,
      hold: 1,
    };
  }

  private switchTo(now: number, until: number, c: Candidate): void {
    this.retire(now, SWITCH_FADE);
    this.current = this.begin(now, until, c);
  }

  /** The playing voice starts giving way, from the fade it has now. */
  private retire(now: number, seconds: number): void {
    const cur = this.current;
    this.current = null;
    if (!cur) return;
    cur.hold = envAt(cur, now);
    cur.leaving = now;
    cur.leaveFor = seconds;
    this.leaving.push(cur);
  }

  private mix(now: number): MusicianMix {
    const voices = this.current ? [...this.leaving, this.current] : [...this.leaving];
    let tavern = 0;
    for (const v of voices) if (v.track.place === 'tavern') tavern += v.strength * envAt(v, now);
    return { voices, tavernMusic: clamp(tavern, 0, 1) };
  }
}

// --- Loading ------------------------------------------------------------------------------------

/** Decoded loops kept (each is a few MB of mono). */
const KEEP = 4;

/**
 * Loads and decodes the loops on the live context when one first becomes possible. A file that
 * fails is marked and never tried again this session; a loop not loaded yet stays silent.
 */
export class LoopLoader {
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Set<string>();
  private readonly bad = new Set<string>();

  constructor(
    private readonly ctx: Pick<BaseAudioContext, 'decodeAudioData'>,
    private readonly load: (url: string) => Promise<ArrayBuffer> = async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return res.arrayBuffer();
    },
    /** Decoded loops kept by `trim` (the spot player keeps up to the voice cap). */
    private readonly keepAtMost = KEEP,
  ) {}

  want(t: Track): void {
    if (this.buffers.has(t.id) || this.loading.has(t.id) || this.bad.has(t.id)) return;
    this.loading.add(t.id);
    this.load(trackUrl(t))
      .then((data) => this.ctx.decodeAudioData(data))
      .then((b) => {
        this.buffers.set(t.id, b);
      })
      .catch(() => {
        this.bad.add(t.id);
      })
      .finally(() => this.loading.delete(t.id));
  }

  get(t: Track): AudioBuffer | undefined {
    const b = this.buffers.get(t.id);
    if (b) {
      this.buffers.delete(t.id);
      this.buffers.set(t.id, b);
    }
    return b;
  }

  failed(t: Track): boolean {
    return this.bad.has(t.id);
  }

  /** Lets the oldest decoded loops go, beyond what is kept (never one in `keep`). */
  trim(keep: ReadonlySet<string>, _owner?: string): void {
    for (const id of [...this.buffers.keys()]) {
      if (this.buffers.size <= this.keepAtMost) break;
      if (!keep.has(id)) this.buffers.delete(id);
    }
  }
}

// --- Clean loops --------------------------------------------------------------------------------

/** One stretch of a loop, played by one of two alternating sources. */
export interface LoopSegment {
  /** Audio time it starts. */
  start: number;
  /** Where in the file it starts, seconds. */
  offset: number;
  /** How long it plays, seconds of audio time (the file's stretch divided by the rate). */
  duration: number;
  /** Seconds of equal-power fade in at its start (0 for the first) and fade out at its end. */
  fadeIn: number;
  fadeOut: number;
}

type LoopSpan = Pick<Track, 'loopStart' | 'loopEnd' | 'seconds'>;

/**
 * The first stretch starts `into` seconds inside the loop (from loopStart) and plays to loopEnd;
 * every later one plays the whole loop. Each begins SEAM seconds before the last one ends, with an
 * equal-power crossfade across the overlap, so the seam is a blend of two voices whatever the codec
 * did to the file's ends: no click and no gap. At a playback `rate` the file's stretch takes
 * 1 / rate as long (`offset` stays in the file's seconds, `duration` and the seam in audio time).
 */
export function loopSegments(
  t: LoopSpan,
  into: number,
  start: number,
  count: number,
  seam = SEAM,
  rate = 1,
): LoopSegment[] {
  const from = t.loopStart ?? 0;
  const to = t.loopEnd ?? t.seconds;
  const out: LoopSegment[] = [];
  let at = start;
  let offset = from + clamp(into, 0, Math.max(0, to - from - 2 * seam * rate));
  for (let i = 0; i < count; i++) {
    const duration = (to - offset) / rate;
    out.push({ start: at, offset, duration, fadeIn: i === 0 ? 0 : seam, fadeOut: seam });
    at += duration - seam;
    offset = from;
  }
  return out;
}

/** The loop's first position: somewhere in it, from a seed, not always the top. */
export function startInto(t: LoopSpan, rand: Rand): number {
  const span = (t.loopEnd ?? t.seconds) - (t.loopStart ?? 0);
  return rand() * Math.max(0, span - 2 * SEAM);
}

/** An equal-power fade curve, `out` for a fade out. */
export function seamCurve(out: boolean, n = 32): Float32Array {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    c[i] = Math.cos((out ? x : 1 - x) * Math.PI * 0.5);
  }
  return c;
}

/** Just what a loop voice needs of an audio context (so tests use a fake). */
export interface LoopContext {
  createBufferSource(): AudioBufferSourceNode;
  createGain(): GainNode;
  createBiquadFilter(): BiquadFilterNode;
  createStereoPanner(): StereoPannerNode;
}

/** How far ahead (seconds) the next stretch is scheduled. */
const AHEAD = 3;
/** A stretch due now starts this far past it (seconds), so the audio clock cannot pass its curves. */
const START_AHEAD = 0.05;

/**
 * A musician's sound: a loop played by two alternating sources through its own gain, indoor
 * filter and pan, into the ambience bus. `pump` schedules the stretches; `set` ramps its level.
 */
export class LoopVoice {
  private readonly out: GainNode;
  private readonly pan: StereoPannerNode;
  private readonly filter: BiquadFilterNode | null;
  private readonly rand: Rand;
  private readonly sources: AudioBufferSourceNode[] = [];
  private scheduledTo = -Infinity;
  private next: { at: number; into: number; first: boolean } | null = null;
  /** The level last asked for (the debug hook's listening log reads it). */
  level = 0;
  /** The stretches scheduled so far (the last few), for inspection. */
  readonly played: LoopSegment[] = [];

  constructor(
    private readonly ctx: LoopContext,
    readonly track: Track,
    private readonly buffer: AudioBuffer,
    dest: AudioNode,
    seed: number,
    /** Playback speed, fixed for the voice (a recorded bed's crickets chirp slower on cool nights). */
    readonly rate = 1,
  ) {
    this.rand = seededRand(seed);
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.pan = ctx.createStereoPanner();
    if (track.indoor) {
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = INDOOR_LOWPASS_HZ;
      this.out.connect(this.filter);
      this.filter.connect(this.pan);
    } else {
      this.filter = null;
      this.out.connect(this.pan);
    }
    this.pan.connect(dest);
  }

  /** Schedules stretches until about AHEAD seconds past `now`. */
  pump(now: number): void {
    // A loop too short for a fade in and out (or a rate that is not a speed) would never get ahead.
    const span = ((this.track.loopEnd ?? this.track.seconds) - (this.track.loopStart ?? 0)) / this.rate;
    if (!(span >= 2 * SEAM) || !Number.isFinite(span)) return;
    const from = now + START_AHEAD;
    if (!this.next) this.next = { at: from, into: startInto(this.track, this.rand), first: true };
    while (this.scheduledTo < now + AHEAD) {
      const n = this.next;
      const [seg] = loopSegments(this.track, n.into, n.at, 1, SEAM, this.rate);
      if (!n.first) seg!.fadeIn = SEAM;
      const ends = seg!.start + seg!.duration - SEAM;
      // After a stall (a tab in the background, a long frame) a stretch may be due already, or over:
      // one that is over (or too near its end for a fade in) is skipped, one under way starts just
      // past now, at the matching place in it.
      if (ends - from >= SEAM) {
        const late = from - seg!.start;
        if (late > 0) {
          seg!.start = from;
          seg!.offset += late * this.rate;
          seg!.duration -= late;
        }
        this.schedule(seg!);
      }
      this.scheduledTo = ends;
      this.next = { at: ends, into: 0, first: false };
    }
  }

  private schedule(seg: LoopSegment): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    const g = this.ctx.createGain();
    // The fade-in curve starts at silence itself; the first stretch plays at once, at full. (The
    // `value` setter would put an event at the current time, which a curve over it rejects.)
    if (seg.fadeIn > 0) g.gain.setValueCurveAtTime(seamCurve(false), seg.start, seg.fadeIn);
    else g.gain.setValueAtTime(1, seg.start);
    g.gain.setValueCurveAtTime(seamCurve(true), seg.start + seg.duration - seg.fadeOut, seg.fadeOut);
    src.connect(g);
    g.connect(this.out);
    if (this.rate !== 1) src.playbackRate.value = this.rate;
    src.start(seg.start, seg.offset, seg.duration * this.rate);
    src.stop(seg.start + seg.duration + 0.05);
    this.sources.push(src);
    if (this.sources.length > 4) this.sources.shift();
    this.played.push(seg);
    if (this.played.length > 8) this.played.shift();
  }

  /** Ramps the level to `gain` at audio time `at` (linear, so a timed fade is exact) and eases the side. */
  set(gain: number, pan: number, now: number, at: number): void {
    this.level = gain;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(gain, at);
    this.pan.pan.setTargetAtTime(pan, now, 0.3);
  }

  stop(): void {
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        // Already ended.
      }
      s.disconnect();
    }
    this.out.disconnect();
    this.pan.disconnect();
    this.filter?.disconnect();
  }
}
