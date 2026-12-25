import { afterEach, describe, expect, it } from 'vitest';
import { atReferenceSpeed, describeReading, hostSpeed } from '../../../../tools/measure/hostSpeed';
import { registerSoundSpots, type SoundSpot } from '../render/soundSpots';
import { DuckStack } from './duck';
import { MusicianDirector, envAt, type Candidate } from './musicians';
import {
  HEARD,
  LIVE_DWELL,
  LIVE_FADE,
  LIVE_LINGER,
  LIVE_MARGIN,
  LIVE_ON,
  MAX_ONE_OFFS,
  SpotMixer,
  SpotPlayer,
  hearingRadius,
  pickTake,
  registerSynthSound,
  spotLevel,
  spotTakes,
  type SpotFiles,
  type SpotLook,
  type SynthMusic,
} from './spots';
import { seededRand } from './rng';
import type { Track } from './tracks';
import { TRACKS } from './tracks.data';

const LOOK: SpotLook = { x: 0, z: 0, yaw: 0, distance: 10 };
const spot = (key: string, over: Partial<SoundSpot> = {}): SoundSpot => ({
  key,
  sound: `snd-${key}`,
  x: 1,
  z: 0,
  play: 'loop',
  ...over,
});

describe('hearing radius', () => {
  it('is 14 tiles at the street, 40 from distance 40, and linear between', () => {
    expect(hearingRadius(4.5)).toBe(14);
    expect(hearingRadius(1)).toBe(14);
    expect(hearingRadius(40)).toBe(40);
    expect(hearingRadius(300)).toBe(40);
    expect(hearingRadius(22.25)).toBeCloseTo(27, 5);
  });
});

describe('a spot level', () => {
  it('falls with distance, to half at a third of the range and nothing at its edge', () => {
    const at = (x: number, over: Partial<SoundSpot> = {}) => spotLevel(spot('a', { x, ...over }), LOOK).level;
    expect(at(0)).toBe(1);
    expect(at(6)).toBeCloseTo(0.5, 5);
    expect(at(3)).toBeGreaterThan(at(9));
    expect(at(13.5)).toBeGreaterThan(at(15));
    expect(at(18)).toBe(0);
    expect(at(18.01)).toBe(0);
    expect(at(10, { range: 40 })).toBeGreaterThan(at(10));
  });

  it('applies gain, indoor and the zoom fade (full to distance 40, none at 160)', () => {
    const a = spot('a', { x: 6 });
    expect(spotLevel({ ...a, gain: 0.5 }, LOOK).level).toBeCloseTo(0.25, 5);
    expect(spotLevel({ ...a, indoor: true }, LOOK).level).toBeCloseTo(0.3, 5);
    expect(spotLevel(a, { ...LOOK, distance: 40 }).level).toBeCloseTo(0.5, 5);
    expect(spotLevel(a, { ...LOOK, distance: 100 }).level).toBeCloseTo(0.25, 5);
    expect(spotLevel(a, { ...LOOK, distance: 160 }).level).toBe(0);
  });

  it('plays a spot with a floor at least at its floor anywhere in its range, whatever the zoom, and not beyond', () => {
    const chime = spot('chime', { x: 70, range: 80, floor: 0.12 });
    expect(spotLevel(chime, LOOK).level).toBeCloseTo(0.12, 5);
    expect(spotLevel(chime, { ...LOOK, distance: 200 }).level).toBeCloseTo(0.12, 5);
    expect(spotLevel({ ...chime, x: 81 }, LOOK).level).toBe(0);
    // Gain scales the floor too, indoors takes 0.6 of it.
    expect(spotLevel({ ...chime, gain: 0.5, indoor: true }, LOOK).level).toBeCloseTo(0.036, 5);
  });

  it('pans to its side of the camera as cueAt does', () => {
    expect(spotLevel(spot('r', { x: 8 }), LOOK).pan).toBeCloseTo(0.8, 5);
    expect(spotLevel(spot('l', { x: -8 }), LOOK).pan).toBeCloseTo(-0.8, 5);
    expect(spotLevel(spot('c', { x: 0, z: 4 }), LOOK).pan).toBeCloseTo(0, 5);
    // Turned a quarter, a spot to the east is behind the left shoulder.
    expect(spotLevel(spot('e', { x: 4, z: 0 }), { ...LOOK, yaw: Math.PI / 2 }).pan).toBeCloseTo(0, 5);
  });

  it('is heard from 0.02', () => {
    expect(HEARD).toBe(0.02);
  });
});

// --- The mixer ----------------------------------------------------------------------------------

function world(ready: Record<string, number> = {}) {
  const wanted: string[] = [];
  let r = 0.5;
  const have = new Map(Object.entries(ready));
  const mixer = new SpotMixer({
    want: (s) => wanted.push(s),
    ready: (s) => (have.has(s) ? { seconds: have.get(s)! } : undefined),
    rand: () => r,
  });
  return {
    mixer,
    wanted,
    have,
    rand: (v: number) => (r = v),
    step: (
      spots: SoundSpot[],
      now: number,
      over: Partial<{ band: boolean; loopCap: number }> = {},
      f = LOOK,
    ) => mixer.step(spots, f, now, { band: false, loopCap: 12, ...over }),
  };
}

describe('the spot mixer: loops', () => {
  it('asks for the file of every spot heard, and plays a loop once it is ready', () => {
    const w = world();
    const s = spot('a');
    expect(w.step([s], 0).loops).toEqual([]);
    expect(w.wanted).toEqual(['snd-a']);
    w.have.set('snd-a', 5);
    expect(w.step([s], 0.5).loops.map((l) => l.key)).toEqual(['a']);
  });

  it('leaves out spots too quiet to hear', () => {
    const w = world({ 'snd-a': 5 });
    const p = w.step([spot('a', { x: 17.9 })], 0);
    expect(p.heard).toEqual([]);
    expect(p.loops).toEqual([]);
  });

  it('picks loops by priority, then level, inside the cap', () => {
    const w = world({ 'snd-a': 1, 'snd-b': 1, 'snd-c': 1, 'snd-d': 1 });
    const spots = [
      spot('a', { x: 1 }),
      spot('b', { x: 2, priority: 1 }),
      spot('c', { x: 4, priority: 1 }),
      spot('d', { x: 0.5, priority: 0 }),
    ];
    expect(w.step(spots, 0, { loopCap: 3 }).loops.map((l) => l.key)).toEqual(['b', 'c', 'd']);
    expect(w.step(spots, 0.5, { loopCap: 0 }).loops).toEqual([]);
  });
});

describe('the spot mixer: one-offs', () => {
  it('plays an `every` first within half its gap after coming within hearing, then at gaps in its range', () => {
    const w = world({ 'snd-cow': 2 });
    const cow = spot('cow', { play: 'every', every: [20, 40] });
    w.rand(0.5);
    // gap 30, so the first play is at 0.5 * 15 = 7.5 s.
    let fired: number[] = [];
    for (let t = 0; t <= 120; t += 0.5) if (w.step([cow], t).fire.length) fired.push(t);
    expect(fired[0]).toBe(7.5);
    // Then every 30 s (the clip's 2 s is shorter than the gap).
    expect(fired.slice(0, 4)).toEqual([7.5, 37.5, 67.5, 97.5]);
    // Not heard: nothing, and it arms again when it returns.
    fired = [];
    for (let t = 200; t < 230; t += 0.5) if (w.step([], t).fire.length) fired.push(t);
    expect(fired).toEqual([]);
  });

  it('skips a one-off not yet decoded without spending its cooldown', () => {
    const w = world();
    const dog = spot('dog', { play: 'every', every: [10, 10] });
    w.rand(0);
    expect(w.step([dog], 0).fire.length).toBe(0);
    expect(w.step([dog], 5).fire.length).toBe(0);
    w.have.set('snd-dog', 1);
    expect(w.step([dog], 5.5).fire.map((f) => f.key)).toEqual(['dog']);
  });

  it('plays a `once` on coming within hearing, not again before its gap, and again on a fresh visit after it', () => {
    const w = world({ 'snd-bell': 3 });
    const bell = spot('bell', { play: 'once', every: [60, 60] });
    expect(w.step([bell], 0).fire.length).toBe(1);
    expect(w.step([bell], 10).fire.length).toBe(0);
    w.step([], 11);
    expect(w.step([bell], 20).fire.length).toBe(0);
    // Still heard when the gap has passed: it does not repeat while the camera stays.
    expect(w.step([bell], 70).fire.length).toBe(0);
    // Away and back: nothing before the gap has passed, a play after it.
    w.step([], 71);
    expect(w.step([bell], 72).fire.length).toBe(1);
  });

  it('sounds at most four at once, dropping the quietest, and not letting a quieter one in', () => {
    const w = world(Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`snd-s${i}`, 30])));
    const mk = (i: number, x: number) => spot(`s${i}`, { x, play: 'once', every: [60, 60] });
    const four = [mk(0, 1), mk(1, 2), mk(2, 3), mk(3, 4)];
    expect(w.step(four, 0).fire.length).toBe(MAX_ONE_OFFS);
    // A fifth, quieter than all, does not get in.
    const quiet = mk(4, 12);
    let p = w.step([...four, quiet], 1);
    expect(p.fire).toEqual([]);
    expect(w.mixer.sounding.length).toBe(4);
    // A fifth louder than the quietest takes its place.
    w.step([], 2);
    const loud = mk(5, 0.2);
    p = w.step([...four.slice(0, 3), mk(3, 8), loud], 3);
    expect(p.fire.map((f) => f.key)).toEqual(['s5']);
    expect(p.drop).toEqual(['s3']);
    expect(w.mixer.sounding.length).toBe(4);
  });
});

describe('the spot mixer: live music', () => {
  const tune = (key: string, x: number, over: Partial<SoundSpot> = {}): SoundSpot =>
    spot(key, { x, music: true, ...over });

  it('makes the loudest music spot live, and only that one sounds', () => {
    const w = world({ 'snd-a': 30, 'snd-b': 30, 'snd-c': 30 });
    w.step([tune('a', 6), tune('b', 2), spot('c', { x: 3 })], 0);
    const p = w.step([tune('a', 6), tune('b', 2), spot('c', { x: 3 })], LIVE_DWELL);
    expect(p.live).toBe('b');
    expect(p.loops.map((l) => l.key)).toEqual(['b', 'c']);
  });

  it('is not taken over by a fiddler one only passes, or hears from the far end of the street', () => {
    const w = world({ 'snd-a': 30 });
    expect(w.step([tune('a', 3)], 0).live).toBeNull();
    expect(w.step([tune('a', 1)], 1).live).toBeNull();
    expect(w.step([tune('a', 9)], 2).live).toBeNull();
    expect(w.step([], 2.4).live).toBeNull();
    // Half a minute at the edge of hearing is not standing by him either.
    const far = tune('a', 15.5);
    expect(spotLevel(far, LOOK).level).toBeGreaterThan(HEARD);
    expect(spotLevel(far, LOOK).level).toBeLessThan(LIVE_ON);
    for (let t = 3; t < 33; t++) expect(w.step([far], t).live).toBeNull();
  });

  it('is one tune and not three when one steps round the corner and back', () => {
    const w = world({ 'snd-a': 30 });
    w.step([tune('a', 2)], 0);
    expect(w.step([tune('a', 2)], 3).live).toBe('a');
    // Gone into the woods: the soundtrack waits, in case.
    expect(w.step([], 4).live).toBe('a');
    expect(w.step([], 8).live).toBe('a');
    expect(w.step([tune('a', 2)], 8.5).live).toBe('a');
    // Gone for good.
    expect(w.step([], 9).live).toBe('a');
    expect(w.step([], 8.4 + LIVE_LINGER).live).toBe('a');
    expect(w.step([], 8.6 + LIVE_LINGER).live).toBeNull();
  });

  it('keeps the live one unless another is 1.5 times as loud, or the live one ends', () => {
    const w = world({ 'snd-a': 30, 'snd-b': 30 });
    w.step([tune('a', 4), tune('b', 8)], -LIVE_DWELL);
    expect(w.step([tune('a', 4), tune('b', 8)], 0).live).toBe('a');
    // b closes in but is not yet 1.5 times as loud as a.
    const la = (x: number) => spotLevel(tune('a', x), LOOK).level;
    expect(la(3.5) * LIVE_MARGIN).toBeGreaterThan(la(4));
    expect(w.step([tune('a', 5), tune('b', 4)], 0.5).live).toBe('a');
    // Now it is well over, and stays there.
    expect(w.step([tune('a', 9), tune('b', 2)], 1).live).toBe('a');
    expect(w.step([tune('a', 9), tune('b', 2)], 1 + LIVE_DWELL).live).toBe('b');
    // And it stays b while a draws level.
    expect(w.step([tune('a', 2), tune('b', 2.2)], 5).live).toBe('b');
    // b goes out of hearing: a takes over.
    expect(w.step([tune('a', 2)], 6).live).toBe('b');
    expect(w.step([tune('a', 2)], 6 + LIVE_DWELL).live).toBe('a');
    expect(w.step([], 9 + LIVE_LINGER).live).toBeNull();
  });

  it('waits for a loop to be decoded before the soundtrack gives way to it', () => {
    const w = world();
    const t = tune('a', 2);
    expect(w.step([t], 0).live).toBeNull();
    expect(w.step([t], 10).live).toBeNull();
    w.have.set('snd-a', 30);
    expect(w.step([t], 10.5).live).toBeNull();
    expect(w.step([t], 10.5 + LIVE_DWELL).live).toBe('a');
  });

  it('makes a `once` music spot live while it plays, and lets go when it ends', () => {
    const w = world({ 'snd-piece': 20 });
    const piece = tune('piece', 3, { play: 'once' });
    const p = w.step([piece], 0);
    expect(p.live).toBe('piece');
    expect(p.fire.map((f) => f.key)).toEqual(['piece']);
    expect(w.step([piece], 10).live).toBe('piece');
    expect(w.step([piece], 19.9).live).toBe('piece');
    const end = w.step([piece], 20.1);
    expect(end.live).toBeNull();
    expect(end.fire).toEqual([]);
    expect(w.step([piece], 30).live).toBeNull();
  });

  it('fades a music one-off that is no longer live, and a loud loop takes over from a quiet piece only by 1.5 times', () => {
    const w = world({ 'snd-piece': 60, 'snd-loop': 60 });
    const piece = tune('piece', 6, { play: 'once' });
    expect(w.step([piece], 0).live).toBe('piece');
    const loop = tune('loop', 0.5);
    expect(w.step([piece, loop], 1).live).toBe('piece');
    const p = w.step([piece, loop], 1 + LIVE_DWELL);
    expect(p.live).toBe('loop');
    expect(p.drop).toEqual(['piece']);
  });

  it('has nothing live while the festival band plays, and fires no music', () => {
    const w = world({ 'snd-a': 30, 'snd-piece': 20 });
    const p = w.step([tune('a', 2), tune('piece', 2, { play: 'once' }), spot('cow', { x: 1 })], 0, {
      band: true,
    });
    expect(p.live).toBeNull();
    expect(p.fire).toEqual([]);
    expect(p.loops.map((l) => l.key)).toEqual([]);
  });
});

// --- Two tunes never sound at once --------------------------------------------------------------

describe('two tunes never sound at once', () => {
  it("lets at most one of the soundtrack's piece, the live source and a quiet-gap musician be heard above the duck", () => {
    const STEP = 0.5;
    const AUDIBLE = 0.1;
    const w = world({ 'snd-fiddle': 400, 'snd-carol': 30 });
    const ducks = new DuckStack();
    const dir = new MusicianDirector();
    const musician = {
      track: { id: 'mus', place: 'market', indoor: false, gain: 1 } as unknown as Candidate['track'],
      strength: 0.6,
      pan: 0,
    } satisfies Candidate;

    // The soundtrack model: a piece plays until 70, a gap to 100, a second piece from 100 to 190.
    let pieceOn = true;
    let pieceEnd = 70;
    let gapUntil = 70;
    let nextPieceLen = 90;
    let duckLevel = 1;
    let liveGain = 0;
    let liveHeld = false;
    let lastChange = -100;
    let prevLive: string | null = null;
    let prevBand = false;
    let steady = 0;
    let liveOnly = 0;

    for (let now = 0; now < 210; now += STEP) {
      // The camera: next to a fiddler (a live loop) from 20 to 45, near a moment's piece from 110, and
      // by the carolers again from 155, when the festival band is playing (150 to 180).
      const spots: SoundSpot[] = [];
      if (now >= 20 && now < 45) spots.push(spot('fiddle', { x: 3, music: true }));
      if (now >= 110 && now < 140) spots.push(spot('carol-piece', { x: 4, music: true, play: 'once' }));
      if (now >= 155) spots.push(spot('fiddle', { x: 2, music: true }));
      spots.push(spot('hum', { x: 9 })); // an ordinary sound in the background
      w.have.set('snd-carol-piece', 30);
      w.have.set('snd-hum', 5);
      const bandOn = now >= 150 && now < 180;
      const plan = w.step(spots, now, { band: bandOn });
      if (plan.live !== prevLive || bandOn !== prevBand) lastChange = now;
      prevLive = plan.live;
      prevBand = bandOn;

      // The engine's reaction: hold the piece and the `live` duck while a live source plays.
      const live = plan.live !== null;
      const held = live;
      if (live !== liveHeld) {
        liveHeld = live;
        if (live) ducks_hold(ducks);
        else ducks.release('live');
      }
      // The soundtrack: a piece ends, then a gap; a new piece starts only when not held (and never while the band plays).
      if (bandOn) {
        pieceOn = true; // the band is the soundtrack's piece now
        pieceEnd = 180;
        gapUntil = 180;
      } else if (pieceOn && now >= pieceEnd) {
        pieceOn = false;
        gapUntil = pieceEnd + 30;
      }
      if (!pieceOn && !held && now >= gapUntil) {
        pieceOn = true;
        pieceEnd = now + nextPieceLen;
        nextPieceLen = 60;
      }
      if (!pieceOn && held) gapUntil = Math.max(gapUntil, now + 4);
      const quietUntil = pieceOn ? null : gapUntil;
      const { voices } = dir.step(now, live ? null : quietUntil, [musician], bandOn);
      const musicianLevel = Math.max(0, ...voices.map((v) => envAt(v, now)));

      // Levels: the duck follows its target; the live source fades in and out.
      const t = ducks.target();
      duckLevel += (t.level - duckLevel) * (1 - Math.exp(-STEP / t.tau));
      const heard = plan.heard.some((h) => h.key === plan.live);
      liveGain = heard ? Math.min(1, liveGain + STEP / LIVE_FADE) : Math.max(0, liveGain - STEP / LIVE_FADE);
      const trackLevel = pieceOn ? (bandOn ? 1 : duckLevel) : 0;

      const audible = [trackLevel, liveGain, musicianLevel].filter((l) => l > AUDIBLE).length;
      if (now - lastChange > 4) {
        steady++;
        expect(audible, `at ${now}s`).toBeLessThanOrEqual(1);
        if (live && !bandOn) {
          liveOnly++;
          expect(trackLevel, `at ${now}s`).toBeLessThanOrEqual(AUDIBLE);
          expect(musicianLevel, `at ${now}s`).toBeLessThanOrEqual(AUDIBLE);
        }
      }
    }
    // The run really did cover live sources, the band and quiet gaps.
    expect(steady).toBeGreaterThan(300);
    expect(liveOnly).toBeGreaterThan(40);
  });
});

function ducks_hold(d: DuckStack): void {
  d.hold('live');
}

// --- Cost ---------------------------------------------------------------------------------------

describe('the spot step cost', () => {
  it('runs a mix with 60 spots well inside the engine budget', () => {
    const have: Record<string, number> = {};
    for (let i = 0; i < 60; i++) have[`snd-${i}`] = 4;
    const w = world(have);
    const spots: SoundSpot[] = Array.from({ length: 60 }, (_, i) =>
      spot(`k${i}`, {
        sound: `snd-${i}`,
        x: (i % 10) * 2 - 9,
        z: Math.floor(i / 10) * 2 - 5,
        play: i % 3 === 0 ? 'loop' : i % 3 === 1 ? 'every' : 'once',
        music: i % 20 === 0 ? true : undefined,
        priority: i % 4,
      }),
    );
    for (let i = 0; i < 20; i++) w.step(spots, i * 0.5); // warm up
    const host = hostSpeed();
    // The best of eight batches of fifty steps, not the mean of them all: on a machine with every
    // core busy a batch that was set aside for a while says nothing about the code. Held at an
    // ordinary host's speed (tools/measure/hostSpeed.ts), as every wall-clock bound is.
    const runs = 50;
    let ms = Infinity;
    for (let b = 0; b < 8; b++) {
      const t0 = performance.now();
      for (let i = 0; i < runs; i++) w.step(spots, 10 + (b * runs + i) * 0.5);
      ms = Math.min(ms, (performance.now() - t0) / runs);
    }
    const reading = describeReading('spot step with 60 spots, best batch of eight', ms, host);
    console.info(reading);
    expect(atReferenceSpeed(ms, host), reading).toBeLessThan(0.5);
  });
});

// --- The player, on fakes -----------------------------------------------------------------------

function fakeAudio() {
  const log: { starts: number; stops: number; gains: number[] } = { starts: 0, stops: 0, gains: [] };
  const node = (): Record<string, unknown> => {
    const n: Record<string, unknown> = {};
    n.connect = (x: unknown) => x;
    n.disconnect = () => undefined;
    return n;
  };
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime(v: number) {
      log.gains.push(v);
    },
    setTargetAtTime(v: number) {
      log.gains.push(v);
    },
    cancelScheduledValues() {},
    setValueCurveAtTime() {},
  });
  const ctx = {
    currentTime: 0,
    sampleRate: 32000,
    createBufferSource() {
      const n = node();
      n.start = () => log.starts++;
      n.stop = () => log.stops++;
      n.playbackRate = { value: 1 };
      return n;
    },
    createGain() {
      const n = node();
      n.gain = param();
      return n;
    },
    createStereoPanner() {
      const n = node();
      n.pan = param();
      return n;
    },
    createBiquadFilter() {
      const n = node();
      n.frequency = { value: 0 };
      return n;
    },
  };
  return { ctx: ctx as unknown as ConstructorParameters<typeof SpotPlayer>[0], log };
}

const TRACK = (id: string, kind: Track['kind'], over: Partial<Track> = {}): Track =>
  ({
    id,
    kind,
    era: 'old',
    file: `${id}.m4a`,
    bytes: 1,
    seconds: 10,
    lead: 0,
    tail: 10,
    gain: 1,
    ...over,
  }) as Track;

function files(ready: Set<string>): SpotFiles & { wanted: string[]; trims: number } {
  const f = {
    wanted: [] as string[],
    trims: 0,
    want: (t: Track) => void f.wanted.push(t.id),
    get: (t: Track) => (ready.has(t.id) ? ({ duration: t.seconds, length: 1 } as AudioBuffer) : undefined),
    failed: () => false,
    trim: () => void f.trims++,
  };
  return f;
}

describe('the spot player', () => {
  const unregister: (() => void)[] = [];
  afterEach(() => {
    for (const u of unregister.splice(0)) u();
  });

  it('starts a recorded loop once decoded, fades it out when it is gone, and lets it go after the fade', () => {
    const { ctx, log } = fakeAudio();
    const spotF = files(new Set(['cows']));
    const tracks = [TRACK('cows', 'spot', { loopStart: 1, loopEnd: 9 })];
    const p = new SpotPlayer(
      ctx,
      {} as AudioNode,
      { spot: spotF, loop: files(new Set()), moment: files(new Set()) },
      7,
      () => 0.5,
      tracks,
    );
    const s = [spot('animals:cows', { sound: 'cows' })];
    const look = { ...LOOK };
    p.step(look, 0, { key: 48, mode: 'major', seed: 1 }, { band: false, loopCap: 4, spots: s });
    expect(spotF.wanted).toContain('cows');
    expect(p.voices).toBe(1);
    expect(log.starts).toBeGreaterThan(0);
    // Gone: its voice fades, then is dropped after the fade.
    p.step(look, 1, { key: 48, mode: 'major', seed: 1 }, { band: false, loopCap: 4, spots: [] });
    expect(p.voices).toBe(1);
    p.step(look, 3, { key: 48, mode: 'major', seed: 1 }, { band: false, loopCap: 4, spots: [] });
    expect(p.voices).toBe(0);
  });

  it("plays a registered synthesized sound once rendered, in the valley's seed, cached by seed, key and mode", async () => {
    const { ctx } = fakeAudio();
    const rendered: string[] = [];
    unregister.push(
      registerSynthSound('town-chime', async (_c, m) => {
        rendered.push(`${m.key}:${m.mode}:${m.seed}`);
        return { duration: 2, length: 1 } as AudioBuffer;
      }),
    );
    const p = new SpotPlayer(
      ctx,
      {} as AudioNode,
      { spot: files(new Set()), loop: files(new Set()), moment: files(new Set()) },
      9,
      () => 0.5,
      [],
    );
    const chime = spot('hall:chime', { sound: 'town-chime', play: 'once' });
    // The player's own seed (9) is not the valley's (4): the chime renders in the valley's.
    const m: SynthMusic = { key: 50, mode: 'minor', seed: 4 };
    const run = (t: number, music = m) => p.step(LOOK, t, music, { band: false, loopCap: 2, spots: [chime] });
    expect(run(0).fire).toEqual([]);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(run(0.5).fire.map((f) => f.key)).toEqual(['hall:chime']);
    expect(rendered).toEqual(['50:minor:4']);
    // The same key and mode again renders nothing; a new mode renders afresh.
    run(100);
    expect(rendered.length).toBe(1);
    run(101, { key: 50, mode: 'major', seed: 4 });
    await Promise.resolve();
    await Promise.resolve();
    expect(rendered).toEqual(['50:minor:4', '50:major:4']);
    // Another valley (a new seed) renders its own tune.
    run(102, { key: 50, mode: 'major', seed: 5 });
    await Promise.resolve();
    await Promise.resolve();
    expect(rendered).toEqual(['50:minor:4', '50:major:4', '50:major:5']);
  });

  it('plays a recorded spot with takes by a seeded pick, never the same take twice running', () => {
    const { ctx } = fakeAudio();
    const played: string[] = [];
    const make = ctx.createBufferSource.bind(ctx);
    (ctx as unknown as { createBufferSource: () => unknown }).createBufferSource = () => {
      const n = make() as unknown as { start: (...a: unknown[]) => void; buffer?: { id: string } };
      const start = n.start;
      n.start = (...a: unknown[]) => {
        played.push(n.buffer!.id);
        start(...a);
      };
      return n;
    };
    const ids = ['axe-chop', 'axe-chop-2', 'axe-chop-3'];
    const spotF = {
      want: () => undefined,
      get: (t: Track) => ({ id: t.id, duration: 1, length: 1 }) as unknown as AudioBuffer,
      failed: () => false,
      trim: () => undefined,
    };
    const tracks = ids.map((id) => TRACK(id, 'spot', { seconds: 1, tail: 1 }));
    const p = new SpotPlayer(
      ctx,
      {} as AudioNode,
      { spot: spotF, loop: files(new Set()), moment: files(new Set()) },
      3,
      () => 0.5,
      tracks,
    );
    const chop = spot('wood:chop', { sound: 'axe-chop', play: 'every', every: [2, 2] });
    for (let t = 0; t < 200; t += 0.5)
      p.step(LOOK, t, { key: 48, mode: 'major', seed: 1 }, { band: false, loopCap: 2, spots: [chop] });
    expect(played.length).toBeGreaterThan(30);
    for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1]);
    for (const id of ids) expect(played).toContain(id);
  });

  it('finds the takes of a spot sound by number, and only for recorded spots', () => {
    const by = new Map(
      [
        TRACK('axe-chop', 'spot'),
        TRACK('axe-chop-2', 'spot'),
        TRACK('axe-chop-3', 'spot'),
        TRACK('axe-chop-5', 'spot'),
        TRACK('old-loop-market', 'loop'),
        TRACK('old-loop-market-2', 'loop'),
        TRACK('snore-soft', 'spot'),
      ].map((t) => [t.id, t]),
    );
    // A gap (a take that was dropped) does not hide the takes after it.
    expect(spotTakes('axe-chop', by)).toEqual(['axe-chop', 'axe-chop-2', 'axe-chop-3', 'axe-chop-5']);
    expect(spotTakes('snore-soft', by)).toEqual(['snore-soft']);
    expect(spotTakes('old-loop-market', by)).toEqual(['old-loop-market']);
    expect(spotTakes('town-chime', by)).toEqual(['town-chime']);
    // A pick never repeats the last when another is there; with one take it is that one.
    const rand = seededRand(11);
    let last: string | undefined;
    for (let i = 0; i < 50; i++) {
      const t = pickTake(['a', 'b', 'c'], last, rand);
      expect(t).not.toBe(last);
      last = t;
    }
    expect(pickTake(['a'], 'a', rand)).toBe('a');
  });

  it('reaches every numbered take of a recorded spot in the table from its plain id', () => {
    const by = new Map(TRACKS.map((t) => [t.id, t]));
    let takes = 0;
    for (const t of TRACKS) {
      const m = /^(.*)-(\d)$/.exec(t.id);
      if (t.kind !== 'spot' || !m || by.get(m[1]!)?.kind !== 'spot') continue;
      expect(spotTakes(m[1]!, by), t.id).toContain(t.id);
      takes++;
    }
    expect(takes).toBeGreaterThan(0);
  });

  it('ignores a sound it does not know, and publishes spots through the registry', () => {
    const { ctx } = fakeAudio();
    const p = new SpotPlayer(
      ctx,
      {} as AudioNode,
      { spot: files(new Set()), loop: files(new Set()), moment: files(new Set()) },
      1,
      () => 0.5,
      [],
    );
    unregister.push(registerSoundSpots('test-layer', () => [spot('test:x', { sound: 'nothing' })]));
    const plan = p.step(LOOK, 0, { key: 48, mode: 'major', seed: 1 }, { band: false, loopCap: 4 });
    expect(plan.heard.map((h) => h.key)).toEqual(['test:x']);
    expect(plan.loops).toEqual([]);
    expect(p.debug()).toEqual([{ key: 'test:x', sound: 'nothing', level: 0.973 }]);
  });
});
