// Recorded music (M1): the loader (its cap of three, failure, release) and the music player playing
// a recorded choice against a fake audio context: from lead to tail at the track's gain on its own
// output, never through the music EQ; the fallback to a composed piece; no fade when the hour turns;
// key, mode and beat from the track; and the festival's splice into its ending and the crowd's claps.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SoundBank } from './bank';
import type { MusicContext } from './director';
import { MusicPlayer } from './music';
import { RecordedLoader, MAX_DECODED } from './recorded';
import { TRACKS } from './tracks.data';
import { tonicMidi, type Track, type TrackLoader } from './tracks';

function track(over: Partial<Track> & { id: string }): Track {
  return {
    kind: 'piece',
    era: 'old',
    file: `old/${over.id}.m4a`,
    bytes: 1000,
    seconds: 80,
    lead: 0.5,
    tail: 78,
    gain: 0.8,
    lufs: -14,
    truePeak: -1,
    bpm: 96,
    downbeat: 2,
    beatsPerBar: 4,
    key: 'Bb',
    mode: 'major',
    ...over,
  };
}

const AFTERNOON = track({ id: 'old-afternoon-bright', phase: 'afternoon', energy: 'bright' });
const BPM = 116;
const BAR = (60 / BPM) * 2;
const PHRASE = 8 * BAR;
/** A festival set: first downbeat at 0.52 s, a phrase end every 8 bars, its outro two bars before the end. */
const SET = track({
  id: 'old-festival-village',
  kind: 'festival',
  ranks: [1],
  bpm: BPM,
  beatsPerBar: 2,
  downbeat: 0.52,
  lead: 0.3,
  seconds: 131,
  tail: 128,
  key: 'G',
  cuts: Array.from({ length: 14 }, (_, i) => 0.52 + (i + 1) * PHRASE),
  outro: 120.4,
  gain: 1.1,
});

// --- Fakes ------------------------------------------------------------------------------------

class Param {
  value = 1;
  events: { op: 'set' | 'ramp' | 'cancel'; v: number; t: number }[] = [];
  setValueAtTime(v: number, t: number) {
    this.value = v;
    this.events.push({ op: 'set', v, t });
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.value = v;
    this.events.push({ op: 'ramp', v, t });
  }
  cancelScheduledValues(t: number) {
    this.events.push({ op: 'cancel', v: 0, t });
  }
  setTargetAtTime() {}
}
class Node {
  gain = new Param();
  pan = new Param();
  to: Node[] = [];
  connect(n: Node) {
    this.to.push(n);
    return n;
  }
  disconnect() {}
}
class Source extends Node {
  buffer: { duration: number; key?: string; recorded?: boolean } | null = null;
  playbackRate = new Param();
  starts: { at: number; offset?: number }[] = [];
  stops: number[] = [];
  start(at = 0, offset?: number) {
    this.starts.push({ at, offset });
  }
  stop(at = 0) {
    this.stops.push(at);
  }
}
function reaches(from: Node, target: Node, seen = new Set<Node>()): boolean {
  if (from === target) return true;
  if (seen.has(from)) return false;
  seen.add(from);
  return from.to.some((n) => reaches(n, target, seen));
}

class FakeLoader implements TrackLoader {
  have = new Map<string, { duration: number; recorded: boolean }>();
  bad = new Set<string>();
  wants: string[] = [];
  released: string[] = [];
  want(t: Track) {
    this.wants.push(t.id);
  }
  get(t: Track) {
    return this.have.get(t.id) as unknown as AudioBuffer | undefined;
  }
  failed(t: Track) {
    return this.bad.has(t.id);
  }
  release(t: Track) {
    this.released.push(t.id);
    this.have.delete(t.id);
  }
  load(...ts: Track[]) {
    for (const t of ts) this.have.set(t.id, { duration: t.seconds, recorded: true });
  }
}

function setup(tracks: Track[] = [AFTERNOON, SET]) {
  let now = 0;
  const sources: Source[] = [];
  const ctx = {
    get currentTime() {
      return now;
    },
    createGain: () => new Node(),
    createStereoPanner: () => new Node(),
    createBufferSource() {
      const s = new Source();
      sources.push(s);
      return s;
    },
  };
  const bank = {
    want: (job: { inst?: string; midi?: number }) => `${job.inst}:${job.midi}`,
    has: () => true,
    get: (key: string) => ({ duration: 0.2, key }),
  } as unknown as SoundBank;
  const musicOut = new Node();
  const crowdOut = new Node();
  const recordedOut = new Node();
  const loader = new FakeLoader();
  const player = new MusicPlayer(
    ctx as unknown as AudioContext,
    bank,
    musicOut as never,
    7,
    null,
    crowdOut as never,
    loader,
    recordedOut as never,
    tracks,
  );
  const base: MusicContext = { rank: 1, era: 'old', weather: 'clear', festival: false, valleySeed: 4 };
  const api = {
    player,
    loader,
    sources,
    musicOut,
    crowdOut,
    recordedOut,
    at: () => now,
    hour: 13,
    c: { ...base } as MusicContext,
    run(to: number, step = 0.1) {
      while (now < to) {
        now += step;
        player.update(api.hour, 0, api.c);
      }
    },
    /** The recorded sources (a file's audio, not a note's). */
    recorded: () => sources.filter((s) => s.buffer?.recorded),
    claps: () => sources.filter((s) => s.buffer?.key?.startsWith('clap')),
  };
  return api;
}

// --- The loader -------------------------------------------------------------------------------

const flush = () => new Promise((r) => setTimeout(r, 0));
const buf = (n: number) => ({ length: n, duration: n }) as unknown as AudioBuffer;

describe('the recorded loader', () => {
  function loader(fail: string[] = []) {
    const fetched: string[] = [];
    const l = new RecordedLoader(
      {} as BaseAudioContext,
      async (url) => {
        fetched.push(url);
        if (fail.some((f) => url.includes(f))) throw new Error('404');
        return new ArrayBuffer(8);
      },
      async () => buf(10),
    );
    return { l, fetched };
  }
  const t = (id: string) => track({ id });

  it('fetches a track from its url once and decodes it', async () => {
    const { l, fetched } = loader();
    l.want(t('a'));
    l.want(t('a'));
    await flush();
    expect(fetched).toEqual(['/audio/music/old/a.m4a']);
    expect(l.get(t('a'))).toBeDefined();
    l.want(t('a'));
    expect(fetched.length).toBe(1);
  });

  it('keeps three decoded and lets the least recently used go when a fourth arrives', async () => {
    const { l } = loader();
    for (const id of ['a', 'b', 'c']) {
      l.want(t(id));
      await flush();
    }
    // Using `a` makes `b` the oldest.
    l.get(t('a'));
    l.want(t('d'));
    await flush();
    expect(MAX_DECODED).toBe(3);
    expect(l.decoded).toBe(3);
    expect(l.get(t('b'))).toBeUndefined();
    for (const id of ['a', 'c', 'd']) expect(l.get(t(id))).toBeDefined();
  });

  it('marks a failed fetch or decode failed for the session and does not try it again', async () => {
    const { l, fetched } = loader(['bad']);
    l.want(t('bad'));
    await flush();
    expect(l.failed(t('bad'))).toBe(true);
    expect(l.get(t('bad'))).toBeUndefined();
    l.want(t('bad'));
    expect(fetched.length).toBe(1);
    const broken = new RecordedLoader(
      {} as BaseAudioContext,
      async () => new ArrayBuffer(4),
      async () => {
        throw new Error('undecodable');
      },
    );
    broken.want(t('x'));
    await flush();
    expect(broken.failed(t('x'))).toBe(true);
  });

  it('releases a track, which loads again when wanted again', async () => {
    const { l, fetched } = loader();
    l.want(t('a'));
    await flush();
    l.release(t('a'));
    expect(l.get(t('a'))).toBeUndefined();
    expect(l.failed(t('a'))).toBe(false);
    l.want(t('a'));
    await flush();
    expect(fetched.length).toBe(2);
    expect(l.get(t('a'))).toBeDefined();
  });
});

// --- Playing a recorded choice ----------------------------------------------------------------

describe('a recorded piece', () => {
  it('plays from its lead to its tail at its gain on the recorded output, never through the music bus', () => {
    const s = setup();
    s.loader.load(AFTERNOON);
    s.run(8);
    const [src] = s.recorded();
    expect(src).toBeDefined();
    expect(s.recorded().length).toBe(1);
    const at = src!.starts[0]!.at;
    expect(src!.starts[0]!.offset).toBe(AFTERNOON.lead);
    const end = at + (AFTERNOON.tail - AFTERNOON.lead);
    expect(src!.stops.at(-1)).toBeCloseTo(end + 0.05, 6);
    // A 20 ms fade at both ends against clicks (on the source's own gain).
    const edge = src!.to[0]!.gain.events;
    expect(edge).toContainEqual({ op: 'ramp', v: 1, t: at + 0.02 });
    expect(edge).toContainEqual({ op: 'ramp', v: 0, t: end });
    // The piece's own gain carries the track's level.
    const piece = src!.to[0]!.to[0]!;
    expect(piece.gain.events.find((e) => e.op === 'ramp')!.v).toBeCloseTo(AFTERNOON.gain, 6);
    // Its own output: past the music bus (the EQ and the room are behind it).
    expect(reaches(src!, s.recordedOut)).toBe(true);
    expect(reaches(src!, s.musicOut)).toBe(false);
    expect(s.player.trackId).toBe('old-afternoon-bright');
    expect(s.player.recorded).toBe(true);
    expect(s.player.style).toBe('afternoon');
  });

  it('takes its key and mode from the track', () => {
    const minor = track({ id: 'old-evening-gentle', phase: 'evening', key: 'E', mode: 'minor' });
    const s = setup([minor]);
    s.loader.load(minor);
    s.hour = 18;
    s.run(8);
    expect(s.player.trackId).toBe('old-evening-gentle');
    expect(s.player.key).toBe(tonicMidi('E'));
    expect(s.player.mode).toBe('minor');
  });

  it('is ready only when its buffer is there, and asks the loader for it', () => {
    const s = setup();
    s.run(7);
    expect(s.player.trackId).toBeNull();
    expect(s.loader.wants).toContain('old-afternoon-bright');
    s.loader.load(AFTERNOON);
    s.run(7.5);
    expect(s.player.trackId).toBe('old-afternoon-bright');
  });

  it('gives way to the composed piece after 8 s, keeping the file loading', () => {
    const s = setup();
    s.run(12);
    expect(s.player.trackId).toBeNull();
    expect(s.player.style).toBe('');
    s.run(16);
    // The composed afternoon plays, its notes already on the clock (the synth stood in at once).
    expect(s.player.trackId).toBeNull();
    expect(s.player.style).toBe('afternoon');
    expect(s.recorded().length).toBe(0);
    expect(s.sources.length).toBeGreaterThan(0);
    expect(s.loader.wants).toContain('old-afternoon-bright');
  });

  it('gives way at once to the composed piece when the file failed', () => {
    const s = setup();
    s.loader.bad.add(AFTERNOON.id);
    s.run(9);
    expect(s.player.trackId).toBeNull();
    expect(s.player.style).toBe('afternoon');
    expect(s.sources.length).toBeGreaterThan(0);
  });

  it('plays on to its end when the hour turns, and lets go of its audio afterwards', () => {
    const s = setup();
    s.loader.load(AFTERNOON);
    s.run(8);
    const src = s.recorded()[0]!;
    const start = src.starts[0]!.at;
    const piece = src.to[0]!.to[0]!;
    const eventsBefore = piece.gain.events.length;
    // 17:00: the evening's style, with 60 s of the piece still to go.
    s.hour = 18;
    s.run(start + 20);
    expect(s.player.trackId).toBe('old-afternoon-bright');
    expect(s.player.style).toBe('afternoon');
    expect(piece.gain.events.length).toBe(eventsBefore);
    expect(s.loader.released).toEqual([]);
    // It ends on its own, and then its audio is let go.
    s.run(start + 79);
    expect(s.player.trackId).toBeNull();
    expect(s.loader.released).toEqual(['old-afternoon-bright']);
  });

  it('is faded by the festival starting, over 2.5 s', () => {
    const s = setup();
    s.loader.load(AFTERNOON, SET);
    s.run(8);
    const piece = s.recorded()[0]!.to[0]!.to[0]!;
    s.hour = 18;
    s.c = { ...s.c, festival: true };
    const t0 = s.at();
    s.run(t0 + 0.3);
    const fade = piece.gain.events.filter((e) => e.op === 'ramp').at(-1)!;
    expect(fade.v).toBe(0);
    expect(fade.t).toBeCloseTo(t0 + 0.1 + 2.5, 0);
  });
});

// --- The festival's set -----------------------------------------------------------------------

describe('a recorded festival set', () => {
  function festival(rank = 1, set = SET) {
    const s = setup([set]);
    s.loader.load(set);
    s.hour = 19;
    s.c = { ...s.c, rank, festival: true };
    s.run(8);
    return s;
  }

  it('hands the dance its own tempo and first downbeat', () => {
    const s = festival();
    expect(s.player.style).toBe('festival');
    expect(s.player.trackId).toBe(SET.id);
    const start = s.recorded()[0]!.starts[0]!.at;
    expect(s.player.band()).toEqual({ bpm: BPM, downbeat: start + (SET.downbeat - SET.lead) });
  });

  for (const [label, step] of [
    ['1x', 0.1],
    ['2x', 0.2],
    ['3x', 0.3],
  ] as const)
    for (const after of [3, 20.4, 47.77]) {
      it(`splices into its outro on a cut's beat when the festival ends (${label}, ${after} s in)`, () => {
        const s = festival();
        const start = s.recorded()[0]!.starts[0]!.at;
        s.run(start + after, step);
        // The festival ends; the next update sees it.
        s.c = { ...s.c, festival: false };
        s.hour = 22;
        s.run(s.at() + step, step);
        const now = s.at();
        const rel = now - start + 0.65;
        const cut = SET.cuts!.map((c) => c - SET.lead).find((c) => c >= rel)!;
        const cutAt = start + cut;
        // The cut falls at least the lookahead ahead, on a phrase end.
        expect(cutAt).toBeGreaterThanOrEqual(now + 0.6);
        expect((cut + SET.lead - SET.downbeat) / PHRASE).toBeCloseTo(
          Math.round((cut + SET.lead - SET.downbeat) / PHRASE),
          6,
        );
        const [first, second] = s.recorded();
        expect(s.recorded().length).toBe(2);
        // The running source fades over 30 ms at the cut.
        const out = first!.to[0]!.gain.events;
        expect(out).toContainEqual({ op: 'cancel', v: 0, t: cutAt });
        expect(out).toContainEqual({ op: 'ramp', v: 0, t: cutAt + 0.03 });
        // The outro starts exactly on the cut's audio time, from its offset, fading in over 30 ms.
        expect(second!.starts).toEqual([{ at: cutAt, offset: SET.outro }]);
        expect(second!.to[0]!.gain.events).toContainEqual({ op: 'ramp', v: 1, t: cutAt + 0.03 });
        expect(second!.stops.at(-1)).toBeCloseTo(cutAt + (SET.tail - SET.outro!) + 0.05, 6);
        expect(reaches(second!, s.recordedOut)).toBe(true);
        // The band keeps its beat to the end, then a breath of quiet.
        s.run(cutAt + (SET.tail - SET.outro!) - 0.5, step);
        expect(s.player.style).toBe('festival');
        s.run(cutAt + (SET.tail - SET.outro!) + 0.5, step);
        expect(s.player.style).toBe('');
      });
    }

  it('fades over 4 s from its next cut when it has no outro and no ending clip', () => {
    const bare = { ...SET, id: 'old-festival-bare', outro: undefined };
    const s = festival(1, bare);
    const start = s.recorded()[0]!.starts[0]!.at;
    s.run(start + 30);
    s.c = { ...s.c, festival: false };
    s.hour = 22;
    s.run(s.at() + 0.1);
    const now = s.at();
    const cut = bare.cuts!.map((c) => c - bare.lead).find((c) => c >= now - start + 0.65)!;
    expect(s.recorded().length).toBe(1);
    const events = s.recorded()[0]!.to[0]!.gain.events;
    expect(events).toContainEqual({ op: 'ramp', v: 0, t: start + cut + 4 });
    expect(s.recorded()[0]!.stops.at(-1)).toBeCloseTo(start + cut + 4 + 0.05, 6);
  });

  it('splices into its ending clip from the clip downbeat when it has one', () => {
    const clip = track({
      id: 'old-festival-village-end',
      kind: 'ending',
      bpm: BPM,
      beatsPerBar: 2,
      downbeat: 0.4,
      lead: 0.1,
      tail: 8.5,
      gain: 0.55,
    });
    const withClip = { ...SET, id: 'old-festival-clip', outro: undefined, ending: clip.id };
    const s = setup([withClip, clip]);
    s.loader.load(withClip, clip);
    s.hour = 19;
    s.c = { ...s.c, festival: true };
    s.run(8);
    expect(s.loader.wants).toContain(clip.id);
    const start = s.recorded()[0]!.starts[0]!.at;
    s.run(start + 25);
    s.c = { ...s.c, festival: false };
    s.hour = 22;
    s.run(s.at() + 0.1);
    const cut = withClip.cuts!.map((c) => c - withClip.lead).find((c) => c >= s.at() - start + 0.65)!;
    const second = s.recorded()[1]!;
    expect(second.starts).toEqual([{ at: start + cut, offset: clip.downbeat }]);
    expect(second.stops.at(-1)).toBeCloseTo(start + cut + (clip.tail - clip.downbeat) + 0.05, 6);
    // The clip's own level relative to the set's.
    expect(second.to[0]!.gain.events).toContainEqual({
      op: 'ramp',
      v: clip.gain / withClip.gain,
      t: start + cut + 0.03,
    });
  });

  it('keeps its file loaded between sets on a festival evening, and lets it go after', () => {
    const s = festival();
    const start = s.recorded()[0]!.starts[0]!.at;
    // The first set plays to its end, and the next begins from the same file.
    s.run(start + SET.seconds + 4);
    expect(s.loader.released).toEqual([]);
    expect(s.loader.wants.filter((id) => id === SET.id).length).toBe(s.loader.wants.length);
    const second = s.recorded().filter((r) => r.starts[0]!.at > start + SET.seconds - 5);
    expect(second.length).toBeGreaterThan(0);
    // The festival is over: the band ends its set, and the file is let go.
    s.c = { ...s.c, festival: false };
    s.hour = 22;
    s.run(s.at() + 140);
    expect(s.loader.released).toEqual([SET.id]);
  });

  it('still splices into its outro when stopping the running source throws', () => {
    const s = festival();
    const main = s.recorded()[0]!;
    main.stop = () => {
      throw new Error('InvalidStateError');
    };
    const start = main.starts[0]!.at;
    s.run(start + 20);
    s.c = { ...s.c, festival: false };
    s.hour = 22;
    expect(() => s.run(start + 40)).not.toThrow();
    // The outro's source is playing from the set's outro offset.
    expect(s.recorded().some((r) => r.starts[0]!.offset === SET.outro)).toBe(true);
  });

  describe('fading a recorded piece out', () => {
    afterEach(() => vi.useRealTimers());

    it('does not throw out of its timer when stopping a source throws', () => {
      vi.useFakeTimers();
      const s = setup();
      s.loader.load(AFTERNOON, SET);
      s.run(8);
      s.recorded()[0]!.stop = () => {
        throw new Error('InvalidStateError');
      };
      s.hour = 18;
      s.c = { ...s.c, festival: true };
      s.run(s.at() + 0.3);
      expect(() => vi.advanceTimersByTime(4000)).not.toThrow();
    });
  });

  describe('the crowd', () => {
    const grid = (s: ReturnType<typeof setup>) => {
      const start = s.recorded()[0]!.starts[0]!.at;
      const beat = 60 / BPM;
      return { start, beat, first: start + (SET.downbeat - SET.lead) };
    };

    it('claps on the beats of every other 8-bar phrase, to the crowd output', () => {
      const s = festival();
      const { first, beat } = grid(s);
      s.run(first + 4 * PHRASE + 1);
      const claps = s.claps();
      expect(claps.length).toBeGreaterThan(0);
      for (const c of claps) {
        const t = c.starts[0]!.at;
        const beats = (t - first) / beat;
        expect(Math.abs(beats - Math.round(beats))).toBeLessThan(1e-6);
        const phrase = Math.floor(Math.round(beats) / 16);
        // Phrases 2, 4, ...: the odd ones counting from 0.
        expect(phrase % 2).toBe(1);
        expect(reaches(c, s.crowdOut)).toBe(true);
        expect(reaches(c, s.recordedOut)).toBe(false);
      }
      // Every beat of the second phrase.
      const inSecond = claps.filter(
        (c) => c.starts[0]!.at >= first + PHRASE && c.starts[0]!.at < first + 2 * PHRASE,
      );
      expect(inSecond.length).toBe(16);
      // None in the first or third phrase.
      expect(claps.some((c) => c.starts[0]!.at < first + PHRASE - 1e-6)).toBe(false);
      expect(
        claps.some(
          (c) => c.starts[0]!.at >= first + 2 * PHRASE - 1e-6 && c.starts[0]!.at < first + 3 * PHRASE - 1e-6,
        ),
      ).toBe(false);
    });

    describe('with the real village set', () => {
      const VILLAGE = TRACKS.find((t) => t.id === 'old-festival-village')!;
      const finalAt = (start: number) =>
        start + VILLAGE.outro! - VILLAGE.lead + 2 * (60 / VILLAGE.bpm) * VILLAGE.beatsPerBar;

      it('stops clapping at the final downbeat when it plays to its natural end', () => {
        const s = festival(1, VILLAGE);
        const start = s.recorded()[0]!.starts[0]!.at;
        s.run(start + VILLAGE.seconds + 2);
        const times = s.claps().map((c) => c.starts[0]!.at);
        expect(times.length).toBeGreaterThan(0);
        expect(Math.max(...times)).toBeLessThanOrEqual(finalAt(start) + 1e-6);
      });

      it('keeps its claps in time order, the last on the final downbeat, when the ending is past the last cut', () => {
        const s = festival(1, VILLAGE);
        const start = s.recorded()[0]!.starts[0]!.at;
        s.run(start + 117.5);
        s.c = { ...s.c, festival: false };
        s.hour = 22;
        s.run(start + VILLAGE.seconds + 2);
        const times = s.claps().map((c) => c.starts[0]!.at);
        expect(times).toEqual([...times].sort((a, b) => a - b));
        expect(times.at(-1)!).toBeCloseTo(finalAt(start), 6);
        expect(times.filter((t) => t > finalAt(start) + 1e-6)).toEqual([]);
      });
    });

    it('plays no claps for a manifest whose beat never advances', () => {
      for (const bad of [{ beatsPerBar: 0 }, { bpm: 0 }, { bpm: Number.NaN }, { bpm: Infinity }]) {
        const s = festival(1, { ...SET, ...bad });
        s.run(s.at() + 3 * PHRASE);
        expect(s.claps().length).toBe(0);
      }
    });

    it('plays none for a hamlet', () => {
      const hamlet = { ...SET, id: 'old-festival-hamlet', ranks: [0] };
      const s = festival(0, hamlet);
      s.run(s.at() + 3 * PHRASE);
      expect(s.claps().length).toBe(0);
    });

    it('stops at the cut that starts the ending and claps once on its final downbeat', () => {
      const s = festival();
      const { start, first } = grid(s);
      s.run(start + 20);
      s.c = { ...s.c, festival: false };
      s.hour = 22;
      s.run(s.at() + 0.1);
      const cut = SET.cuts!.map((c) => c - SET.lead).find((c) => c >= s.at() - start + 0.65)!;
      s.run(start + cut + 10);
      const times = s.claps().map((c) => c.starts[0]!.at);
      const final = start + cut + 2 * BAR;
      expect(times.filter((t) => t >= start + cut - 1e-6 && Math.abs(t - final) > 1e-6)).toEqual([]);
      expect(times.filter((t) => Math.abs(t - final) < 1e-6).length).toBe(1);
      expect(first).toBeLessThan(start + cut);
    });
  });
});
