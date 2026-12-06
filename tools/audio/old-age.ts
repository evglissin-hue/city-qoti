// A listening preview of the Old Age soundtrack (M1): `npm run audio:old -- out.wav`.
// It renders a day from the recorded tracks that have been processed (`npm run audio:tracks`): each
// piece from morning to night at its manifest gain with 20 s gaps (recorded music skips the music
// EQ and the room, Direction 4), a town loop (tavern or market) in two of the gaps, fading in over
// 2 s and out over 3 s; then a festival: a set from its start, cut at the first phrase end after
// 40 s, its own outro on that beat with a 30 ms crossfade, and the crowd's claps on each beat of
// every other phrase. One composed piece per time of day follows for comparison, and every
// segment's integrated loudness is printed, so recorded music can be seen to land within 2 LU of
// the composed music it replaces. QOTI_OLD_NO_COMPOSED=1 skips the composed pieces.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TRACKS } from '../../apps/client/src/audio/tracks.data';
import type { Track } from '../../apps/client/src/audio/tracks';
import { RATE, writeWav } from './render';
import { clapBeats, clapTrack, deinterleave, fillLoop, splice, trimGain, type Stereo } from './tracks.mix';
import { decodeF32, measurePcm } from './tracks.ffmpeg';
import { MUSIC_DIR, readManifest } from './tracks.manifest';
import { PHASES, composedMix, styleAt } from './tracks.targets';

const GAP = 20;
const out = process.argv[2] ?? 'qoti-old-age.wav';
const decoded = new Map<string, Stereo>();

function load(t: Track): Stereo {
  let s = decoded.get(t.id);
  if (!s) decoded.set(t.id, (s = deinterleave(decodeF32(join(MUSIC_DIR, t.file), 2, RATE))));
  return s;
}

const parts: Stereo[] = [];
let at = 0;
const lines: string[] = [];
function silence(seconds: number): Stereo {
  const n = Math.floor(seconds * RATE);
  return { L: new Float32Array(n), R: new Float32Array(n) };
}
function add(label: string, s: Stereo, measured = true): void {
  parts.push(s);
  const lu = measured ? measurePcm(s.L, s.R, RATE).lufs : NaN;
  lines.push(
    `${at.toFixed(0).padStart(5)} s  ${(s.L.length / RATE).toFixed(0).padStart(4)} s  ${measured ? lu.toFixed(1).padStart(6) : '      '} LUFS  ${label}`,
  );
  at += s.L.length / RATE;
}
function gap(seconds: number): void {
  const s = silence(seconds);
  parts.push(s);
  at += seconds;
}

const manifest = readManifest();
const targets = manifest.targets;
const processed = TRACKS.filter((t) => t.era === 'old');
const pieces = processed
  .filter((t) => t.kind === 'piece')
  .sort((a, b) => PHASES.indexOf(a.phase!) - PHASES.indexOf(b.phase!) || (a.energy === 'bright' ? -1 : 1));
const loops = processed.filter((t) => t.kind === 'loop' && (t.place === 'tavern' || t.place === 'market'));
const sets = processed.filter((t) => t.kind === 'festival');
if (!processed.length) {
  console.log(
    'No Old Age tracks are processed yet (npm run audio:tracks -- <downloads>), nothing to preview.',
  );
  process.exit(0);
}

console.log('start   length   loudness  segment');
/** The recorded loudness per time of day, for the comparison with the composed pieces. */
const heard: Record<string, number[]> = {};
pieces.forEach((t, i) => {
  const s = trimGain(load(t), t.lead, t.tail, t.gain, RATE);
  const lu = measurePcm(s.L, s.R, RATE).lufs;
  (heard[t.phase!] ??= []).push(lu);
  add(
    `${t.id} (${t.phase}, ${t.energy}; gain ${t.gain.toFixed(3)}, key ${t.key} ${t.mode}, ${t.bpm} bpm)`,
    s,
  );
  if (i < pieces.length - 1) {
    // A town loop in the gap after the first and the third piece, when there are any.
    const loop = (i === 0 ? loops[0] : i === 2 ? (loops[1] ?? loops[0]) : undefined) as Track | undefined;
    if (loop) {
      const m = load(loop);
      const mono = new Float32Array(m.L.length);
      for (let k = 0; k < mono.length; k++) mono[k] = (m.L[k]! + m.R[k]!) / 2;
      const f = fillLoop(mono, loop.loopStart!, loop.loopEnd!, GAP, RATE);
      for (let k = 0; k < f.length; k++) f[k] = f[k]! * loop.gain;
      add(`${loop.id} (${loop.place}) in the gap, in over 2 s and out over 3 s`, { L: f, R: f.slice() });
    } else gap(GAP);
  }
});

if (sets.length) {
  gap(10);
  for (const set of sets) {
    const band = load(set);
    const cut = (set.cuts ?? []).find((c) => c >= 40) ?? set.cuts?.at(-1);
    if (cut === undefined || set.outro === undefined) {
      lines.push(`${set.id}: no cut and outro, skipped`);
      continue;
    }
    const ending = TRACKS.find((t) => t.id === set.ending);
    const endSet = ending ? load(ending) : band;
    const full = splice(
      band,
      cut,
      endSet,
      ending ? ending.lead : set.outro,
      ending ? ending.tail : set.tail,
      RATE,
    );
    const played = trimGain(full, set.lead, full.L.length / RATE, set.gain, RATE);
    const beats = clapBeats(set.downbeat, 60 / set.bpm, set.beatsPerBar, set.lead, cut);
    const claps = clapTrack(beats, played.L.length / RATE + set.lead, RATE);
    const from = Math.floor(set.lead * RATE);
    for (let i = 0; i < played.L.length; i++) {
      played.L[i] = played.L[i]! + (claps[from + i] ?? 0) * set.gain;
      played.R[i] = played.R[i]! + (claps[from + i] ?? 0) * set.gain;
    }
    add(
      `${set.id} festival: cut at ${cut.toFixed(2)} s, ${ending ? `ending ${ending.id}` : `outro from ${set.outro.toFixed(2)} s`}, claps on ${beats.length} beats`,
      played,
    );
    gap(10);
  }
}

if (!process.env.QOTI_OLD_NO_COMPOSED && targets) {
  lines.push(
    '',
    'Composed pieces for comparison (season 0, a hamlet band, seed 1; EQ and room as the engine plays them):',
  );
  for (const phase of PHASES) {
    const mix = composedMix(styleAt(phase, 0, 0), 1, 0);
    add(`composed ${phase}: ${mix.style}`, mix);
    gap(5);
  }
  lines.push(
    '',
    'Recorded against composed, by time of day (the mean of the recorded pieces against the composed mean, the gain target):',
  );
  for (const phase of PHASES) {
    const h = heard[phase];
    if (!h) continue;
    const mean = h.reduce((a, b) => a + b, 0) / h.length;
    lines.push(
      `  ${phase}: recorded ${mean.toFixed(1)} LUFS against target ${targets[phase].toFixed(1)} (${(mean - targets[phase]).toFixed(1)} LU; within 2 LU is the aim)`,
    );
  }
}

const total = parts.reduce((a, p) => a + p.L.length, 0);
const L = new Float32Array(total);
const R = new Float32Array(total);
let o = 0;
let peak = 1e-6;
for (const p of parts) {
  L.set(p.L, o);
  R.set(p.R, o);
  o += p.L.length;
}
for (let i = 0; i < total; i++) peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!));
writeWav(out, L, R, 0.89 / peak);
writeFileSync(`${out}.txt`, lines.join('\n') + '\n');
console.log(lines.join('\n'));
console.log(
  `\nwrote ${out}: ${(total / RATE).toFixed(0)} s (levels are as heard before the final peak scale of ${(0.89 / peak).toFixed(2)})`,
);
