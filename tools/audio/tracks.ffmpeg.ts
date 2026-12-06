// ffmpeg for the tracks tool: decode to PCM, encode to AAC, and measure loudness (ebur128). It is
// used only for these; every other measurement is a pure function (tracks.analysis.ts).
import { execFileSync, spawnSync } from 'node:child_process';

const BIG = 1 << 30;

/** Decodes any file to 32-bit float PCM, interleaved when stereo (the native rate unless `rate`). */
export function decodeF32(path: string, channels: 1 | 2, rate?: number): Float32Array {
  const args = ['-v', 'error', '-i', path, '-ac', String(channels)];
  if (rate) args.push('-ar', String(rate));
  args.push('-f', 'f32le', '-');
  const raw = execFileSync('ffmpeg', args, { maxBuffer: BIG });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

/**
 * Encodes to AAC the way the browsers decode alike: pieces, festival sets and endings at 128 kbps
 * stereo, 48 kHz; loops, beds and shots mono (a sound plays from one place), 64 kbps like the samples. `faststart`
 * puts the index first, `bitexact` keeps the file identical run to run.
 */
export function encodeAac(input: string, output: string, mono: boolean): void {
  execFileSync('ffmpeg', [
    '-y',
    '-v',
    'error',
    '-i',
    input,
    '-map_metadata',
    '-1',
    '-vn',
    '-ac',
    mono ? '1' : '2',
    '-ar',
    '48000',
    '-c:a',
    'aac',
    '-b:a',
    mono ? '64k' : '128k',
    '-fflags',
    '+bitexact',
    '-flags:a',
    '+bitexact',
    '-movflags',
    '+faststart',
    output,
  ]);
}

export interface Loudness {
  /** Integrated loudness, LUFS. */
  lufs: number;
  lra: number;
  /** True peak, dBTP. */
  truePeak: number;
}

export function parseEbur128(stderr: string): Loudness {
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const num = (re: RegExp): number => {
    const m = re.exec(summary);
    if (!m) throw new Error(`ebur128 gave no ${re.source}:\n${stderr.slice(-600)}`);
    return Number(m[1]);
  };
  return {
    lufs: num(/I:\s+(-?[\d.]+) LUFS/),
    lra: num(/LRA:\s+(-?[\d.]+) LU/),
    truePeak: num(/Peak:\s+(-?[\d.]+) dBFS/),
  };
}

const FILTER = 'ebur128=peak=true';

/** Integrated loudness and true peak of a file. */
export function measureFile(path: string): Loudness {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', path, '-af', FILTER, '-f', 'null', '-'], {
    encoding: 'utf8',
    maxBuffer: BIG,
  });
  return parseEbur128(r.stderr);
}

/** Integrated loudness of float samples (a stereo pair at `rate`). */
export function measurePcm(L: Float32Array, R: Float32Array, rate: number): Loudness {
  const inter = new Float32Array(L.length * 2);
  for (let i = 0; i < L.length; i++) {
    inter[2 * i] = L[i]!;
    inter[2 * i + 1] = R[i]!;
  }
  const r = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-nostats',
      '-f',
      'f32le',
      '-ar',
      String(rate),
      '-ac',
      '2',
      '-i',
      '-',
      '-af',
      FILTER,
      '-f',
      'null',
      '-',
    ],
    { input: Buffer.from(inter.buffer), encoding: 'utf8', maxBuffer: BIG },
  );
  return parseEbur128(r.stderr);
}
