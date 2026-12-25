// The audio engine: a Web Audio graph (master, then music, ambience and effects buses, a
// shared room reverb), the music player, the ambience voices around the camera and the cues. It is
// created on the first user gesture and loaded as its own chunk, so the title screen loads no
// audio. Sound reads the Mirror and never touches the sim.
import type { Mirror, MirrorChange } from '../state/mirror';
import type { AudioApi, DuckReason, SoundCueId, StingerId } from './api';
import { MAX_VOICES, crowdReach, mixAmbience, type EmitterLevel } from './ambience';
import { SoundBank } from './bank';
// The town hall's chime registers its synthesized sounds with the spot player.
import './bellSynth';
import { CUE_GAP, CueLimiter } from './cues/limiter';
import { cueForCommand, cueScene, cuesFor, type CueScene } from './cues/index';
import { RANKS, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@qoti/sim';
import { weatherAtTick } from '../render/air';
import { eraFelt } from '../render/eraMoment';
import { setFestivalBeat } from '../render/festivalDance';
import { festivalSite } from '../render/festivalSite';
import { festivalFlags, type MusicContext } from './director';
import { DuckStack } from './duck';
import { Ear } from './ear';
import { buildAmbienceHighpass, buildMasterChain, buildMusicEq, buildReverb } from './mixbus';
import { LoopLoader, LoopVoice, MusicianDirector, candidates, gainAt, loopTracks } from './musicians';
import { MusicPlayer } from './music';
import { RecordedLoader } from './recorded';
import { Sampler } from './sampler';
import { sampleScene } from './scene';
import { SpotPlayer } from './spots';
import { STINGER_CUES, STINGER_TAIL, StingerQueue, stingerWay } from './stingers';
import {
  BedPlayer,
  DUET_GAIN,
  FIREWORK_GAIN,
  SoundLoader,
  shotGain,
  soundFor,
  stingerFor,
  isUntuned,
} from './sounds';
import { CUE_IDS, TUNED_CUES, type CueMode } from './synth/cues';
import { playSeconds, type Era, type Track } from './tracks';
import { TRACKS } from './tracks.data';
import { busGain, valleySeed, type AudioSettings } from './settings';
import { outdoorImpulse, type AmbienceId } from './synth/ambience';

/** Where the camera looks: ground focus in tiles, yaw in radians, distance in world units. */
export interface Look {
  x: number;
  z: number;
  yaw: number;
  distance: number;
}

export interface AudioSource {
  mirror: Mirror;
  look: () => Look | null;
  /** Down in the street on the evening walk: the next piece is played by as few as a hamlet has. */
  strolling?: () => boolean;
}

export type Bus = 'music' | 'ambience' | 'effects';

/** Voices the ambience keeps whatever the sound spots ask for (the spots share the rest with the musicians). */
const AMBIENCE_RESERVE = 5;
/** Seconds between ambience mixes. */
const AMBIENCE_EVERY = 0.5;
/** Time constant of an ambience voice's fade, seconds, and how long one gone quiet is kept (its fade and to spare). */
const AMBIENCE_FADE = 1;
const AMBIENCE_KEPT = 6;

interface AmbienceVoice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode;
  /** Audio time it went silent, or -1 while heard. */
  quietSince: number;
}

/** Semitones from C to the key's tonic, the short way round (-5 to 6). */
export function keyShift(key: number): number {
  const s = (((key - 48) % 12) + 12) % 12;
  return s > 6 ? s - 12 : s;
}

/** Early reflections, [milliseconds, amplitude], per channel. */
const EARLY_L: [number, number][] = [
  [7, 0.5],
  [13, 0.4],
  [19, 0.32],
  [29, 0.26],
  [41, 0.2],
];
const EARLY_R: [number, number][] = [
  [9, 0.48],
  [16, 0.38],
  [23, 0.3],
  [34, 0.24],
  [47, 0.18],
  [53, 0.14],
];

/** A soft room: two channels of decaying noise, darker as it fades. */
function roomImpulse(ctx: BaseAudioContext, seconds = 2.4): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.floor(seconds * rate);
  const ir = ctx.createBuffer(2, len, rate);
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const k = 0.15 + 0.8 * (1 - t);
      lp += (rnd() * 2 - 1 - lp) * k;
      d[i] = lp * Math.pow(1 - t, 3) * (i < rate * 0.01 ? i / (rate * 0.01) : 1);
    }
    // Early reflections off the walls, at different times left and right.
    const taps = c === 0 ? EARLY_L : EARLY_R;
    taps.forEach(([ms, amp], k) => {
      const at = Math.floor((ms / 1000) * rate);
      if (at < len) d[at] = (d[at] ?? 0) + (k % 2 === 0 ? amp : -amp);
    });
  }
  return ir;
}

/** The outdoor space the ambience sits in: a few early reflections and a short, dark tail. */
function outdoorSpace(ctx: BaseAudioContext): AudioBuffer {
  const [l, r] = outdoorImpulse(ctx.sampleRate);
  const ir = ctx.createBuffer(2, l.length, ctx.sampleRate);
  ir.copyToChannel(l as Float32Array<ArrayBuffer>, 0);
  ir.copyToChannel(r as Float32Array<ArrayBuffer>, 1);
  return ir;
}

export class AudioEngine implements AudioApi {
  readonly bank: SoundBank;
  private readonly master: GainNode;
  private readonly buses: Record<Bus, GainNode>;
  private readonly duckGain: GainNode;
  /**
   * M1: recorded music's own path. It follows the music slider and mute and ducks with the music, but
   * skips the music EQ and the room reverb (a produced track carries its own room).
   */
  private readonly recordedBus: GainNode;
  private readonly recordedDuck: GainNode;
  /** The festival crowd's claps (in the band's score) go here: the site's distance sets their level. */
  private readonly crowdBus: GainNode;
  /** The cue mode last asked for, so a new mode's chimes are rendered ahead of use. */
  private cueMode: CueMode = 'major';
  private lastBeat = '';
  private beatT0 = 0;
  private readonly music: MusicPlayer;
  private readonly limiter = new CueLimiter();
  private readonly ambience = new Map<AmbienceId, AmbienceVoice>();
  private levels: EmitterLevel[] = [];
  /** M1: the town's musicians (musicians.ts), played in the soundtrack's quiet gaps. */
  private readonly loops: LoopLoader;
  private readonly musicians = new MusicianDirector();
  private readonly loopVoices = new Map<string, LoopVoice>();
  private readonly loopTracks = loopTracks();
  /** M1: the recorded sounds (sounds.ts): shots for the untuned cues, beds for the ambience loops. */
  private readonly sounds: SoundLoader;
  private readonly beds: BedPlayer;
  private era: Era = 'old';
  private settings: AudioSettings;
  private source: AudioSource | null = null;
  private scene: CueScene | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastMix = -1;
  private nextThunder = 0;
  /** Why the soundtrack is lowered (duck.ts), and the level its gains were last set to. */
  private readonly ducks = new DuckStack();
  private duckLevel = 1;
  /** The level the live music (music spots) was last set to: the ducks but its own. */
  private liveLevel = 1;
  private raidDuck = false;
  private liveDuck = false;
  /** Sound spots and live music (spots.ts). */
  private readonly spots: SpotPlayer;
  /** Stingers play on their own path (music slider and mute, no duck), one at a time. */
  private readonly stingerBus: GainNode;
  private readonly stingerLoader: LoopLoader;
  private readonly stingerQueue = new StingerQueue();
  /** The valley's music seed (the same on both seats), set on attach. */
  private seed = 0;
  private focus: { x: number; z: number; zoom: number } | null = null;
  /** Where the mix listens from: after the camera, not with it. */
  private readonly ear = new Ear();
  private readonly cleanup: (() => void)[] = [];
  /** Main-thread milliseconds spent in the last few updates, for the budget check. */
  readonly cost: number[] = [];

  constructor(
    readonly ctx: AudioContext,
    settings: AudioSettings,
  ) {
    this.settings = settings;
    this.bank = new SoundBank(ctx);
    this.master = buildMasterChain(ctx);
    const room = buildReverb(ctx, roomImpulse(ctx));
    const reverb = room.input;
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    room.output.connect(wet).connect(this.master);
    this.buses = { music: ctx.createGain(), ambience: ctx.createGain(), effects: ctx.createGain() };
    this.duckGain = ctx.createGain();
    const eq = buildMusicEq(ctx);
    this.buses.music.connect(eq.input);
    eq.output.connect(this.duckGain).connect(this.master);
    this.recordedBus = ctx.createGain();
    this.recordedDuck = ctx.createGain();
    this.recordedBus.connect(this.recordedDuck).connect(this.master);
    this.stingerBus = ctx.createGain();
    this.stingerBus.connect(this.master);
    const ambienceOut = buildAmbienceHighpass(ctx);
    this.buses.ambience.connect(ambienceOut).connect(this.master);
    this.buses.effects.connect(this.master);
    this.crowdBus = ctx.createGain();
    this.crowdBus.connect(this.buses.ambience);
    const send = (bus: GainNode, amount: number): void => {
      const g = ctx.createGain();
      g.gain.value = amount;
      bus.connect(g).connect(reverb);
    };
    send(this.duckGain, 0.55);
    send(this.buses.effects, 0.25);
    // The ambience gets the outdoors, not the music's room (it used to send 0.08 to the room). The
    // send taps the ambience after its highpass, so the reverb carries no rumble the mix took out.
    const outdoor = ctx.createConvolver();
    outdoor.buffer = outdoorSpace(ctx);
    const outdoorWet = ctx.createGain();
    outdoorWet.gain.value = 0.4;
    outdoor.connect(outdoorWet).connect(this.master);
    const outdoorSend = ctx.createGain();
    outdoorSend.gain.value = 0.3;
    ambienceOut.connect(outdoorSend).connect(outdoor);
    this.music = new MusicPlayer(
      ctx,
      this.bank,
      this.buses.music,
      valleySeed('', ''),
      new Sampler(ctx),
      this.crowdBus,
      new RecordedLoader(ctx),
      this.recordedBus,
    );
    this.loops = new LoopLoader(ctx);
    this.sounds = new SoundLoader(ctx);
    this.beds = new BedPlayer(ctx, this.sounds, this.buses.ambience, Math.floor(Math.random() * 1e9));
    this.spots = new SpotPlayer(
      ctx,
      this.buses.ambience,
      {
        spot: this.sounds,
        loop: new LoopLoader(ctx, undefined, MAX_VOICES),
        moment: (() => {
          const l = new RecordedLoader(ctx);
          return {
            want: (t: Track) => l.want(t),
            get: (t: Track) => l.get(t),
            failed: (t: Track) => l.failed(t),
            trim: () => {},
          };
        })(),
      },
      Math.floor(Math.random() * 1e9),
    );
    this.stingerLoader = new LoopLoader(ctx);
    // Stingers are small: ask for each once, at the start.
    for (const t of TRACKS) if (t.kind === 'stinger') this.stingerLoader.want(t);
    this.apply(settings, true);
    // Cues are short; render them all up front so the first click already has its sound.
    for (const id of Object.keys(CUE_GAP) as SoundCueId[]) this.bank.want({ kind: 'cue', id });
    this.wantShots();
  }

  /** Asks for every recorded shot of the era (cheap: about 3 MB in all, kept for the session). */
  private wantShots(): void {
    for (const id of CUE_IDS) {
      const t = isUntuned(id) ? soundFor(id, this.era, 'shot') : undefined;
      if (t) this.sounds.want(t);
    }
  }

  /** A cue's recording, once decoded: its buffer and the track that says where it plays from and to. */
  private shot(id: SoundCueId): { buffer: AudioBuffer; track: Track } | undefined {
    const track = isUntuned(id) ? soundFor(id, this.era, 'shot') : undefined;
    if (!track) return undefined;
    this.sounds.want(track);
    const buffer = this.sounds.get(track);
    return buffer ? { buffer, track } : undefined;
  }

  /** Starts a cue's source: the recording from its lead to its tail, or the rendered cue whole. */
  private startCue(src: AudioBufferSourceNode, rec: { track: Track } | undefined, when = 0): void {
    if (rec) src.start(when, rec.track.lead, Math.max(0.05, rec.track.tail - rec.track.lead));
    else src.start(when);
  }

  /** Starts listening to a valley: music, ambience and cues. */
  attach(source: AudioSource): void {
    this.source = source;
    // Both seats of a valley share its names, so they share the music's seed.
    const names = source.mirror.settings.value;
    this.seed = valleySeed(names.valleyName, names.townName);
    this.music.reseed(this.seed);
    this.scene = cueScene(source.mirror);
    this.cleanup.push(source.mirror.onChange((c) => this.onChange(c)));
    this.timer = setInterval(() => this.update(), 100);
    const vis = (): void => {
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    };
    document.addEventListener('visibilitychange', vis);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', vis));
  }

  detach(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    for (const fn of this.cleanup.splice(0)) fn();
    this.music.stop();
    this.beds.stop();
    for (const id of [...this.ambience.keys()]) this.dropVoice(id);
    for (const v of this.loopVoices.values()) v.stop();
    this.loopVoices.clear();
    this.spots.stop();
    this.bank.dispose();
    this.source = null;
  }

  // --- AudioApi ---------------------------------------------------------------------------------

  cue(id: SoundCueId, up = 0): void {
    if (this.ctx.state !== 'running') return;
    // A recording stands in for the synth once it is decoded (at the synth's loudness, so the gains
    // below are the same), and the synth plays until then.
    const rec = this.shot(id);
    const buffer = rec?.buffer ?? this.cueBuffer(id);
    // Not rendered yet (only in the first second or so): skip it rather than wait.
    if (!buffer || !this.limiter.allow(id, this.ctx.currentTime)) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    // Musical cues are written in C major and play in the music's key and mode, so a chime never clashes.
    const shift = (TUNED_CUES.has(id) ? keyShift(this.music.key) : 0) + up;
    if (shift !== 0) src.playbackRate.value = Math.pow(2, shift / 12);
    const g = this.ctx.createGain();
    g.gain.value = shotGain(id);
    src.connect(g).connect(this.buses.effects);
    this.startCue(src, rec);
    if (id === 'rank-up') this.duckFor('rank-up', 3);
    else if (id === 'raid-horn') this.duckFor('raid', 2.5);
  }

  stinger(id: StingerId): number {
    if (this.ctx.state !== 'running') return 0;
    const track = stingerFor(id, this.era);
    const buffer = track ? this.stingerLoader.get(track) : undefined;
    const way = stingerWay({
      listed: !!track,
      ready: buffer !== undefined,
      failed: track ? this.stingerLoader.failed(track) : false,
      muted: busGain(this.settings, 'music') === 0,
      band: this.music.band() !== null,
    });
    if (way === 'cue' || !track || !buffer) {
      this.cue(STINGER_CUES[id]);
      return 0;
    }
    const now = this.ctx.currentTime;
    const seconds = playSeconds(track);
    const { start, end } = this.stingerQueue.book(id, now, seconds);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = track.gain;
    src.connect(g).connect(this.stingerBus);
    src.start(start, track.lead, Math.max(0.05, seconds));
    this.duckFor('stinger', end - now + STINGER_TAIL);
    return end - now;
  }

  /** The rendered cue, in the mode of the music (a tuned cue falls back to major until its mode is ready). */
  private cueBuffer(id: SoundCueId): AudioBuffer | undefined {
    const mode = TUNED_CUES.has(id) ? this.music.mode : 'major';
    if (mode !== 'major') {
      const b = this.bank.get(this.bank.want({ kind: 'cue', id, mode }));
      if (b) return b;
    }
    return this.bank.get(this.bank.want({ kind: 'cue', id }));
  }

  cueAt(id: SoundCueId, x: number, z: number, delay = 0, up = 0): void {
    if (this.ctx.state !== 'running') return;
    const rec = this.shot(id);
    const buffer = rec?.buffer ?? this.cueBuffer(id);
    const look = this.source?.look() ?? null;
    const f =
      look ?? (this.focus ? { x: this.focus.x, z: this.focus.z, yaw: 0, distance: this.focus.zoom } : null);
    if (!buffer || !f) return;
    const dx = x - f.x;
    const dz = z - f.z;
    const d = Math.hypot(dx, dz);
    // Quieter with distance (gone past about 70 tiles), panned to its side of the camera.
    const near = 1 / (1 + (d / 14) * (d / 14));
    const gain = FIREWORK_GAIN[id] ?? DUET_GAIN[id] ?? 0.3;
    const level = gain * near * Math.max(0, Math.min(1, 1.6 - d / 45));
    if (level < 0.004) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const shift = (TUNED_CUES.has(id) ? keyShift(this.music.key) : 0) + up;
    if (shift !== 0) src.playbackRate.value = Math.pow(2, shift / 12);
    const g = this.ctx.createGain();
    g.gain.value = level;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.max(
      -0.8,
      Math.min(0.8, (dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw)) / Math.max(8, d)),
    );
    src.connect(g).connect(pan).connect(this.buses.effects);
    this.startCue(src, rec, this.ctx.currentTime + Math.max(0, delay));
  }

  setFocus(x: number, z: number, zoom: number): void {
    this.focus = { x, z, zoom };
  }

  duck(on: boolean, reason: DuckReason = 'card'): void {
    if (on) this.ducks.hold(reason);
    else this.ducks.release(reason);
    this.applyDuck();
  }

  /** The player's own command: place and remove sounds right away, before the turn lands. */
  command(t: string): void {
    const id = cueForCommand(t);
    if (id) this.cue(id);
  }

  // --- Settings and inspection ------------------------------------------------------------------

  apply(s: AudioSettings, instant = false): void {
    this.settings = s;
    const now = this.ctx.currentTime;
    for (const bus of ['music', 'ambience', 'effects'] as const) {
      const g = this.buses[bus].gain;
      if (instant) g.value = busGain(s, bus);
      else g.setTargetAtTime(busGain(s, bus), now, 0.05);
    }
    const music = busGain(s, 'music');
    if (instant) this.recordedBus.gain.value = music;
    else this.recordedBus.gain.setTargetAtTime(music, now, 0.05);
    if (instant) this.stingerBus.gain.value = music;
    else this.stingerBus.gain.setTargetAtTime(music, now, 0.05);
  }

  /** The target gain of each bus (what the sliders set). */
  gains(): Record<Bus, number> {
    return {
      music: busGain(this.settings, 'music'),
      ambience: busGain(this.settings, 'ambience'),
      effects: busGain(this.settings, 'effects'),
    };
  }

  /** What is playing, for the debug hook. */
  playing(): {
    music: string;
    track: string | null;
    recorded: boolean;
    ambience: (EmitterLevel & { recorded: boolean })[];
    shots: string[];
    /** The loudest sound spots heard, the live music source, the duck reasons held, the stinger playing. */
    spots: { key: string; sound: string; level: number }[];
    live: string | null;
    ducks: DuckReason[];
    stinger: StingerId | null;
    /** The town musicians playing in the quiet gap (M1's loop voices): the track and the level asked for. */
    musicians: { track: string; gain: number }[];
  } {
    return {
      music: this.music.style,
      track: this.music.trackId,
      recorded: this.music.recorded,
      // M1: each level says whether a recording plays it; `shots` lists the recorded cues ready.
      ambience: this.levels.map((lv) => ({ ...lv, recorded: this.beds.plays(lv.id) })),
      shots: this.sounds.readyShots,
      spots: this.spots.debug(8),
      live: this.spots.live,
      ducks: this.ducks.held(),
      stinger: this.stingerQueue.current(this.ctx.currentTime),
      musicians: [...this.loopVoices].map(([track, v]) => ({ track, gain: v.level })),
    };
  }

  // --- Internals --------------------------------------------------------------------------------

  /** Holds a duck reason for a while, released by `update` on the audio clock. */
  private duckFor(reason: DuckReason, seconds: number): void {
    this.ducks.holdFor(reason, seconds, this.ctx.currentTime);
    this.applyDuck();
  }

  /**
   * Sets the soundtrack's gains to the duck stack's level when it changed, and the live music's to
   * its own target (every reason but `live`), so a stinger or a letter lowers a nearby tune too.
   */
  private applyDuck(): void {
    const now = this.ctx.currentTime;
    const { level, tau } = this.ducks.target();
    if (level !== this.duckLevel) {
      this.duckLevel = level;
      for (const g of [this.duckGain, this.recordedDuck]) {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(level, now, tau);
      }
    }
    const live = this.ducks.liveTarget();
    if (live.level !== this.liveLevel) {
      this.liveLevel = live.level;
      this.spots.duck(live.level, live.tau, now);
    }
  }

  private onChange(change: MirrorChange): void {
    if (!this.source) return;
    const t0 = performance.now();
    const next = cueScene(this.source.mirror);
    const prev = this.scene ?? next;
    this.scene = next;
    for (const id of cuesFor(prev, next, change)) this.cue(id);
    if (change.letters.length > 0) this.duckFor('letter', 2.5);
    if (change.rankUp) this.duckFor('rank-up', 2.5);
    this.track(t0);
  }

  private update(): void {
    if (!this.source || this.ctx.state !== 'running') return;
    const t0 = performance.now();
    const m = this.source.mirror;
    const clock = m.clock.value;
    const hour = clock.hour + clock.minute / 60;
    const town = m.town.value;
    const fest = m.festival.value;
    const today = Math.floor((clock.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);
    const ctx: MusicContext = {
      rank: this.source?.strolling?.() ? 0 : Math.max(0, RANKS.indexOf(town?.rank ?? 'hamlet')),
      // The Old Age until the Town Charter is sealed, whatever the rank; a new era's music turns at
      // the dusk of its first evening (render/eraMoment.ts).
      era: eraFelt(m, clock.tick),
      weather: weatherAtTick(m.weather.value?.today, m.tick.value) ?? 'clear',
      // The band's first set is written from 16:00 on the festival's day and kept until it begins.
      ...festivalFlags(fest, today, hour),
      valleySeed: this.seed,
      // The day of the season, for dated pieces (the first snow's).
      day: clock.day,
      // Each festival's band plays the set made for it (one festival a season).
      festivalSeason: fest?.festival.season ?? clock.season,
    };
    if (ctx.era !== this.era) {
      this.era = ctx.era;
      this.wantShots();
    }
    this.music.update(hour, clock.season, ctx);
    this.followMusic();
    // Raids keep the music low while they last.
    const raid = m.raid.value !== null;
    if (raid !== this.raidDuck) {
      this.raidDuck = raid;
      this.duck(raid, 'raid');
    }
    const now = this.ctx.currentTime;
    if (this.ducks.step(now)) this.applyDuck();
    if (now - this.lastMix >= AMBIENCE_EVERY) {
      this.lastMix = now;
      // A night belongs to the day it began on, so after midnight it is still yesterday's.
      this.mix(hour, clock.season, hour < 12 ? clock.day - 1 : clock.day);
    }
    this.track(t0);
  }

  /** The band's beat to the dance, and the chimes ready in the music's mode. */
  private followMusic(): void {
    const band = this.music.band();
    // The dance is timed on the page's clock (seconds from performance.now), the band on the audio's.
    const key = band ? `${band.bpm}:${Math.round((band.downbeat - this.ctx.currentTime) * 10)}` : '';
    if (band) {
      const t0 =
        performance.now() / 1000 +
        (band.downbeat - this.ctx.currentTime) +
        (this.ctx.outputLatency || this.ctx.baseLatency || 0);
      // Only a new set moves the beat (the same downbeat re-reads a hair differently each time).
      if (!this.lastBeat.startsWith(`${band.bpm}:`) || Math.abs(this.beatT0 - t0) > 0.15) {
        this.beatT0 = t0;
        setFestivalBeat({ bpm: band.bpm, t0 });
      }
    } else if (this.lastBeat) setFestivalBeat(null);
    this.lastBeat = key;
    const mode = this.music.mode;
    if (mode !== this.cueMode) {
      this.cueMode = mode;
      if (mode !== 'major') for (const id of TUNED_CUES) this.bank.want({ kind: 'cue', id, mode });
    }
  }

  private mix(hour: number, season: number, night: number): void {
    const m = this.source!.mirror;
    const look =
      this.source!.look() ??
      (this.focus ? { x: this.focus.x, z: this.focus.z, yaw: 0, distance: this.focus.zoom } : null);
    if (!look) return;
    const f = this.ear.step(look, this.ctx.currentTime);
    const weather = m.weather.value;
    const fest = m.festival.value;
    const site = fest?.live ? festivalSite(fest) : null;
    const festivalDistance = site ? Math.hypot(site.x - f.x, site.z - f.z) : undefined;
    const bandPlaying = this.music.band() !== null;
    // The crowd's claps are the band's; they come and go with the camera's distance from the site.
    this.crowdBus.gain.setTargetAtTime(
      festivalDistance === undefined ? 1 : crowdReach(festivalDistance),
      this.ctx.currentTime,
      0.3,
    );
    const scene = sampleScene(
      m.layers,
      m.buildings.values(),
      f.x,
      f.z,
      f.distance,
      undefined,
      m.patterns.values(),
    );
    const now = this.ctx.currentTime;
    // Sound spots and live music. While a live tune plays, the soundtrack holds and fades out
    // (the `live` duck), and the town's musicians play nothing: two tunes never sound at once.
    const spotPlan = this.spots.step(
      f,
      now,
      { key: this.music.key, mode: this.music.mode, seed: this.seed },
      { band: bandPlaying, loopCap: MAX_VOICES - this.loopVoices.size - AMBIENCE_RESERVE },
    );
    const live = spotPlan.live !== null;
    this.music.hold(live);
    if (live !== this.liveDuck) {
      this.liveDuck = live;
      this.duck(live, 'live');
    }
    // M1: the town's musicians, only while the soundtrack rests and never under the festival's band.
    const heardFrom = candidates(
      scene,
      { hour, season, festival: fest?.live ?? false, zoom: f.distance, yaw: f.yaw, era: this.era },
      this.loopTracks,
      (t) => !this.loops.failed(t),
    );
    for (const c of heardFrom) this.loops.want(c.track);
    const players = this.musicians.step(
      now,
      live ? null : this.music.quietUntil(),
      heardFrom,
      fest?.live ?? false,
      (t) => this.loops.get(t) !== undefined,
      live,
    );
    this.playMusicians(players.voices, now);
    this.levels = mixAmbience(scene, {
      tavernMusic: players.tavernMusic,
      hour,
      season,
      weather: weatherAtTick(weather?.today, m.tick.value) ?? 'clear',
      gale: weather?.today === 'storm',
      frozen: weather?.frozen ?? false,
      festival: fest?.live ?? false,
      festivalDistance,
      bandPlaying,
      zoom: f.distance,
      yaw: f.yaw,
      night,
    }).slice(0, Math.max(0, MAX_VOICES - this.loopVoices.size - this.spots.voices));
    const heard = new Set<AmbienceId>();
    const present = new Set<string>();
    for (const lv of this.levels) {
      present.add(lv.id);
      // M1: a bed with a recording plays it; the synth loop plays when it has none, its file failed,
      // or BED_WAIT passed. A synth voice a recording takes over from is not heard, so it fades out.
      const way = this.beds.step(lv, this.era, now, now + AMBIENCE_EVERY);
      if (way !== 'synth') continue;
      heard.add(lv.id);
      const v = this.ambience.get(lv.id) ?? this.startVoice(lv.id);
      if (!v) continue;
      v.quietSince = -1;
      v.gain.gain.setTargetAtTime(lv.gain, now, AMBIENCE_FADE);
      v.pan.pan.setTargetAtTime(lv.pan, now, AMBIENCE_FADE);
      v.src.playbackRate.setTargetAtTime(lv.rate ?? 1, now, 2);
    }
    this.beds.settle(present, now);
    for (const [id, v] of this.ambience) {
      if (heard.has(id)) continue;
      if (v.quietSince < 0) {
        v.quietSince = now;
        v.gain.gain.setTargetAtTime(0, now, AMBIENCE_FADE);
      } else if (now - v.quietSince > AMBIENCE_KEPT) this.dropVoice(id);
    }
    // Now and then in a storm, thunder rolls in (not over snow).
    if (weather?.today === 'storm' && season !== 3 && now > this.nextThunder) {
      if (this.nextThunder > 0) this.cue('thunder');
      this.nextThunder = now + 25 + Math.random() * 45;
    }
  }

  /** Sets each musician's voice to where its fade will be by the next mix; voices that are done go. */
  private playMusicians(voices: ReturnType<MusicianDirector['step']>['voices'], now: number): void {
    const keep = new Set<string>();
    for (const v of voices) {
      keep.add(v.track.id);
      let lv = this.loopVoices.get(v.track.id);
      if (!lv) {
        const buffer = this.loops.get(v.track);
        if (!buffer) continue;
        lv = new LoopVoice(this.ctx, v.track, buffer, this.buses.ambience, this.seed + this.loopVoices.size);
        this.loopVoices.set(v.track.id, lv);
      }
      lv.pump(now);
      // A fade that ends inside this step ends on time: the ramp stops at the gap's end.
      const at = v.until > now && v.until < now + AMBIENCE_EVERY ? v.until : now + AMBIENCE_EVERY;
      lv.set(gainAt(v, at), v.pan, now, at);
    }
    for (const [id, lv] of this.loopVoices) {
      if (keep.has(id)) continue;
      lv.stop();
      this.loopVoices.delete(id);
    }
    this.loops.trim(keep);
  }

  /** Starts a looping voice, silent, once its loop is rendered (it is asked for until then). */
  private startVoice(id: AmbienceId): AmbienceVoice | null {
    const buffer = this.bank.get(this.bank.want({ kind: 'ambience', id }));
    if (!buffer) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    const pan = this.ctx.createStereoPanner();
    src.connect(gain).connect(pan).connect(this.buses.ambience);
    // Start somewhere in the loop so two visits never sound the same.
    src.start(0, Math.random() * buffer.duration);
    const v = { src, gain, pan, quietSince: -1 };
    this.ambience.set(id, v);
    return v;
  }

  private dropVoice(id: AmbienceId): void {
    const v = this.ambience.get(id);
    if (!v) return;
    v.src.stop();
    v.src.disconnect();
    v.pan.disconnect();
    this.ambience.delete(id);
  }

  private track(t0: number): void {
    this.cost.push(performance.now() - t0);
    if (this.cost.length > 60) this.cost.shift();
  }
}
