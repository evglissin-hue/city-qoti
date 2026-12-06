// Recorded sounds (M1, task E5): the ambience beds and the untuned cues that have a recording stand in
// for their synthesized versions, at the synth's loudness, and the synth stays as the fallback. This
// file is the loader (fetch and decode once at the synth's rate, scale by the manifest's gain once,
// so the play paths keep their levels), the lookup, and the bed player that decides, level by level,
// whether the recording or the synth plays. docs/build/cycle-m1-old-age-music.md, the recorded sounds.
import type { SoundCueId } from './api';
import type { EmitterLevel } from './ambience';
import { LoopVoice, type LoopContext } from './musicians';
import { RENDER_RATE } from './synth/dsp';
import { TUNED_CUES } from './synth/cues';
import { TRACKS } from './tracks.data';
import { trackUrl, type Era, type Track } from './tracks';

/** Beds decoded at once (the ambience voice cap; a 30 s bed is about 4 MB at 32 kHz mono). */
export const MAX_BEDS = 8;
/** Seconds a bed waits for its recording before the synth loop plays in its place. */
export const BED_WAIT = 3;
/** Seconds a bed voice fades out for before it is let go (the ambience's own fade). */
const FADE = 0.3;
const DROP_AFTER = 3;

/** How loud each firework sound plays (a gain on its cue, before distance): none louder than the band. */
export const FIREWORK_GAIN: Partial<Record<SoundCueId, number>> = {
  'firework-crackle': 0.16,
  'firework-launch': 0.12,
  'firework-thump': 0.3,
};

/** The engine's gain for a cue: what `cue()` and `cueAt()` play it at, before distance. */
export function shotGain(id: SoundCueId): number {
  if (FIREWORK_GAIN[id] !== undefined) return FIREWORK_GAIN[id]!;
  return id === 'bell' || id === 'raid-horn' || id === 'thunder' ? 0.8 : 0.4;
}

/** The cues that follow the music's key and mode stay synthesized; every other one may be recorded. */
export const isUntuned = (id: SoundCueId): boolean => !TUNED_CUES.has(id);

/**
 * The recording that stands in for a synth sound (an ambience id for a bed, a cue id for a shot): the
 * valley's era first, then any era's, or none. Only Old Age recordings exist, so they serve every
 * era until an era brings its own.
 */
export function soundFor(
  id: string,
  era: Era,
  kind: 'bed' | 'shot',
  tracks: readonly Track[] = TRACKS,
): Track | undefined {
  let any: Track | undefined;
  for (const t of tracks) {
    if (t.kind !== kind || t.sound !== id) continue;
    if (t.era === era) return t;
    any ??= t;
  }
  return any;
}

type Fetcher = (url: string) => Promise<ArrayBuffer>;
type Decoder = (data: ArrayBuffer) => Promise<AudioBuffer>;

const fetchBytes: Fetcher = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.arrayBuffer();
};

/** Decodes at the synth's rate, mono, where an OfflineAudioContext exists, else on the live context. */
export function soundDecoder(ctx: BaseAudioContext): Decoder {
  return (data) => {
    if (typeof OfflineAudioContext !== 'undefined') {
      try {
        return new OfflineAudioContext(1, 1, RENDER_RATE).decodeAudioData(data);
      } catch {
        // Fall through to the live context.
      }
    }
    return ctx.decodeAudioData(data);
  };
}

/** What the bed player needs of a loader (so tests use a fake). */
export interface SoundSource {
  want(t: Track): void;
  get(t: Track): AudioBuffer | undefined;
  failed(t: Track): boolean;
  /** Lets the oldest decoded beds go beyond MAX_BEDS, never one in `keep`. */
  trim(keep: ReadonlySet<string>): void;
}

/**
 * Loads and decodes the recorded sounds, once each, at 32 kHz mono, and scales each by its manifest
 * gain once, in place, so the play paths use the cue's and the level's own gains as before. The
 * shots stay for the session (10 of them, about 3 MB); the beds are least recently used out beyond
 * MAX_BEDS. A file that fails is marked failed for the session and the synth plays instead.
 */
export class SoundLoader implements SoundSource {
  /** Insertion order is recency: `get` moves a bed to the end. */
  private readonly beds = new Map<string, AudioBuffer>();
  private readonly shots = new Map<string, AudioBuffer>();
  private readonly loading = new Set<string>();
  private readonly bad = new Set<string>();
  private keep: ReadonlySet<string> = new Set();

  constructor(
    ctx: BaseAudioContext,
    private readonly fetchSound: Fetcher = fetchBytes,
    private readonly decode: Decoder = soundDecoder(ctx),
  ) {}

  want(t: Track): void {
    if (this.has(t) || this.loading.has(t.id) || this.bad.has(t.id)) return;
    this.loading.add(t.id);
    this.fetchSound(trackUrl(t))
      .then((data) => this.decode(data))
      .then((b) => this.store(t, b))
      .catch(() => this.bad.add(t.id))
      .finally(() => this.loading.delete(t.id));
  }

  get(t: Track): AudioBuffer | undefined {
    if (t.kind === 'shot') return this.shots.get(t.id);
    const b = this.beds.get(t.id);
    if (b) {
      this.beds.delete(t.id);
      this.beds.set(t.id, b);
    }
    return b;
  }

  failed(t: Track): boolean {
    return this.bad.has(t.id);
  }

  trim(keep: ReadonlySet<string>): void {
    this.keep = keep;
    this.evict();
  }

  /** How many beds are decoded now (the memory budget). */
  get decodedBeds(): number {
    return this.beds.size;
  }

  /** The ids of the shots decoded and ready, sorted (for inspection). */
  get readyShots(): string[] {
    return [...this.shots.keys()].sort();
  }

  private has(t: Track): boolean {
    return (t.kind === 'shot' ? this.shots : this.beds).has(t.id);
  }

  private store(t: Track, b: AudioBuffer): void {
    if (t.gain !== 1) {
      // Every channel: a decoder may hand mono back as two.
      for (let c = 0; c < b.numberOfChannels; c++) {
        const d = b.getChannelData(c);
        for (let i = 0; i < d.length; i++) d[i] = d[i]! * t.gain;
      }
    }
    (t.kind === 'shot' ? this.shots : this.beds).set(t.id, b);
    // The bed that just arrived stays, even over the cap (the levels still playing are all kept):
    // evicting it would have the next mix fetch and decode it again. The next trim sets it right.
    this.evict(t.id);
  }

  private evict(spare?: string): void {
    for (const id of [...this.beds.keys()]) {
      if (this.beds.size <= MAX_BEDS) break;
      if (id !== spare && !this.keep.has(id)) this.beds.delete(id);
    }
  }
}

/** What a level plays as: its recording, its synth loop, or nothing yet (the recording is on its way). */
export type BedWay = 'recorded' | 'synth' | 'wait';

interface BedVoice {
  voice: LoopVoice;
  rate: number;
  pan: number;
  quietSince: number;
}

/**
 * The beds that play as recordings. Each mix the engine asks `step` about every ambience level: the
 * answer says whether the recording plays it (its `LoopVoice` is set to the level's gain and pan),
 * the synth loop does (no recording, a failed file, or `BED_WAIT` passed with the file still on its
 * way), or nothing yet. `settle` fades the voices whose levels are gone. A recording that arrives
 * while the synth plays takes over: the engine fades the synth voice out the usual way (it is no
 * longer heard) while the recording fades in. A new rate (the crickets chirp slower on cool nights)
 * starts a fresh voice and fades the old one.
 */
export class BedPlayer {
  private readonly voices = new Map<string, BedVoice>();
  private readonly retiring: { voice: LoopVoice; since: number }[] = [];
  /** When each level was first told to wait, audio time. */
  private readonly asked = new Map<string, number>();
  private count = 0;

  constructor(
    private readonly ctx: LoopContext,
    private readonly loader: SoundSource,
    private readonly dest: AudioNode,
    private readonly seed: number,
    private readonly tracks: readonly Track[] = TRACKS,
  ) {}

  /** Decides one level at audio time `now` and, when a recording plays it, sets its voice up to `at`. */
  step(lv: EmitterLevel, era: Era, now: number, at: number): BedWay {
    const t = soundFor(lv.id, era, 'bed', this.tracks);
    if (!t) return 'synth';
    this.loader.want(t);
    const rate = lv.rate ?? 1;
    let cur = this.voices.get(lv.id);
    if (cur && cur.rate !== rate) {
      this.retire(cur, now, at);
      this.voices.delete(lv.id);
      cur = undefined;
    }
    if (!cur) {
      const buffer = this.loader.get(t);
      if (!buffer) {
        if (this.loader.failed(t)) return 'synth';
        const since = this.asked.get(lv.id) ?? now;
        this.asked.set(lv.id, since);
        return now - since >= BED_WAIT ? 'synth' : 'wait';
      }
      this.asked.delete(lv.id);
      const voice = new LoopVoice(this.ctx, t, buffer, this.dest, this.seed + 17 * this.count++, rate);
      cur = { voice, rate, pan: lv.pan, quietSince: -1 };
      this.voices.set(lv.id, cur);
    }
    cur.quietSince = -1;
    cur.pan = lv.pan;
    cur.voice.pump(now);
    cur.voice.set(lv.gain, lv.pan, now, at);
    return 'recorded';
  }

  /** Whether a recording plays this id now. */
  plays(id: string): boolean {
    return this.voices.has(id);
  }

  /**
   * Fades the voices whose levels are gone (`present` holds the ids of this mix's levels), lets go of
   * those quiet for a few seconds and of the retired ones, forgets waits for levels that left, and
   * lets the loader trim the beds it keeps.
   */
  settle(present: ReadonlySet<string>, now: number): void {
    for (const [id, v] of this.voices) {
      if (present.has(id)) continue;
      if (v.quietSince < 0) {
        v.quietSince = now;
        v.voice.set(0, v.pan, now, now + FADE);
      } else if (now - v.quietSince > DROP_AFTER) {
        v.voice.stop();
        this.voices.delete(id);
      }
    }
    for (let i = this.retiring.length - 1; i >= 0; i--) {
      if (now - this.retiring[i]!.since <= DROP_AFTER) continue;
      this.retiring[i]!.voice.stop();
      this.retiring.splice(i, 1);
    }
    for (const id of [...this.asked.keys()]) if (!present.has(id)) this.asked.delete(id);
    const keep = new Set<string>();
    for (const v of this.voices.values()) keep.add(v.voice.track.id);
    for (const r of this.retiring) keep.add(r.voice.track.id);
    this.loader.trim(keep);
  }

  stop(): void {
    for (const v of this.voices.values()) v.voice.stop();
    for (const r of this.retiring) r.voice.stop();
    this.voices.clear();
    this.retiring.length = 0;
    this.asked.clear();
  }

  private retire(v: BedVoice, now: number, at: number): void {
    v.voice.set(0, v.pan, now, Math.max(at, now + FADE));
    this.retiring.push({ voice: v.voice, since: now });
  }
}
