import { describe, expect, it } from 'vitest';
import {
  analyzeBeat,
  analyzePcm,
  festivalCuts,
  onsetEnvelope,
  settle,
  trims,
  windowDb,
} from './tracks.analysis';
import { A_MINOR, BB_MAJOR, G_MIXOLYDIAN, SR, addNote, clickTrack, song, type Chord } from './tracks.synth';

function beat(opts: Parameters<typeof clickTrack>[0], asked?: number) {
  const { x, beats } = clickTrack(opts);
  const oe = onsetEnvelope(x, SR);
  return { r: analyzeBeat(oe, { asked, startS: 1, endS: opts.seconds - 1 }), beats, oe };
}

describe('tempo and the beat grid', () => {
  for (const bpm of [96, 116]) {
    it(`finds ${bpm} bpm within 0.5% on a click track with a little jitter`, () => {
      const { r, beats } = beat({ bpm, seconds: 40, jitterMs: 4 });
      expect(Math.abs(r.bpm - bpm) / bpm).toBeLessThan(0.005);
      expect(r.steadiness).toBeLessThan(30);
      // And the grid sits on the clicks (a beat time is when the click is heard).
      const k = beats.findIndex((t) => t > r.first - 0.02);
      expect(Math.abs(r.first - beats[k]!)).toBeLessThan(0.025);
    });
  }

  it('finds the tempo with no hint, folding into a range', () => {
    const { x } = clickTrack({ bpm: 116, seconds: 40, jitterMs: 3 });
    const oe = onsetEnvelope(x, SR);
    const r = analyzeBeat(oe, { range: [100, 130], startS: 1, endS: 39 });
    expect(Math.abs(r.bpm - 116) / 116).toBeLessThan(0.01);
  });

  it('fails the steadiness check on a track that speeds up 3%', () => {
    const { r } = beat({ bpm: 96, seconds: 60, speedUp: 0.03 }, 96);
    expect(r.steadiness).toBeGreaterThan(30);
  });

  it('puts the downbeat on the bass accents', () => {
    // The accent falls on every fourth beat, the first one on the third beat.
    const { x } = clickTrack({ bpm: 96, seconds: 40, start: 0.5, barBeats: 4 });
    const a = analyzePcm(x, SR, { kind: 'piece', askedBpm: 96 });
    const bar = (60 / 96) * 4;
    const off = (a.downbeat - 0.5) / bar;
    expect(Math.abs(off - Math.round(off))).toBeLessThan(0.03);
  });
});

function analyzeSong(chords: Chord[], final: Chord, bpm = 96) {
  const s = song({ bpm, chords, bars: 12, final });
  return analyzePcm(s.x, SR, { kind: 'piece', askedBpm: bpm });
}

describe('key and mode', () => {
  it('reads B-flat major from the bass although the fifth overtones are strong', () => {
    const a = analyzeSong(BB_MAJOR, BB_MAJOR[0]!);
    expect(a.key.tonic).toBe('Bb');
    expect(a.key.mode).toBe('major');
    expect(a.key.finalRoot).toBe('Bb');
    expect(a.key.tonicShare).toBeGreaterThan(0.4);
    expect(Math.abs(a.bpm - 96)).toBeLessThan(0.5);
  });

  it('reads A minor', () => {
    const a = analyzeSong(A_MINOR, A_MINOR[0]!);
    expect(a.key.tonic).toBe('A');
    expect(a.key.mode).toBe('minor');
  });

  it('reads G mixolydian (I, bVII, IV, I)', () => {
    const a = analyzeSong(G_MIXOLYDIAN, G_MIXOLYDIAN[0]!);
    expect(a.key.tonic).toBe('G');
    expect(a.key.mode).toBe('mixolydian');
  });
});

describe('festival sets', () => {
  it('cuts every 8 bars from the downbeat and puts the outro two bars before the final chord', () => {
    const bpm = 116;
    // Two beats a bar (a jig counts dotted quarters); the downbeat is the accented beat.
    const bar = (60 / bpm) * 2;
    const start = 0.6;
    const bars = 26;
    const x = clickTrack({ bpm, seconds: start + bars * bar + 6, start, barBeats: 2 }).x;
    const finalAt = start + bars * bar;
    // Clear the clicks after the last bar, then a big chord that rings.
    x.fill(0, Math.floor((finalAt - 0.05) * SR));
    addNote(x, finalAt, 5, 98, 0.5, [1, 0.5, 0.3], 0.7);
    for (const f of [196, 247, 294]) addNote(x, finalAt, 5, f, 0.15, [0.5, 0.9, 1, 0.6], 0.7);
    const a = analyzePcm(x, SR, { kind: 'festival', askedBpm: bpm });
    expect(Math.abs(a.bpm - bpm) / bpm).toBeLessThan(0.005);
    expect(a.downbeat).toBeCloseTo(start, 1);
    expect(a.beatsPerBar).toBe(2);
    expect(a.outro).toBeDefined();
    expect(Math.abs(a.outro! - (finalAt - 2 * bar))).toBeLessThan(0.03);
    expect(a.cuts!.length).toBe(2);
    a.cuts!.forEach((c, i) => expect(Math.abs(c - (start + 8 * bar * (i + 1)))).toBeLessThan(0.03));
    // Every cut is before the outro.
    expect(Math.max(...a.cuts!)).toBeLessThan(a.outro!);
  });

  it('lists the cuts as whole phrases before the outro', () => {
    expect(festivalCuts(1, 2, 60)).toEqual([17, 33, 49]);
    expect(festivalCuts(1, 2, 49)).toEqual([17, 33]);
    expect(festivalCuts(1, 2, 10)).toEqual([]);
  });
});

describe('trims and levels', () => {
  it('finds the lead and the tail, and whether it settles', () => {
    const x = new Float32Array(SR * 10);
    addNote(x, 1, 4, 220, 0.5, [1], 0.5);
    const db = windowDb(x, SR);
    const t = trims(db, 10);
    expect(t.lead).toBeGreaterThan(0.9);
    expect(t.lead).toBeLessThan(1.05);
    expect(t.tail).toBeGreaterThan(3.5);
    expect(t.tail).toBeLessThan(5.3);
    expect(settle(db, 1).fall).toBeGreaterThan(20);
    const loud = new Float32Array(SR * 4).fill(0.3);
    expect(settle(windowDb(loud, SR), 1).fall).toBeLessThan(3);
  });
});
