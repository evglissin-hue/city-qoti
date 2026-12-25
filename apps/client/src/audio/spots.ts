// Sound spots and live music (docs/build/cycle-p7-voice-and-village.md, Sound in the engine).
// Render layers publish the sounds of what they draw (render/soundSpots.ts); every mix (about twice
// a second) the engine asks this file what to play: loops by priority inside the voice cap, one-offs
// at random gaps with a cooldown per key, and, among the music spots, the one live source the
// soundtrack gives way to. `SpotMixer` is the pure part (levels, cooldowns, who is live); `SpotPlayer`
// carries its decisions out on Web Audio, reusing `LoopVoice` for the loops.
//
// Two tunes never sound at once: of all the music spots only the live one plays, the music player
// holds new pieces while it does, the engine holds the `live` duck so the soundtrack fades out, and
// the town musicians stay silent. The festival band always wins: nothing is live while it plays.
import { collectSoundSpots, type SoundSpot, type SpotQuery } from '../render/soundSpots';
import { LoopVoice, type LoopContext } from './musicians';
import { TRACKS } from './tracks.data';
import { playSeconds, type Track } from './tracks';
import { seededRand, type Rand } from './rng';
import type { CueMode } from './synth/cues';

/** A spot quieter than this is not heard. */
export const HEARD = 0.02;
/** One-offs sounding at once, most. */
export const MAX_ONE_OFFS = 4;
/** A new live source must be this many times as loud as the one playing to take over (no flapping). */
export const LIVE_MARGIN = 1.5;
/** Indoor spots: this much quieter (times) and a lowpass near this frequency. */
export const INDOOR_LEVEL = 0.6;
export const INDOOR_LOWPASS = 900;
/** Seconds a loop or a one-off fades over (a live tune takes longer, so the soundtrack can slip out under it). */
export const SPOT_FADE = 0.4;
export const LIVE_FADE = 2.5;
/**
 * A tune in the street takes over from the soundtrack once it is this loud and has been for this long (seconds), so
 * that passing a fiddler is only passing a fiddler; and the soundtrack waits this long after it has died away, so
 * that stepping round the corner and back is one tune and not three.
 */
export const LIVE_ON = 0.1;
export const LIVE_DWELL = 2.5;
export const LIVE_LINGER = 6;
/** The default range, in tiles, and the default gap of a repeating one-off, seconds. */
export const DEFAULT_RANGE = 18;
export const DEFAULT_EVERY: readonly [number, number] = [20, 60];
export const DEFAULT_ONCE: readonly [number, number] = [60, 60];

/**
 * How far the mix listens, tiles: 14 at the street (camera distance 4.5), rising linearly to 40 at
 * distance 40 and beyond.
 */
export function hearingRadius(distance: number): number {
  const t = Math.min(1, Math.max(0, (distance - 4.5) / (40 - 4.5)));
  return 14 + (40 - 14) * t;
}

/** The camera as the spots hear it. */
export interface SpotLook {
  x: number;
  z: number;
  yaw: number;
  distance: number;
}

/**
 * A spot's level and pan from the camera. Near: closer is louder (a third of its range is where it
 * falls to half); the last quarter of the range fades to nothing; zoomed out past distance 40 the
 * small sounds fade, to nothing at 160. A spot with a `floor` plays at least that anywhere within its
 * range, whatever the zoom. Indoors it is 0.6 times as loud.
 */
export function spotLevel(s: SoundSpot, f: SpotLook): { level: number; pan: number } {
  const dx = s.x - f.x;
  const dz = s.z - f.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  const range = s.range ?? DEFAULT_RANGE;
  const pan = Math.max(-0.8, Math.min(0.8, (dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) / Math.max(8, d)));
  if (d > range) return { level: 0, pan };
  const u = d / (range / 3);
  const near = 1 / (1 + u * u);
  const edge = d <= range * 0.75 ? 1 : Math.max(0, (range - d) / (range * 0.25));
  const zoom = f.distance <= 40 ? 1 : Math.max(0, (160 - f.distance) / 120);
  const level = (s.gain ?? 1) * Math.max(s.floor ?? 0, near * edge * zoom) * (s.indoor ? INDOOR_LEVEL : 1);
  return { level, pan };
}

/** A spot with its level, ready to play. */
export interface HeardSpot {
  key: string;
  sound: string;
  level: number;
  pan: number;
  indoor: boolean;
  music: boolean;
  priority: number;
}

export interface SpotPlan {
  /** The loops that should sound now, live source first, then by priority and level. */
  loops: HeardSpot[];
  /** One-offs to start now. */
  fire: HeardSpot[];
  /** Keys of one-offs to fade out now (a music one-off that is no longer live, a quietest one cut for a louder). */
  drop: string[];
  /** The live music source's key, or null. */
  live: string | null;
  /** Every spot heard, loudest first. */
  heard: HeardSpot[];
}

/** What the mixer needs to know of the world. */
export interface MixerDeps {
  /** Asks for a spot's file (the first time it is heard; cheap and idempotent). */
  want(sound: string): void;
  /** Whether its audio is decoded, and how many seconds a one-off plays; undefined: not ready or failed. */
  ready(sound: string): { seconds: number } | undefined;
  rand(): number;
}

interface KeyState {
  /** Audio time the next one-off may start. */
  nextAt: number;
  /** `once`: it came within hearing and has not played since. */
  pending: boolean;
  wasHeard: boolean;
}

interface Active {
  level: number;
  endsAt: number;
  music: boolean;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Decides, mix by mix, what the spots play. Pure: no audio, no clock but the one it is given. */
export class SpotMixer {
  private readonly states = new Map<string, KeyState>();
  private readonly active = new Map<string, Active>();
  private liveKey: string | null = null;
  /** Whether the live one is a loop, and the audio time it was last heard. */
  private liveLoop = false;
  private liveHeard = 0;
  /** The tune about to take over, and since when it could have. */
  private coming: { key: string; since: number } | null = null;

  constructor(private readonly deps: MixerDeps) {}

  /** The one-offs sounding now (their keys), for tests and the debug hook. */
  get sounding(): string[] {
    return [...this.active.keys()].sort();
  }

  step(
    spots: readonly SoundSpot[],
    f: SpotLook,
    now: number,
    opts: { band: boolean; loopCap: number },
  ): SpotPlan {
    const { deps } = this;
    for (const [k, a] of this.active) if (a.endsAt <= now) this.active.delete(k);
    // Levels, loudest first (ties by key, so two seats agree on who wins).
    const seen = new Set<string>();
    const heard: HeardSpot[] = [];
    const by = new Map<string, SoundSpot>();
    for (const s of spots) {
      if (seen.has(s.key)) continue;
      seen.add(s.key);
      const { level, pan } = spotLevel(s, f);
      if (level < HEARD) continue;
      by.set(s.key, s);
      heard.push({
        key: s.key,
        sound: s.sound,
        level,
        pan,
        indoor: s.indoor === true,
        music: s.music === true,
        priority: s.priority ?? 0,
      });
    }
    heard.sort((a, b) => b.level - a.level || (a.key < b.key ? -1 : 1));
    for (const h of heard) deps.want(h.sound);

    // Cooldowns: a spot coming within hearing arms its first play; one that left forgets it was heard.
    const hearing = new Set(heard.map((h) => h.key));
    for (const [k, st] of this.states) {
      if (hearing.has(k)) continue;
      st.wasHeard = false;
      st.pending = false;
      if (st.nextAt <= now && !this.active.has(k)) this.states.delete(k);
    }
    for (const h of heard) {
      const s = by.get(h.key)!;
      if (s.play === 'loop') continue;
      let st = this.states.get(h.key);
      if (!st) {
        st = { nextAt: 0, pending: false, wasHeard: false };
        this.states.set(h.key, st);
      }
      if (!st.wasHeard) {
        // A `once` plays on coming within hearing; coming back inside its gap earns nothing.
        st.pending = now >= st.nextAt;
        if (s.play === 'every' && st.nextAt <= now) {
          const [least, most] = s.every ?? DEFAULT_EVERY;
          st.nextAt = now + deps.rand() * (lerp(least, most, deps.rand()) / 2);
        }
      }
      st.wasHeard = true;
    }
    const due = (s: SoundSpot): boolean => {
      const st = this.states.get(s.key)!;
      if (now < st.nextAt) return false;
      return s.play === 'every' || st.pending;
    };

    // Live music: the loudest music spot that sounds (or would start now), slow to take over and slow to let go.
    let live: string | null = null;
    if (!opts.band) {
      const cands: HeardSpot[] = [];
      for (const h of heard) {
        if (!h.music) continue;
        const s = by.get(h.key)!;
        const ready = deps.ready(h.sound) !== undefined;
        const sounding = s.play === 'loop' ? ready : this.active.has(h.key);
        if (sounding || (s.play !== 'loop' && ready && due(s))) cands.push(h);
      }
      const cur = this.liveKey ? cands.find((c) => c.key === this.liveKey) : undefined;
      if (cur) this.liveHeard = now;
      // (A piece that is over is over; a tune one has walked away from is still there to walk back to.)
      const lingers = this.liveLoop || (this.liveKey !== null && this.active.has(this.liveKey));
      if (cur || (lingers && now - this.liveHeard < LIVE_LINGER)) live = this.liveKey;
      const next = cands[0];
      const over = next && next.key !== live && next.level >= LIVE_ON;
      if (!over || (cur && next.level < LIVE_MARGIN * cur.level)) this.coming = null;
      else {
        if (this.coming?.key !== next.key) this.coming = { key: next.key, since: now };
        const loop = by.get(next.key)!.play === 'loop';
        // A piece played for a moment is of that moment and starts with it.
        if (!loop || now - this.coming.since >= LIVE_DWELL) {
          live = next.key;
          this.liveLoop = loop;
          this.liveHeard = now;
          this.coming = null;
        }
      }
    } else this.coming = null;
    this.liveKey = live;

    // One-offs.
    const fire: HeardSpot[] = [];
    const drop: string[] = [];
    for (const [k, a] of this.active) if (a.music && k !== live) drop.push(k);
    for (const h of heard) {
      const s = by.get(h.key)!;
      if (s.play === 'loop' || this.active.has(h.key) || opts.band) continue;
      if (h.music && h.key !== live) continue;
      if (!due(s)) continue;
      const info = deps.ready(h.sound);
      if (!info) continue; // not decoded yet: skipped, tried again next mix, the cooldown untouched
      if (this.active.size >= MAX_ONE_OFFS) {
        // Drop the quietest, unless this one is the quietest (a live tune always gets in).
        let quietest: [string, Active] | null = null;
        for (const e of this.active)
          if (!e[1].music && !drop.includes(e[0]) && (!quietest || e[1].level < quietest[1].level))
            quietest = e;
        if (!quietest || (!h.music && h.level <= quietest[1].level)) continue;
        this.active.delete(quietest[0]);
        drop.push(quietest[0]);
      }
      const st = this.states.get(h.key)!;
      this.active.set(h.key, { level: h.level, endsAt: now + info.seconds, music: h.music });
      st.pending = false;
      const [least, most] = s.every ?? (s.play === 'once' ? DEFAULT_ONCE : DEFAULT_EVERY);
      st.nextAt = Math.max(now + lerp(least, most, deps.rand()), now + info.seconds);
      fire.push(h);
    }
    for (const h of heard) {
      const a = this.active.get(h.key);
      if (a) a.level = h.level;
    }

    // Loops: the live source first, then priority, then level, inside the cap.
    const loops: HeardSpot[] = [];
    for (const h of heard) {
      const s = by.get(h.key)!;
      if (s.play !== 'loop' || (h.music && h.key !== live) || !deps.ready(h.sound)) continue;
      loops.push(h);
    }
    loops.sort(
      (a, b) =>
        Number(b.key === live) - Number(a.key === live) ||
        b.priority - a.priority ||
        b.level - a.level ||
        (a.key < b.key ? -1 : 1),
    );
    loops.length = Math.max(0, Math.min(loops.length, opts.loopCap));
    return { loops, fire, drop, live, heard };
  }
}

// --- Synthesized sounds -------------------------------------------------------------------------

/** What a synthesized spot sound is rendered in: the music's key (MIDI, 48 is C), its mode and the valley's seed. */
export interface SynthMusic {
  key: number;
  mode: CueMode;
  seed: number;
}

export type SynthRender = (ctx: BaseAudioContext, music: SynthMusic) => Promise<AudioBuffer>;

const synths = new Map<string, SynthRender>();

/**
 * Registers a synthesized sound a spot can name (for example the town hall's chime), rendered on the
 * audio side in the music's key and mode and cached by id, key and mode. Returns the function that
 * takes it down.
 */
export function registerSynthSound(id: string, render: SynthRender): () => void {
  synths.set(id, render);
  return () => {
    if (synths.get(id) === render) synths.delete(id);
  };
}

// --- Takes --------------------------------------------------------------------------------------

/**
 * A recorded spot's takes (P9M2): the id itself, then whichever of `<id>-2` to `<id>-9` are recorded
 * spots too (a take that failed its gates leaves a gap: `fishing-cast-3` with no `-2`). A spot names
 * its sound by the plain id (`axe-chop`) and the player picks a take each time it plays. Only spots
 * have takes: a town loop's `-2` is its own tune, not a take.
 */
export const MAX_TAKES = 9;
export function spotTakes(id: string, byId: ReadonlyMap<string, Track>): string[] {
  if (byId.get(id)?.kind !== 'spot') return [id];
  const out = [id];
  for (let n = 2; n <= MAX_TAKES; n++) if (byId.get(`${id}-${n}`)?.kind === 'spot') out.push(`${id}-${n}`);
  return out;
}

/** One of `takes` by the seeded `rand`, never `last` when there is another to pick. */
export function pickTake(takes: readonly string[], last: string | undefined, rand: Rand): string {
  const from = takes.length > 1 && last !== undefined ? takes.filter((t) => t !== last) : takes;
  return from[Math.min(from.length - 1, Math.floor(rand() * from.length))]!;
}

// --- Playing ------------------------------------------------------------------------------------

/** What the player needs of a file loader (the SoundLoader and the LoopLoader both fit). */
export interface SpotFiles {
  want(t: Track): void;
  get(t: Track): AudioBuffer | undefined;
  failed(t: Track): boolean;
  /** Keeps what is in play and lets the least recently used of the rest go beyond the cap. */
  trim(keep: ReadonlySet<string>, owner?: string): void;
}

export interface SpotContext extends LoopContext {
  readonly currentTime: number;
}

type Resolved =
  | { synth: true }
  | {
      synth: false;
      track: Track;
      files: SpotFiles;
      /** The gain the loader has not applied yet. */ scale: number;
    };

interface LoopSlot {
  voice: LoopVoice;
  nodes: AudioNode[];
  /** Audio time it went quiet, or -1 while it plays. */
  gone: number;
  music: boolean;
}

interface OneOff {
  src: AudioBufferSourceNode;
  gain: GainNode;
  nodes: AudioNode[];
  scale: number;
  endsAt: number;
}

/** Plays what `SpotMixer` decides. */
export class SpotPlayer {
  private readonly mixer: SpotMixer;
  private readonly slots = new Map<string, LoopSlot>();
  private readonly offs = new Map<string, OneOff>();
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly rendering = new Set<string>();
  private readonly bad = new Set<string>();
  private readonly byId: Map<string, Track>;
  /** A sound's takes (spotTakes), the take it plays next, and the one it played last. */
  private readonly takes = new Map<string, string[]>();
  private readonly nextTake = new Map<string, string>();
  private readonly lastTake = new Map<string, string>();
  /** The takes are picked by their own seeded stream, so the mixer's draws stay as they were. */
  private readonly takeRand: Rand;
  private music: SynthMusic = { key: 48, mode: 'major', seed: 0 };
  private seq = 0;
  private plan: SpotPlan = { loops: [], fire: [], drop: [], live: null, heard: [] };
  /** Music spots play through this, so they follow the soundtrack's ducks but their own (`duck`). */
  private readonly liveBus: GainNode;

  constructor(
    private readonly ctx: SpotContext & Pick<BaseAudioContext, 'sampleRate'>,
    private readonly dest: AudioNode,
    private readonly files: {
      /** Spot files: the SoundLoader (decoded at 32 kHz mono, prescaled by the track's gain). */
      spot: SpotFiles;
      /** Town loops from TRACK_BASE (decoded raw: the player applies the track's gain). */
      loop: SpotFiles;
      /** A moment's piece from TRACK_BASE (decoded at 32 kHz: the player applies the gain). */
      moment: SpotFiles;
    },
    private readonly seed: number,
    private readonly rand: () => number = Math.random,
    tracks: readonly Track[] = TRACKS,
  ) {
    this.byId = new Map(tracks.map((t) => [t.id, t]));
    this.takeRand = seededRand(seed ^ 0x5eed7a4e);
    this.liveBus = ctx.createGain();
    this.liveBus.connect(dest);
    this.mixer = new SpotMixer({
      want: (id) => {
        for (const t of this.takesOf(id)) this.want(t);
      },
      ready: (id) => this.ready(this.takeOf(id)),
      rand: () => this.rand(),
    });
  }

  /** The key of the live music source, or null. */
  get live(): string | null {
    return this.plan.live;
  }

  /** Loops sounding (voices, fading ones included): counts against the voice cap. */
  get voices(): number {
    return this.slots.size;
  }

  /** The loudest spots heard, for the debug hook. */
  debug(n = 8): { key: string; sound: string; level: number }[] {
    return this.plan.heard
      .slice(0, n)
      .map((h) => ({ key: h.key, sound: h.sound, level: Math.round(h.level * 1000) / 1000 }));
  }

  /** One mix: collects the published spots in hearing, decides, and plays. */
  step(
    look: SpotLook,
    now: number,
    music: SynthMusic,
    opts: { band: boolean; loopCap: number; spots?: readonly SoundSpot[] },
  ): SpotPlan {
    this.music = music;
    const spots =
      opts.spots ??
      collectSoundSpots({
        x: look.x,
        z: look.z,
        yaw: look.yaw,
        distance: look.distance,
        radius: hearingRadius(look.distance),
        now,
      } satisfies SpotQuery);
    const plan = this.mixer.step(spots, look, now, opts);
    this.plan = plan;
    this.apply(plan, now);
    return plan;
  }

  /** Lowers or restores the music spots (the duck stack's live target: a stinger, a letter, a raid). */
  duck(level: number, tau: number, now: number): void {
    this.liveBus.gain.cancelScheduledValues(now);
    this.liveBus.gain.setTargetAtTime(level, now, tau);
  }

  stop(): void {
    for (const s of this.slots.values()) this.dropSlot(s);
    this.slots.clear();
    for (const o of this.offs.values()) this.dropOff(o);
    this.offs.clear();
  }

  // --- Files ------------------------------------------------------------------------------------

  private resolve(id: string): Resolved | undefined {
    if (synths.has(id)) return { synth: true };
    const track = this.byId.get(id);
    if (!track) return undefined;
    if (track.kind === 'spot') return { synth: false, track, files: this.files.spot, scale: 1 };
    if (track.kind === 'moment') return { synth: false, track, files: this.files.moment, scale: track.gain };
    if (track.kind === 'loop') return { synth: false, track, files: this.files.loop, scale: track.gain };
    return undefined;
  }

  /** A synthesized sound is the valley's own (its seed) in the music's key and mode. */
  private synthKey(id: string): string {
    return `${id}|${this.music.seed}|${this.music.key}|${this.music.mode}`;
  }

  private want(id: string): void {
    const r = this.resolve(id);
    if (!r) return;
    if (!r.synth) {
      r.files.want(r.track);
      return;
    }
    const k = this.synthKey(id);
    if (this.cache.has(k) || this.rendering.has(k) || this.bad.has(k)) return;
    this.rendering.add(k);
    const render = synths.get(id)!;
    // The valley's seed (the music's), not this player's own: the chime plays this valley's tune.
    render(this.ctx as unknown as BaseAudioContext, { ...this.music })
      .then((b) => {
        this.cache.set(k, b);
      })
      .catch(() => {
        this.bad.add(k);
      })
      .finally(() => this.rendering.delete(k));
  }

  private buffer(id: string): { buffer: AudioBuffer; track?: Track; scale: number } | undefined {
    const r = this.resolve(id);
    if (!r) return undefined;
    if (r.synth) {
      const b = this.cache.get(this.synthKey(id));
      return b ? { buffer: b, scale: 1 } : undefined;
    }
    if (r.files.failed(r.track)) return undefined;
    const b = r.files.get(r.track);
    return b ? { buffer: b, track: r.track, scale: r.scale } : undefined;
  }

  private takesOf(id: string): string[] {
    let t = this.takes.get(id);
    if (!t) {
      t = spotTakes(id, this.byId);
      this.takes.set(id, t);
    }
    return t;
  }

  /**
   * The take a sound plays next: picked among its decoded takes (seeded, never the last one played
   * when another is ready) and held until it plays, so the mixer's timing and the voice agree.
   */
  private takeOf(id: string): string {
    const takes = this.takesOf(id);
    if (takes.length === 1) return id;
    const held = this.nextTake.get(id);
    if (held && this.buffer(held)) return held;
    const ready = takes.filter((t) => this.buffer(t) !== undefined);
    if (!ready.length) return id;
    const t = pickTake(ready, this.lastTake.get(id), this.takeRand);
    this.nextTake.set(id, t);
    return t;
  }

  private played(id: string, take: string): void {
    this.lastTake.set(id, take);
    this.nextTake.delete(id);
  }

  private ready(id: string): { seconds: number } | undefined {
    const b = this.buffer(id);
    if (!b) return undefined;
    return { seconds: b.track && b.track.tail > 0 ? playSeconds(b.track) : b.buffer.duration };
  }

  // --- Voices -----------------------------------------------------------------------------------

  private apply(plan: SpotPlan, now: number): void {
    const picked = new Set<string>();
    for (const h of plan.loops) {
      picked.add(h.key);
      let slot = this.slots.get(h.key);
      if (!slot) {
        const take = this.takeOf(h.sound);
        const b = this.buffer(take);
        if (!b) continue;
        slot = this.startSlot(h, b);
        this.played(h.sound, take);
      }
      slot.gone = -1;
      slot.voice.pump(now);
      const fade = slot.music ? LIVE_FADE : SPOT_FADE;
      // The take's own scale (a synthesized loop's id is `synth:...`, which scales by 1).
      slot.voice.set(h.level * this.scaleOf(slot.voice.track.id), h.pan, now, now + Math.max(fade, 0.1));
    }
    for (const [key, slot] of this.slots) {
      if (picked.has(key)) continue;
      if (slot.gone < 0) {
        slot.gone = now;
        slot.voice.set(0, 0, now, now + (slot.music ? LIVE_FADE : SPOT_FADE));
      } else if (now - slot.gone > (slot.music ? LIVE_LINGER + LIVE_FADE : SPOT_FADE) + 0.6) {
        this.dropSlot(slot);
        this.slots.delete(key);
        continue;
      }
      // A tune out of hearing plays on unheard for as long as one may come back to it.
      if (slot.music) slot.voice.pump(now);
    }
    for (const h of plan.fire) {
      const take = this.takeOf(h.sound);
      const b = this.buffer(take);
      if (!b) continue;
      this.startOff(h, b, now);
      this.played(h.sound, take);
    }
    for (const k of plan.drop) {
      const o = this.offs.get(k);
      if (!o) continue;
      o.gain.gain.cancelScheduledValues(now);
      o.gain.gain.setTargetAtTime(0, now, 0.15);
      o.endsAt = Math.min(o.endsAt, now + 1);
    }
    const heard = new Set<string>();
    for (const h of plan.heard) {
      heard.add(h.key);
      const o = this.offs.get(h.key);
      if (o && o.endsAt > now) o.gain.gain.setTargetAtTime(h.level * o.scale, now, 0.3);
    }
    for (const [k, o] of this.offs) if (!heard.has(k)) o.gain.gain.setTargetAtTime(0, now, 0.5);
    for (const [k, o] of this.offs) {
      if (o.endsAt + 0.5 > now) continue;
      this.dropOff(o);
      this.offs.delete(k);
    }
    // Let the loaders keep what plays and shed the rest beyond their caps.
    const keep = new Set<string>();
    for (const slot of this.slots.values()) keep.add(slot.voice.track.id);
    this.files.spot.trim(keep, 'spots');
    this.files.loop.trim(keep, 'spots');
  }

  private scaleOf(id: string): number {
    const r = this.resolve(id);
    return r && !r.synth ? r.scale : 1;
  }

  private startSlot(h: HeardSpot, b: { buffer: AudioBuffer; track?: Track }): LoopSlot {
    const nodes: AudioNode[] = [];
    const out: AudioNode = h.music ? this.liveBus : this.dest;
    let dest: AudioNode = out;
    if (h.indoor) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = INDOOR_LOWPASS;
      lp.connect(out);
      nodes.push(lp);
      dest = lp;
    }
    // A synthesized loop is the whole buffer; a recorded one carries its own loop points.
    const track =
      b.track ??
      ({
        id: `synth:${h.sound}`,
        loopStart: 0,
        loopEnd: b.buffer.duration,
        seconds: b.buffer.duration,
        indoor: false,
      } as unknown as Track);
    const voice = new LoopVoice(
      this.ctx,
      { ...track, indoor: false },
      b.buffer,
      dest,
      this.seed + 31 * this.seq++,
    );
    const slot: LoopSlot = { voice, nodes, gone: -1, music: h.music };
    // The slot's keep id is the track's own id, so the loader keeps its buffer while it plays.
    this.slots.set(h.key, slot);
    return slot;
  }

  private dropSlot(s: LoopSlot): void {
    s.voice.stop();
    for (const n of s.nodes) n.disconnect();
  }

  private startOff(
    h: HeardSpot,
    b: { buffer: AudioBuffer; track?: Track; scale: number },
    now: number,
  ): void {
    const src = this.ctx.createBufferSource();
    src.buffer = b.buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = h.level * b.scale;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = h.pan;
    const nodes: AudioNode[] = [gain, pan];
    src.connect(gain).connect(pan);
    const out: AudioNode = h.music ? this.liveBus : this.dest;
    if (h.indoor) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = INDOOR_LOWPASS;
      pan.connect(lp).connect(out);
      nodes.push(lp);
    } else pan.connect(out);
    const t = b.track;
    const seconds = t && t.tail > 0 ? playSeconds(t) : b.buffer.duration;
    if (t && t.tail > 0) src.start(0, t.lead, Math.max(0.05, seconds));
    else src.start(0);
    this.offs.set(h.key, { src, gain, nodes, scale: b.scale, endsAt: now + seconds });
  }

  private dropOff(o: OneOff): void {
    try {
      o.src.stop();
    } catch {
      // Already ended.
    }
    o.src.disconnect();
    for (const n of o.nodes) n.disconnect();
  }
}
