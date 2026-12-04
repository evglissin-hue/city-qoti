// The loudness a recorded piece is matched to: the composed music it replaces, rendered as the
// engine plays it (mixPiece at the piece's gain, the music EQ, the room) and measured with ffmpeg's
// ebur128. Rendering is slow, so the result is kept in the manifest's `targets`
// (`npm run audio:tracks -- --retarget` measures it again).
import { compose } from '../../apps/client/src/audio/composer';
import { KEYS, phaseOf, styleFor, type Phase, type Style } from '../../apps/client/src/audio/director';
import { RATE, mixPiece, musicEq, room } from './render';
import { measurePcm } from './tracks.ffmpeg';
import type { Targets } from './tracks.manifest';

/** An hour that falls in each time of day. */
export const PHASE_HOUR: Record<Phase, number> = { morning: 8, afternoon: 14, evening: 19, night: 23 };
export const PHASES: readonly Phase[] = ['morning', 'afternoon', 'evening', 'night'];
const VALLEY_SEED = 4242;

/** How much of the room the preview adds to the dry mix (it stands in for the engine's reverb send). */
export const ROOM_WET = 0.045;

export interface Mix {
  L: Float32Array;
  R: Float32Array;
  style: string;
  seconds: number;
}

/** A composed piece as the engine plays it: gain, the music EQ and the room. */
export function composedMix(style: Style, seed: number, ensemble: number): Mix {
  const key = KEYS[seed % KEYS.length]!;
  const piece = compose({ style, seed, key, ensemble, valleySeed: VALLEY_SEED });
  const { L, R } = mixPiece(piece);
  for (const ch of [L, R]) musicEq(ch);
  const wl = room(L, 0);
  const wr = room(R, 0.0011);
  for (let i = 0; i < L.length; i++) {
    L[i] = L[i]! + wl[i]! * ROOM_WET;
    R[i] = R[i]! + wr[i]! * ROOM_WET;
  }
  return { L, R, style: style.id, seconds: piece.seconds };
}

/** The style for an hour of a season, as the director picks it for a valley of a rank. */
export function styleAt(phase: Phase, season: number, rank: number): Style {
  return styleFor(PHASE_HOUR[phase], season, {
    rank,
    weather: 'clear',
    festival: false,
    valleySeed: VALLEY_SEED,
  });
}

export interface TargetReport {
  targets: Targets;
  /** Each phase's pieces measured: [style, ensemble, seed, LUFS]. */
  rows: Record<Phase, [string, number, number, number][]>;
}

/**
 * Per time of day, the mean loudness of the composed pieces: every season's style, ensembles 0 and
 * 1 (a hamlet and a village), a few seeds each.
 */
export function measureTargets(seeds = 3, log: (s: string) => void = () => {}): TargetReport {
  const memo = new Map<string, number>();
  const rows = { morning: [], afternoon: [], evening: [], night: [] } as TargetReport['rows'];
  const targets = {} as Targets;
  for (const phase of PHASES) {
    let sum = 0;
    let n = 0;
    for (let season = 0; season < 4; season++) {
      const style = styleAt(phase, season, 0);
      if (phaseOf(PHASE_HOUR[phase]) !== phase) throw new Error(`hour for ${phase} is not in ${phase}`);
      for (const ensemble of [0, 1]) {
        for (let seed = 1; seed <= seeds; seed++) {
          const k = `${style.id}/${ensemble}/${seed}`;
          let lufs = memo.get(k);
          if (lufs === undefined) {
            const mix = composedMix(style, seed, ensemble);
            lufs = measurePcm(mix.L, mix.R, RATE).lufs;
            memo.set(k, lufs);
            rows[phase].push([style.id, ensemble, seed, lufs]);
            log(`  ${phase} ${style.id} ensemble ${ensemble} seed ${seed}: ${lufs.toFixed(1)} LUFS`);
          }
          sum += lufs;
          n++;
        }
      }
    }
    targets[phase] = Math.round((sum / n) * 10) / 10;
  }
  return { targets, rows };
}
