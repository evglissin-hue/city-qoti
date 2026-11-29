// Renders the festival's sound in layers and measures it (P4G): `npx tsx tools/audio/festival.ts <outdir>`.
// For a hamlet and a village (and a city) it writes the band, the crowd and the cues as separate WAV
// stems, plus a mix of band and crowd, and prints each layer's loudness the way the engine would mix
// it (the ambience bus is about 1.35 times the music bus; the crowd is ducked under the band).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { CROWD_AT_SITE, CROWD_DUCK as DUCK } from '../../apps/client/src/audio/ambience';
import { compose } from '../../apps/client/src/audio/composer';
import { STYLES } from '../../apps/client/src/audio/director';
import { pieceEnergy, pieceGain } from '../../apps/client/src/audio/music';
import { renderAmbience } from '../../apps/client/src/audio/synth/ambience';
import { renderCue } from '../../apps/client/src/audio/synth/cues';
import { RATE, mixPiece, musicEq, room, writeWav } from './render';
import { stats, tonalPeak } from './stats';

const outDir = process.argv[2] ?? '.';
mkdirSync(outDir, { recursive: true });
const CROWD_ID = (process.env.QOTI_CROWD_ID ?? 'crowd') as Parameters<typeof renderAmbience>[0];
/** The crowd's gain at the site, as the engine mixes it (before P4G the 'murmur' played at 1 and no duck). */
const CROWD_GAIN = Number(process.env.QOTI_CROWD_GAIN ?? CROWD_AT_SITE);
const CROWD_DUCK = Number(process.env.QOTI_CROWD_DUCK ?? DUCK);

const db = (x: number): number => 20 * Math.log10(x + 1e-12);
const rms = (x: Float32Array): number => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / Math.max(1, x.length));

interface Scenario {
  label: string;
  rank: number;
  seed: number;
  key: number;
}
const scenarios: Scenario[] = [
  { label: 'hamlet', rank: 0, seed: 7, key: 50 },
  { label: 'village', rank: 1, seed: 7, key: 50 },
  { label: 'city', rank: 4, seed: 9, key: 53 },
];

function pieceFor(s: Scenario) {
  const style = STYLES.find((x) => x.id === 'festival')!;
  return compose({ style, seed: s.seed, key: s.key, ensemble: s.rank, valleySeed: 4242 });
}

for (const s of scenarios) {
  const piece = pieceFor(s);
  const { L, R } = mixPiece(piece);
  for (const ch of [L, R]) musicEq(ch);
  const len = L.length;
  const loop = renderAmbience(CROWD_ID);
  const cL = new Float32Array(len);
  for (let j = 0; j < len; j++) cL[j] = loop[j % loop.length]! * CROWD_GAIN * CROWD_DUCK * 1.35;
  const mL = L.slice();
  const mR = R.slice();
  for (let j = 0; j < len; j++) {
    mL[j] += cL[j]!;
    mR[j] += cL[j]!;
  }
  // No synthesized voice may sit louder than the recorded lead (the accordion and fiddle stay under it).
  const level = (inst: string): number => {
    const sub = { ...piece, notes: piece.notes.filter((n) => n.inst === inst) };
    if (!sub.notes.length) return -Infinity;
    const m = mixPiece(sub);
    return db(rms(m.L.map((v, i) => (v + m.R[i]!) / 2)));
  };
  const leadDb = level(piece.notes.find((n) => n.voice === 'lead')!.inst);
  for (const inst of ['accordion', 'fiddle']) {
    const v = level(inst);
    console.log(`  ${s.label} ${inst}: ${v.toFixed(1)} dBFS vs lead ${leadDb.toFixed(1)}`);
    if (v > leadDb) throw new Error(`${inst} is louder than the lead`);
  }
  const mono = L.map((v, i) => (v + R[i]!) / 2);
  const wl = room(mL, 0);
  const wr = room(mR, 0.0011);
  for (let i = 0; i < len; i++) {
    mL[i] += wl[i]! * 0.045;
    mR[i] += wr[i]! * 0.045;
  }
  const peak = mL.reduce((a, v, i) => Math.max(a, Math.abs(v), Math.abs(mR[i]!)), 0);
  const k = 0.89 / peak;
  writeWav(join(outDir, `${s.label}-mix.wav`), mL, mR, k);
  writeWav(
    join(outDir, `${s.label}-band.wav`),
    L,
    R,
    0.89 / L.reduce((a, v) => Math.max(a, Math.abs(v)), 1e-6),
  );
  const st = stats(mono);
  console.log(
    `${s.label}: ${piece.style} ${piece.tempo} bpm ${piece.bars} bars ${piece.seconds.toFixed(0)} s | ` +
      `band rms ${db(rms(mono)).toFixed(1)} dBFS (peak ${st.peak.toFixed(2)}, centroid ${st.centroid.toFixed(0)} Hz, energy ${pieceEnergy(piece).toFixed(3)}, gain ${pieceGain(piece).toFixed(2)}) | ` +
      `crowd rms ${db(rms(cL)).toFixed(1)} dBFS, ${(db(rms(cL)) - db(rms(mono))).toFixed(1)} dB re band, tonal peak ${tonalPeak(loop).toFixed(1)} dB`,
  );
}

const cheer = renderCue('festival-cheer');
const cs = stats(cheer);
console.log(
  `cheer: ${(cheer.length / RATE).toFixed(1)} s, rms ${cs.rmsDb.toFixed(1)} dBFS, peak ${cs.peak.toFixed(2)}, tonal peak ${tonalPeak(cheer, 80, 3500).toFixed(1)} dB`,
);
