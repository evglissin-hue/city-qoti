// Renders a listening preview of the music, ambience and cues to a WAV file (C5G):
// `npm run audio:preview -- out.wav`. It mixes each piece exactly as the engine schedules it
// (gain, pan, release, the recorded instruments through the sampler's choice of note), with a
// stereo room standing in for the engine's reverb. QOTI_PREVIEW_SYNTH=1 hears the synth alone.
import { writeFileSync } from 'node:fs';
import type { SoundCueId } from '../../apps/client/src/audio/api';
import { compose } from '../../apps/client/src/audio/composer';
import { STYLES } from '../../apps/client/src/audio/director';
import { pieceEnergy, pieceGain } from '../../apps/client/src/audio/music';
import { renderAmbience, type AmbienceId } from '../../apps/client/src/audio/synth/ambience';
import { renderCue } from '../../apps/client/src/audio/synth/cues';
import { RATE, cacheSize, mixPiece, musicEq, room, writeWav } from './render';

const only = process.env.QOTI_PREVIEW_STYLES?.split(',');
const segments: {
  label: string;
  style: string;
  seed: number;
  key: number;
  ambience: [AmbienceId, number][];
  /** How big the band is (0 hamlet to 4 city), the valley's seed for its motif, the weather. */
  ensemble?: number;
  valleySeed?: number;
  weather?: string;
}[] = [
  {
    label: 'spring morning',
    style: 'morning',
    seed: 3,
    key: 50,
    ambience: [
      ['birds', 0.55],
      ['river', 0.35],
    ],
  },
  { label: 'summer morning', style: 'summer-morning', seed: 11, key: 53, ambience: [['birds', 0.5]] },
  {
    label: 'summer afternoon',
    style: 'bossa',
    seed: 8,
    key: 48,
    ambience: [
      ['murmur', 0.3],
      ['hammer', 0.2],
    ],
  },
  {
    label: 'autumn afternoon',
    style: 'autumn',
    seed: 2,
    key: 55,
    ambience: [
      ['wind', 0.35],
      ['rain', 0.45],
    ],
  },
  {
    label: 'summer evening',
    style: 'evening',
    seed: 5,
    key: 51,
    ambience: [
      ['crickets', 0.3],
      ['river', 0.25],
    ],
  },
  {
    label: 'night',
    style: 'night',
    seed: 6,
    key: 46,
    ambience: [
      ['crickets', 0.3],
      ['night-air', 0.16],
      ['owl', 0.3],
    ],
  },
  { label: 'winter morning', style: 'winter-morning', seed: 9, key: 50, ambience: [['wind', 0.3]] },
  {
    label: 'winter evening',
    style: 'waltz',
    seed: 4,
    key: 51,
    ambience: [
      ['hearth', 0.45],
      ['wind', 0.25],
    ],
  },
  {
    label: 'festival night (a light funk dance)',
    style: 'festival',
    seed: 7,
    key: 50,
    ambience: [['murmur', 0.35]],
  },
  {
    label: 'hamlet spring morning (a guitar and a flute)',
    style: 'morning',
    seed: 3,
    key: 50,
    ensemble: 0,
    valleySeed: 4242,
    ambience: [['birds', 0.55]],
  },
  {
    label: 'city summer evening (the full band, the valley tune)',
    style: 'evening',
    seed: 6,
    key: 51,
    ensemble: 4,
    valleySeed: 4242,
    ambience: [['crickets', 0.3]],
  },
  {
    label: 'rainy autumn afternoon',
    style: 'autumn',
    seed: 12,
    key: 55,
    ensemble: 2,
    weather: 'rain',
    ambience: [['rain', 0.5]],
  },
].filter((s) => !only || only.includes(s.style));

const parts: { L: Float32Array; R: Float32Array }[] = [];
/** Each music segment's label and length in samples, for measuring (QOTI_PREVIEW_SEGMENTS=<file.json>). */
const lengths: { label: string; style: string; samples: number }[] = [];
for (const seg of segments) {
  const style = STYLES.find((s) => s.id === seg.style)!;
  const piece = compose({
    style,
    seed: seg.seed,
    key: seg.key,
    ensemble: seg.ensemble,
    valleySeed: seg.valleySeed,
    weather: seg.weather,
  });
  const { L, R } = mixPiece(piece);
  lengths.push({ label: seg.label, style: seg.style, samples: L.length });
  const len = L.length;
  // The music bus EQ.
  for (const ch of [L, R]) musicEq(ch);
  // At the default sliders the ambience bus is about 1.35 times the music bus.
  for (const [id, gain] of process.env.QOTI_PREVIEW_DRY ? [] : seg.ambience) {
    const loop = renderAmbience(id);
    const g = gain * 1.35;
    for (let j = 0; j < len; j++) {
      const v = loop[j % loop.length]! * g * Math.min(1, j / RATE, (len - j) / RATE);
      L[j] += v;
      R[j] += v;
    }
  }
  parts.push({ L, R });
  console.log(
    `${seg.label}: ${style.id}, ${piece.tempo} bpm, ${piece.bars} bars, ${piece.seconds.toFixed(0)} s, energy ${pieceEnergy(piece).toFixed(3)}, gain ${pieceGain(piece).toFixed(2)}`,
  );
}

if (!process.env.QOTI_PREVIEW_NO_CUES) {
  const ids: SoundCueId[] = [
    'place',
    'remove',
    'built',
    'coins',
    'letter',
    'ping',
    'emote',
    'pattern',
    'achievement',
    'rank-up',
    'bell',
    'howl',
    'festival-cheer',
    'raid-horn',
    'skates',
    'thunder',
  ];
  const bufs = ids.map((id) => renderCue(id));
  const gap = Math.floor(0.7 * RATE);
  const L = new Float32Array(bufs.reduce((a, b) => a + b.length + gap, 0));
  let at = 0;
  for (const b of bufs) {
    for (let i = 0; i < b.length; i++) L[at + i] = b[i]! * 0.5;
    at += b.length + gap;
  }
  parts.push({ L, R: L.slice() });
}

// Join, then a stereo room: early reflections and a damped diffuse tail (Schroeder-Moorer).
const total = parts.reduce((a, p) => a + p.L.length, 0);
const L = new Float32Array(total);
const R = new Float32Array(total);
let o = 0;
for (const p of parts) {
  L.set(p.L, o);
  R.set(p.R, o);
  o += p.L.length;
}
const wl = room(L, 0);
const wr = room(R, 0.0011);
let peak = 0;
for (let i = 0; i < total; i++) {
  L[i] += wl[i]! * 0.045;
  R[i] += wr[i]! * 0.045;
  peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!));
}
const k = 0.89 / peak;
writeWav(process.argv[2] ?? 'qoti-audio-preview.wav', L, R, k);
if (process.env.QOTI_PREVIEW_SEGMENTS) {
  writeFileSync(process.env.QOTI_PREVIEW_SEGMENTS, JSON.stringify({ rate: RATE, segments: lengths }));
}
console.log(
  `wrote ${process.argv[2] ?? 'qoti-audio-preview.wav'}: ${(total / RATE).toFixed(0)} s, ${cacheSize()} notes rendered`,
);
