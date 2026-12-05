// The recorded-music library tool (M1): `npm run audio:tracks -- <downloads> [--only id,id] [--check]
// [--retarget] [--allow-fail]`. For each entry in tools/audio/tracks.json it finds <downloads>/<id>.mp3,
// checks the sha256 and size, encodes it once to AAC (stereo 128 kbps for pieces, festival sets and
// endings; mono for loops) into apps/client/public/audio/music/<era>/, analyzes the encoded file as
// the browser will decode it, prints the gates, and writes the analysis back to the manifest, the
// client's table (tracks.data.ts) and the credits. `--check` prints the gates and writes nothing;
// without `--allow-fail` a failing track stops the run before anything is written.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Phase } from '../../apps/client/src/audio/director';
import { ANALYSIS_RATE, analyzePcm, festivalCuts, type PcmAnalysis } from './tracks.analysis';
import { decodeF32, encodeAac, measureFile } from './tracks.ffmpeg';
import { evaluateGates, failed, gainFor, CLIP_LEVEL, LOOP_HEADROOM } from './tracks.gates';
import {
  CREDITS_FILE,
  DATA_FILE,
  MANIFEST_FILE,
  MUSIC_DIR,
  TOOL_VERSION,
  creditsText,
  dataText,
  fileOf,
  manifestText,
  readManifest,
  titleOf,
  type EntryAnalysis,
  type Manifest,
  type ManifestEntry,
  type Targets,
} from './tracks.manifest';
import { measureTargets } from './tracks.targets';

interface Args {
  downloads?: string;
  only?: string[];
  check: boolean;
  retarget: boolean;
  allowFail: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { check: false, retarget: false, allowFail: false };
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i]!;
    if (v === '--check') a.check = true;
    else if (v === '--retarget') a.retarget = true;
    else if (v === '--allow-fail') a.allowFail = true;
    else if (v === '--only') a.only = (argv[++i] ?? '').split(',').filter(Boolean);
    else if (v.startsWith('--only=')) a.only = v.slice(7).split(',').filter(Boolean);
    else if (v.startsWith('--')) throw new Error(`unknown option ${v}`);
    else a.downloads = v;
  }
  return a;
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/**
 * A town musician's loudness, LUFS. The musicians' player sets it at BASE_GAIN (about 5 dB down) at
 * full strength and 4 dB less indoors, so a musician nearby sits just under the soundtrack. The
 * sound model makes loops anywhere from -19 to -41 LUFS, so each is brought here.
 */
export const LOOP_LUFS = -18;

/** The loudness target for an entry's time of day (festival sets and endings use the evening's). */
function targetFor(e: ManifestEntry, targets: Targets): number {
  if (e.kind === 'loop') return LOOP_LUFS;
  const phase: Phase = e.kind === 'piece' ? e.phase! : 'evening';
  return targets[phase];
}

interface Processed {
  entry: ManifestEntry;
  analysis: EntryAnalysis;
  pcm: PcmAnalysis;
}

/**
 * The length a take made with an audio reference comes back at: its reference's (the model follows
 * the reference's length, not the one asked for). Undefined for a take made without one.
 */
function referenceLength(e: ManifestEntry, all: readonly ManifestEntry[]): number | undefined {
  const ref = e.source.reference;
  if (!ref) return undefined;
  const r = all.find((t) => t.id === ref);
  if (!r) throw new Error(`${e.id}: its reference ${ref} is not in the manifest`);
  return r.analysis?.seconds ?? r.source.requestedSeconds;
}

function process1(
  e: ManifestEntry,
  downloads: string,
  outDir: string,
  targets: Targets,
  referenceSeconds?: number,
): Processed {
  const src = join(downloads, `${e.id}.mp3`);
  let size: number;
  try {
    size = statSync(src).size;
  } catch {
    throw new Error(`${e.id}: ${src} is missing`);
  }
  const hash = sha256(src);
  if (hash !== e.source.sha256 || size !== e.source.bytes)
    throw new Error(
      `${e.id}: the download does not match the manifest (sha256 ${hash}, ${size} bytes; expected ${e.source.sha256}, ${e.source.bytes} bytes)`,
    );
  const file = fileOf(e);
  const out = join(outDir, file);
  mkdirSync(dirname(out), { recursive: true });
  encodeAac(src, out, e.kind === 'loop');

  // The download, decoded as it is: clipping.
  const raw = decodeF32(src, 2);
  let clipped = 0;
  for (const v of raw) if (Math.abs(v) >= CLIP_LEVEL) clipped++;
  // The shipped file, decoded as the browser will: everything else.
  const mono = decodeF32(out, 1, ANALYSIS_RATE);
  const loud = measureFile(out);
  const beatsPerBar = e.meter ?? (e.kind === 'festival' ? 2 : 4);
  const pcm = analyzePcm(mono, ANALYSIS_RATE, { kind: e.kind, askedBpm: e.source.asked?.bpm, beatsPerBar });

  // Overrides win over what was measured.
  const ov = e.overrides ?? {};
  const overridden: string[] = [];
  const pick = <T>(name: keyof typeof ov & string, measured: T): T => {
    const v = ov[name as keyof typeof ov] as T | undefined;
    if (v === undefined) return measured;
    overridden.push(name);
    return v;
  };
  const bpm = pick('bpm', pcm.bpm);
  const downbeat = pick('downbeat', pcm.downbeat);
  const key = pick('key', pcm.key.tonic);
  const mode = pick('mode', pcm.key.mode);
  const outro = e.kind === 'festival' ? pick('outro', pcm.outro!) : undefined;
  const cuts = e.kind === 'festival' ? festivalCuts(downbeat, (60 / bpm) * beatsPerBar, outro!) : undefined;

  const target = targetFor(e, targets);
  const gain = gainFor(loud.lufs, loud.truePeak, target, e.kind === 'loop' ? LOOP_HEADROOM : 0);
  const gates = evaluateGates({
    kind: e.kind,
    pcm,
    bpm,
    hasCuts: !!cuts?.length,
    hasOutro: outro !== undefined,
    askedBpm: e.source.asked?.bpm,
    askedMode: e.source.asked?.mode,
    requestedSeconds: e.source.requestedSeconds,
    referenceSeconds,
    lufs: loud.lufs,
    truePeak: loud.truePeak,
    gain,
    target,
    clipped,
  });
  if (overridden.includes('key') || overridden.includes('mode'))
    gates.key = { pass: true, value: `override: ${key} ${mode}${ov.note ? ` (${ov.note})` : ''}` };

  const analysis: EntryAnalysis = {
    tool: TOOL_VERSION,
    file,
    bytes: statSync(out).size,
    seconds: pcm.seconds,
    lead: pcm.lead,
    tail: pcm.tail,
    lufs: loud.lufs,
    truePeak: loud.truePeak,
    gain,
    bpm,
    downbeat,
    beatsPerBar,
    key,
    mode,
    ...(cuts ? { cuts } : {}),
    ...(outro !== undefined ? { outro } : {}),
    ...(e.kind === 'loop' ? { loopStart: pcm.loopStart!, loopEnd: pcm.loopEnd!, tonal: pcm.tonal! } : {}),
    steadiness: pcm.steadiness,
    finalChord: pcm.finalChord,
    evidence: {
      finalRoot: pcm.key.finalRoot,
      bassTop: pcm.key.bassTop,
      tonicShare: Math.round(pcm.key.tonicShare * 100) / 100,
      modeMargin: Math.round(pcm.key.modeMargin * 1000) / 1000,
      bassByBar: pcm.key.bassByBar.join(' '),
    },
    measured: {
      bpm: pcm.bpm,
      downbeat: pcm.downbeat,
      key: pcm.key.tonic,
      mode: pcm.key.mode,
      ...(pcm.outro !== undefined ? { outro: pcm.outro } : {}),
    },
    overridden,
    gates,
  };
  return { entry: e, analysis, pcm };
}

function report(p: Processed): void {
  const { entry: e, analysis: a, pcm } = p;
  const where = e.phase
    ? `${e.phase}, ${e.energy}`
    : e.kind === 'loop'
      ? e.place
      : `ranks ${e.ranks?.join(', ')}`;
  console.log(`\n${e.id} (${e.kind}, ${where}): ${titleOf(e)}`);
  console.log(
    `  ${a.file}: ${(a.bytes / 1e6).toFixed(2)} MB, ${a.seconds.toFixed(2)} s, lead ${a.lead.toFixed(2)} s, tail ${a.tail.toFixed(2)} s`,
  );
  console.log(
    `  ${a.lufs.toFixed(1)} LUFS, true peak ${a.truePeak.toFixed(1)} dBTP, gain ${a.gain.toFixed(3)} (${(20 * Math.log10(a.gain)).toFixed(1)} dB)`,
  );
  if (e.kind !== 'loop') {
    console.log(
      `  ${a.bpm.toFixed(2)} bpm (${pcm.candidates.map((c) => c.bpm.toFixed(1)).join(', ')} by autocorrelation), ${a.beatsPerBar} beats a bar, downbeat ${a.downbeat.toFixed(3)} s, final chord ${a.finalChord.toFixed(2)} s, grid steady within ${a.steadiness} ms`,
    );
    const asked = e.source.asked;
    console.log(
      `  ${a.key} ${a.mode}${asked?.key ? ` (asked ${asked.key} ${asked.mode ?? ''})` : ''}: final root ${a.evidence.finalRoot}, bass by bar ${a.evidence.bassByBar}`,
    );
    console.log(
      `  mode fits: ${Object.entries(pcm.key.modeFits)
        .map(([m, v]) => `${m} ${v.toFixed(3)}`)
        .join(', ')}`,
    );
  } else console.log(`  loop ${a.loopStart!.toFixed(2)} to ${a.loopEnd!.toFixed(2)} s`);
  if (a.cuts) console.log(`  cuts ${a.cuts.join(', ')}; outro ${a.outro}`);
  if (a.overridden.length)
    console.log(`  overrides: ${a.overridden.join(', ')} (measured ${JSON.stringify(a.measured)})`);
  for (const [name, g] of Object.entries(a.gates))
    console.log(`  ${g.pass === null ? 'n/a ' : g.pass ? 'PASS' : 'FAIL'}  ${name.padEnd(9)} ${g.value}`);
}

/** The manifest with its targets right after the comment, where they read best. */
function withTargets(m: Manifest, targets: Targets): Manifest {
  const { $comment, tracks, ...rest } = m;
  return { $comment, targets, tracks, ...rest };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const manifest = readManifest();
  const log = (s: string): void => console.log(s);

  let targets = manifest.targets;
  let retargeted = false;
  if (args.retarget || (!targets && args.downloads)) {
    log('Measuring the composed music the pieces replace (slow)...');
    const r = measureTargets(3, log);
    targets = r.targets;
    retargeted = true;
    const day = (targets.morning + targets.afternoon) / 2;
    log(
      `Targets (LUFS): ${PHASES_TEXT(targets)}; night sits ${(day - targets.night).toFixed(1)} LU under the mean of morning and afternoon`,
    );
  }

  const ids = args.only ?? manifest.tracks.map((t) => t.id);
  for (const id of ids)
    if (!manifest.tracks.some((t) => t.id === id)) throw new Error(`no entry ${id} in the manifest`);
  const entries = manifest.tracks.filter((t) => ids.includes(t.id));
  if (!args.downloads && args.only) {
    throw new Error(
      'usage: npm run audio:tracks -- <downloads> [--only id,id] [--check] [--retarget] [--allow-fail]',
    );
  }

  const outDir = args.check ? mkdtempSync(join(tmpdir(), 'qoti-tracks-')) : MUSIC_DIR;
  const done: Processed[] = [];
  try {
    if (args.downloads) {
      for (const e of entries) {
        const p = process1(
          e,
          args.downloads,
          outDir,
          targets as Targets,
          referenceLength(e, manifest.tracks),
        );
        report(p);
        done.push(p);
      }
    }
  } finally {
    if (args.check) rmSync(outDir, { recursive: true, force: true });
  }

  const bad = done.filter((p) => failed(p.analysis.gates).length);
  if (bad.length) {
    console.log(
      `\n${bad.length} of ${done.length} failed: ${bad.map((p) => `${p.entry.id} (${failed(p.analysis.gates).join(', ')})`).join('; ')}`,
    );
  } else if (done.length) console.log(`\nAll ${done.length} passed.`);

  if (args.check) {
    console.log('--check: nothing written.');
    process.exitCode = bad.length ? 1 : 0;
    return;
  }
  if (bad.length && !args.allowFail) {
    console.log('Stopped before writing anything (use --allow-fail to write them anyway).');
    process.exitCode = 1;
    return;
  }
  for (const p of done) p.entry.analysis = p.analysis;
  const next = retargeted && targets ? withTargets(manifest, targets) : manifest;
  mkdirSync(MUSIC_DIR, { recursive: true });
  writeFileSync(MANIFEST_FILE, await manifestText(next));
  writeFileSync(DATA_FILE, await dataText(next));
  writeFileSync(CREDITS_FILE, creditsText(next));
  console.log(`Wrote the manifest, ${DATA_FILE.split('/').slice(-4).join('/')} and the music credits.`);
}

function PHASES_TEXT(t: Targets): string {
  return `morning ${t.morning}, afternoon ${t.afternoon}, evening ${t.evening}, night ${t.night}`;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
