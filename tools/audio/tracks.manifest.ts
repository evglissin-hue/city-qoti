// The recorded-music manifest (tools/audio/tracks.json): its types, reading and writing, and the
// two files generated from it: the client's runtime table (apps/client/src/audio/tracks.data.ts)
// and the credits (apps/client/public/audio/music/CREDITS.md). Pure apart from the file reads,
// so the manifest test can check the generated files against it without ffmpeg.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import type { SoundCueId, StingerId } from '../../apps/client/src/audio/api';
import type { Phase } from '../../apps/client/src/audio/director';
import type { AmbienceId } from '../../apps/client/src/audio/synth/ambience';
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
/** The recorded sounds (beds and shots) have their own folder and credits. */
export const SOUND_DIR = join(ROOT, 'apps', 'client', 'public', 'audio', 'sound');
export const SOUND_CREDITS_FILE = join(SOUND_DIR, 'CREDITS.md');

/** Beds, shots and spots are recorded sounds (their own folder, credits and budget). */
export const isSoundKind = (kind: TrackKind): boolean => kind === 'bed' || kind === 'shot' || kind === 'spot';
/** The stingers, the title's theme and the moments' pieces: music outside an era's everyday 65 MB. */
export const isEventKind = (kind: TrackKind): boolean =>
  kind === 'stinger' || kind === 'theme' || kind === 'moment';
/** Every kind the manifest knows. */
export const KINDS: readonly TrackKind[] = [
  'piece',
  'festival',
  'ending',
  'loop',
  'bed',
  'shot',
  'spot',
  'stinger',
  'theme',
  'moment',
];
/** The runtime list of StingerId (the compiler keeps it complete). */
const STINGER_SET: Record<StingerId, true> = {
  charter: true,
  master: true,
  pattern: true,
  project: true,
  rosette: true,
  season: true,
};
export const STINGER_IDS: readonly string[] = Object.keys(STINGER_SET);

/**
 * Budgets, bytes (docs/spec/22-quality.md). An era's everyday music: M1's pieces and sets (20 MB),
 * the seasons' own pieces (about 5 MB), and P7's town tunes, the carolers' hums, the barn dance and
 * the first snow's piece (about 4.3 MB: fifteen mono half-minute loops, each fetched only when its
 * musician is within hearing). P9M (2026-12-09, the owner's call): 32 MB became 60 MB for the second
 * everyday pieces, the four season slots, the festivals' own sets and ten more loops (about 22 MB).
 * The files are fetched only as they play, so the load is not affected. P9M2 (2026-12-09, the
 * owner's note to use the rest of the credits): 60 MB became 64 MB for three more everyday pieces
 * and sixteen more loops (about 8 MB, the pieces first, inside the old 60). P9M3 (2026-12-10, the
 * same note, the last raise): 64 MB became 65 MB for the last place tunes (64.0 MB on disk).
 */
export const OLD_AGE_BUDGET = 65 * 1000 * 1000;
/** Beds, shots and spots in all (M1's was 5 MB). */
export const SOUND_BUDGET = 12 * 1000 * 1000;
/** The theme, the stingers and the moment pieces together, outside an era's everyday music. */
export const EVENT_BUDGET = 6 * 1000 * 1000;
/** Where an entry's shipped file goes. */
export const dirOf = (e: Pick<ManifestEntry, 'kind'>): string =>
  isSoundKind(e.kind) ? SOUND_DIR : MUSIC_DIR;

export const ALLOWED_LICENSES: readonly string[] = [
  'ElevenLabs Music, Starter, Indie Game',
  // The town musicians and the recorded sounds come from the sound-effects model, under the
  // ElevenLabs terms for paid plans rather than the music terms.
  'ElevenLabs Sound Effects, Starter',
  // The watchman's calls are spoken lines in a designed voice, under the same paid-plan terms.
  'ElevenLabs Text to Speech, Starter',
];

/** The tool's version, written into each entry's analysis (bump when the measurements change). */
export const TOOL_VERSION = 'audio:tracks 4';

export interface ManifestSource {
  service: string;
  model: string;
  flow: string;
  node: string;
  generation: string;
  prompt: string;
  /** The length asked for; absent for a spoken line (Text to Speech takes no length). */
  requestedSeconds?: number;
  /** The id of the take used as its audio reference (it sets the band's sound and the length). */
  reference?: string;
  /** What the prompt asked for (the analysis decides what the audio is). */
  asked?: {
    bpm?: number;
    key?: string;
    mode?: string;
    /** A bed, a shot or a spot: the band in Hz its median frequency should fall in (what the real thing sounds like). */
    band?: [number, number];
  };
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
  /** A bed or a shot: dB added to the gain that matches the synth's loudness (from the player's chair). */
  trim?: number;
  /** A bed or a shot: accept it as the same kind of sound although its median frequency is outside the band. */
  sameKind?: boolean;
  /** Why the master corrected the analysis (shown with the key gate). */
  note?: string;
}

/** What a recorded sound was matched to: the synth sound it stands in for, measured alike. */
export interface SoundMatch {
  /** Integrated LUFS for a bed, the loudest 400 ms (momentary maximum) for a shot. */
  measure: 'integrated' | 'momentary';
  synth: number;
  recording: number;
  /** The master's trim, dB, already in the gain. */
  trim: number;
  /** The recording's median frequency, Hz (gated against `source.asked.band`). */
  median: number;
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
  /** A bed or a shot: what the gain was matched to. */
  matched?: SoundMatch;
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
  /** A dated piece (P7D): the day of its season it plays on, 1 to 6 (needs a season). */
  day?: number;
  energy?: TrackEnergy;
  ranks?: number[];
  /** A festival set's separate ending clip. */
  ending?: string;
  place?: LoopPlace;
  hours?: [number, number];
  seasons?: number[];
  indoor?: boolean;
  /** A bed or a shot: the ambience loop or the cue it stands in for. */
  sound?: AmbienceId | SoundCueId;
  /** A stinger: the moment it plays for (each at most once per era). */
  stinger?: StingerId;
  /** A spot: it loops (its loop points are found as a bed's are). */
  loop?: boolean;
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
  if (e.day !== undefined) t.day = e.day;
  if (e.energy) t.energy = e.energy;
  if (e.ranks) t.ranks = e.ranks;
  if (e.ending) t.ending = e.ending;
  if (e.place) t.place = e.place;
  if (e.hours) t.hours = e.hours;
  if (e.seasons) t.seasons = e.seasons;
  if (e.indoor !== undefined) t.indoor = e.indoor;
  if (e.sound) t.sound = e.sound;
  if (e.stinger) t.stinger = e.stinger;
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

function creditsFor(m: Manifest, sounds: boolean, title: string, intro: string, none: string): string {
  const done = m.tracks
    .filter((e) => e.analysis && isSoundKind(e.kind) === sounds)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const lines = [
    title,
    '',
    'Generated by `npm run audio:tracks` from `tools/audio/tracks.json`; do not edit by hand.',
    '',
    intro,
    '',
  ];
  if (!done.length) lines.push(none, '');
  for (const e of done) {
    const s = e.source;
    lines.push(
      `## ${titleOf(e)}`,
      '',
      `- File: \`${e.analysis!.file}\` (${e.kind}, ${e.era} era${e.sound ? `, stands in for ${e.sound}` : ''}${e.stinger ? `, the ${e.stinger} stinger` : ''})`,
      `- Made with: ${s.service}, model ${s.model}, ${s.date}`,
      `- Plan and license: ${s.plan}, ${s.license}`,
      `- Generation: flow ${s.flow}, node ${s.node}, generation ${s.generation}`,
      `- Prompt: ${s.prompt}`,
      '',
    );
  }
  return lines.join('\n');
}

export function creditsText(m: Manifest): string {
  return creditsFor(
    m,
    false,
    '# Recorded music',
    "Music and town musicians the owner generated with ElevenLabs on the owner's own account, under its music terms (the Starter plan, commercial use as an Indie Game, no attribution required). Each is listed with how it was made. The files are encoded to AAC for the game; the original downloads are not kept in the repository, and their SHA-256 is in the manifest.",
    'No recordings are shipped yet.',
  );
}

export function soundCreditsText(m: Manifest): string {
  return creditsFor(
    m,
    true,
    '# Recorded sounds',
    "Ambience beds and one-off sounds the owner generated with ElevenLabs Sound Effects on the owner's own account, under its terms for paid plans (the Starter plan, commercial use, no attribution required). Each stands in for a synthesized sound of the same name and is matched to its loudness. Each is listed with how it was made. The files are encoded to AAC for the game; the original downloads are not kept in the repository, and their SHA-256 is in the manifest.",
    'No recordings are shipped yet.',
  );
}

/** Bytes of the shipped files by budget: sounds, event music, and an era's everyday music. */
export function budgets(m: Manifest): { sounds: number; events: number; everyday: Record<string, number> } {
  const out = { sounds: 0, events: 0, everyday: {} as Record<string, number> };
  for (const e of m.tracks) {
    if (!e.analysis) continue;
    const b = e.analysis.bytes;
    if (isSoundKind(e.kind)) out.sounds += b;
    else if (isEventKind(e.kind)) out.events += b;
    else out.everyday[e.era] = (out.everyday[e.era] ?? 0) + b;
  }
  return out;
}

/**
 * What is wrong with the manifest's entries of the P7 kinds (empty when nothing): a stinger carries
 * a StingerId and each id is used at most once per era; a spot's band has low under high and a
 * spot that loops says so with `loop`; only a spot loops; there is at most one theme; a stinger id
 * and a loop flag sit on no other kind. Provenance and the license are checked for every kind.
 */
export function manifestProblems(m: Manifest): string[] {
  const bad: string[] = [];
  const stingers = new Set<string>();
  const festivals = new Set<string>();
  let themes = 0;
  for (const e of m.tracks) {
    if (!KINDS.includes(e.kind)) bad.push(`${e.id}: unknown kind ${String(e.kind)}`);
    if (!['old', 'steam', 'bright'].includes(e.era)) bad.push(`${e.id}: unknown era ${String(e.era)}`);
    if (!ALLOWED_LICENSES.includes(e.source.license))
      bad.push(`${e.id}: license ${e.source.license} is not allowed`);
    for (const f of ['flow', 'node', 'generation', 'prompt'] as const)
      if (!e.source[f]) bad.push(`${e.id}: no ${f} in its source`);
    const band = e.source.asked?.band;
    if (band) {
      if (!isSoundKind(e.kind)) bad.push(`${e.id}: a band is for a bed, a shot or a spot`);
      if (band.length !== 2 || !(band[0] > 0) || !(band[0] < band[1]))
        bad.push(`${e.id}: its band ${JSON.stringify(band)} needs 0 < low < high`);
    }
    if (e.loop !== undefined && e.kind !== 'spot') bad.push(`${e.id}: only a spot has \`loop\``);
    if (e.kind === 'stinger') {
      if (!e.stinger || !STINGER_IDS.includes(e.stinger))
        bad.push(`${e.id}: stinger ${String(e.stinger)} is not one of ${STINGER_IDS.join(', ')}`);
      else {
        const key = `${e.era}/${e.stinger}`;
        if (stingers.has(key))
          bad.push(`${e.id}: the ${e.stinger} stinger is already made for the ${e.era} era`);
        stingers.add(key);
      }
    } else if (e.stinger !== undefined) bad.push(`${e.id}: only a stinger has \`stinger\``);
    if (e.kind === 'theme' && ++themes > 1) bad.push(`${e.id}: there is one title theme in all`);
    if (e.kind === 'spot' && e.sound) bad.push(`${e.id}: a spot matches no synth, so it has no \`sound\``);
    if (e.day !== undefined && (e.kind !== 'piece' || e.season === undefined || !(e.day >= 1 && e.day <= 6)))
      bad.push(`${e.id}: \`day\` dates a piece in its season (1 to 6), and needs a season`);
    // P9M: a festival set with a season is that season's festival's own set (one festival a season).
    if (e.season !== undefined && !(Number.isInteger(e.season) && e.season >= 0 && e.season <= 3))
      bad.push(`${e.id}: its season ${e.season} is not 0 to 3`);
    if (e.kind === 'festival' && e.season !== undefined) {
      const key = `${e.era}/${e.season}`;
      if (festivals.has(key)) bad.push(`${e.id}: the ${e.era} era already has a set for season ${e.season}`);
      festivals.add(key);
    }
  }
  return bad;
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
