// Shared by the audio previews (C5G, P4G): renders a composed piece to stereo samples exactly as the
// engine schedules it (gain, pan, release, the recorded instruments through the sampler's choice of
// note), a stereo room, and a WAV writer. QOTI_PREVIEW_SYNTH=1 hears the synth alone.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Piece } from '../../apps/client/src/audio/composer';
import {
  noteGain,
  noteJob,
  noteLayer,
  notePan,
  noteRelease,
  pieceGain,
} from '../../apps/client/src/audio/music';
import { zoneFor } from '../../apps/client/src/audio/sampler';
import { RENDER_RATE } from '../../apps/client/src/audio/synth/dsp';
import { jobKey, renderJob } from '../../apps/client/src/audio/synth/jobs';

export const RATE = RENDER_RATE;

const cache = new Map<string, Float32Array>();
export function sample(n: Parameters<typeof noteJob>[0]): Float32Array {
  const job = noteJob(n);
  const k = jobKey(job);
  let b = cache.get(k);
  if (!b) cache.set(k, (b = renderJob(job)));
  return b;
}

const samplesDir = join(import.meta.dirname, '..', '..', 'apps', 'client', 'public', 'audio', 'samples');
const recordings = new Map<string, Float32Array>();
/** A recording decoded at the preview's rate, from 4 ms before its attack (as the sampler trims it). */
export function recording(file: string): Float32Array {
  let r = recordings.get(file);
  if (!r) {
    const raw = execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-i',
      join(samplesDir, file),
      '-ac',
      '1',
      '-ar',
      String(RATE),
      '-f',
      'f32le',
      '-',
    ]);
    const x = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
    let on = 0;
    while (on < x.length && Math.abs(x[on]!) < 0.01) on++;
    r = x.slice(Math.max(0, on - Math.floor(0.004 * RATE)));
    recordings.set(file, r);
  }
  return r;
}

/** One RBJ biquad run over a channel in place (the engine's music bus EQ, see mixbus.ts). */
function biquad(
  x: Float32Array,
  type: 'highpass' | 'peaking' | 'highshelf',
  freq: number,
  q: number,
  gainDb: number,
): void {
  const w = (2 * Math.PI * freq) / RATE;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  const A = Math.pow(10, gainDb / 40);
  const alpha = sw / (2 * q);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  if (type === 'highpass') {
    b0 = (1 + cw) / 2;
    b1 = -(1 + cw);
    b2 = (1 + cw) / 2;
    a0 = 1 + alpha;
    a1 = -2 * cw;
    a2 = 1 - alpha;
  } else if (type === 'peaking') {
    b0 = 1 + alpha * A;
    b1 = -2 * cw;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cw;
    a2 = 1 - alpha / A;
  } else {
    const t = 2 * Math.sqrt(A) * alpha;
    b0 = A * (A + 1 + (A - 1) * cw + t);
    b1 = -2 * A * (A - 1 + (A + 1) * cw);
    b2 = A * (A + 1 + (A - 1) * cw - t);
    a0 = A + 1 - (A - 1) * cw + t;
    a1 = 2 * (A - 1 - (A + 1) * cw);
    a2 = A + 1 - (A - 1) * cw - t;
  }
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i]!;
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    x[i] = y0;
  }
}
export function musicEq(x: Float32Array): void {
  biquad(x, 'highpass', 35, Math.SQRT1_2, 0);
  biquad(x, 'highpass', 35, Math.SQRT1_2, 0);
  biquad(x, 'peaking', 300, 0.8, -2);
  biquad(x, 'highshelf', 8000, Math.SQRT1_2, 2);
}

/** A piece as the engine plays it, before the music bus EQ: stereo samples, `piece.seconds + 1` long. */
export function mixPiece(
  piece: Pick<Piece, 'notes' | 'seconds' | 'style'>,
  gainMul = 1,
): { L: Float32Array; R: Float32Array } {
  const len = Math.floor((piece.seconds + 1) * RATE);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  // The engine plays each piece at a gain that evens out loudness between styles.
  const pg = pieceGain(piece) * gainMul;
  for (const n of piece.notes) {
    const v = process.env.QOTI_PREVIEW_SYNTH ? null : zoneFor(n.inst, n.midi, noteLayer(n));
    const buf = v ? recording(v.file) : sample(n);
    const rate = v?.rate ?? 1;
    const at = Math.floor(n.time * RATE);
    const g = noteGain(n) * pg * (v?.gain ?? 1);
    const pan = notePan(n);
    const gl = g * Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = g * Math.sin(((pan + 1) * Math.PI) / 4);
    const rel = v ? noteRelease(n, buf.length / rate / RATE) : noteRelease(n);
    const relAt = rel.at * RATE;
    const tau = Math.max(1, rel.tau * RATE);
    for (let j = 0; at + j < len; j++) {
      const pos = j * rate;
      const i = Math.floor(pos);
      if (i + 1 >= buf.length) break;
      const e = j < relAt ? 1 : Math.exp(-(j - relAt) / tau);
      if (e < 1e-4) break;
      const x = buf[i]! + (buf[i + 1]! - buf[i]!) * (pos - i);
      L[at + j] += x * gl * e;
      R[at + j] += x * gr * e;
    }
  }
  return { L, R };
}

export function room(x: Float32Array, spread: number): Float32Array {
  const out = new Float32Array(x.length);
  const combs = [0.0297, 0.0371, 0.0411, 0.0437, 0.0491, 0.0533].map((d) => Math.floor((d + spread) * RATE));
  for (const n of combs) {
    const buf = new Float32Array(x.length);
    let lp = 0;
    for (let i = 0; i < x.length; i++) {
      const fb = i >= n ? buf[i - n]! : 0;
      lp += (fb - lp) * 0.45;
      buf[i] = x[i]! + lp * 0.8;
    }
    for (let i = 0; i < x.length; i++) out[i] += buf[i]!;
  }
  for (const d of [0.005, 0.0017]) {
    const n = Math.floor(d * RATE);
    const y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) {
      const xd = i >= n ? out[i - n]! : 0;
      const yd = i >= n ? y[i - n]! : 0;
      y[i] = -0.7 * out[i]! + xd + 0.7 * yd;
    }
    out.set(y);
  }
  return out;
}

/** Writes 16-bit stereo PCM. */
export function writeWav(path: string, L: Float32Array, R: Float32Array, scale: number): void {
  const total = L.length;
  const data = Buffer.alloc(44 + total * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + total * 4, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(total * 4, 40);
  for (let i = 0; i < total; i++) {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i]! * scale)) * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i]! * scale)) * 32767), 46 + i * 4);
  }
  writeFileSync(path, data);
}

/** How many distinct notes have been rendered (for the preview's report). */
export function cacheSize(): number {
  return cache.size;
}
