// Synthetic audio for the tracks tests: click tracks at a known tempo and chord progressions in a
// known key, so the analysis is checked against the truth without ffmpeg or a recording.
import { seededRand } from '../../apps/client/src/audio/rng';

export const SR = 22050;

export const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** A decaying plucked note with the given harmonic amplitudes, added into `buf`. */
export function addNote(
  buf: Float32Array,
  t0: number,
  dur: number,
  freq: number,
  amp: number,
  harmonics: readonly number[],
  tau = 0.5,
): void {
  const a = Math.floor(t0 * SR);
  const n = Math.floor(dur * SR);
  for (let i = 0; i < n && a + i < buf.length; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / tau);
    let s = 0;
    for (let h = 0; h < harmonics.length; h++)
      s += harmonics[h]! * Math.sin(2 * Math.PI * freq * (h + 1) * t);
    buf[a + i] = buf[a + i]! + s * env * amp;
  }
}

/** A short broadband click with a low thump when `accent` is set. */
export function addClick(buf: Float32Array, t: number, rand: () => number, accent = false): void {
  const a = Math.floor(t * SR);
  for (let i = 0; i < 0.02 * SR && a + i < buf.length; i++) {
    const e = Math.exp(-i / (0.004 * SR));
    buf[a + i] = buf[a + i]! + (rand() * 2 - 1) * 0.5 * e;
  }
  if (accent) addNote(buf, t, 0.3, 80, 0.8, [1, 0.3], 0.08);
}

export interface ClickOptions {
  bpm: number;
  seconds: number;
  /** The first beat, seconds. */
  start?: number;
  /** Random timing error, +/- ms. */
  jitterMs?: number;
  /** The tempo rises by this fraction over the length (0.03: 3% faster by the end). */
  speedUp?: number;
  /** An accented low thump every this many beats, starting on the first. */
  barBeats?: number;
}

/** Beat times and the clicks. */
export function clickTrack(o: ClickOptions): { x: Float32Array; beats: number[] } {
  const rand = seededRand(11);
  const x = new Float32Array(Math.floor(o.seconds * SR));
  const beats: number[] = [];
  let t = o.start ?? 0.5;
  for (let k = 0; t < o.seconds - 0.3; k++) {
    beats.push(t);
    const jitter = ((rand() * 2 - 1) * (o.jitterMs ?? 0)) / 1000;
    addClick(x, t + jitter, rand, o.barBeats ? k % o.barBeats === 0 : false);
    const bpm = o.bpm * (1 + (o.speedUp ?? 0) * (t / o.seconds));
    t += 60 / bpm;
  }
  return { x, beats };
}

export interface Chord {
  /** The bass note (MIDI) and the triad above it. */
  bass: number;
  triad: readonly number[];
}

/** Harmonic amplitudes: a bass is mostly fundamental; the chord notes have loud upper partials. */
const BASS = [0.5, 0.45, 0.3, 0.2];
const CHORD = [0.5, 0.9, 1, 0.7, 0.5];

/**
 * A song of `bars` bars of `beats` beats: a bass note and chord stabs per bar from `chords`
 * (cycling), then a final chord on the downbeat after the last bar that rings and dies away.
 */
export function song(o: {
  bpm: number;
  chords: readonly Chord[];
  bars: number;
  beats?: number;
  start?: number;
  final: Chord;
}): { x: Float32Array; finalAt: number; bar: number } {
  const beats = o.beats ?? 4;
  const beat = 60 / o.bpm;
  const bar = beat * beats;
  const start = o.start ?? 0.5;
  const finalAt = start + o.bars * bar;
  const x = new Float32Array(Math.floor((finalAt + 6) * SR));
  for (let b = 0; b < o.bars; b++) {
    const c = o.chords[b % o.chords.length]!;
    const t = start + b * bar;
    addNote(x, t, bar, hz(c.bass), 0.5, BASS, 0.9);
    for (let k = 0; k < beats; k++)
      for (const n of c.triad) addNote(x, t + k * beat, beat, hz(n), 0.12, CHORD, 0.18);
  }
  addNote(x, finalAt, 5, hz(o.final.bass), 0.5, BASS, 0.7);
  for (const n of o.final.triad) addNote(x, finalAt, 5, hz(n), 0.12, CHORD, 0.7);
  return { x, finalAt, bar };
}

const m = (name: string): number => {
  const pcs: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const mm = /^([A-G])(b|#)?(\d)$/.exec(name)!;
  return pcs[mm[1]!]! + (mm[2] === 'b' ? -1 : mm[2] === '#' ? 1 : 0) + 12 * (Number(mm[3]) + 1);
};
const notes = (...n: string[]): number[] => n.map(m);

export const BB_MAJOR: Chord[] = [
  { bass: m('Bb1'), triad: notes('Bb3', 'D4', 'F4') },
  { bass: m('Eb2'), triad: notes('Eb4', 'G4', 'Bb4') },
  { bass: m('F2'), triad: notes('F3', 'A3', 'C4') },
  { bass: m('Bb1'), triad: notes('Bb3', 'D4', 'F4') },
];
export const A_MINOR: Chord[] = [
  { bass: m('A1'), triad: notes('A3', 'C4', 'E4') },
  { bass: m('F1'), triad: notes('F3', 'A3', 'C4') },
  { bass: m('G1'), triad: notes('G3', 'B3', 'D4') },
  { bass: m('A1'), triad: notes('A3', 'C4', 'E4') },
];
export const G_MIXOLYDIAN: Chord[] = [
  { bass: m('G1'), triad: notes('G3', 'B3', 'D4') },
  { bass: m('F1'), triad: notes('F3', 'A3', 'C4') },
  { bass: m('C2'), triad: notes('C4', 'E4', 'G4') },
  { bass: m('G1'), triad: notes('G3', 'B3', 'D4') },
];
