import { describe, expect, it } from 'vitest';
import {
  emptyPlaces,
  emptyPresence,
  mixAmbience,
  type AmbienceConditions,
  type AmbienceScene,
} from './ambience';
import {
  ABRUPT_FADE,
  FADE_IN,
  FADE_OUT,
  INDOOR_GAIN,
  INDOOR_LOWPASS_HZ,
  LoopLoader,
  LoopVoice,
  MIN_QUIET,
  MusicianDirector,
  SEAM,
  BASE_GAIN,
  candidates,
  musicianGain,
  envAt,
  gainAt,
  inHours,
  loopSegments,
  startInto,
  type MusicianConditions,
} from './musicians';
import { seededRand } from './rng';
import type { LoopPlace, Track } from './tracks';
import type { TownMusic } from './tunes';

function loop(place: LoopPlace, hours: [number, number], over: Partial<Track> = {}): Track {
  return {
    id: `loop-${place}`,
    kind: 'loop',
    era: 'old',
    file: `old/loop-${place}.m4a`,
    bytes: 1,
    place,
    hours,
    indoor: place === 'tavern' || place === 'cottage',
    seconds: 30,
    lead: 0,
    tail: 30,
    gain: 1,
    lufs: -23,
    truePeak: -3,
    bpm: 90,
    downbeat: 0,
    beatsPerBar: 4,
    key: 'G',
    mode: 'major',
    loopStart: 1,
    loopEnd: 29,
    ...over,
  };
}

const TRACKS: Track[] = [
  loop('tavern', [17, 23]),
  loop('market', [9, 16]),
  loop('green', [10, 17]),
  loop('fields', [6, 11]),
  loop('windmill', [8, 17]),
  loop('cottage', [18, 22], { seasons: [2, 3] }),
];
const MARKET = TRACKS[1]!;
const GREEN = TRACKS[2]!;

function scene(at: Partial<Record<LoopPlace, number>> = {}): AmbienceScene {
  const places = emptyPlaces();
  for (const [k, n] of Object.entries(at)) places[k as LoopPlace] = { amount: n, dx: 0, dz: 0 };
  return {
    water: emptyPresence(),
    forest: emptyPresence(),
    grass: emptyPresence(),
    height: 0,
    hammer: emptyPresence(),
    anvil: emptyPresence(),
    saw: emptyPresence(),
    market: emptyPresence(),
    homes: emptyPresence(),
    places,
    radius: 30,
  };
}

const C: MusicianConditions = { hour: 12, season: 1, festival: false, zoom: 60, yaw: 0, era: 'old' };
const who = (s: AmbienceScene, c: Partial<MusicianConditions> = {}) =>
  candidates(s, { ...C, ...c }, TRACKS).map((x) => x.track.place);

describe('places and hours', () => {
  it('wraps hours past midnight and excludes the end hour', () => {
    expect(inHours(17, [17, 23])).toBe(true);
    expect(inHours(23, [17, 23])).toBe(false);
    expect(inHours(2, [22, 4])).toBe(true);
    expect(inHours(5, [22, 4])).toBe(false);
  });

  it.each([
    ['tavern', 18, 12],
    ['market', 12, 20],
    ['green', 12, 8],
    ['fields', 8, 14],
    ['windmill', 12, 20],
  ] as const)('%s plays in its hours and not outside them', (place, inside, outside) => {
    const s = scene({ [place]: 1 });
    expect(who(s, { hour: inside })).toEqual([place]);
    expect(who(s, { hour: outside })).toEqual([]);
  });

  it('plays the cottage fiddle only on autumn and winter evenings', () => {
    const s = scene({ cottage: 3 });
    expect(who(s, { hour: 19, season: 2 })).toEqual(['cottage']);
    expect(who(s, { hour: 19, season: 3 })).toEqual(['cottage']);
    expect(who(s, { hour: 19, season: 1 })).toEqual([]);
    expect(who(s, { hour: 23, season: 3 })).toEqual([]);
  });

  it('is silent for another era, in the festival, and where nothing is', () => {
    // A later era's tunes never play early.
    const later: Track[] = TRACKS.map((t) => ({ ...t, era: 'steam' }));
    expect(candidates(scene({ market: 1 }), C, later)).toEqual([]);
    // The Age of Steam keeps the Old Age's players until it has its own.
    expect(who(scene({ market: 1 }), { era: 'steam' })).toEqual(['market']);
    expect(who(scene({ market: 1 }), { festival: true })).toEqual([]);
    expect(who(scene())).toEqual([]);
  });

  it('puts the strongest first, after distance and zoom', () => {
    const s = scene({ market: 1, green: 1 });
    s.places!.green = { amount: 1, dx: 20, dz: 0 };
    expect(who(s)[0]).toBe('market');
    expect(candidates(s, { ...C, zoom: 200 }, TRACKS).every((c) => c.strength < 0.35)).toBe(true);
  });

  it('skips a file that failed', () => {
    expect(candidates(scene({ market: 1 }), C, TRACKS, (t) => t.place !== 'market')).toEqual([]);
  });

  it('pans to the side of the place', () => {
    const s = scene({ market: 1 });
    s.places!.market = { amount: 1, dx: 15, dz: 0 };
    expect(candidates(s, C, TRACKS)[0]!.pan).toBeGreaterThan(0);
  });
});

function play(d: MusicianDirector, now: number, until: number | null, track: Track = MARKET, strength = 1) {
  return d.step(now, until, [{ track, strength, pan: 0 }], false);
}

describe('indoor muffling', () => {
  it('plays an indoor track 4 dB quieter than an outdoor one of the same strength', () => {
    const a = play(new MusicianDirector(), 0, 30, TRACKS[0]!).voices[0]!;
    const b = play(new MusicianDirector(), 0, 30, MARKET).voices[0]!;
    expect(a.gain / b.gain).toBeCloseTo(INDOOR_GAIN, 6);
    expect(20 * Math.log10(INDOOR_GAIN)).toBeCloseTo(-4, 6);
  });

  it('puts a 1.2 kHz lowpass on an indoor voice and none on an outdoor one', () => {
    const indoor = fakeCtx();
    new LoopVoice(indoor, TRACKS[0]!, fakeBuffer(), fakeNode(), 1);
    expect(indoor.filters.map((f) => [f.type, f.frequency.value])).toEqual([['lowpass', INDOOR_LOWPASS_HZ]]);
    const outdoor = fakeCtx();
    new LoopVoice(outdoor, MARKET, fakeBuffer(), fakeNode(), 1);
    expect(outdoor.filters).toEqual([]);
  });
});

describe('only while the soundtrack rests', () => {
  it('plays nothing while a piece plays or waits (no quiet gap)', () => {
    const d = new MusicianDirector();
    expect(play(d, 100, null).voices).toEqual([]);
    expect(play(d, 101, null).voices).toEqual([]);
  });

  it('plays nothing in the festival, even in a gap', () => {
    const d = new MusicianDirector();
    expect(d.step(0, 40, [{ track: MARKET, strength: 1, pan: 0 }], true).voices).toEqual([]);
  });

  it('does not start with under 8 s of quiet left, and does at 8', () => {
    expect(play(new MusicianDirector(), 0, MIN_QUIET - 0.1).voices).toEqual([]);
    expect(play(new MusicianDirector(), 0, MIN_QUIET).voices).toHaveLength(1);
  });

  it('fades in over 3 s and is silent by the gap end, its fade out starting 3 s before', () => {
    const v = play(new MusicianDirector(), 10, 50).voices[0]!;
    expect(envAt(v, 10)).toBe(0);
    expect(envAt(v, 10 + FADE_IN / 2)).toBeCloseTo(0.5, 6);
    expect(envAt(v, 13)).toBe(1);
    expect(envAt(v, 50 - FADE_OUT - 0.01)).toBe(1);
    expect(envAt(v, 50 - FADE_OUT / 2)).toBeCloseTo(0.5, 6);
    expect(envAt(v, 50)).toBe(0);
    expect(gainAt(v, 51)).toBe(0);
  });

  it('is silent at the end of even the shortest gap it starts in', () => {
    const v = play(new MusicianDirector(), 0, MIN_QUIET).voices[0]!;
    expect(envAt(v, MIN_QUIET)).toBe(0);
    expect(envAt(v, 5)).toBeCloseTo(1, 6);
  });

  it('bows out fast when the gap is cut short (a piece called early, the festival begins)', () => {
    const d = new MusicianDirector();
    play(d, 0, 100);
    play(d, 10, 100);
    const mix = play(d, 20, null);
    expect(mix.voices).toHaveLength(1);
    expect(envAt(mix.voices[0]!, 20 + ABRUPT_FADE)).toBeCloseTo(0, 9);
    expect(play(d, 21, null).voices).toEqual([]);
    // The next gap starts a fresh fade in.
    const next = play(d, 60, 120).voices[0]!;
    expect(envAt(next, 60)).toBe(0);
  });

  it('does not begin a second one when the gap is nearly over', () => {
    const d = new MusicianDirector();
    play(d, 0, 30, MARKET);
    const mix = d.step(25, 30, [{ track: GREEN, strength: 1, pan: 0 }], false);
    expect(mix.voices.filter((v) => v.track.place === 'green')).toHaveLength(0);
  });
});

describe('never two at once', () => {
  it('crossfades a change of musician over 4.5 s, then only one remains', () => {
    const d = new MusicianDirector();
    play(d, 0, 100, MARKET);
    play(d, 5, 100, MARKET);
    const mix = play(d, 6, 100, GREEN);
    expect(mix.voices.map((v) => v.track.place)).toEqual(['market', 'green']);
    const [out, inn] = mix.voices as [(typeof mix.voices)[0], (typeof mix.voices)[0]];
    expect(envAt(out, 6)).toBe(1);
    expect(envAt(out, 8.25)).toBeCloseTo(0.5, 6);
    expect(envAt(out, 10.5)).toBe(0);
    expect(envAt(inn, 9)).toBe(1);
    expect(play(d, 10.6, 100, GREEN).voices.map((v) => v.track.place)).toEqual(['green']);
  });

  it('is won by another only once they have been the stronger for a while', () => {
    const d = new MusicianDirector();
    const by = (now: number, green: number) =>
      d
        .step(
          now,
          100,
          [
            { track: GREEN, strength: green, pan: 0 },
            { track: MARKET, strength: 0.5, pan: 0 },
          ].sort((a, b) => b.strength - a.strength),
          false,
        )
        .voices.map((v) => v.track.place);
    expect(by(0, 0.1)).toEqual(['market']);
    // A look over at the green and back again changes nobody's tune.
    expect(by(5, 0.9)).toEqual(['market']);
    expect(by(6.5, 0.9)).toEqual(['market']);
    expect(by(7, 0.4)).toEqual(['market']);
    expect(by(8, 0.9)).toEqual(['market']);
    expect(by(10, 0.9)).toEqual(['market']);
    expect(by(10.5, 0.9)).toEqual(['market', 'green']);
  });

  it('goes on from where it is when one comes back while it is dying away', () => {
    const d = new MusicianDirector();
    play(d, 0, 100, MARKET);
    const before = play(d, 5, 100, MARKET).voices[0]!;
    // Off into the woods, where nobody plays, and back after two seconds.
    d.step(6, 100, [], false);
    const back = play(d, 8, 100, MARKET).voices;
    expect(back).toHaveLength(1);
    expect(back[0]).toBe(before);
    const level = envAt(back[0]!, 8);
    expect(level).toBeCloseTo(1 - 2 / 4.5, 6);
    expect(envAt(back[0]!, 8.5)).toBeGreaterThan(level);
    expect(envAt(back[0]!, 10)).toBe(1);
  });

  it('makes way gently for a tune in the street, and at once for a piece', () => {
    const d = new MusicianDirector();
    play(d, 0, 100, MARKET);
    play(d, 5, 100, MARKET);
    const v = d.step(6, null, [], false, () => true, true).voices[0]!;
    expect(envAt(v, 6 + ABRUPT_FADE)).toBeGreaterThan(0.7);
    expect(envAt(v, 8.25)).toBe(0);
  });

  it('keeps the one playing unless another is clearly stronger', () => {
    const d = new MusicianDirector();
    play(d, 0, 100, MARKET, 0.5);
    const mix = d.step(
      5,
      100,
      [
        { track: GREEN, strength: 0.55, pan: 0 },
        { track: MARKET, strength: 0.5, pan: 0 },
      ],
      false,
    );
    expect(mix.voices.map((v) => v.track.id)).toEqual([MARKET.id]);
  });

  it('has the one playing and the one leaving at most, in a walk back and forth', () => {
    const d = new MusicianDirector();
    let most = 0;
    const walk = [MARKET, GREEN, MARKET, GREEN];
    for (let i = 0; i < 40; i++)
      most = Math.max(most, play(d, i * 0.5, 100, walk[Math.floor(i / 10)]).voices.length);
    expect(most).toBeLessThanOrEqual(2);
  });

  it('stays silent until the file is loaded', () => {
    const d = new MusicianDirector();
    expect(d.step(0, 50, [{ track: MARKET, strength: 1, pan: 0 }], false, () => false).voices).toEqual([]);
  });
});

describe('the tavern murmur', () => {
  const base: AmbienceConditions = {
    hour: 19,
    season: 1,
    weather: 'clear',
    frozen: false,
    festival: false,
    zoom: 60,
    yaw: 0,
  };
  const withMarket = (taverns: number, market: number): AmbienceScene => {
    const s = scene({ tavern: taverns });
    s.market = { amount: market, dx: 0, dz: 0 };
    return s;
  };
  const murmur = (c: Partial<AmbienceConditions>, s: AmbienceScene) =>
    mixAmbience(s, { ...base, ...c }).find((l) => l.id === 'murmur')?.gain ?? 0;

  it('eases down by the musicians level while they play', () => {
    const s = withMarket(1, 2);
    const quiet = murmur({}, s);
    expect(quiet).toBeGreaterThan(0.03);
    expect(murmur({ tavernMusic: 0.5 }, s)).toBeCloseTo(quiet * 0.5, 6);
    expect(murmur({ tavernMusic: 1 }, s)).toBe(0);
  });

  it('leaves the stalls part of the murmur alone', () => {
    const s = withMarket(1, 4);
    expect(murmur({ tavernMusic: 1 }, s)).toBeCloseTo(murmur({}, s) * 0.5, 6);
  });

  it('is the director that reports the tavern level, eased in with the fade', () => {
    const d = new MusicianDirector();
    const tavern = TRACKS[0]!;
    play(d, 0, 100, tavern);
    expect(play(d, 1.5, 100, tavern).tavernMusic).toBeCloseTo(0.5, 6);
    expect(play(d, 3, 100, tavern).tavernMusic).toBe(1);
    expect(play(new MusicianDirector(), 3, 100, MARKET).tavernMusic).toBe(0);
  });
});

describe('clean loops', () => {
  const span = { loopStart: 1, loopEnd: 29, seconds: 30 };

  it('starts each stretch as the last one fades, with no gap', () => {
    const segs = loopSegments(span, 10, 100, 4);
    expect(segs[0]).toMatchObject({ offset: 11, duration: 18, fadeIn: 0, fadeOut: SEAM });
    for (let i = 1; i < segs.length; i++) {
      const prev = segs[i - 1]!;
      const seg = segs[i]!;
      expect(seg.offset).toBe(1);
      expect(seg.duration).toBe(28);
      expect(seg.fadeIn).toBe(SEAM);
      expect(seg.start).toBeCloseTo(prev.start + prev.duration - SEAM, 9);
      expect(seg.start).toBeLessThan(prev.start + prev.duration);
    }
  });

  it('starts somewhere in the loop, seeded, and never in the last seam', () => {
    const starts = new Set<number>();
    for (let s = 0; s < 20; s++) {
      const into = startInto(span, seededRand(s));
      expect(into).toBeGreaterThanOrEqual(0);
      expect(into).toBeLessThanOrEqual(28 - 2 * SEAM);
      starts.add(Math.round(into));
    }
    expect(starts.size).toBeGreaterThan(5);
    expect(startInto(span, seededRand(3))).toBe(startInto(span, seededRand(3)));
  });

  it('plays overlapping sources through a voice with equal-power curves', () => {
    const ctx = fakeCtx();
    const v = new LoopVoice(ctx, MARKET, fakeBuffer(), fakeNode(), 5);
    // Pumped as often as the engine does (a stall is tested below), so no stretch is ever late.
    for (let t = 0; t <= 80; t += 2) v.pump(t);
    expect(ctx.sources.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < ctx.sources.length; i++) {
      const prev = ctx.sources[i - 1]!;
      const s = ctx.sources[i]!;
      expect(s.startAt).toBeLessThan(prev.startAt + prev.dur);
      expect(s.startAt).toBeCloseTo(prev.startAt + prev.dur - SEAM, 9);
      expect(s.offset).toBe(1);
    }
    const g = ctx.gains.find((x) => x.curves.length === 2)!;
    const [fin, fout] = [g.curves[0]!.values, g.curves[1]!.values];
    const n = fin.length;
    for (let i = 0; i < n; i++) expect(fin[i]! ** 2 + fout[i]! ** 2).toBeCloseTo(1, 5);
  });
});

/** A context whose gain params record events the way Web Audio does, and reject a curve over one. */
function strictCtx(clock: { now: number }) {
  const sources: { startAt: number; offset: number; dur: number }[] = [];
  const node = (): Record<string, unknown> => ({ connect: (x: unknown) => x, disconnect: () => undefined });
  return {
    sources,
    createBufferSource() {
      const s = node();
      s.start = (at: number, offset: number, dur: number) => sources.push({ startAt: at, offset, dur });
      s.stop = () => undefined;
      s.playbackRate = { value: 1 };
      return s as unknown as AudioBufferSourceNode;
    },
    createGain() {
      const g = node();
      const events: { t: number; d: number }[] = [];
      const at = (t: number, d = 0) => {
        if (events.some((e) => e.t < t + d && t < e.t + Math.max(e.d, 1e-9) && !(d === 0 && e.d === 0))) {
          throw new Error('NotSupportedError: overlaps another event');
        }
        events.push({ t, d });
      };
      let value = 1;
      g.gain = {
        get value() {
          return value;
        },
        set value(v: number) {
          value = v;
          at(clock.now);
        },
        setValueCurveAtTime: (_v: Float32Array, t: number, d: number) => at(t, d),
        cancelScheduledValues: () => undefined,
        setValueAtTime: (_v: number, t: number) => at(t),
        linearRampToValueAtTime: () => undefined,
      };
      return g as unknown as GainNode;
    },
    createBiquadFilter: () => ({ ...node(), frequency: { value: 0 } }) as unknown as BiquadFilterNode,
    createStereoPanner: () =>
      ({ ...node(), pan: { value: 0, setTargetAtTime: () => undefined } }) as unknown as StereoPannerNode,
  };
}

describe('a loop voice after a stall', () => {
  /** Pumps once, then again `late` seconds after the first stretch's seam ought to have begun. */
  function stalled(late: number, rate = 1) {
    const clock = { now: 0 };
    const ctx = strictCtx(clock);
    const v = new LoopVoice(ctx, MARKET, fakeBuffer(), fakeNode(), 5, rate);
    v.pump(0);
    const due = v.played.at(-1)!.start + v.played.at(-1)!.duration - SEAM;
    clock.now = due + late;
    return { v, ctx, clock, due };
  }

  it('starts a stretch that is due already just past now, at the matching place in the loop', () => {
    const { v, ctx, clock, due } = stalled(0.2);
    expect(() => v.pump(clock.now)).not.toThrow();
    const s = ctx.sources.at(-1)!;
    // Just past the clock (which moves on while the stretch is scheduled), never at or behind it.
    expect(s.startAt).toBeGreaterThan(clock.now);
    expect(s.startAt).toBeLessThanOrEqual(clock.now + 0.1);
    expect(s.offset).toBeCloseTo(1 + (s.startAt - due), 9);
    // And it carries on: the next stretch follows its seam, never behind the clock.
    expect(v.played.at(-1)!.start + v.played.at(-1)!.duration - SEAM).toBeGreaterThan(due);
    for (const x of ctx.sources.slice(1)) expect(x.startAt).toBeGreaterThanOrEqual(clock.now - 1e-9);
  });

  it('keeps playing after a stall of many loops, with no source in the past', () => {
    const { v, ctx, clock } = stalled(100);
    const before = ctx.sources.length;
    expect(() => v.pump(clock.now)).not.toThrow();
    expect(ctx.sources.length).toBeGreaterThan(before);
    for (const x of ctx.sources.slice(before)) {
      expect(x.startAt).toBeGreaterThanOrEqual(clock.now - 1e-9);
      expect(x.offset).toBeGreaterThanOrEqual(1);
      expect(x.offset).toBeLessThan(29);
    }
  });

  it('scales the place in the loop by the playback rate', () => {
    const { v, ctx, clock, due } = stalled(0.2, 0.5);
    v.pump(clock.now);
    const s = ctx.sources.at(-1)!;
    expect(s.offset).toBeCloseTo(1 + (s.startAt - due) * 0.5, 9);
  });

  it('schedules nothing, and ends, for a loop no longer than its seam allows', () => {
    for (const over of [{ loopStart: 1, loopEnd: 1.2 }, { loopStart: 5, loopEnd: 5 }, { loopEnd: 0.5 }]) {
      const ctx = strictCtx({ now: 0 });
      const v = new LoopVoice(ctx, loop('market', [9, 16], over), fakeBuffer(), fakeNode(), 5);
      v.pump(0);
      expect(ctx.sources.length).toBe(0);
    }
  });
});

describe('loading', () => {
  const dec = {
    decodeAudioData: async (d: ArrayBuffer) => ({ len: d.byteLength }) as unknown as AudioBuffer,
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('fetches once and keeps the decoded loop', async () => {
    const urls: string[] = [];
    const l = new LoopLoader(dec, async (u) => {
      urls.push(u);
      return new ArrayBuffer(4);
    });
    l.want(MARKET);
    l.want(MARKET);
    expect(l.get(MARKET)).toBeUndefined();
    await flush();
    expect(l.get(MARKET)).toBeDefined();
    l.want(MARKET);
    expect(urls).toEqual(['/audio/music/old/loop-market.m4a']);
  });

  it('leaves silence on a failure and never retries it', async () => {
    let n = 0;
    const l = new LoopLoader(dec, async () => {
      n++;
      throw new Error('404');
    });
    l.want(MARKET);
    await flush();
    expect(l.failed(MARKET)).toBe(true);
    expect(l.get(MARKET)).toBeUndefined();
    l.want(MARKET);
    await flush();
    expect(n).toBe(1);
    expect(candidates(scene({ market: 1 }), C, TRACKS, (x) => !l.failed(x))).toEqual([]);
  });

  it('keeps only a few decoded, never the ones in use', async () => {
    const l = new LoopLoader(dec, async () => new ArrayBuffer(4));
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => loop('market', [0, 24], { id: n }));
    for (const t of many) l.want(t);
    await flush();
    l.trim(new Set(['a']));
    expect(l.get(many[0]!)).toBeDefined();
    expect(many.filter((t) => l.get(t)).length).toBeLessThanOrEqual(4);
  });
});

// --- Fakes --------------------------------------------------------------------------------------

function fakeNode(): AudioNode {
  return { connect: (x: unknown) => x, disconnect: () => undefined } as unknown as AudioNode;
}

function fakeBuffer(): AudioBuffer {
  return { duration: 30 } as unknown as AudioBuffer;
}

function fakeCtx() {
  const sources: { startAt: number; offset: number; dur: number }[] = [];
  const gains: { curves: { values: Float32Array; at: number; dur: number }[] }[] = [];
  const filters: { type: string; frequency: { value: number } }[] = [];
  const node = (): Record<string, unknown> => ({ connect: (x: unknown) => x, disconnect: () => undefined });
  return {
    sources,
    gains,
    filters,
    createBufferSource() {
      const s = node();
      s.start = (at: number, offset: number, dur: number) => sources.push({ startAt: at, offset, dur });
      s.stop = () => undefined;
      return s as unknown as AudioBufferSourceNode;
    },
    createGain() {
      const g = node();
      const rec = { curves: [] as { values: Float32Array; at: number; dur: number }[] };
      gains.push(rec);
      g.gain = {
        value: 1,
        setValueCurveAtTime: (values: Float32Array, at: number, dur: number) =>
          rec.curves.push({ values, at, dur }),
        cancelScheduledValues: () => undefined,
        setValueAtTime: () => undefined,
        linearRampToValueAtTime: () => undefined,
      };
      return g as unknown as GainNode;
    },
    createBiquadFilter() {
      const f = node();
      f.frequency = { value: 0 };
      filters.push(f as unknown as (typeof filters)[0]);
      return f as unknown as BiquadFilterNode;
    },
    createStereoPanner() {
      const p = node();
      p.pan = { value: 0, setTargetAtTime: () => undefined };
      return p as unknown as StereoPannerNode;
    },
  };
}

describe('musicianGain', () => {
  it("keeps a quiet loop's own gain out of the clamp", () => {
    // The cottage fiddle comes from the sound model at -41 LUFS and needs about +23 dB.
    const quiet = loop('cottage', [18, 22], { gain: 13.6 });
    expect(musicianGain({ track: quiet, strength: 1, pan: 0 })).toBeCloseTo(
      BASE_GAIN * INDOOR_GAIN * 13.6,
      6,
    );
    const near = loop('market', [9, 16], { gain: 4 });
    expect(musicianGain({ track: near, strength: 0.5, pan: 0 })).toBeCloseTo(BASE_GAIN * 0.5 * 4, 6);
    // The player's own part never goes past BASE_GAIN, whatever the strength.
    expect(musicianGain({ track: near, strength: 3, pan: 0 })).toBeCloseTo(BASE_GAIN * 4, 6);
  });
});

// Three tunes a place, one a day, and the outdoor musicians heard from where the plan stands them.
describe('one tune a place, by the plan', () => {
  const MORE: Track[] = [
    ...TRACKS,
    loop('market', [9, 16], { id: 'loop-market-2' }),
    loop('market', [9, 16], { id: 'loop-market-3' }),
    loop('tavern', [17, 23], { id: 'loop-tavern-2' }),
  ];
  const turns = (market: number, tavern = 0): TownMusic['turns'] => ({
    cottage: 0,
    fields: 0,
    green: 0,
    market,
    tavern,
    windmill: 0,
  });
  const ids = (cs: { track: Track }[]): string[] => cs.map((c) => c.track.id);
  const cond = (c: Partial<MusicianConditions>): MusicianConditions => ({ ...C, ...c });

  it('never offers two tunes of one place, with or without a plan', () => {
    const s = scene({ market: 1, tavern: 1 });
    expect(ids(candidates(s, cond({ hour: 12 }), MORE, undefined, null))).toEqual(['loop-market']);
    expect(ids(candidates(s, cond({ hour: 18 }), MORE, undefined, null))).toEqual(['loop-tavern']);
  });

  it('plays the tune of the place’s turn, the next one the next day, round again after three', () => {
    const s = scene({ market: 1 });
    const town = (turn: number): TownMusic => ({
      turns: turns(turn),
      out: [{ place: 'market', x: 10, z: 10 }],
      listener: { x: 10, z: 10 },
    });
    const heard = [0, 1, 2, 3].map(
      (t) => ids(candidates(s, cond({ hour: 12 }), MORE, undefined, town(t)))[0],
    );
    expect(heard).toEqual(['loop-market', 'loop-market-2', 'loop-market-3', 'loop-market']);
    // A file that failed gives its day to the next tune rather than silence.
    const ok = (t: Track): boolean => t.id !== 'loop-market-2';
    expect(ids(candidates(s, cond({ hour: 12 }), MORE, ok, town(1)))).toEqual(['loop-market-3']);
  });

  it('hears an outdoor musician only while the plan has them out, from where they stand', () => {
    const s = scene({ market: 1, green: 1 });
    const town: TownMusic = {
      turns: turns(0),
      out: [{ place: 'market', x: 40, z: 10 }],
      listener: { x: 10, z: 10 },
    };
    const heard = candidates(s, cond({ hour: 12 }), MORE, undefined, town);
    // The green has a well in earshot but nobody playing today: silent. The busker is 30 tiles east.
    expect(ids(heard)).toEqual(['loop-market']);
    expect(heard[0]!.pan).toBeGreaterThan(0);
    const near = candidates(s, cond({ hour: 12 }), MORE, undefined, { ...town, listener: { x: 39, z: 10 } });
    expect(near[0]!.strength).toBeGreaterThan(heard[0]!.strength);
    // Nobody out: no outdoor tune, whatever buildings are near.
    expect(candidates(s, cond({ hour: 12 }), MORE, undefined, { ...town, out: [] })).toEqual([]);
  });

  it('keeps the tavern and the cottage to their hours behind their walls, on the plan’s turn', () => {
    const s = scene({ tavern: 1 });
    const town: TownMusic = { turns: turns(0, 1), out: [], listener: { x: 0, z: 0 } };
    expect(ids(candidates(s, cond({ hour: 18 }), MORE, undefined, town))).toEqual(['loop-tavern-2']);
    expect(candidates(s, cond({ hour: 12 }), MORE, undefined, town)).toEqual([]);
  });
});
