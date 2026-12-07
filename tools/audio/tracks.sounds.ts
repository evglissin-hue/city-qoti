// The recorded sounds (M1, task E5): beds and shots. Pure measurements on Float32Array PCM, so the
// tests need no ffmpeg: BS.1770 loudness (integrated for a bed, the loudest 400 ms for a shot), the
// median frequency (is it the same kind of sound, against a band the master asks for), a shot's trims and fall, and the loudness of the synth sound a
// recording stands in for, rendered and measured the same way. docs/build/cycle-m1-old-age-music.md.
import type { SoundCueId } from '../../apps/client/src/audio/api';
import { RENDER_RATE } from '../../apps/client/src/audio/synth/dsp';
import { renderAmbience, type AmbienceId } from '../../apps/client/src/audio/synth/ambience';
import { renderCue } from '../../apps/client/src/audio/synth/cues';
import { fftFast, longestSilence, trims, windowDb, type PcmAnalysis } from './tracks.analysis';

/** Sounds are measured, matched and decoded at the synth's rate. */
export const SOUND_RATE = RENDER_RATE;
/** A momentary loudness block, seconds, and how far each block moves on. */
const BLOCK = 0.4;
const STEP = 0.1;

/** The sparse beds rest longer between their sounds (a strike, a stroke, a call). */
export const SPARSE_BEDS: ReadonlySet<string> = new Set(['anvil', 'hammer', 'owl', 'saw']);

type Coef = [number, number, number, number, number];

/** BS.1770 K-weighting at any rate: a high shelf near 1.7 kHz, then a highpass near 38 Hz. */
function kFilters(sr: number): [Coef, Coef] {
  const shelfK = Math.tan((Math.PI * 1681.9744509555319) / sr);
  const q1 = 0.7071752369554196;
  const vh = Math.pow(10, 3.999843853973347 / 20);
  const vb = Math.pow(vh, 0.4996667741545416);
  const a0 = 1 + shelfK / q1 + shelfK * shelfK;
  const shelf: Coef = [
    (vh + (vb * shelfK) / q1 + shelfK * shelfK) / a0,
    (2 * (shelfK * shelfK - vh)) / a0,
    (vh - (vb * shelfK) / q1 + shelfK * shelfK) / a0,
    (2 * (shelfK * shelfK - 1)) / a0,
    (1 - shelfK / q1 + shelfK * shelfK) / a0,
  ];
  const hpK = Math.tan((Math.PI * 38.13547087613982) / sr);
  const q2 = 0.5003270373238773;
  const h0 = 1 + hpK / q2 + hpK * hpK;
  const high: Coef = [1, -2, 1, (2 * (hpK * hpK - 1)) / h0, (1 - hpK / q2 + hpK * hpK) / h0];
  return [shelf, high];
}

function biquad(x: Float64Array, [b0, b1, b2, a1, a2]: Coef): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i]! + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x[i]!;
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** The mean square of each 400 ms block (100 ms apart) of the K-weighted signal. */
export function blockPowers(x: Float32Array, sr: number): number[] {
  let w = Float64Array.from(x);
  for (const c of kFilters(sr)) w = biquad(w, c);
  const n = Math.round(BLOCK * sr);
  const step = Math.round(STEP * sr);
  const out: number[] = [];
  // Shorter than one block (a very short cue): the whole signal is the block.
  const len = Math.min(n, w.length);
  for (let s = 0; s + len <= w.length; s += step) {
    let sum = 0;
    for (let i = s; i < s + len; i++) sum += w[i]! * w[i]!;
    out.push(sum / len);
  }
  return out;
}

const lufsOf = (power: number): number => -0.691 + 10 * Math.log10(power + 1e-12);

/** Integrated loudness (the two gates of BS.1770-4), LUFS, of a mono signal. */
export function integratedLufs(x: Float32Array, sr: number): number {
  const p = blockPowers(x, sr);
  const loud = p.filter((v) => lufsOf(v) > -70);
  if (!loud.length) return -70;
  const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
  const rel = lufsOf(mean(loud)) - 10;
  const kept = loud.filter((v) => lufsOf(v) > rel);
  return lufsOf(mean(kept.length ? kept : loud));
}

/** The loudest 400 ms (the momentary maximum), LUFS, of a mono signal. */
export function momentaryMax(x: Float32Array, sr: number): number {
  let best = 0;
  for (const v of blockPowers(x, sr)) best = Math.max(best, v);
  return lufsOf(best);
}

/**
 * The frequency below which half the power lies, Hz, between 50 Hz and 15 kHz: what separates
 * crickets from wind and a bell from a rumble. It resists a boom with a little crackle on top
 * better than the centroid does. Summed over 2048-sample Hann frames.
 */
export function medianFrequency(x: Float32Array, sr: number): number {
  const n = 2048;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const power = new Float64Array(n / 2);
  for (let s = 0; s + n <= x.length; s += n / 2) {
    for (let i = 0; i < n; i++) {
      re[i] = x[s + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
      im[i] = 0;
    }
    fftFast(re, im);
    for (let k = 0; k < n / 2; k++) power[k] = power[k]! + re[k]! * re[k]! + im[k]! * im[k]!;
  }
  const lo = Math.max(1, Math.ceil((50 * n) / sr));
  const hi = Math.min(n / 2 - 1, Math.floor((15000 * n) / sr));
  let total = 0;
  for (let k = lo; k <= hi; k++) total += power[k]!;
  let run = 0;
  for (let k = lo; k <= hi; k++) {
    run += power[k]!;
    if (run >= total / 2) return (k * sr) / n;
  }
  return 0;
}

/** A shot's level windows, seconds. */
const SHOT_WINDOW = 0.01;
/** A shot starts at its first window within this many dB of its peak (and over the file's noise floor). */
const SHOT_LEAD_DB = 40;
/** It ends where it has fallen this far under its peak. */
const SHOT_TAIL_DB = 60;
/** Windows at or under this level (dBFS) are digital silence: padding an encoder or an editor added. */
const SHOT_SILENT_DB = -110;
/** The fall is read from the loudest of this many windows ending at the tail (30 ms). */
const SHOT_FALL_WINDOWS = 3;

export interface ShotTrims {
  lead: number;
  tail: number;
  /** How far under its peak the level is at the tail trim, dB (large when it falls away). */
  fall: number;
}

/**
 * A shot's lead trim (to its first onset, 10 ms of room before it) and tail trim (where it has
 * fallen 60 dB under its peak, 50 ms of room after), and how far it has fallen by the tail: a shot
 * the file cuts off while it is still loud has not fallen. When the tail runs to the file's end the
 * fall is read where the sound itself ends, before any digital silence padded after it, so a shot
 * cut off and then padded with zeros does not pass for one that faded away.
 */
export function shotTrims(x: Float32Array, sr: number): ShotTrims {
  const win = SHOT_WINDOW;
  const db = windowDb(x, sr, win);
  const seconds = x.length / sr;
  let peak = -Infinity;
  for (const v of db) peak = Math.max(peak, v);
  let first = db.findIndex((v) => v > Math.max(-70, peak - SHOT_LEAD_DB));
  if (first < 0) first = 0;
  let last = first;
  for (let i = 0; i < db.length; i++) if (db[i]! > peak - SHOT_TAIL_DB) last = i;
  let end = db.length - 1;
  while (end > last && db[end]! <= SHOT_SILENT_DB) end--;
  const lead = Math.max(0, first * win - win);
  const tail = Math.min(seconds, (last + 1) * win + 0.05);
  const at = Math.min(end, Math.max(0, Math.ceil(tail / win) - 1));
  let level = -Infinity;
  for (let i = Math.max(0, at - SHOT_FALL_WINDOWS + 1); i <= at; i++) level = Math.max(level, db[i]!);
  return { lead, tail, fall: peak - level };
}

export interface SoundAnalysis {
  seconds: number;
  lead: number;
  tail: number;
  /** A bed: the stretch that repeats. */
  loopStart?: number;
  loopEnd?: number;
  /** The longest quiet stretch inside a bed, seconds, before any gain (the tool judges it after: bedSilence). */
  silence: number;
  /** A shot's fall at its tail trim, dB. */
  fall: number;
  /** A looping spot: the level step across its seam, dB (seamJump). */
  seam?: number;
  /** The same over a second each side (SEAM_WIDE_S, tracks.gates.ts), for a struck loop. */
  seamWide?: number;
  /** The median frequency, Hz. */
  median: number;
  /** The level that is matched, LUFS: integrated, or the momentary maximum (see measureOf). */
  level: number;
}

/** How a sound's level is measured to match the synth's. */
export type SoundMeasure = 'integrated' | 'momentary';

/**
 * A shot and a sparse bed (strikes and calls with pauses between) are matched by their loudest
 * 400 ms, since their pauses would set an integrated level: a smith who rests longer than the synth's
 * would get louder strikes. A steady bed is matched integrated.
 */
export function measureOf(kind: 'bed' | 'shot', id: string): SoundMeasure {
  return kind === 'shot' || SPARSE_BEDS.has(id) ? 'momentary' : 'integrated';
}

/**
 * A spot's loudness target (P7.0). A spot has no synth to match, and the engine lowers it by
 * distance, so its file is set where the recorded sounds of the same sort already sit. A looping spot
 * (a mill's wheel, a fire) is a steady bed heard from a place: integrated, at the beds' median,
 * -26 LUFS (the steady beds run -23 crowd to -37 night air; hearth, river and wind sit at -30 to
 * -36). A one-off spot (a cat, a cart's creak) is a shot heard from a place: its loudest 400 ms
 * at -16 LUFS, just under the untuned cues' median of -15 (bell -14, coins -16, thunder -23).
 */
export const SPOT_LOOP_LUFS = -26;
export const SPOT_SHOT_LUFS = -16;
export const spotMeasure = (loops: boolean): SoundMeasure => (loops ? 'integrated' : 'momentary');
export const spotTarget = (loops: boolean): number => (loops ? SPOT_LOOP_LUFS : SPOT_SHOT_LUFS);

/**
 * The level step across a loop's seam, dB: the RMS of the `span` seconds before the loop end against
 * the `span` seconds after the loop start (the engine crossfades over 0.25 s there). A loop whose
 * ends sit at different levels (a wind that dies off, a strike at the end) jumps audibly.
 */
export function seamJump(
  x: Float32Array,
  sr: number,
  loopStart: number,
  loopEnd: number,
  span = 0.25,
): number {
  const n = Math.max(1, Math.round(span * sr));
  const rms = (from: number): number => {
    const a = Math.max(0, Math.min(x.length - n, Math.round(from * sr)));
    let sum = 0;
    for (let i = a; i < a + n; i++) sum += x[i]! * x[i]!;
    return 20 * Math.log10(Math.sqrt(sum / n) + 1e-6);
  };
  return Math.round((rms(loopStart) - rms(loopEnd - span)) * 10) / 10;
}

const ms = (v: number): number => Math.round(v * 1000) / 1000;

/** Everything measured on a bed or a shot, from its mono samples at SOUND_RATE. */
export function analyzeSound(
  x: Float32Array,
  sr: number,
  kind: 'bed' | 'shot' | 'spot',
  measure: SoundMeasure = kind === 'shot' || kind === 'spot' ? 'momentary' : 'integrated',
  loops = kind === 'bed',
): SoundAnalysis {
  const level = (): number =>
    Math.round((measure === 'momentary' ? momentaryMax(x, sr) : integratedLufs(x, sr)) * 100) / 100;
  const seconds = x.length / sr;
  // A spot is a shot unless it loops, and then it is trimmed and judged as a bed is.
  if (!loops) {
    const t = shotTrims(x, sr);
    return {
      seconds: ms(seconds),
      lead: ms(t.lead),
      tail: ms(t.tail),
      silence: 0,
      fall: Math.round(t.fall * 10) / 10,
      median: Math.round(medianFrequency(x, sr)),
      level: level(),
    };
  }
  const db = windowDb(x, sr);
  const tr = trims(db, seconds);
  return {
    seconds: ms(seconds),
    lead: ms(tr.lead),
    tail: ms(tr.tail),
    loopStart: ms(tr.lead + 0.5),
    loopEnd: ms(tr.tail - 0.5),
    ...(kind === 'spot'
      ? {
          seam: seamJump(x, sr, tr.lead + 0.5, tr.tail - 0.5),
          seamWide: seamJump(x, sr, tr.lead + 0.5, tr.tail - 0.5, 1),
        }
      : {}),
    silence: longestSilence(db, tr.lead, tr.tail),
    fall: 0,
    median: Math.round(medianFrequency(x, sr)),
    level: level(),
  };
}

/**
 * A bed's longest quiet stretch as it plays: its windows under -50 dBFS after its gain, between its
 * trims. A quiet take brought up to the synth's loudness is judged by what is heard, not by the file.
 */
export function bedSilence(x: Float32Array, sr: number, gain: number, lead: number, tail: number): number {
  const g = 20 * Math.log10(gain);
  return longestSilence(
    windowDb(x, sr).map((v) => v + g),
    lead,
    tail,
  );
}

/** The shape the gates read, with the music-only fields at their neutral values (as a loop's are). */
export function soundPcm(a: SoundAnalysis): PcmAnalysis {
  return {
    seconds: a.seconds,
    lead: a.lead,
    tail: a.tail,
    bpm: 0,
    downbeat: 0,
    beatsPerBar: 4,
    steadiness: 0,
    finalChord: 0,
    finalDownbeat: 0,
    silence: a.silence,
    settle: { fall: a.fall, endDb: -Infinity },
    candidates: [],
    key: {
      tonic: 'C',
      mode: 'major',
      finalRoot: null,
      bassTop: null,
      tonicShare: 0,
      bassByBar: [],
      modeFits: { major: 0, mixolydian: 0, minor: 0, dorian: 0 },
      modeMargin: 0,
    },
  };
}

/** What a recording's loudness is matched to: the synth sound it stands in for, measured the same way. */
export interface SynthReference {
  /** LUFS, by measureOf: integrated for a steady bed, the momentary maximum for a shot or a sparse bed. */
  level: number;
}

export function synthReference(kind: 'bed' | 'shot', id: string): SynthReference {
  const x = kind === 'bed' ? renderAmbience(id as AmbienceId) : renderCue(id as SoundCueId);
  const level =
    measureOf(kind, id) === 'momentary' ? momentaryMax(x, SOUND_RATE) : integratedLufs(x, SOUND_RATE);
  return { level: Math.round(level * 100) / 100 };
}

/**
 * The linear gain that puts a recording at the synth's loudness, plus the master's `trim` in dB
 * (from the player's chair). Not capped: the true-peak gate says when it is too much.
 */
export function matchGain(recording: number, synth: number, trimDb = 0): number {
  return Math.floor(Math.pow(10, (synth - recording + trimDb) / 20) * 10000) / 10000;
}
