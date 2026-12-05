// The recorded-music manifest (tools/audio/tracks.json): its types, reading and writing, and the
// two files generated from it: the client's runtime table (apps/client/src/audio/tracks.data.ts)
// and the credits (apps/client/public/audio/music/CREDITS.md). Pure apart from the file reads,
// so the manifest test can check the generated files against it without ffmpeg.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import type { Phase } from '../../apps/client/src/audio/director';
import type { CueMode } from '../../apps/client/src/audio/synth/cues';
import type {
  Era,
  LoopPlace,
  PitchClass,
  Track,
  TrackEnergy,
  TrackKind,
} from '../../apps/client/src/audio/tracks';

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(here, '..', '..');
export const MANIFEST_FILE = join(here, 'tracks.json');
export const DATA_FILE = join(ROOT, 'apps', 'client', 'src', 'audio', 'tracks.data.ts');
export const MUSIC_DIR = join(ROOT, 'apps', 'client', 'public', 'audio', 'music');
export const CREDITS_FILE = join(MUSIC_DIR, 'CREDITS.md');

export const ALLOWED_LICENSES: readonly string[] = [
  'ElevenLabs Music, Starter, Indie Game',
  // The town musicians and the recorded sounds come from the sound-effects model, under the
  // ElevenLabs terms for paid plans rather than the music terms.
  'ElevenLabs Sound Effects, Starter',
];

/** The tool's version, written into each entry's analysis (bump when the measurements change). */
export const TOOL_VERSION = 'audio:tracks 2';

export interface ManifestSource {
  service: string;
  model: string;
  flow: string;
  node: string;
  generation: string;
  prompt: string;
  requestedSeconds: number;
  /** The id of the take used as its audio reference (it sets the band's sound and the length). */
  reference?: string;
  /** What the prompt asked for (the analysis decides what the audio is). */
  asked?: { bpm?: number; key?: string; mode?: string };
  plan: string;
  date: string;
  license: string;
  /** Of the download (a 192 kbps MP3 kept outside the repository). */
  sha256: string;
  bytes: number;
}

/** The master's corrections to the analysis; they win over what was measured. */
export interface Overrides {
  downbeat?: number;
  key?: PitchClass;
  mode?: CueMode;
  bpm?: number;
  outro?: number;
  /** Why the master corrected the analysis (shown with the key gate). */
  note?: string;
}

export interface GateResult {
  /** Null: not applicable to this kind of track. */
  pass: boolean | null;
  value: string;
}

export interface EntryAnalysis {
  tool: string;
  file: string;
  bytes: number;
  seconds: number;
  lead: number;
  tail: number;
  lufs: number;
  truePeak: number;
  gain: number;
  bpm: number;
  downbeat: number;
  beatsPerBar: number;
  key: PitchClass;
  mode: CueMode;
  cuts?: number[];
  outro?: number;
  loopStart?: number;
  loopEnd?: number;
  /** A loop's share of tonal power (a town musician carries a tune). */
  tonal?: number;
  /** Worst local deviation of the beat grid, ms. */
  steadiness: number;
  /** The final chord's onset, seconds. */
  finalChord: number;
  /** What the key rests on. */
  evidence: {
    finalRoot: PitchClass | null;
    bassTop: PitchClass | null;
    tonicShare: number;
    modeMargin: number;
    bassByBar: string;
  };
  /** What was measured, before any override. */
  measured: { bpm: number; downbeat: number; key: PitchClass; mode: CueMode; outro?: number };
  /** The fields an override replaced. */
  overridden: string[];
  gates: Record<string, GateResult>;
}

export interface ManifestEntry {
  id: string;
  kind: TrackKind;
  era: Era;
  /** A name for the credits (default: the id, spelled out). */
  title?: string;
  phase?: Phase;
  season?: number;
  energy?: TrackEnergy;
  ranks?: number[];
  /** A festival set's separate ending clip. */
  ending?: string;
  place?: LoopPlace;
  hours?: [number, number];
  seasons?: number[];
  indoor?: boolean;
  /** Beats per bar (default 4 for a piece, 2 for a festival set; a jig counts dotted quarters). */
  meter?: number;
  source: ManifestSource;
  overrides?: Overrides;
  analysis?: EntryAnalysis;
}

/** Loudness targets, LUFS, per time of day: what the composed music is as the engine plays it. */
export type Targets = Record<Phase, number>;

export interface Manifest {
  $comment: string;
  targets?: Targets;
  tracks: ManifestEntry[];
}

export function readManifest(path = MANIFEST_FILE): Manifest {
  return JSON.parse(readFileSync(path, 'utf8')) as Manifest;
}

export function titleOf(e: Pick<ManifestEntry, 'id' | 'title'>): string {
  if (e.title) return e.title;
  const words = e.id.split('-');
  return [words[0]!.charAt(0).toUpperCase() + words[0]!.slice(1), ...words.slice(1)].join(' ');
}

/** The file under /audio/music/ that an entry ships as. */
export function fileOf(e: Pick<ManifestEntry, 'id' | 'era'>): string {
  return `${e.era}/${e.id}.m4a`;
}

/** The runtime table's entry: only what the game needs. */
export function trackFromEntry(e: ManifestEntry): Track {
  const a = e.analysis;
  if (!a) throw new Error(`${e.id} has no analysis`);
  const t: Track = {
    id: e.id,
    kind: e.kind,
    era: e.era,
    file: a.file,
    bytes: a.bytes,
    seconds: a.seconds,
    lead: a.lead,
    tail: a.tail,
    gain: a.gain,
    lufs: a.lufs,
    truePeak: a.truePeak,
    bpm: a.bpm,
    downbeat: a.downbeat,
    beatsPerBar: a.beatsPerBar,
    key: a.key,
    mode: a.mode,
  };
  if (e.phase) t.phase = e.phase;
  if (e.season !== undefined) t.season = e.season;
  if (e.energy) t.energy = e.energy;
  if (e.ranks) t.ranks = e.ranks;
  if (e.ending) t.ending = e.ending;
  if (e.place) t.place = e.place;
  if (e.hours) t.hours = e.hours;
  if (e.seasons) t.seasons = e.seasons;
  if (e.indoor !== undefined) t.indoor = e.indoor;
  if (a.cuts) t.cuts = a.cuts;
  if (a.outro !== undefined) t.outro = a.outro;
  if (a.loopStart !== undefined) t.loopStart = a.loopStart;
  if (a.loopEnd !== undefined) t.loopEnd = a.loopEnd;
  return t;
}

/** The processed entries' runtime tracks, sorted by id. */
export function tracksOf(m: Manifest): Track[] {
  return m.tracks
    .filter((e) => e.analysis)
    .map(trackFromEntry)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const DATA_HEADER =
  '// Generated by `npm run audio:tracks` from tools/audio/tracks.json. Do not edit by hand.';

export async function formatTs(path: string, text: string): Promise<string> {
  const config = (await resolveConfig(path)) ?? {};
  return format(text, { ...config, filepath: path });
}

export async function dataText(m: Manifest): Promise<string> {
  const body = JSON.stringify(tracksOf(m), null, 2);
  const text = [
    DATA_HEADER,
    "import type { Track } from './tracks';",
    '',
    `export const TRACKS: readonly Track[] = ${body};`,
    '',
  ].join('\n');
  return formatTs(DATA_FILE, text);
}

export function creditsText(m: Manifest): string {
  const done = m.tracks.filter((e) => e.analysis).sort((a, b) => (a.id < b.id ? -1 : 1));
  const lines = [
    '# Recorded music',
    '',
    'Generated by `npm run audio:tracks` from `tools/audio/tracks.json`; do not edit by hand.',
    '',
    'Music and town musicians the owner generated with ElevenLabs on his own account, under its music terms (the Starter plan, commercial use as an Indie Game, no attribution required). Each is listed with how it was made. The files are encoded to AAC for the game; the original downloads are not kept in the repository, and their SHA-256 is in the manifest.',
    '',
  ];
  if (!done.length) lines.push('No recordings are shipped yet.', '');
  for (const e of done) {
    const s = e.source;
    lines.push(
      `## ${titleOf(e)}`,
      '',
      `- File: \`${e.analysis!.file}\` (${e.kind}, ${e.era} era)`,
      `- Made with: ${s.service}, model ${s.model}, ${s.date}`,
      `- Plan and license: ${s.plan}, ${s.license}`,
      `- Generation: flow ${s.flow}, node ${s.node}, generation ${s.generation}`,
      `- Prompt: ${s.prompt}`,
      '',
    );
  }
  return lines.join('\n');
}

type Json = string | number | boolean | null | Json[] | { [k: string]: Json | undefined };

const isLeaf = (v: unknown): boolean =>
  v === null ||
  typeof v !== 'object' ||
  (Array.isArray(v) && v.every((x) => x === null || typeof x !== 'object'));

/**
 * JSON with small flat objects kept on one line (`"asked": { "bpm": 96 }`), as the hand-written
 * manifest has them; Prettier then wraps what is too long. Deterministic, so a rewrite is stable.
 */
function stringify(v: Json | undefined, indent: string): string {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) {
    if (v.every((x) => x === null || typeof x !== 'object')) return JSON.stringify(v).replace(/,/g, ', ');
    return `[\n${v.map((x) => `${indent}  ${stringify(x, indent + '  ')}`).join(',\n')}\n${indent}]`;
  }
  const keys = Object.keys(v).filter((k) => v[k] !== undefined);
  const flat = keys.every((k) => isLeaf(v[k]));
  if (flat) {
    const one = `{ ${keys.map((k) => `${JSON.stringify(k)}: ${stringify(v[k], '')}`).join(', ')} }`;
    if (one.length + indent.length <= 100) return one;
  }
  return `{\n${keys.map((k) => `${indent}  ${JSON.stringify(k)}: ${stringify(v[k], indent + '  ')}`).join(',\n')}\n${indent}}`;
}

export async function manifestText(m: Manifest): Promise<string> {
  return formatTs(MANIFEST_FILE, stringify(m as unknown as Json, '') + '\n');
}
