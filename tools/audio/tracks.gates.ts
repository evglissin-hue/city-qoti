// The gates a take must pass (docs/build/cycle-m1-old-age-music.md, Gates). Pure: each takes the
// measurements and says PASS, FAIL or not applicable with the number it judged by.
import type { TrackKind } from '../../apps/client/src/audio/tracks';
import type { GateResult } from './tracks.manifest';
import type { PcmAnalysis } from './tracks.analysis';

/** The beat grid's worst local deviation, ms. */
export const DRIFT_MS = 30;
/** The measured tempo against the asked one, percent. */
export const TEMPO_PCT = 6;
/** The length against the requested one, percent. */
export const LENGTH_PCT = 10;
/** After gain, the loudness against the target, LU. */
export const LOUD_LU = 1;
/** After gain, the true peak stays under this, dBTP. */
export const PEAK_DBTP = -1;
/** A decoded sample at or over this is clipping. */
export const CLIP_LEVEL = 0.999;
/** No silence longer than this inside the piece, seconds. */
export const SILENCE_S = 2;
/** The ending falls at least this far within SETTLE_S of the final chord, and the file ends under END_DB. */
export const SETTLE_DB = 20;
export const SETTLE_S = 6;
export const END_DB = -40;
/**
 * A clear key: the final chord's lowest partial gives a tonic that the bass supports (it holds the
 * bass in at least this share of the bars, or is its most common note), and the winning mode's
 * scale fits the chroma at least this much better than any other mode's. Chosen from the anchor
 * (docs/build/cycle-m1-old-age-music.md, Generation log); see the report of the real run.
 */
export const TONIC_SHARE = 0.25;
export const MODE_MARGIN = 0.02;
/** A festival set's tempo range (dotted quarters a minute). */
export const FESTIVAL_BPM: readonly [number, number] = [100, 130];

/** The linear gain that brings a file to a loudness target, held under the true-peak ceiling. */
export function gainFor(lufs: number, truePeak: number, target: number): number {
  const g = Math.pow(10, (target - lufs) / 20);
  const ceiling = Math.pow(10, (PEAK_DBTP - truePeak) / 20);
  return Math.floor(Math.min(g, ceiling) * 10000) / 10000;
}

export interface GateInput {
  kind: TrackKind;
  pcm: PcmAnalysis;
  /** The values the entry ships with (after any override). */
  bpm: number;
  hasCuts: boolean;
  hasOutro: boolean;
  askedBpm?: number;
  requestedSeconds?: number;
  lufs: number;
  truePeak: number;
  gain: number;
  /** The loudness target for the track's phase (absent for a loop). */
  target?: number;
  /** Samples at or over CLIP_LEVEL in the decoded download. */
  clipped: number;
}

const pass = (ok: boolean, value: string): GateResult => ({ pass: ok, value });
const na = (why: string): GateResult => ({ pass: null, value: why });
const f1 = (v: number): string => v.toFixed(1);

export function evaluateGates(i: GateInput): Record<string, GateResult> {
  const { kind, pcm } = i;
  const timed = kind === 'piece' || kind === 'festival';
  const gates: Record<string, GateResult> = {};
  gates.drift = timed
    ? pass(pcm.steadiness < DRIFT_MS, `${f1(pcm.steadiness)} ms (under ${DRIFT_MS})`)
    : na('not measured');
  gates.tempo =
    timed && i.askedBpm
      ? pass(
          Math.abs(i.bpm - i.askedBpm) <= (TEMPO_PCT / 100) * i.askedBpm,
          `${i.bpm.toFixed(2)} against ${i.askedBpm} asked, ${f1((100 * Math.abs(i.bpm - i.askedBpm)) / i.askedBpm)}% (within ${TEMPO_PCT}%)`,
        )
      : na('none asked');
  gates.range =
    kind === 'festival'
      ? pass(
          i.bpm >= FESTIVAL_BPM[0] && i.bpm <= FESTIVAL_BPM[1],
          `${i.bpm.toFixed(2)} bpm (${FESTIVAL_BPM[0]} to ${FESTIVAL_BPM[1]})`,
        )
      : na('not a festival set');
  gates.length = i.requestedSeconds
    ? pass(
        Math.abs(pcm.seconds - i.requestedSeconds) <= (LENGTH_PCT / 100) * i.requestedSeconds,
        `${f1(pcm.seconds)} s against ${i.requestedSeconds} requested (within ${LENGTH_PCT}%)`,
      )
    : na('no length requested');
  const k = pcm.key;
  gates.key = timed
    ? pass(
        k.finalRoot !== null &&
          k.finalRoot === k.tonic &&
          (k.tonicShare >= TONIC_SHARE || k.bassTop === k.tonic) &&
          k.modeMargin >= MODE_MARGIN,
        `${k.tonic} ${k.mode}: final chord ${k.finalRoot ?? 'none'}, bass holds it in ${Math.round(100 * k.tonicShare)}% of bars (most common ${k.bassTop ?? 'none'}), mode margin ${k.modeMargin.toFixed(3)} (at least ${MODE_MARGIN})`,
      )
    : na('not measured');
  if (i.target === undefined) {
    gates.loudness = na('no target');
    gates.truePeak = pass(
      i.truePeak + 20 * Math.log10(i.gain) < PEAK_DBTP,
      `${f1(i.truePeak + 20 * Math.log10(i.gain))} dBTP after gain (under ${PEAK_DBTP})`,
    );
  } else {
    const after = i.lufs + 20 * Math.log10(i.gain);
    gates.loudness = pass(
      Math.abs(after - i.target) <= LOUD_LU,
      `${f1(after)} LUFS after gain ${i.gain.toFixed(3)}, target ${f1(i.target)} (within ${LOUD_LU} LU)`,
    );
    const peak = i.truePeak + 20 * Math.log10(i.gain);
    gates.truePeak = pass(peak < PEAK_DBTP, `${f1(peak)} dBTP after gain (under ${PEAK_DBTP})`);
  }
  gates.clipping = pass(i.clipped === 0, `${i.clipped} samples at or over ${CLIP_LEVEL} in the download`);
  gates.silence = pass(
    pcm.silence <= SILENCE_S,
    `longest silence ${pcm.silence.toFixed(2)} s (under ${SILENCE_S}) between the lead and ${kind === 'loop' ? 'the tail' : 'the final chord'}`,
  );
  gates.ending =
    kind === 'loop'
      ? na('a loop')
      : pass(
          pcm.settle.fall >= SETTLE_DB && pcm.settle.endDb <= END_DB,
          `falls ${f1(pcm.settle.fall)} dB within ${SETTLE_S} s of the final chord (at least ${SETTLE_DB}); the file ends at ${f1(pcm.settle.endDb)} dBFS (under ${END_DB})`,
        );
  gates.cuts =
    kind === 'festival'
      ? pass(i.hasCuts && i.hasOutro, `${i.hasCuts ? 'has' : 'no'} cuts, ${i.hasOutro ? 'has' : 'no'} outro`)
      : na('not a festival set');
  return gates;
}

export const failed = (g: Record<string, GateResult>): string[] =>
  Object.entries(g)
    .filter(([, r]) => r.pass === false)
    .map(([name]) => name);
