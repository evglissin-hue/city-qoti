// The music player (C5G): asks the director what to play, writes it with the composer, and
// schedules the notes a little ahead on the audio clock. A new style at a phase change lets a piece
// near its end finish, or fades it over STYLE_FADE_SECONDS and brings the next in over
// CROSSFADE_SECONDS; otherwise pieces end on their own and the valley is quiet in between.
// Instruments with recordings play them through the sampler; the rest, and any recording that has
// not arrived in time, are synthesized.
import type { SoundBank } from './bank';
import { compose, type Note, type Piece, type Voice } from './composer';
import {
  CROSSFADE_SECONDS,
  FESTIVAL_BREATH_SECONDS,
  FESTIVAL_STYLE_ID,
  choosePiece,
  startDirector,
  stepDirector,
  styleFor,
  type DirectorState,
  type MusicContext,
  type PieceChoice,
} from './director';
import { seededRand, type Rand } from './rng';
import type { SampledVoice, Sampler } from './sampler';
import {
  INSTRUMENT_LEVEL,
  INSTRUMENT_PAN,
  RELEASE,
  SUSTAINED,
  UNPITCHED,
  noteSeconds,
} from './synth/instruments';
import { jobKey, type RenderJob } from './synth/jobs';
import { TRACKS } from './tracks.data';
import { playSeconds, tonicMidi, type Track, type TrackLoader } from './tracks';

/** Seconds of notes scheduled ahead of the clock. */
const LOOKAHEAD = 0.6;
/** A piece with this little left (seconds) finishes when the style changes under it. */
const LET_FINISH = 25;
/** How long a piece takes to bow out when the style changes under it, seconds. */
const STYLE_FADE_SECONDS = 9;
/** Seconds a piece waits for its recordings before the synthesized band stands in for the rest. */
const SAMPLE_WAIT = 8;
/** P7.0: under a live tune the quiet gap is kept at least this long ahead (seconds), under the musicians' MIN_QUIET. */
const LIVE_GAP = 4;
/** How long the evening's music takes to bow out when the festival band begins, seconds. */
const FESTIVAL_FADE_SECONDS = 2.5;
/** Fade at both ends of a recorded track's source, and across a splice, against clicks (seconds). */
const EDGE_FADE = 0.02;
const SPLICE_FADE = 0.03;
/** A recorded set with nothing to splice into fades over this long from its cut (seconds). */
const CUT_FADE_SECONDS = 4;
/**
 * The player's usual level for recorded music, on top of the track's own gain (the manifest matches
 * loudness offline, so it is 1). The recorded path skips the music EQ, which sheds some level.
 */
export const RECORDED_LEVEL = 1;
/** Festival ranks from here on have the crowd clapping (the composed band claps from rank 1). */
const CLAP_RANK = 1;
/** Bars of a phrase and bars from a set's outro downbeat to its final chord. */
const PHRASE_BARS = 8;
const OUTRO_BARS = 2;

/** Each part's level in the band. */
export const VOICE_LEVEL: Record<Voice, number> = {
  lead: 1.2,
  sparkle: 0.35,
  comp: 0.5,
  bass: 0.9,
  pad: 0.6,
  drums: 0.9,
  crowd: 0.6,
};

/** A note's touch: 0 soft, 1 firm, by its velocity. */
export function noteLayer(n: Pick<Note, 'inst' | 'vel'>): number {
  return UNPITCHED.has(n.inst) || n.vel >= 0.5 ? 1 : 0;
}

/** The rendered note a score note plays. */
export function noteJob(n: Pick<Note, 'inst' | 'midi' | 'vel'>): RenderJob {
  return { kind: 'note', inst: n.inst, midi: n.midi, layer: noteLayer(n) };
}

/** How loud a note plays (the touch layer already carries the brightness). */
export function noteGain(n: Pick<Note, 'inst' | 'vel' | 'voice'>): number {
  return n.vel * INSTRUMENT_LEVEL[n.inst] * VOICE_LEVEL[n.voice];
}

/** The loudness a piece is brought to (see `pieceEnergy`). */
const ENERGY_TARGET = 0.12;
/**
 * Per-style offsets in dB on top of the loudness match: night sits low by design, festivals lift,
 * and the afternoon (about 2 dB) and autumn (about 1 dB) measure quiet in the preview, which the
 * estimate does not see.
 */
const STYLE_OFFSET_DB: Record<string, number> = {
  afternoon: 2,
  autumn: 1,
  festival: 2.8,
  night: -2.5,
  'winter-morning': -1,
};
/**
 * How much sound a note makes per unit of gain squared: the mean of its recording's (or synthesized
 * note's) squared samples summed over the note's life, in seconds. Measured over the preview pieces;
 * the recordings differ widely in level (strings and flute are hot, shaker and ride are faint), so a
 * loudness estimate from gains alone would be off by several dB.
 */
const SAMPLE_ENERGY: Partial<Record<string, number>> = {
  accordion: 0.1323,
  bass: 0.0086,
  brush: 0.0033,
  celesta: 0.0225,
  clap: 0.0004,
  clarinet: 0.1308,
  drum: 0.0114,
  epiano: 0.0643,
  fiddle: 0.2313,
  flute: 0.1258,
  glock: 0.0251,
  guitar: 0.0141,
  harp: 0.0209,
  kalimba: 0.0185,
  marimba: 0.0186,
  piano: 0.0327,
  ride: 0.0019,
  shaker: 0.0012,
  strings: 0.1681,
  tambourine: 0.001,
  vibes: 0.0394,
};
/** For a synthesized instrument with no recording to measure. */
const DEFAULT_ENERGY = 0.02;

/** A rough loudness of a piece: the root of the mean sound power its notes make over its length. */
export function pieceEnergy(piece: Pick<Piece, 'notes' | 'seconds'>): number {
  let sum = 0;
  for (const n of piece.notes) {
    const g = noteGain(n);
    sum += g * g * (SAMPLE_ENERGY[n.inst] ?? DEFAULT_ENERGY);
  }
  return Math.sqrt(sum / Math.max(1, piece.seconds));
}

/** The gain a whole piece plays at, so every style lands at about the same loudness. */
export function pieceGain(piece: Pick<Piece, 'notes' | 'seconds' | 'style'>): number {
  const e = pieceEnergy(piece);
  const match = e > 0 ? Math.min(2.2, Math.max(0.4, ENERGY_TARGET / e)) : 1;
  return match * Math.pow(10, (STYLE_OFFSET_DB[piece.style] ?? 0) / 20);
}

/** Where a note sits: the instrument's place, and pianos spread low to high. */
export function notePan(n: Pick<Note, 'inst' | 'midi'>): number {
  // A string section is spread wide: neighboring pitches sit on opposite sides.
  if (n.inst === 'strings') return n.midi % 2 === 0 ? -0.55 : 0.55;
  const spread = n.inst === 'piano' || n.inst === 'epiano' ? (n.midi - 64) / 36 : 0;
  return Math.max(-0.8, Math.min(0.8, INSTRUMENT_PAN[n.inst] + spread));
}

/**
 * When a note's sound is let go: held notes at their end, struck notes may ring a little on.
 * `seconds` is how long its sound lasts (a recording's own length; the synth's by default).
 */
export function noteRelease(
  n: Pick<Note, 'inst' | 'dur' | 'midi'> & { staccato?: boolean },
  seconds = noteSeconds(n.inst, n.midi),
): { at: number; tau: number } {
  // A struck or plucked note rings at least about half a second, unless it is written to stop (P4G:
  // a guitar's chick, a bass's short note), when it ends where it is written.
  const ring = SUSTAINED.has(n.inst) || n.staccato ? n.dur : Math.max(n.dur, Math.min(1.2, seconds) * 0.4);
  return { at: Math.min(ring, seconds), tau: RELEASE[n.inst] / 3 };
}

/** A crowd clap's rendered sound (the four variants the composed band uses). */
function clapJob(variant: number): RenderJob {
  return noteJob({ inst: 'clap', midi: variant, vel: 0.6 });
}

/** The stand-in Piece for a recorded track: no notes, its length and its analysis' key and mode. */
function recordedPiece(style: string, t: Track): Piece {
  return {
    style,
    key: tonicMidi(t.key),
    tempo: t.bpm,
    meter: t.beatsPerBar === 3 ? 3 : 4,
    bars: 0,
    notes: [],
    seconds: playSeconds(t),
    mode: t.mode,
  };
}

interface Playing {
  piece: Piece;
  /** Each note's recording, or null for the synthesized sound. */
  voices: (SampledVoice | null)[];
  style: string;
  start: number;
  next: number;
  out: GainNode;
  /** The crowd's claps in the piece (voice `crowd`) go through their own gain, to the crowd's bus. */
  crowd: GainNode;
  pans: Map<number, StereoPannerNode>;
  /** Audio time its fade ends, once it is fading (its notes are scheduled until then). */
  fadeEnd?: number;
  /** A festival set told to stop: where (seconds into the piece) the written ending begins. */
  endAt?: number;
  /** The ending's notes, from `endAt` on. */
  tail?: Note[];
  tailNext?: number;
  /** M1: a recorded track's state (absent for a composed piece). */
  rec?: RecState;
}

/** What a playing recorded track needs besides the common parts. */
interface RecState {
  track: Track;
  buffer: AudioBuffer;
  /** Every source it started, to stop them when it fades. */
  sources: { src: AudioBufferSourceNode; gain: GainNode }[];
  /** The tracks whose decoded audio it holds (the set and, once spliced, its ending clip). */
  held: Track[];
  /** The crowd's claps, from the beat grid (times from the piece's start), and the next unplayed. */
  claps: Note[];
  clapNext: number;
  /** Seconds the ending lasts after its cut (a spliced outro or clip, or a fade). */
  endLen: number;
}

export class MusicPlayer {
  private director: DirectorState;
  private rand: Rand;
  private playing: Playing | null = null;
  private fading: Playing[] = [];
  /** A chosen piece waiting for its notes to render and its recordings to load. */
  private waiting: {
    choice: PieceChoice;
    piece: Piece;
    voices: (SampledVoice | null)[];
    since: number;
    /** M1: the recorded track this waits for (cleared when a composed piece stands in). */
    track?: Track;
  } | null = null;
  /** The festival band's first set, written and loading before its hour. */
  private ahead: MusicPlayer['waiting'] = null;
  /** Tracks whose decoded audio a playing or fading piece holds, to release when it is done. */
  private held: Track[] = [];
  /**
   * M1: the festival was on at the last update. Its start ends any quiet gap (once), and its set
   * stays loaded between sets.
   */
  private festivalLive = false;
  /** The valley's seed, for the crowd's claps. */
  private seed: number;
  /**
   * P7.0: a live tune is playing from the world (spots.ts): no new piece starts while it lasts, the gap
   * just goes on; a piece already playing keeps its time under the duck. The festival's band ignores it.
   */
  private livePause = false;
  /** The key of the music now or last played (cues are tuned to it). */
  key = 48;
  /** Its mode (cues are rendered in it). */
  mode: 'major' | 'minor' | 'mixolydian' = 'major';

  constructor(
    private readonly ctx: AudioContext,
    private readonly bank: SoundBank,
    private readonly out: AudioNode,
    seed: number,
    private readonly sampler: Sampler | null = null,
    /** Where the crowd's claps go (the music bus when not given). */
    private readonly crowdOut: AudioNode = out,
    /** M1: loads recorded tracks (absent: a recorded choice plays its composed style). */
    private readonly loader: TrackLoader | null = null,
    /** M1: where recorded music goes, past the music EQ and the room (the music bus when not given). */
    private readonly recordedOut: AudioNode = out,
    /** M1: every track, to find a set's ending clip. */
    private readonly tracks: readonly Track[] = TRACKS,
  ) {
    this.director = startDirector(ctx.currentTime);
    this.rand = seededRand(seed);
    this.seed = seed;
  }

  /** Seeds the piece choices from the valley (both seats share it). */
  reseed(seed: number): void {
    this.rand = seededRand(seed);
    this.seed = seed;
  }

  /**
   * M1: while the valley is quiet between pieces, the audio time the next piece is due; null while a
   * piece plays, bows out under the next or waits for its sounds. The town musicians play in here.
   */
  quietUntil(): number | null {
    if (this.playing || this.waiting || this.director.mode !== 'quiet') return null;
    return this.director.until;
  }

  /** P7.0: holds new pieces back while a live tune plays (and lets them go again). */
  hold(on: boolean): void {
    this.livePause = on;
  }

  /** The style playing now, or '' in a quiet gap. */
  get style(): string {
    return this.playing ? this.playing.style : '';
  }

  /** M1: the id of the recorded track playing now, or null. */
  get trackId(): string | null {
    return this.playing?.rec?.track.id ?? null;
  }

  /** M1: whether recorded audio is sounding (playing or fading out). */
  get recorded(): boolean {
    return !!this.playing?.rec || this.fading.some((f) => !!f.rec);
  }

  /**
   * While the festival band plays (its count-in, its dances and its ending): its tempo (beats a
   * minute, a bar being two) and the audio time of the first downbeat. The dance keeps step with it.
   */
  band(): { bpm: number; downbeat: number } | null {
    const p = this.playing;
    if (!p || p.style !== 'festival') return null;
    // A recorded set: its own tempo, and the downbeat the analysis found (counted from where it plays).
    if (p.rec) return { bpm: p.rec.track.bpm, downbeat: p.start + (p.rec.track.downbeat - p.rec.track.lead) };
    return { bpm: p.piece.tempo, downbeat: p.start + (2 * 60) / p.piece.tempo };
  }

  /** Called a few times a second with the valley's hour and season. */
  update(hour: number, season: number, ctx?: MusicContext): void {
    const now = this.ctx.currentTime;
    const want = styleFor(hour, season, ctx).id;
    const wasLive = this.festivalLive;
    this.festivalLive = want === 'festival';
    // P4G: the festival's band. When it begins, whatever else is playing bows out at once (a short
    // real fade, with its notes scheduled to the end of it) and any quiet gap is cancelled, so the
    // band is on within a couple of seconds and nothing plays over it. When the festival is over the
    // band finishes the part it is in and plays its written ending; no new set begins.
    if (want === 'festival') {
      if (this.playing && this.playing.style !== 'festival') {
        this.fadeOut(this.playing, now, FESTIVAL_FADE_SECONDS);
        this.playing = null;
        this.director.mode = 'quiet';
        this.director.until = now;
      } else if (!this.playing && !wasLive) {
        // M1: a quiet gap the evening left open ends too, so the band never waits it out.
        this.director.mode = 'quiet';
        this.director.until = Math.min(this.director.until, now);
      }
    } else {
      if (this.playing?.style === 'festival' && this.playing.endAt === undefined)
        this.startEnding(this.playing, now);
    }
    // A piece chosen for an hour that has since turned is dropped before it starts, not cut 100 ms
    // after it does.
    if (this.waiting && this.waiting.piece.style !== want) {
      this.waiting = null;
      this.director.mode = 'quiet';
      this.director.until = now;
    }
    // The hour turned to a new style. Playtest round five ("the music stops abruptly"): a piece
    // near its end plays out; a longer one bows out over a slow fade, then the new style begins.
    const left = this.playing ? this.playing.start + this.playing.piece.seconds - now : 0;
    if (
      this.playing &&
      !this.playing.rec && // a recorded piece plays to its end; only the festival's start fades it
      this.playing.style !== 'festival' &&
      left > LET_FINISH &&
      want !== this.playing.style &&
      !this.waiting
    ) {
      this.fadeOut(this.playing, now, STYLE_FADE_SECONDS);
      this.playing = null;
      this.director.mode = 'quiet';
      this.director.until = now + STYLE_FADE_SECONDS / 2;
    }
    if (
      this.playing &&
      this.playing.endAt === undefined &&
      now > this.playing.start + this.playing.piece.seconds
    )
      this.playing = null;
    if (
      this.playing?.endAt !== undefined &&
      now > this.playing.start + this.playing.endAt + this.endingSeconds(this.playing)
    )
      this.playing = null;
    // The festival band's first set is written and its sounds asked for a couple of hours ahead, so
    // it is ready the moment 18:00 comes.
    if (ctx?.festivalSoon && !ctx.festival && !this.ahead) {
      const choice = choosePiece(
        styleFor(18, season, { ...ctx, festival: true }),
        this.rand,
        this.director.recent,
        ctx,
        this.tracks,
        this.director.recentTracks,
      );
      this.ahead = this.prepare(choice, now);
    } else if (!ctx?.festivalSoon && !ctx?.festival && this.ahead) this.ahead = null;
    if (!this.waiting && want === 'festival' && this.ahead) {
      // A recorded set keeps the time it has been waiting, so one that never arrived gives way at once.
      this.waiting = { ...this.ahead, since: this.ahead.track ? this.ahead.since : now };
      this.ahead = null;
      this.director.mode = 'playing';
      this.director.until = now + this.waiting.piece.seconds;
    }
    // P7.0: under a live tune the gap lasts (a short rolling gap, so no musician starts in it either).
    const paused = this.livePause && want !== 'festival';
    if (paused && !this.playing && this.director.mode === 'quiet')
      this.director.until = Math.max(this.director.until, now + LIVE_GAP);
    if (!this.waiting && !paused) {
      const choice = stepDirector(
        this.director,
        now,
        hour,
        season,
        this.rand,
        (c) => (c.track && this.loader ? playSeconds(c.track) : compose(c).seconds),
        ctx,
        this.tracks,
      );
      if (choice) this.waiting = this.prepare(choice, now);
    }
    // A recorded piece that has not arrived in time, or never will, gives way to a composed one.
    if (this.waiting?.track && this.loader) {
      const t = this.waiting.track;
      if (!this.loader.get(t) && (this.loader.failed(t) || now - this.waiting.since > SAMPLE_WAIT))
        this.waiting = this.composedStandIn(this.waiting, now);
    }
    if (this.waiting && !paused && this.ready(this.waiting, now)) {
      const w = this.waiting;
      this.waiting = null;
      this.playing = this.begin(w, now + 0.1);
      // The festival set loaded ahead has not been through the director's step: note it as played.
      if (w.track && this.director.recentTracks.at(-1) !== w.track.id)
        this.director.recentTracks = [...this.director.recentTracks, w.track.id].slice(-2);
      this.key = this.playing.piece.key;
      this.mode = this.playing.piece.mode ?? 'major';
      // The director's clock starts when the sound does.
      this.director.until = this.playing.start + this.playing.piece.seconds;
    }
    if (this.playing) this.schedule(this.playing, now);
    // A fading piece keeps playing its notes under the fade, so it dies away instead of stopping.
    for (const f of this.fading) this.schedule(f, now);
    this.fading = this.fading.filter((p) => now < (p.fadeEnd ?? 0) && p.out.gain.value > 0.001);
    this.releaseSpent();
  }

  /** Lets go of recorded audio no piece plays, fades, waits for or has ahead any more. */
  private releaseSpent(): void {
    if (this.held.length === 0 || !this.loader) return;
    const inUse = new Set<string>();
    const use = (t?: Track): void => {
      if (t) inUse.add(t.id);
    };
    for (const p of [this.playing, ...this.fading]) for (const t of p?.rec?.held ?? []) use(t);
    use(this.waiting?.track);
    use(this.ahead?.track);
    this.held = this.held.filter((t) => {
      if (inUse.has(t.id)) return true;
      // Each rank has one set, so the next one is this file again: no fetch and decode in the breath.
      if (this.festivalLive && t.kind === 'festival') return true;
      this.loader!.release(t);
      return false;
    });
  }

  /** The recorded choice's own style, written by the composer, standing in for a file that is not here. */
  private composedStandIn(
    w: NonNullable<MusicPlayer['waiting']>,
    now: number,
  ): NonNullable<MusicPlayer['waiting']> {
    // The file keeps loading for next time. The wait already served counts, so the synth fills in at once.
    return { ...this.prepare({ ...w.choice, track: undefined }, now), since: w.since };
  }

  /** Writes a piece and asks for every sound it needs (a recorded choice asks for its file instead). */
  private prepare(choice: PieceChoice, now: number): NonNullable<MusicPlayer['waiting']> {
    if (choice.track && this.loader) {
      const track = choice.track;
      this.loader.want(track);
      // A set's ending clip loads with it, so the splice is ready by the cut.
      const clip = this.endingClip(track);
      if (clip) this.loader.want(clip);
      // The crowd's claps are rendered ahead of the festival.
      if (track.kind === 'festival') for (let v = 1; v <= 4; v++) this.bank.want(clapJob(v));
      return {
        choice,
        piece: recordedPiece(choice.style.id, track),
        voices: [],
        since: now,
        track,
      };
    }
    const piece = compose(choice);
    const voices = piece.notes.map((n) => this.sampler?.pick(n.inst, n.midi, noteLayer(n)) ?? null);
    piece.notes.forEach((n, i) => {
      const v = voices[i];
      if (v) this.sampler!.want(v.file);
      else this.bank.want(noteJob(n));
    });
    return { choice, piece, voices, since: now };
  }

  /** How long a festival set's ending lasts. */
  private endingSeconds(p: Playing): number {
    return p.rec ? p.rec.endLen : (p.piece.ending?.seconds ?? 0);
  }

  /**
   * The festival is over: the set plays on to the end of the part it is in, then its written ending
   * (a run, a drum roll, a held chord); the next music comes after a breath.
   */
  private startEnding(p: Playing, now: number): void {
    if (p.rec) return this.startRecordedEnding(p, p.rec, now);
    const piece = p.piece;
    const ending = piece.ending;
    // Notes up to LOOKAHEAD past now are already on the clock, so the ending starts after those.
    const rel = now - p.start + LOOKAHEAD + 0.05;
    const naturalEnd = piece.seconds - (ending?.seconds ?? 0);
    const cut = (piece.cuts ?? []).find((c) => c >= rel) ?? naturalEnd;
    p.endAt = Math.max(rel, Math.min(cut, naturalEnd));
    if (cut >= naturalEnd || !ending) {
      // The set's own ending is in its notes: nothing to splice.
      p.endAt = naturalEnd;
      p.tail = [];
    } else p.tail = ending.notes.map((n) => ({ ...n, time: n.time + p.endAt! }));
    p.tailNext = 0;
    this.director.mode = 'quiet';
    this.director.until = p.start + p.endAt + (ending?.seconds ?? 0) + FESTIVAL_BREATH_SECONDS;
  }

  /**
   * A recorded set's ending (Direction 6). It plays on to its next cut (at least the lookahead
   * ahead), then at the cut's audio time the running source fades out over 30 ms and the ending
   * starts: the set's own outro (a second source of the same buffer from `outro`) or its ending
   * clip (from its downbeat), so the ending's downbeat lands on the cut's beat. With neither, the
   * set fades over 4 s from the cut; past the last cut it plays to its own end. The crowd claps
   * stop at the cut, and one clap lands on the ending's final downbeat.
   */
  private startRecordedEnding(p: Playing, rec: RecState, now: number): void {
    const t = rec.track;
    const rel = now - p.start + LOOKAHEAD + 0.05;
    const own = p.piece.seconds;
    const cut = (t.cuts ?? []).map((c) => c - t.lead).find((c) => c >= rel);
    const clip = this.endingClip(t);
    const clipBuffer = clip ? this.loader?.get(clip) : undefined;
    const outroRel = t.outro === undefined ? undefined : t.outro - t.lead;
    const bar = (60 / t.bpm) * t.beatsPerBar;
    let endAt = own;
    let endLen = 0;
    // Where the ending's final downbeat falls (a clap lands on it), from the piece's start.
    let final: number | undefined = outroRel === undefined ? undefined : outroRel + OUTRO_BARS * bar;
    if (cut !== undefined && outroRel !== undefined && cut < outroRel) {
      // Splice into the set's own outro: its downbeat lands on the cut's beat.
      endAt = cut;
      endLen = t.tail - t.outro!;
      this.splice(p, rec, t, p.start + cut, t.outro!, 1, endLen, rec.buffer);
      final = cut + OUTRO_BARS * bar;
    } else if (cut !== undefined && outroRel === undefined && clip && clipBuffer) {
      endAt = cut;
      endLen = clip.tail - clip.downbeat;
      this.splice(p, rec, clip, p.start + cut, clip.downbeat, clip.gain / t.gain, endLen, clipBuffer);
      final = cut + OUTRO_BARS * clip.beatsPerBar * (60 / clip.bpm);
    } else if (cut !== undefined && outroRel === undefined && cut + CUT_FADE_SECONDS < own) {
      // Nothing to splice into (or the ending clip has not loaded): fade from the cut.
      endAt = cut;
      endLen = CUT_FADE_SECONDS;
      const main = rec.sources[0]!;
      const at = p.start + cut;
      main.gain.gain.cancelScheduledValues(at);
      main.gain.gain.setValueAtTime(1, at);
      main.gain.gain.linearRampToValueAtTime(0, at + CUT_FADE_SECONDS);
      try {
        main.src.stop(at + CUT_FADE_SECONDS + 0.05);
      } catch {
        /* it is faded to silence anyway */
      }
      final = undefined;
    }
    rec.endLen = endLen;
    p.endAt = endAt;
    // No claps from the cut on; one lands on the ending's final downbeat.
    if (rec.claps.length > 0) {
      // Past the last cut the set plays on to its own outro: its claps stop at the final downbeat too.
      rec.claps = rec.claps.filter((c) => c.time < Math.min(endAt, final ?? endAt));
      if (final !== undefined) {
        rec.claps.push({ time: final, dur: 0.2, midi: 1, inst: 'clap', voice: 'crowd', vel: 0.8 });
        rec.claps.sort((x, y) => x.time - y.time);
      }
    }
    this.director.mode = 'quiet';
    this.director.until = p.start + endAt + endLen + FESTIVAL_BREATH_SECONDS;
  }

  /** Cuts the running source at `at` and starts `from` (offset `offset`) in its place. */
  private splice(
    p: Playing,
    rec: RecState,
    from: Track,
    at: number,
    offset: number,
    level: number,
    length: number,
    buffer: AudioBuffer,
  ): void {
    const main = rec.sources[0]!;
    main.gain.gain.cancelScheduledValues(at);
    main.gain.gain.setValueAtTime(1, at);
    main.gain.gain.linearRampToValueAtTime(0, at + SPLICE_FADE);
    // A second stop on a source that has one scheduled is allowed; older WebKit threw. Not mid-splice.
    try {
      main.src.stop(at + SPLICE_FADE + 0.05);
    } catch {
      /* it ends at its fade anyway */
    }
    const next = this.recordedSource(buffer, p.out, at, offset, SPLICE_FADE, level);
    const end = at + length;
    next.gain.gain.setValueAtTime(level, end - EDGE_FADE);
    next.gain.gain.linearRampToValueAtTime(0, end);
    next.src.stop(end + 0.05);
    rec.sources.push(next);
    if (!rec.held.some((t) => t.id === from.id)) {
      rec.held.push(from);
      if (!this.held.some((t) => t.id === from.id)) this.held.push(from);
    }
  }

  /** Stops everything (the tab closed or the engine was torn down). */
  stop(): void {
    const now = this.ctx.currentTime;
    if (this.playing) this.fadeOut(this.playing, now, 0.3);
    this.playing = null;
  }

  /**
   * Whether every note has its sound: its recording, or its synthesized note when it has none (or
   * when the recording failed, or has kept the piece waiting too long, which hands it to the synth).
   */
  private ready(w: NonNullable<MusicPlayer['waiting']>, now: number): boolean {
    if (w.track) {
      if (this.loader!.get(w.track)) return true;
      // Evicted or not yet asked for: ask again (the loader ignores a file it already has coming).
      this.loader!.want(w.track);
      return false;
    }
    const late = now - w.since > SAMPLE_WAIT;
    let ok = true;
    w.piece.notes.forEach((n, i) => {
      const v = w.voices[i];
      if (v && this.sampler!.has(v.file)) return;
      if (v && !late && this.sampler!.pick(n.inst, n.midi, noteLayer(n))) {
        ok = false;
        return;
      }
      if (v) w.voices[i] = null;
      if (!this.bank.has(this.bank.want(noteJob(n)))) ok = false;
    });
    return ok;
  }

  private begin(w: NonNullable<MusicPlayer['waiting']>, start: number): Playing {
    const { piece, voices } = w;
    if (w.track) return this.beginRecorded(w.track, w.choice, piece, start);
    const out = this.ctx.createGain();
    const crowd = this.ctx.createGain();
    // The festival band comes in at once (the evening's music is already bowing out under it).
    const ramp = piece.style === FESTIVAL_STYLE_ID ? 0.4 : this.fading.length ? CROSSFADE_SECONDS : 0.05;
    for (const g of [out, crowd]) {
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(pieceGain(piece), start + ramp);
    }
    out.connect(this.out);
    crowd.connect(this.crowdOut);
    return { piece, voices, style: piece.style, start, next: 0, out, crowd, pans: new Map() };
  }

  /** The ending clip a set splices into, when it has one the loader can load. */
  private endingClip(t: Track): Track | undefined {
    return t.ending ? this.tracks.find((x) => x.id === t.ending) : undefined;
  }

  /**
   * Plays a recorded track from its lead to its tail through its own gain, to the recorded output
   * (past the music EQ and the room). The crowd's claps, for a festival set from a village up, are
   * scheduled from the beat grid.
   */
  private beginRecorded(track: Track, choice: PieceChoice, piece: Piece, start: number): Playing {
    const buffer = this.loader!.get(track)!;
    const out = this.ctx.createGain();
    const crowd = this.ctx.createGain();
    const festival = piece.style === FESTIVAL_STYLE_ID;
    const level = track.gain * RECORDED_LEVEL;
    const ramp = festival ? 0.4 : this.fading.length ? CROSSFADE_SECONDS : 0.05;
    for (const g of [out, crowd]) {
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(level, start + ramp);
    }
    out.connect(this.recordedOut);
    crowd.connect(this.crowdOut);
    const end = start + piece.seconds;
    const play = this.recordedSource(buffer, out, start, track.lead, EDGE_FADE, 1);
    play.gain.gain.setValueAtTime(1, end - EDGE_FADE);
    play.gain.gain.linearRampToValueAtTime(0, end);
    play.src.stop(end + 0.05);
    const rank = choice.ensemble ?? track.ranks?.[0] ?? 0;
    const claps = festival && rank >= CLAP_RANK ? this.clapsFor(track, piece.seconds) : [];
    if (!this.held.some((t) => t.id === track.id)) this.held.push(track);
    return {
      piece,
      voices: [],
      style: piece.style,
      start,
      next: 0,
      out,
      crowd,
      pans: new Map(),
      rec: { track, buffer, sources: [play], held: [track], claps, clapNext: 0, endLen: 0 },
    };
  }

  /** A source of a track's buffer, from `offset`, with a short fade in. */
  private recordedSource(
    buffer: AudioBuffer,
    to: AudioNode,
    at: number,
    offset: number,
    fade: number,
    level: number,
  ): { src: AudioBufferSourceNode; gain: GainNode } {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + fade);
    src.connect(gain);
    gain.connect(to);
    src.start(at, offset);
    return { src, gain };
  }

  /**
   * The crowd's claps for a recorded set: on each beat of every other 8-bar phrase (the second,
   * fourth, ... from the first downbeat), with a little variety in touch and sound.
   */
  private clapsFor(track: Track, seconds: number): Note[] {
    let k = 0;
    for (const c of track.id) k = (k * 31 + c.charCodeAt(0)) | 0;
    const rand = seededRand(this.seed + 977 + k);
    // A manifest whose beat never advances claps nothing (the loop below would not end).
    if (!(track.bpm > 0 && Number.isFinite(track.bpm) && track.beatsPerBar >= 1)) return [];
    const beat = 60 / track.bpm;
    const first = track.downbeat - track.lead;
    const perPhrase = PHRASE_BARS * track.beatsPerBar;
    // The band stops on the outro's final downbeat: no claps over the ring-out after it.
    const final =
      track.outro === undefined ? seconds : track.outro - track.lead + OUTRO_BARS * beat * track.beatsPerBar;
    const end = Math.min(seconds, final);
    const claps: Note[] = [];
    for (let phrase = 1; ; phrase += 2) {
      const from = first + phrase * perPhrase * beat;
      if (from >= end) break;
      for (let j = 0; j < perPhrase; j++) {
        const time = from + j * beat;
        if (time > end + 1e-6) break;
        claps.push({
          time,
          dur: 0.2,
          midi: 1 + Math.floor(rand() * 4),
          inst: 'clap',
          voice: 'crowd',
          vel: 0.45 + rand() * 0.2,
        });
      }
    }
    return claps;
  }

  private fadeOut(p: Playing, now: number, seconds = CROSSFADE_SECONDS): void {
    for (const g of [p.out, p.crowd]) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(0, now + seconds);
    }
    p.fadeEnd = now + seconds;
    // Its notes keep being scheduled until the fade ends (see `update`), so it dies away.
    this.fading.push(p);
    setTimeout(
      () => {
        p.out.disconnect();
        p.crowd.disconnect();
        for (const s of p.rec?.sources ?? []) {
          try {
            s.src.stop();
          } catch {
            /* already stopped or scheduled to stop */
          }
        }
      },
      (seconds + 0.5) * 1000,
    );
  }

  private schedule(p: Playing, now: number): void {
    const notes = p.piece.notes;
    // A set told to stop plays only up to its cut; one at its own ending plays its notes to the end.
    const stop = p.tail?.length ? p.endAt : undefined;
    while (p.next < notes.length) {
      const n = notes[p.next]!;
      if (stop !== undefined && n.time >= stop - 1e-6) break;
      const at = p.start + n.time;
      if (at > now + LOOKAHEAD) break;
      if (p.fadeEnd !== undefined && at >= p.fadeEnd) break;
      p.next++;
      if (at < now - 0.05) continue;
      this.playNote(p, n, p.voices[p.next - 1] ?? null, at);
    }
    // A recorded set's claps, on its beat grid.
    const rec = p.rec;
    if (rec) {
      while (rec.clapNext < rec.claps.length) {
        const n = rec.claps[rec.clapNext]!;
        const at = p.start + n.time;
        if (at > now + LOOKAHEAD) break;
        if (p.fadeEnd !== undefined && at >= p.fadeEnd) break;
        rec.clapNext++;
        if (at < now - 0.05) continue;
        this.playNote(p, n, null, at);
      }
      return;
    }
    // A festival set's ending, from where the band was told to stop (its notes are the same
    // instruments and pitches as the set's own last bar, so their sounds are loaded).
    if (p.tail && p.tailNext !== undefined) {
      while (p.tailNext < p.tail.length) {
        const n = p.tail[p.tailNext]!;
        const at = p.start + n.time;
        if (at > now + LOOKAHEAD) break;
        p.tailNext++;
        if (at < now - 0.05) continue;
        const v = this.sampler?.pick(n.inst, n.midi, noteLayer(n)) ?? null;
        this.playNote(p, n, v && this.sampler!.has(v.file) ? v : null, at);
      }
    }
  }

  /** One panner per position, shared by the notes that sit there. */
  private panner(p: Playing, pan: number, crowd: boolean): StereoPannerNode {
    const key = Math.round(pan * 20) + (crowd ? 1000 : 0);
    let node = p.pans.get(key);
    if (!node) {
      node = this.ctx.createStereoPanner();
      node.pan.value = Math.round(pan * 20) / 20;
      node.connect(crowd ? p.crowd : p.out);
      p.pans.set(key, node);
    }
    return node;
  }

  private playNote(p: Playing, n: Note, voice: SampledVoice | null, at: number): void {
    const buffer = voice ? this.sampler!.get(voice.file) : this.bank.get(jobKey(noteJob(n)));
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const rate = voice?.rate ?? 1;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    const t = Math.max(this.ctx.currentTime, at);
    g.gain.setValueAtTime(noteGain(n) * (voice?.gain ?? 1), t);
    const length = buffer.duration / rate;
    const rel = voice ? noteRelease(n, length) : noteRelease(n);
    g.gain.setTargetAtTime(0, t + rel.at, rel.tau);
    src.connect(g).connect(this.panner(p, notePan(n), n.voice === 'crowd'));
    src.start(t);
    src.stop(Math.min(t + length, t + rel.at + rel.tau * 8));
  }
}
