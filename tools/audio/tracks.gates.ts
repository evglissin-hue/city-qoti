// The gates a take must pass (docs/build/cycle-m1-old-age-music.md, Gates). Pure: each takes the
// measurements and says PASS, FAIL or not applicable with the number it judged by.
import { BASE_GAIN } from '../../apps/client/src/audio/musicians';
import { PITCH_CLASSES, type TrackKind } from '../../apps/client/src/audio/tracks';
import type { GateResult } from './tracks.manifest';
import { TONAL_BAND, type PcmAnalysis } from './tracks.analysis';

/**
 * The beat grid's worst local deviation, ms. Gated for festival sets only: the dance, the claps and
 * the ending splice ride on a set's grid, while nothing in the game follows an everyday piece's beat
 * (a piece gives the chimes its key and mode, and its loudness and edges). Calibrated on the first
 * eight takes (docs/build/cycle-m1-old-age-music.md, Generation log).
 */
export const DRIFT_MS = 30;
/** The measured tempo against the asked one, percent. */
export const TEMPO_PCT = 6;
/** The length against the requested one, percent (or against its reference's: a take made with an
 * audio reference comes back at the reference's length, whatever was asked). */
export const LENGTH_PCT = 10;
/** After gain, the loudness against the target, LU. */
export const LOUD_LU = 1;
/**
 * A town musician's tolerance, LU: a busker a little softer than the tavern band is natural in town,
 * and a loop whose peaks hold its gain back may sit up to this far under its target.
 */
export const LOOP_LU = 3;
/**
 * The headroom a loop has above the file ceiling, dB: the musicians' player never plays one above
 * BASE_GAIN, so its peak in the mix stays under PEAK_DBTP when the file peaks this much higher.
 */
export const LOOP_HEADROOM = -20 * Math.log10(BASE_GAIN);
/** After gain, the true peak stays under this, dBTP. */
export const PEAK_DBTP = -1;
/** A decoded sample at or over this is at the rail. */
export const CLIP_LEVEL = 0.999;
/**
 * Clipping is a flat top: at least this many samples in a row at the rail, in one channel. A lone
 * sample over is a lossy codec's overshoot of a sharp transient (an anvil strike), not a clip.
 */
export const CLIP_RUN = 2;

/** The samples in flat tops (runs of CLIP_RUN or more at or over CLIP_LEVEL) of interleaved audio. */
export function clippedSamples(inter: Float32Array, channels: number): number {
  let total = 0;
  for (let c = 0; c < channels; c++) {
    let run = 0;
    for (let i = c; i <= inter.length; i += channels) {
      if (i < inter.length && Math.abs(inter[i]!) >= CLIP_LEVEL) {
        run++;
        continue;
      }
      if (run >= CLIP_RUN) total += run;
      run = 0;
    }
  }
  return total;
}
/** No silence longer than this inside the piece, seconds. */
export const SILENCE_S = 2;
/** The ending falls at least this far within SETTLE_S of the final chord, and the file ends under END_DB. */
export const SETTLE_DB = 20;
export const SETTLE_S = 6;
export const END_DB = -40;
/**
 * A clear key: the final chord's lowest partial gives a tonic that the bass supports (it holds the
 * bass in at least this share of the bars, or the bass's most common note is the tonic or its fifth,
 * a pedal on the dominant), and the winning mode's scale fits the chroma at least this much better
 * than any other mode's, or the near tie is between modes that differ on a degree the music hardly
 * uses and the winner is the mode the prompt asked for. Chosen from the anchor, then calibrated on
 * the first eight takes (docs/build/cycle-m1-old-age-music.md, Generation log).
 */
export const TONIC_SHARE = 0.25;
export const MODE_MARGIN = 0.02;
/** A festival set's tempo range (dotted quarters a minute). */
export const FESTIVAL_BPM: readonly [number, number] = [100, 130];
/**
 * A town musician's least tonal share (`tonalShare`): the loop has to carry a tune, not only its
 * setting. Two fields takes were breeze with no player (0.3% and 1.1%) and passed every other gate;
 * the musicians that worked measure 27% (a lute over footsteps and voices) to 88% (a flute).
 */
export const LOOP_TONAL = 0.1;
/**
 * The recorded sounds (docs/build/cycle-m1-old-age-music.md, the recorded sounds). A bed's longest
 * quiet stretch, seconds (the sparse ones, a smith and a carpenter and an owl, rest longer between
 * their strikes and calls); a shot's length after its trims; how far a shot has fallen at its tail
 * trim, dB. A bed never plays above unity (mixAmbience clamps every level to 1) and the engine runs
 * in float, so its true peak is judged against BED_PEAK_DBTP; a bed whose matched gain would go
 * over has its gain capped at the peak, and the loudness gate judges the result. The same kind of
 * sound is judged by the recording's median frequency against a band the master writes in the entry
 * (`source.asked.band`, Hz), so wind recorded for the crickets fails (the fields loop's lesson).
 */
export const BED_PEAK_DBTP = 0;
/**
 * A bed whose peaks cap its gain at BED_PEAK_DBTP may sit up to this far under its target, LU (rain:
 * its drops peak high over a quiet patter), as a town loop held back by its peaks may. Never over it,
 * and a bed whose gain is not capped keeps LOUD_LU.
 */
export const BED_CAPPED_LU = 2;
/** How close to BED_PEAK_DBTP a bed's peak after gain counts as capped, dB (the gain is floored). */
const CAP_SLACK_DB = 0.05;
export const BED_GAP_S = 2;
export const SPARSE_GAP_S = 6;
export const SHOT_SECONDS: readonly [number, number] = [0.3, 8];
export const SHOT_FALL_DB = 40;

/**
 * P7.0 (docs/build/cycle-p7-voice-and-village.md, the music and sound plan). A spot is a sound the
 * player can see, played from where it is: its file is 0.3 to 30 s, it begins within SPOT_LEAD_S of
 * its start (a long dead lead would delay a sound the player is looking at), a one-off falls away
 * like a shot (SHOT_FALL_DB), and a loop has no quiet stretch over BED_GAP_S and a seam within
 * SEAM_DB: the level just before its loop end against the level just after its loop start, over the
 * engine's 0.25 s crossfade. A stinger runs 5 to 14 s (the brief asks 6 to 12; the margin is for the
 * model's habits), the title's theme 60 to 120 s and a moment's piece 25 to 45 s. Those three are
 * judged by the everyday pieces' loudness and end like a piece (a final chord that rings out).
 */
export const SPOT_SECONDS: readonly [number, number] = [0.3, 30];
/**
 * A spot's gain is capped where its true peak meets PEAK_DBTP, and a spot whose peaks cap it may
 * sit up to this far under its target, LU. A struck or stepped sound carries its loudness in sharp
 * peaks that the 400 ms measure averages away: of P7's first 35 takes, a bleat's peak sits 9 dB
 * over its loudest 400 ms, a rug's thwack 24, a twig snapped under a hoof 27, so matching the
 * measure would push them 9 to 12 dB over the ceiling. The ear weighs a short strike nearer its
 * peak than the 400 ms average does, so the capped level reads louder than its measure.
 */
export const SPOT_CAPPED_LU = 12;
/**
 * A capped spot's peak sits this far under PEAK_DBTP, dB, so it passes the strict ceiling: the
 * model's files often peak at exactly -1.0 dBTP as the meter reads them (in 0.1 dB steps).
 */
export const SPOT_CAP_MARGIN_DB = 0.02;
export const SPOT_LEAD_S = 1;
export const SEAM_DB = 6;
export const SEAM_S = 0.25;
/**
 * A struck or stepped loop (one whose peaks cap its gain) has its seam judged on the steadier of
 * two readings: over SEAM_S each side and over this long, seconds. A quarter second catches a
 * footfall or misses it: of P7's five takes of steps on stone, each a clean step every half second,
 * the quarter-second seam read 8 to 30 dB however steady the walk, where a second each side holds
 * two steps and reads under 1. A second can catch a single thump instead (the children's snowballs
 * read 8.3 over a second, 4.2 over a quarter). A fade or a change of level at either end shows in
 * both, so it still fails. A steady loop keeps the quarter second alone.
 */
export const SEAM_WIDE_S = 1;
export const LENGTH_RANGE: Partial<Record<TrackKind, readonly [number, number]>> = {
  moment: [25, 45],
  spot: SPOT_SECONDS,
  stinger: [5, 14],
  theme: [60, 120],
};

/** The linear gain that brings a file to a loudness target, held under the true-peak ceiling. */
export function gainFor(lufs: number, truePeak: number, target: number, headroom = 0): number {
  const g = Math.pow(10, (target - lufs) / 20);
  const ceiling = Math.pow(10, (PEAK_DBTP + headroom - truePeak) / 20);
  return Math.floor(Math.min(g, ceiling) * 10000) / 10000;
}

/** What the gates need to know about a bed or a shot beyond the measurements every take has. */
export interface SoundGateInput {
  /** The engine's own gain for it (a shot's), so the peak is judged as it reaches the mix. */
  engineGain: number;
  /** A sparse bed rests longer between its sounds. */
  sparse: boolean;
  /** A shot's length from its lead trim to its tail trim, seconds. */
  playSeconds: number;
  /** A shot's fall at its tail trim, dB under its peak. */
  fall: number;
  /** The recording's median frequency, Hz, and the band the master expects it in (absent: not gated). */
  median: number;
  band?: readonly [number, number];
  /** A looping spot: the level step across its seam, dB (seamJump). Absent: it does not loop. */
  seam?: number;
  /** The same over SEAM_WIDE_S each side, judged instead when the loop's peaks cap its gain. */
  seamWide?: number;
}

export interface GateInput {
  kind: TrackKind;
  pcm: PcmAnalysis;
  /** The values the entry ships with (after any override). */
  bpm: number;
  hasCuts: boolean;
  hasOutro: boolean;
  askedBpm?: number;
  /** The mode the prompt asked for (settles a near tie between modes). */
  askedMode?: string;
  requestedSeconds?: number;
  /** The length of the take this one was made against as its audio reference. */
  referenceSeconds?: number;
  lufs: number;
  truePeak: number;
  gain: number;
  /** The loudness target for the track's phase (absent for a loop). */
  target?: number;
  /** Samples in flat tops in the decoded download (clippedSamples). */
  clipped: number;
  /** A bed, a shot or a spot. */
  sound?: SoundGateInput;
}

const pass = (ok: boolean, value: string): GateResult => ({ pass: ok, value });
/** Dorian counts as minor, as in the key analysis; the church names count as their modes. */
function modeOf(asked: string | undefined): string | undefined {
  if (!asked) return undefined;
  const m = asked.toLowerCase();
  return m === 'dorian' || m === 'aeolian' ? 'minor' : m === 'ionian' ? 'major' : m;
}
const na = (why: string): GateResult => ({ pass: null, value: why });
const f1 = (v: number): string => v.toFixed(1);

export function evaluateGates(i: GateInput): Record<string, GateResult> {
  const { kind, pcm } = i;
  const timed = kind === 'piece' || kind === 'festival';
  const gates: Record<string, GateResult> = {};
  gates.drift =
    kind === 'festival'
      ? pass(pcm.steadiness < DRIFT_MS, `${f1(pcm.steadiness)} ms (under ${DRIFT_MS})`)
      : kind === 'piece'
        ? na(`${f1(pcm.steadiness)} ms (not gated: nothing in the game follows a piece's beat)`)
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
  const near = (want: number): boolean => Math.abs(pcm.seconds - want) <= (LENGTH_PCT / 100) * want;
  const snd = i.sound;
  const range = LENGTH_RANGE[kind];
  gates.length =
    kind === 'shot' && snd
      ? pass(
          snd.playSeconds >= SHOT_SECONDS[0] && snd.playSeconds <= SHOT_SECONDS[1],
          `${f1(snd.playSeconds)} s from its lead trim to its tail trim (${SHOT_SECONDS[0]} to ${SHOT_SECONDS[1]})`,
        )
      : range
        ? pass(
            pcm.seconds >= range[0] && pcm.seconds <= range[1],
            `${f1(pcm.seconds)} s (${range[0]} to ${range[1]})`,
          )
        : i.requestedSeconds
          ? pass(
              near(i.requestedSeconds) || (i.referenceSeconds !== undefined && near(i.referenceSeconds)),
              `${f1(pcm.seconds)} s against ${i.requestedSeconds} requested${i.referenceSeconds !== undefined ? ` or ${i.referenceSeconds} by its reference` : ''} (within ${LENGTH_PCT}%)`,
            )
          : na('no length requested');
  const k = pcm.key;
  const fifth = PITCH_CLASSES[(PITCH_CLASSES.indexOf(k.tonic) + 7) % 12];
  const bassOk = k.tonicShare >= TONIC_SHARE || k.bassTop === k.tonic || k.bassTop === fifth;
  const tie = k.modeMargin < MODE_MARGIN;
  const settled = tie && modeOf(i.askedMode) === k.mode;
  gates.key = timed
    ? pass(
        k.finalRoot !== null && k.finalRoot === k.tonic && bassOk && (!tie || settled),
        `${k.tonic} ${k.mode}: final chord ${k.finalRoot ?? 'none'}, bass holds it in ${Math.round(100 * k.tonicShare)}% of bars (most common ${k.bassTop ?? 'none'}${k.bassTop === fifth && k.bassTop !== k.tonic ? ', the fifth' : ''}), mode margin ${k.modeMargin.toFixed(3)} (at least ${MODE_MARGIN}${settled ? '; a near tie, settled by the asked mode' : ''})`,
      )
    : na('not measured');
  gates.tonal =
    kind === 'loop'
      ? pass(
          (pcm.tonal ?? 0) >= LOOP_TONAL,
          `${Math.round(100 * (pcm.tonal ?? 0))}% of the ${TONAL_BAND[0]} to ${TONAL_BAND[1]} Hz power in tonal peaks (at least ${100 * LOOP_TONAL}%: a musician carries a tune)`,
        )
      : na('not a loop');
  // A bed or a spot whose peaks cap its gain (set below; a looping spot's seam reads it too).
  let capped = false;
  if (i.target === undefined) {
    gates.loudness = na('no target');
    gates.truePeak = pass(
      i.truePeak + 20 * Math.log10(i.gain) < PEAK_DBTP,
      `${f1(i.truePeak + 20 * Math.log10(i.gain))} dBTP after gain (under ${PEAK_DBTP})`,
    );
  } else {
    const after = i.lufs + 20 * Math.log10(i.gain);
    const loop = kind === 'loop';
    const tolerance = loop ? LOOP_LU : LOUD_LU;
    // A bed's gain is capped at its 0 dBTP ceiling, a spot's at the -1 dBTP one (tracks.ts).
    const capCeiling = kind === 'bed' ? BED_PEAK_DBTP : PEAK_DBTP;
    capped =
      (kind === 'bed' || kind === 'spot') &&
      i.truePeak + 20 * Math.log10(i.gain) >= capCeiling - CAP_SLACK_DB;
    const allowance = kind === 'spot' ? SPOT_CAPPED_LU : BED_CAPPED_LU;
    const under = i.target - after;
    gates.loudness = pass(
      Math.abs(after - i.target) <= tolerance || (capped && under > 0 && under <= allowance),
      `${f1(after)} LUFS after gain ${i.gain.toFixed(3)}, target ${f1(i.target)} (within ${tolerance} LU${capped ? `, or up to ${allowance} under: its peaks cap the gain` : ''})`,
    );
    // A loop plays at most at the musicians' BASE_GAIN, a shot at the engine's gain for it, so the
    // peak is judged as it reaches the mix.
    const engine = snd && kind === 'shot' ? 20 * Math.log10(snd.engineGain) : 0;
    const peak = i.truePeak + 20 * Math.log10(i.gain) - (loop ? LOOP_HEADROOM : 0) + engine;
    const ceiling = kind === 'bed' ? BED_PEAK_DBTP : PEAK_DBTP;
    gates.truePeak = pass(
      peak < ceiling,
      `${f1(peak)} dBTP after gain${loop ? " and the musicians' level" : ''}${engine ? ` and the engine's gain ${snd!.engineGain}` : ''} (under ${ceiling})`,
    );
  }
  gates.clipping = pass(
    i.clipped === 0,
    `${i.clipped} samples in flat tops (${CLIP_RUN} or more in a row at or over ${CLIP_LEVEL}) in the download`,
  );
  const spot = kind === 'spot';
  const loops = spot && snd?.seam !== undefined;
  const limit = snd?.sparse ? SPARSE_GAP_S : kind === 'bed' || loops ? BED_GAP_S : SILENCE_S;
  gates.silence =
    kind === 'shot' || (spot && !loops)
      ? na(spot ? 'a one-off spot' : 'a shot')
      : pass(
          pcm.silence <= limit,
          `longest silence ${pcm.silence.toFixed(2)} s (under ${limit}) between the lead and ${kind === 'loop' || kind === 'bed' || spot ? 'the tail' : 'the final chord'}`,
        );
  gates.ending =
    kind === 'loop' || kind === 'bed'
      ? na(kind === 'bed' ? 'a bed' : 'a loop')
      : loops
        ? na('a looping spot: its seam is judged instead')
        : (kind === 'shot' || spot) && snd
          ? pass(
              snd.fall >= SHOT_FALL_DB,
              `falls ${f1(snd.fall)} dB by its tail trim (at least ${SHOT_FALL_DB}): it falls away, it does not stop`,
            )
          : pass(
              pcm.settle.fall >= SETTLE_DB && pcm.settle.endDb <= END_DB,
              `falls ${f1(pcm.settle.fall)} dB within ${SETTLE_S} s of the final chord (at least ${SETTLE_DB}); the file ends at ${f1(pcm.settle.endDb)} dBFS (under ${END_DB})`,
            );
  gates.head = spot
    ? pass(
        pcm.lead <= SPOT_LEAD_S,
        `begins at ${pcm.lead.toFixed(2)} s (within ${SPOT_LEAD_S} s of the start)`,
      )
    : na('not a spot');
  const struck = capped && snd?.seamWide !== undefined;
  const wide = struck && Math.abs(snd!.seamWide!) < Math.abs(snd!.seam ?? Infinity);
  const seam = wide ? snd?.seamWide : snd?.seam;
  const span = (wide ? SEAM_WIDE_S : SEAM_S) * 1000;
  gates.seam =
    loops && seam !== undefined
      ? pass(
          Math.abs(seam) <= SEAM_DB,
          `${f1(Math.abs(seam))} dB between the ${span} ms before its loop end and the ${span} ms after its loop start (within ${SEAM_DB}${struck ? `; struck, its peaks cap the gain: the steadier of ${SEAM_S * 1000} ms and ${SEAM_WIDE_S * 1000} ms each side` : ''})`,
        )
      : na(spot ? 'a one-off spot' : 'not a looping spot');
  gates.sameKind =
    snd?.band !== undefined
      ? pass(
          snd.median >= snd.band[0] && snd.median <= snd.band[1],
          `median frequency ${Math.round(snd.median)} Hz (the band asked: ${snd.band[0]} to ${snd.band[1]} Hz)`,
        )
      : na(snd ? `median ${Math.round(snd.median)} Hz, no band asked` : 'not a recorded sound');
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
