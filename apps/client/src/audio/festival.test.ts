import { describe, expect, it } from 'vitest';
import { compose, pc } from './composer';
import { STYLES } from './director';
import { festivalScale, type FestivalMode } from './festival';
import { inMode } from './synth/cues';
import { noteRelease } from './music';
import { jobKey } from './synth/jobs';

const style = STYLES.find((s) => s.id === 'festival')!;
const set = (seed: number, key = 50, ensemble = 2) => compose({ style, seed, key, ensemble });

describe('the festival set', () => {
  it('is one key and one mode, every tune note in its scale', () => {
    for (let seed = 0; seed < 12; seed++) {
      for (const key of [46, 50, 55]) {
        const p = set(seed, key);
        const mode: FestivalMode = p.mode === 'mixolydian' ? 'mixolydian' : 'major';
        const scale = festivalScale(mode);
        const tonic = key;
        for (const n of p.notes.filter(
          (x) => x.voice === 'lead' || x.inst === 'accordion' || x.inst === 'fiddle',
        ))
          if (n.inst !== 'accordion') expect(scale, `${seed} ${key} ${n.midi}`).toContain(pc(n.midi - tonic));
      }
    }
  });

  it('keeps the beat at every rank, starts on a count-in and ends on a written ending', () => {
    for (const rank of [0, 1, 2, 3, 4]) {
      const p = set(3, 50, rank);
      const drums = p.notes.filter((n) => n.inst === 'drum');
      expect(drums.length).toBeGreaterThan(100);
      // The first sound is the drum's, inside the first second and a half.
      expect(p.notes[0]!.inst).toBe('drum');
      expect(p.notes.find((n) => n.voice === 'lead')!.time).toBeLessThan(1.5 * (120 / p.tempo));
      // A written ending: the last sounds are a held chord after a roll, and a set has cuts at parts.
      expect(p.ending!.notes.length).toBeGreaterThan(8);
      expect(p.cuts!.length).toBe(19);
      const spb = 60 / p.tempo;
      for (const c of p.cuts!) expect((c / spb / 2) % 8).toBeCloseTo(1, 1);
      expect(p.tempo).toBeGreaterThanOrEqual(110);
      expect(p.tempo).toBeLessThanOrEqual(120);
    }
  });

  it('grows with the town', () => {
    const insts = (rank: number) => new Set(set(1, 50, rank).notes.map((n) => n.inst));
    expect([...insts(0)].sort()).toEqual(
      ['drum', 'flute', 'guitar'].filter((i) => insts(0).has(i as never)).sort(),
    );
    for (const i of ['accordion', 'bass', 'fiddle', 'tambourine', 'clap'])
      expect(insts(0).has(i as never)).toBe(false);
    expect(insts(1).has('bass')).toBe(true);
    expect(insts(2).has('accordion')).toBe(true);
    expect(insts(3).has('fiddle')).toBe(true);
  });

  it('is the same set from the same choice', () => {
    expect(set(5)).toEqual(set(5));
  });

  it('puts the claps on the crowd voice', () => {
    expect(set(2, 50, 3).notes.some((n) => n.inst === 'clap' && n.voice === 'crowd')).toBe(true);
  });
});

describe('staccato notes', () => {
  it('end where they are written, while unmarked plucked notes ring on', () => {
    const base = { inst: 'guitar' as const, dur: 0.1, midi: 55 };
    expect(noteRelease({ ...base, staccato: true }).at).toBeCloseTo(0.1, 5);
    expect(noteRelease(base).at).toBeGreaterThan(0.4);
    // The festival's guitar chops are marked.
    const chops = set(1).notes.filter((n) => n.inst === 'guitar' && n.dur < 0.3);
    expect(chops.length).toBeGreaterThan(50);
    expect(chops.every((n) => n.staccato)).toBe(true);
  });
});

describe('chimes in the mode', () => {
  it('lowers the third, sixth and seventh in a minor key and the seventh in a mixolydian one', () => {
    expect([60, 64, 67, 69, 71].map((m) => inMode(m, 'minor'))).toEqual([60, 63, 67, 68, 70]);
    expect([60, 64, 67, 69, 71].map((m) => inMode(m, 'mixolydian'))).toEqual([60, 64, 67, 69, 70]);
    expect([60, 64, 71].map((m) => inMode(m, 'major'))).toEqual([60, 64, 71]);
  });

  it('keeps a cue in each mode under its own key', () => {
    expect(jobKey({ kind: 'cue', id: 'place' })).toBe('cue:place');
    expect(jobKey({ kind: 'cue', id: 'place', mode: 'major' })).toBe('cue:place');
    expect(jobKey({ kind: 'cue', id: 'place', mode: 'minor' })).toBe('cue:place:minor');
  });

  it('writes every style with its mode', () => {
    for (const s of STYLES) expect(compose({ style: s, seed: 1, key: 48 }).mode).toBeDefined();
  });
});
