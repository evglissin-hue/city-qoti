import { describe, expect, it } from 'vitest';
import type { EmitterLevel } from './ambience';
import { SEAM, loopSegments } from './musicians';
import {
  BED_WAIT,
  BedPlayer,
  FIREWORK_GAIN,
  MAX_LOOPS,
  MAX_ONE_OFFS_DECODED,
  isLoopSound,
  SoundLoader,
  isUntuned,
  shotGain,
  soundFor,
  stingerFor,
  type SoundSource,
} from './sounds';
import { CUE_IDS } from './synth/cues';
import { SOUND_BASE, trackUrl, type Track } from './tracks';

function sound(kind: 'bed' | 'shot', id: string, over: Partial<Track> = {}): Track {
  return {
    id: `old-${kind}-${id}`,
    kind,
    era: 'old',
    file: `old/old-${kind}-${id}.m4a`,
    bytes: 1,
    sound: id as Track['sound'],
    seconds: 30,
    lead: 0.1,
    tail: 2.1,
    gain: 2,
    lufs: -30,
    truePeak: -6,
    bpm: 0,
    downbeat: 0,
    beatsPerBar: 4,
    key: 'C',
    mode: 'major',
    ...(kind === 'bed' ? { loopStart: 0.5, loopEnd: 29.5 } : {}),
    ...over,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function buffer(len = 4): AudioBuffer {
  const d = new Float32Array(len).fill(0.25);
  return {
    length: len,
    duration: len,
    numberOfChannels: 1,
    getChannelData: () => d,
  } as unknown as AudioBuffer;
}

describe('stingerFor', () => {
  it("takes the era's own fanfare, else the nearest earlier one", () => {
    const old = sound('bed', 'rain', { id: 'old-stinger', kind: 'stinger', stinger: 'charter' });
    const steam: Track = { ...old, id: 'steam-stinger', era: 'steam' };
    expect(stingerFor('charter', 'steam', [old])).toBe(old);
    expect(stingerFor('charter', 'steam', [old, steam])).toBe(steam);
    expect(stingerFor('charter', 'old', [old, steam])).toBe(old);
    expect(stingerFor('season', 'old', [old])).toBeUndefined();
  });
});

describe('soundFor', () => {
  const bed = sound('bed', 'rain');
  const steam = sound('bed', 'rain', { id: 'steam-bed-rain', era: 'steam' });
  it('finds the recording of a sound, the valley era first, then any era, or none', () => {
    expect(soundFor('rain', 'old', 'bed', [bed])).toBe(bed);
    expect(soundFor('rain', 'bright', 'bed', [bed])).toBe(bed);
    expect(soundFor('rain', 'steam', 'bed', [bed, steam])).toBe(steam);
    expect(soundFor('rain', 'old', 'shot', [bed])).toBeUndefined();
    expect(soundFor('wind', 'old', 'bed', [bed])).toBeUndefined();
    // The nearest earlier era's, never a later one's.
    expect(soundFor('rain', 'bright', 'bed', [bed, steam])).toBe(steam);
    expect(soundFor('rain', 'old', 'bed', [steam])).toBeUndefined();
  });
});

describe('the shots', () => {
  it('serves from the sound folder and keeps the engine gains of the brief', () => {
    expect(trackUrl(sound('shot', 'bell'))).toBe(`${SOUND_BASE}old/old-shot-bell.m4a`);
    expect(shotGain('bell')).toBe(0.8);
    expect(shotGain('raid-horn')).toBe(0.8);
    expect(shotGain('thunder')).toBe(0.8);
    expect(shotGain('firework-thump')).toBe(FIREWORK_GAIN['firework-thump']);
    expect(shotGain('howl')).toBe(0.4);
    // The bell, the coins, the cheer, three fireworks, a hand on the table, the howl, the horn, the hall's
    // seal, the skates, the card's stamp, the thunder, four of what playing cards do, the pin and the pencil of
    // the riddle's board, what is heard of the things that take two (five on two ropes, three of a taper, an
    // oak's three), and the three of the valley's own night.
    expect(CUE_IDS.filter(isUntuned)).toHaveLength(33);
  });
});

describe('the loader', () => {
  function loader(fail: string[] = [], decoded: AudioBuffer[] = []) {
    const fetched: string[] = [];
    const l = new SoundLoader(
      {} as BaseAudioContext,
      async (url) => {
        fetched.push(url);
        if (fail.some((f) => url.includes(f))) throw new Error('404');
        return new ArrayBuffer(8);
      },
      async () => {
        const b = buffer();
        decoded.push(b);
        return b;
      },
    );
    return { l, fetched };
  }

  it('fetches a sound once, decodes it, and scales it by its gain once', async () => {
    const decoded: AudioBuffer[] = [];
    const { l, fetched } = loader([], decoded);
    const t = sound('shot', 'bell', { gain: 2 });
    l.want(t);
    l.want(t);
    expect(l.get(t)).toBeUndefined();
    await flush();
    l.want(t);
    await flush();
    expect(fetched).toEqual([`${SOUND_BASE}old/old-shot-bell.m4a`]);
    expect(l.get(t)).toBe(decoded[0]);
    expect(Array.from(decoded[0]!.getChannelData(0))).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(l.readyShots).toEqual(['old-shot-bell']);
  });

  it('marks a failed file failed for the session and never fetches it again', async () => {
    const { l, fetched } = loader(['howl']);
    const t = sound('shot', 'howl');
    l.want(t);
    await flush();
    expect(l.failed(t)).toBe(true);
    l.want(t);
    await flush();
    expect(fetched).toHaveLength(1);
    expect(l.get(t)).toBeUndefined();
  });

  it('scales every channel, so a mono file decoded as two is not left half loud', async () => {
    const chans = [new Float32Array(4).fill(0.25), new Float32Array(4).fill(0.25)];
    const l = new SoundLoader(
      {} as BaseAudioContext,
      async () => new ArrayBuffer(8),
      async () =>
        ({
          length: 4,
          duration: 4,
          numberOfChannels: 2,
          getChannelData: (c: number) => chans[c]!,
        }) as unknown as AudioBuffer,
    );
    l.want(sound('shot', 'bell', { gain: 2 }));
    await flush();
    for (const c of chans) expect(Array.from(c)).toEqual([0.5, 0.5, 0.5, 0.5]);
  });

  it('keeps a ninth bed as it arrives while eight are in play, fetching it once', async () => {
    const { l, fetched } = loader();
    const beds = Array.from({ length: MAX_LOOPS + 1 }, (_, i) => sound('bed', `b${i}`));
    // Eight beds are in play (the engine's keep set); the ninth is a silent level's.
    for (const t of beds.slice(0, MAX_LOOPS)) l.want(t);
    await flush();
    await flush();
    l.trim(new Set(beds.slice(0, MAX_LOOPS).map((t) => t.id)));
    // Each mix asks again until the buffer is there.
    for (let mix = 0; mix < 4; mix++) {
      l.want(beds[MAX_LOOPS]!);
      await flush();
    }
    expect(fetched.filter((u) => u.includes(`b${MAX_LOOPS}.`)).length).toBe(1);
    expect(l.get(beds[MAX_LOOPS]!)).toBeDefined();
    // Once a fading bed drops from the keep set, the cap holds again.
    l.trim(new Set(beds.slice(1).map((t) => t.id)));
    expect(l.decodedBeds).toBe(MAX_LOOPS);
    expect(l.get(beds[MAX_LOOPS]!)).toBeDefined();
  });

  it('keeps the shots and at most MAX_LOOPS beds, least recently used first and never one in play', async () => {
    const { l } = loader();
    const beds = Array.from({ length: MAX_LOOPS + 3 }, (_, i) => sound('bed', `b${i}`));
    const shots = [sound('shot', 'bell'), sound('shot', 'coins')];
    // The first bed is in play (the engine's keep set), so it is never the one let go.
    l.trim(new Set([beds[0]!.id]));
    for (const t of [...shots, ...beds]) l.want(t);
    await flush();
    await flush();
    expect(l.decodedBeds).toBe(MAX_LOOPS);
    expect(l.get(beds[0]!)).toBeDefined();
    expect(l.get(beds[1]!)).toBeUndefined();
    for (const s of shots) expect(l.get(s)).toBeDefined();
  });
});

describe('spot sounds in the loader (P7.0)', () => {
  const spot = (id: string, over: Partial<Track> = {}): Track =>
    sound('shot', id, { id: `old-spot-${id}`, kind: 'spot', file: `old/old-spot-${id}.m4a`, ...over });
  const loopSpot = (id: string) => spot(id, { loopStart: 0.5, loopEnd: 5 });
  function make() {
    const fetched: string[] = [];
    const l = new SoundLoader(
      {} as BaseAudioContext,
      async (url) => {
        fetched.push(url);
        return new ArrayBuffer(8);
      },
      async () => buffer(),
    );
    return { l, fetched };
  }

  it('tells a spot loop from a spot one-off by its loop points, and fetches both from the sound folder', async () => {
    const { l, fetched } = make();
    expect(isLoopSound(loopSpot('cows'))).toBe(true);
    expect(isLoopSound(spot('moo'))).toBe(false);
    expect(isLoopSound(sound('bed', 'rain'))).toBe(true);
    expect(isLoopSound(sound('shot', 'bell'))).toBe(false);
    l.want(loopSpot('cows'));
    l.want(spot('moo'));
    await flush();
    expect(fetched.every((u) => u.startsWith(SOUND_BASE))).toBe(true);
    expect(l.get(loopSpot('cows'))).toBeDefined();
    expect(l.get(spot('moo'))).toBeDefined();
    expect(l.decodedBeds).toBe(1);
    expect(l.decodedShots).toBe(1);
  });

  it('keeps at most 12 loops and 24 one-offs decoded, least recently used first, never one in play or a shot', async () => {
    const { l } = make();
    const loops = Array.from({ length: MAX_LOOPS + 4 }, (_, i) =>
      i % 2 ? loopSpot(`l${i}`) : sound('bed', `b${i}`),
    );
    const offs = Array.from({ length: MAX_ONE_OFFS_DECODED + 5 }, (_, i) =>
      i % 2 ? spot(`o${i}`) : sound('shot', `s${i}`),
    );
    // Two owners keep their own: the bed player the first loop, the spot player the second.
    l.trim(new Set([loops[0]!.id]), 'beds');
    l.trim(new Set([loops[1]!.id]), 'spots');
    for (const t of [...loops, ...offs]) l.want(t);
    await flush();
    await flush();
    expect(l.decodedBeds).toBe(MAX_LOOPS);
    expect(l.decodedShots).toBe(MAX_ONE_OFFS_DECODED);
    expect(l.get(loops[0]!)).toBeDefined();
    expect(l.get(loops[1]!)).toBeDefined();
    expect(l.get(loops[2]!)).toBeUndefined();
    // The shots stay for the session (M1): the oldest spot one-offs go instead.
    expect(l.get(offs[0]!)).toBeDefined();
    expect(l.get(offs[1]!)).toBeUndefined();
    expect(l.get(offs[offs.length - 1]!)).toBeDefined();
    expect(l.readyShots.filter((id) => id.startsWith('old-shot-'))).toHaveLength(Math.ceil(offs.length / 2));
  });

  it('keeps the bed player and the spot player from trimming each other away', async () => {
    const { l } = make();
    const loops = Array.from({ length: MAX_LOOPS + 1 }, (_, i) => loopSpot(`l${i}`));
    l.trim(new Set([loops[0]!.id]), 'spots');
    for (const t of loops) l.want(t);
    await flush();
    await flush();
    // The bed player's own trim (with no beds in play) does not release the spot loop in play.
    l.trim(new Set(), 'beds');
    expect(l.get(loops[0]!)).toBeDefined();
    expect(l.decodedBeds).toBe(MAX_LOOPS);
  });
});

// --- The bed player, with fakes -----------------------------------------------------------------

function fakeCtx() {
  const starts: { rate: number; offset: number; dur: number }[] = [];
  const outs: { value: number; ramps: [number, number][] }[] = [];
  const node = (): Record<string, unknown> => ({ connect: (x: unknown) => x, disconnect: () => undefined });
  return {
    starts,
    outs,
    createBufferSource() {
      const s = node();
      const rec = { rate: 1, offset: 0, dur: 0 };
      s.playbackRate = {
        set value(v: number) {
          rec.rate = v;
        },
      };
      s.start = (_at: number, offset: number, dur: number) => {
        rec.offset = offset;
        rec.dur = dur;
        starts.push(rec);
      };
      s.stop = () => undefined;
      return s as unknown as AudioBufferSourceNode;
    },
    createGain() {
      const g = node();
      const rec = { value: 0, ramps: [] as [number, number][] };
      outs.push(rec);
      g.gain = {
        get value() {
          return rec.value;
        },
        set value(v: number) {
          rec.value = v;
        },
        setValueCurveAtTime: () => undefined,
        cancelScheduledValues: () => undefined,
        setValueAtTime: () => undefined,
        linearRampToValueAtTime: (v: number, at: number) => rec.ramps.push([v, at]),
      };
      return g as unknown as GainNode;
    },
    createBiquadFilter: () => node() as unknown as BiquadFilterNode,
    createStereoPanner() {
      const p = node();
      p.pan = { value: 0, setTargetAtTime: () => undefined };
      return p as unknown as StereoPannerNode;
    },
  };
}

class FakeSource implements SoundSource {
  have = new Set<string>();
  bad = new Set<string>();
  wants = new Set<string>();
  kept: ReadonlySet<string> = new Set();
  want(t: Track) {
    this.wants.add(t.id);
  }
  get(t: Track) {
    return this.have.has(t.id) ? ({ duration: t.seconds } as unknown as AudioBuffer) : undefined;
  }
  failed(t: Track) {
    return this.bad.has(t.id);
  }
  trim(keep: ReadonlySet<string>) {
    this.kept = keep;
  }
}

const RAIN = sound('bed', 'rain');
const CRICKETS = sound('bed', 'crickets');
const level = (id: string, over: Partial<EmitterLevel> = {}): EmitterLevel =>
  ({ id, gain: 0.5, pan: 0.2, ...over }) as EmitterLevel;

function bedSetup() {
  const ctx = fakeCtx();
  const src = new FakeSource();
  const player = new BedPlayer(ctx, src, {} as AudioNode, 5, [RAIN, CRICKETS]);
  return { ctx, src, player };
}

describe('the bed player', () => {
  it('plays the synth for a level with no recording', () => {
    const { player } = bedSetup();
    expect(player.step(level('wind'), 'old', 0, 0.5)).toBe('synth');
  });

  it('asks for the recording, waits for it, then plays it once decoded', () => {
    const { player, src, ctx } = bedSetup();
    expect(player.step(level('rain'), 'old', 0, 0.5)).toBe('wait');
    expect(src.wants.has(RAIN.id)).toBe(true);
    expect(player.step(level('rain'), 'old', 1, 1.5)).toBe('wait');
    src.have.add(RAIN.id);
    expect(player.step(level('rain'), 'old', 1.5, 2)).toBe('recorded');
    expect(player.plays('rain')).toBe(true);
    expect(ctx.starts.length).toBeGreaterThan(0);
    // The level's gain is the voice's target.
    expect(ctx.outs.some((o) => o.ramps.some(([v]) => v === 0.5))).toBe(true);
  });

  it('plays the synth when BED_WAIT passes with the file still on its way, and hands over when it arrives', () => {
    const { player, src } = bedSetup();
    expect(player.step(level('rain'), 'old', 0, 0.5)).toBe('wait');
    expect(player.step(level('rain'), 'old', BED_WAIT - 0.1, BED_WAIT + 0.4)).toBe('wait');
    expect(player.step(level('rain'), 'old', BED_WAIT, BED_WAIT + 0.5)).toBe('synth');
    expect(player.plays('rain')).toBe(false);
    src.have.add(RAIN.id);
    // The recording takes over; the engine no longer hears the synth voice, which fades out.
    expect(player.step(level('rain'), 'old', BED_WAIT + 1, BED_WAIT + 1.5)).toBe('recorded');
  });

  it('plays the synth for a file that failed', () => {
    const { player, src } = bedSetup();
    src.bad.add(RAIN.id);
    expect(player.step(level('rain'), 'old', 0, 0.5)).toBe('synth');
  });

  it("chirps at the level's rate, and a new rate starts a fresh voice and fades the old one", () => {
    const { player, src, ctx } = bedSetup();
    src.have.add(CRICKETS.id);
    expect(player.step(level('crickets', { rate: 0.88 }), 'old', 0, 0.5)).toBe('recorded');
    expect(ctx.starts.every((s) => s.rate === 0.88)).toBe(true);
    const before = ctx.starts.length;
    expect(player.step(level('crickets', { rate: 1 }), 'old', 10, 10.5)).toBe('recorded');
    expect(ctx.starts.length).toBeGreaterThan(before);
    expect(ctx.starts[ctx.starts.length - 1]!.rate).toBe(1);
    // The old voice ramps to silence.
    expect(ctx.outs.some((o) => o.ramps.some(([v]) => v === 0))).toBe(true);
  });

  it('fades a bed whose level is gone, lets it go after a few seconds, and keeps its sound loaded while it plays', () => {
    const { player, src } = bedSetup();
    src.have.add(RAIN.id);
    player.step(level('rain'), 'old', 0, 0.5);
    player.settle(new Set(['rain']), 0.5);
    expect(src.kept.has(RAIN.id)).toBe(true);
    player.settle(new Set(), 1);
    expect(player.plays('rain')).toBe(true);
    player.settle(new Set(), 5);
    expect(player.plays('rain')).toBe(false);
    expect(src.kept.has(RAIN.id)).toBe(false);
  });
});

describe('a loop at a rate', () => {
  it('times its stretches by the rate and keeps the seam in audio time', () => {
    const t = { loopStart: 1, loopEnd: 11, seconds: 12 };
    const [a, b] = loopSegments(t, 0, 0, 2, SEAM, 0.5);
    expect(a!.offset).toBe(1);
    expect(a!.duration).toBeCloseTo(20, 6);
    expect(b!.start).toBeCloseTo(20 - SEAM, 6);
    expect(b!.fadeIn).toBe(SEAM);
    const [plain] = loopSegments(t, 0, 0, 1);
    expect(plain!.duration).toBeCloseTo(10, 6);
  });
});
