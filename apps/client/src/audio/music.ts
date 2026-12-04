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

/** Seconds of notes scheduled ahead of the clock. */
const LOOKAHEAD = 0.6;
/** A piece with this little left (seconds) finishes when the style changes under it. */
const LET_FINISH = 25;
/** How long a piece takes to bow out when the style changes under it, seconds. */
const STYLE_FADE_SECONDS = 9;
/** Seconds a piece waits for its recordings before the synthesized band stands in for the rest. */
const SAMPLE_WAIT = 8;
/** How long the evening's music takes to bow out when the festival band begins, seconds. */
const FESTIVAL_FADE_SECONDS = 2.5;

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
  } | null = null;
  /** The festival band's first set, written and loading before its hour. */
  private ahead: MusicPlayer['waiting'] = null;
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
  ) {
    this.director = startDirector(ctx.currentTime);
    this.rand = seededRand(seed);
  }

  /** Seeds the piece choices from the valley (both seats share it). */
  reseed(seed: number): void {
    this.rand = seededRand(seed);
  }

  /**
   * M1: while the valley is quiet between pieces, the audio time the next piece is due; null while a
   * piece plays, bows out under the next or waits for its sounds. The town musicians play in here.
   */
  quietUntil(): number | null {
    if (this.playing || this.waiting || this.director.mode !== 'quiet') return null;
    return this.director.until;
  }

  /** The style playing now, or '' in a quiet gap. */
  get style(): string {
    return this.playing ? this.playing.style : '';
  }

  /**
   * While the festival band plays (its count-in, its dances and its ending): its tempo (beats a
   * minute, a bar being two) and the audio time of the first downbeat. The dance keeps step with it.
   */
  band(): { bpm: number; downbeat: number } | null {
    const p = this.playing;
    if (!p || p.style !== 'festival') return null;
    return { bpm: p.piece.tempo, downbeat: p.start + (2 * 60) / p.piece.tempo };
  }

  /** Called a few times a second with the valley's hour and season. */
  update(hour: number, season: number, ctx?: MusicContext): void {
    const now = this.ctx.currentTime;
    const want = styleFor(hour, season, ctx).id;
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
      }
    } else if (this.playing?.style === 'festival' && this.playing.endAt === undefined) {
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
    if (this.playing && now > this.playing.start + this.playing.piece.seconds) this.playing = null;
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
      );
      this.ahead = this.prepare(choice, now);
    } else if (!ctx?.festivalSoon && !ctx?.festival && this.ahead) this.ahead = null;
    if (!this.waiting && want === 'festival' && this.ahead) {
      this.waiting = { ...this.ahead, since: now };
      this.ahead = null;
      this.director.mode = 'playing';
      this.director.until = now + this.waiting.piece.seconds;
    }
    if (!this.waiting) {
      const choice = stepDirector(
        this.director,
        now,
        hour,
        season,
        this.rand,
        (c) => compose(c).seconds,
        ctx,
      );
      if (choice) this.waiting = this.prepare(choice, now);
    }
    if (this.waiting && this.ready(this.waiting, now)) {
      const { piece, voices } = this.waiting;
      this.waiting = null;
      this.playing = this.begin(piece, voices, now + 0.1);
      this.key = piece.key;
      this.mode = piece.mode ?? 'major';
      // The director's clock starts when the sound does.
      this.director.until = this.playing.start + piece.seconds;
    }
    if (this.playing) this.schedule(this.playing, now);
    // A fading piece keeps playing its notes under the fade, so it dies away instead of stopping.
    for (const f of this.fading) this.schedule(f, now);
    this.fading = this.fading.filter((p) => now < (p.fadeEnd ?? 0) && p.out.gain.value > 0.001);
  }

  /** Writes a piece and asks for every sound it needs. */
  private prepare(choice: PieceChoice, now: number): NonNullable<MusicPlayer['waiting']> {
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
    return p.piece.ending?.seconds ?? 0;
  }

  /**
   * The festival is over: the set plays on to the end of the part it is in, then its written ending
   * (a run, a drum roll, a held chord); the next music comes after a breath.
   */
  private startEnding(p: Playing, now: number): void {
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

  private begin(piece: Piece, voices: (SampledVoice | null)[], start: number): Playing {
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
