import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRACKS } from '../../apps/client/src/audio/tracks.data';
import { SOUND_BASE, TRACK_BASE, trackUrl } from '../../apps/client/src/audio/tracks';
import { AMBIENCE_IDS } from '../../apps/client/src/audio/synth/ambience';
import { CUE_IDS, TUNED_CUES } from '../../apps/client/src/audio/synth/cues';
import { clippedSamples, evaluateGates, failed, gainFor, LOOP_HEADROOM } from './tracks.gates';
import {
  ALLOWED_LICENSES,
  CREDITS_FILE,
  DATA_FILE,
  MANIFEST_FILE,
  EVENT_BUDGET,
  OLD_AGE_BUDGET,
  SOUND_BUDGET,
  SOUND_CREDITS_FILE,
  SOUND_DIR,
  budgets,
  creditsText,
  isEventKind,
  KINDS,
  manifestProblems,
  dirOf,
  isSoundKind,
  soundCreditsText,
  dataText,
  fileOf,
  manifestText,
  readManifest,
  tracksOf,
} from './tracks.manifest';

const manifest = readManifest();
const processed = manifest.tracks.filter((e) => e.analysis);
const PHASES = ['morning', 'afternoon', 'evening', 'night'] as const;
const UNTUNED_CUES = CUE_IDS.filter((id) => !TUNED_CUES.has(id));

describe('recorded music manifest', () => {
  it('lists each track once, with its placement and provenance', () => {
    const ids = new Set<string>();
    for (const e of manifest.tracks) {
      expect(ids.has(e.id), `${e.id} is listed twice`).toBe(false);
      ids.add(e.id);
      expect(KINDS).toContain(e.kind);
      expect(['old', 'steam', 'bright']).toContain(e.era);
      if (e.kind === 'piece') {
        expect(PHASES, `${e.id} phase`).toContain(e.phase);
        expect(['bright', 'gentle'], `${e.id} energy`).toContain(e.energy);
      }
      if (e.kind === 'festival') expect(e.ranks?.length, `${e.id} ranks`).toBeGreaterThan(0);
      // A town musician's loop has its place and hours; a loop played by name (P7: the carolers'
      // hums, the great barn's dance) has neither, its caller decides where and when.
      if (e.kind === 'loop' && e.place !== undefined) expect(e.hours, `${e.id} hours`).toHaveLength(2);
      if (e.kind === 'loop' && e.place === undefined) expect(e.hours, `${e.id} hours`).toBeUndefined();
      const s = e.source;
      expect(s.service).toBe('ElevenLabs');
      expect(s.model).toMatch(/^eleven_/);
      expect(ALLOWED_LICENSES, `${e.id} license`).toContain(s.license);
      expect(s.plan).toBeTruthy();
      expect(s.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const f of ['flow', 'node', 'generation', 'prompt'] as const)
        expect(s[f], `${e.id} ${f}`).toBeTruthy();
      if (s.license.includes('Text to Speech')) expect(s.requestedSeconds).toBeUndefined();
      else expect(s.requestedSeconds).toBeGreaterThan(0);
      expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(s.bytes).toBeGreaterThan(0);
    }
  });

  it('ships every processed entry, at the size recorded', () => {
    for (const e of processed) {
      const a = e.analysis!;
      expect(a.file).toBe(fileOf(e));
      const path = join(dirOf(e), a.file);
      expect(existsSync(path), `${a.file} is missing`).toBe(true);
      expect(statSync(path).size, `${a.file} size`).toBe(a.bytes);
      expect(a.overridden.length === 0 || e.overrides !== undefined).toBe(true);
    }
  });

  it('keeps the Old Age files under 64 MB', () => {
    const bytes = processed
      .filter((e) => e.era === 'old' && !isSoundKind(e.kind) && !isEventKind(e.kind))
      .reduce((a, e) => a + e.analysis!.bytes, 0);
    expect(bytes).toBeLessThan(OLD_AGE_BUDGET);
  });

  it('keeps the recorded sounds under 12 MB', () => {
    const bytes = processed.filter((e) => isSoundKind(e.kind)).reduce((a, e) => a + e.analysis!.bytes, 0);
    expect(bytes).toBeLessThan(SOUND_BUDGET);
    expect(budgets(manifest).sounds).toBe(bytes);
  });

  it('keeps the theme, the stingers and the moment pieces under 6 MB, outside the era budgets', () => {
    expect(budgets(manifest).events).toBeLessThan(EVENT_BUDGET);
  });

  it('has nothing wrong in the manifest', () => {
    expect(manifestProblems(manifest)).toEqual([]);
  });

  it('names a real ambience loop for each bed and an untuned cue for each shot, once per era', () => {
    const seen = new Set<string>();
    for (const e of manifest.tracks.filter((x) => x.kind === 'bed' || x.kind === 'shot')) {
      expect(e.sound, `${e.id} stands in for nothing`).toBeDefined();
      expect(e.id).toBe(`${e.era}-${e.kind}-${e.sound}`);
      if (e.kind === 'bed') expect(AMBIENCE_IDS as readonly string[], e.id).toContain(e.sound);
      else expect(UNTUNED_CUES as readonly string[], e.id).toContain(e.sound);
      const key = `${e.era}/${e.kind}/${e.sound}`;
      expect(seen.has(key), `${key} is recorded twice`).toBe(false);
      seen.add(key);
      expect(e.source.model, e.id).toMatch(/sound|effects/i);
      expect(e.source.license, e.id).toBe('ElevenLabs Sound Effects, Starter');
    }
  });

  it('serves sounds from their own folder and music from its own', () => {
    expect(trackUrl({ file: 'old/x.m4a', kind: 'bed' })).toBe(`${SOUND_BASE}old/x.m4a`);
    expect(trackUrl({ file: 'old/x.m4a', kind: 'shot' })).toBe(`${SOUND_BASE}old/x.m4a`);
    expect(trackUrl({ file: 'old/x.m4a', kind: 'loop' })).toBe(`${TRACK_BASE}old/x.m4a`);
    expect(trackUrl({ file: 'old/x.m4a' })).toBe(`${TRACK_BASE}old/x.m4a`);
    for (const t of TRACKS)
      expect(isSoundKind(t.kind) ? SOUND_BASE : TRACK_BASE).toBe(trackUrl(t).slice(0, -t.file.length));
    for (const e of processed) expect(dirOf(e) === SOUND_DIR).toBe(isSoundKind(e.kind));
  });

  it('gives every time of day a brighter and a softer piece, in each era with any piece', () => {
    const pieces = processed.filter((e) => e.kind === 'piece');
    for (const era of new Set(pieces.map((e) => e.era))) {
      for (const phase of PHASES)
        for (const energy of ['bright', 'gentle'])
          expect(
            pieces.some((e) => e.era === era && e.phase === phase && e.energy === energy),
            `${era} ${phase} ${energy}`,
          ).toBe(true);
    }
  });

  it('gives every festival set cuts and an outro or an ending that exists', () => {
    for (const e of processed.filter((x) => x.kind === 'festival')) {
      const a = e.analysis!;
      expect(a.cuts?.length, `${e.id} cuts`).toBeGreaterThan(0);
      if (e.ending) expect(manifest.tracks.some((t) => t.id === e.ending && t.kind === 'ending')).toBe(true);
      else expect(a.outro, `${e.id} outro`).toBeGreaterThan(0);
    }
  });

  it('shipped only what passed its gates (or the master overrode it)', () => {
    for (const e of processed) expect(failed(e.analysis!.gates), e.id).toEqual([]);
  });

  it('has the loudness targets the gains rest on', () => {
    if (processed.length) for (const p of PHASES) expect(manifest.targets?.[p]).toBeLessThan(0);
  });

  it('keeps the client table in step with the manifest', async () => {
    expect(JSON.parse(JSON.stringify(TRACKS))).toEqual(JSON.parse(JSON.stringify(tracksOf(manifest))));
    expect(readFileSync(DATA_FILE, 'utf8')).toBe(await dataText(manifest));
    for (const t of TRACKS)
      expect(trackUrl(t)).toBe(
        `${isSoundKind(t.kind) ? '/audio/sound/' : '/audio/music/'}${fileOf({ id: t.id, era: t.era })}`,
      );
  });

  it('keeps the credits in step with the manifest', () => {
    expect(readFileSync(CREDITS_FILE, 'utf8')).toBe(creditsText(manifest));
    expect(readFileSync(SOUND_CREDITS_FILE, 'utf8')).toBe(soundCreditsText(manifest));
    for (const e of processed)
      expect(isSoundKind(e.kind) ? soundCreditsText(manifest) : creditsText(manifest)).toContain(
        e.source.generation,
      );
    expect(creditsText(manifest)).toContain("on the owner's own account");
    expect(soundCreditsText(manifest)).toContain("on the owner's own account");
  });

  it('is written back the way it is read (a rewrite changes nothing)', async () => {
    expect(await manifestText(manifest)).toBe(readFileSync(MANIFEST_FILE, 'utf8'));
  });
});

describe('gates', () => {
  const pcm = {
    seconds: 80,
    lead: 0.4,
    tail: 78,
    bpm: 96,
    downbeat: 0.9,
    beatsPerBar: 4,
    steadiness: 12,
    finalChord: 76,
    finalDownbeat: 76,
    key: {
      tonic: 'Bb',
      mode: 'major',
      finalRoot: 'Bb',
      bassTop: 'Bb',
      tonicShare: 0.5,
      bassByBar: [],
      modeFits: { major: 0.9, mixolydian: 0.8, minor: 0.6, dorian: 0.7 },
      modeMargin: 0.1,
    },
    silence: 0.1,
    settle: { fall: 40, endDb: -90 },
    candidates: [],
  } as const;
  const base = {
    kind: 'piece',
    pcm: pcm as never,
    bpm: 96,
    hasCuts: false,
    hasOutro: false,
    askedBpm: 96,
    requestedSeconds: 80,
    lufs: -13.8,
    truePeak: -0.7,
    gain: gainFor(-13.8, -0.7, -17),
    target: -17,
    clipped: 0,
  } as const;

  it('counts flat tops as clipping and a lone codec overshoot as none', () => {
    // Stereo, interleaved: a strike's single sample over the rail in the right channel, then a flat
    // top three samples long in the left.
    const x = new Float32Array([0.5, 0.1, 0.6, -1.003, 0.7, -0.7, 1, 0.2, 1, 0.1, 0.9995, 0, 0.4, 0]);
    expect(clippedSamples(x, 2)).toBe(3);
    expect(clippedSamples(new Float32Array([0.2, -1.0028, -0.7, 0.1]), 1)).toBe(0);
    // A run that reaches the file's end counts.
    expect(clippedSamples(new Float32Array([0.2, 1, 1]), 1)).toBe(2);
  });

  it('passes a good take and says why a bad one fails', () => {
    expect(failed(evaluateGates(base))).toEqual([]);
    expect(failed(evaluateGates({ ...base, clipped: 3 }))).toEqual(['clipping']);
    expect(failed(evaluateGates({ ...base, bpm: 110 }))).toEqual(['tempo']);
    expect(failed(evaluateGates({ ...base, requestedSeconds: 60 }))).toEqual(['length']);
    // Nothing in the game follows a piece's beat; a festival set's grid carries the dance.
    expect(failed(evaluateGates({ ...base, pcm: { ...pcm, steadiness: 45 } as never }))).toEqual([]);
    expect(
      failed(evaluateGates({ ...base, pcm: { ...pcm, settle: { fall: 8, endDb: -20 } } as never })),
    ).toEqual(['ending']);
    expect(failed(evaluateGates({ ...base, pcm: { ...pcm, silence: 3 } as never }))).toEqual(['silence']);
    expect(failed(evaluateGates({ ...base, target: -12 }))).toEqual(['loudness']);
    const unclear = { ...pcm, key: { ...pcm.key, modeMargin: 0.005 } };
    expect(failed(evaluateGates({ ...base, pcm: unclear as never }))).toEqual(['key']);
  });

  it('lets a referenced take run its reference length', () => {
    expect(failed(evaluateGates({ ...base, requestedSeconds: 70 }))).toEqual(['length']);
    expect(failed(evaluateGates({ ...base, requestedSeconds: 70, referenceSeconds: 80 }))).toEqual([]);
    expect(failed(evaluateGates({ ...base, requestedSeconds: 70, referenceSeconds: 60 }))).toEqual([
      'length',
    ]);
  });

  it('takes a bass on the fifth, and lets the asked mode settle a near tie', () => {
    const onFifth = {
      ...pcm,
      key: { ...pcm.key, tonic: 'Ab', finalRoot: 'Ab', bassTop: 'Eb', tonicShare: 0 },
    };
    expect(failed(evaluateGates({ ...base, pcm: onFifth as never }))).toEqual([]);
    const elsewhere = { ...onFifth, key: { ...onFifth.key, bassTop: 'C' } };
    expect(failed(evaluateGates({ ...base, pcm: elsewhere as never }))).toEqual(['key']);
    const tie = { ...pcm, key: { ...pcm.key, modeMargin: 0.001 } };
    expect(failed(evaluateGates({ ...base, askedMode: 'major', pcm: tie as never }))).toEqual([]);
    expect(failed(evaluateGates({ ...base, askedMode: 'mixolydian', pcm: tie as never }))).toEqual(['key']);
    expect(failed(evaluateGates({ ...base, askedMode: 'Ionian', pcm: tie as never }))).toEqual([]);
  });

  it('judges a loop by the musicians: 3 LU either side, peaks at their level', () => {
    const loopIn = {
      ...base,
      kind: 'loop',
      pcm: { ...pcm, tonal: 0.5 } as never,
      askedBpm: undefined,
      target: -18,
    } as const;
    // -26.6 LUFS peaking at -0.2 dBTP: its gain stops where its peak meets the ceiling at BASE_GAIN.
    const g = gainFor(-26.6, -0.2, -18, LOOP_HEADROOM);
    expect(-0.2 + 20 * Math.log10(g) - LOOP_HEADROOM).toBeLessThan(-1);
    expect(failed(evaluateGates({ ...loopIn, lufs: -26.6, truePeak: -0.2, gain: g }))).toEqual(['loudness']);
    const ok = gainFor(-35.7, -17.1, -18, LOOP_HEADROOM);
    expect(failed(evaluateGates({ ...loopIn, lufs: -35.7, truePeak: -17.1, gain: ok }))).toEqual([]);
    expect(failed(evaluateGates({ ...loopIn, lufs: -20.5, truePeak: -10, gain: 1 }))).toEqual([]);
    expect(failed(evaluateGates({ ...loopIn, lufs: -22, truePeak: -10, gain: 1 }))).toEqual(['loudness']);
  });

  it('wants a tune from a town musician, not only the setting', () => {
    const loopIn = {
      ...base,
      kind: 'loop',
      askedBpm: undefined,
      target: -18,
      lufs: -18,
      truePeak: -10,
      gain: 1,
    } as const;
    const withTonal = (tonal: number) => ({ ...loopIn, pcm: { ...pcm, tonal } as never });
    expect(failed(evaluateGates(withTonal(0.875)))).toEqual([]);
    expect(failed(evaluateGates(withTonal(0.011)))).toEqual(['tonal']);
    expect(evaluateGates(base).tonal!.pass).toBeNull();
  });

  it('holds a festival set to a steady grid', () => {
    const fest = {
      ...base,
      kind: 'festival',
      askedBpm: 116,
      bpm: 116,
      hasCuts: true,
      hasOutro: true,
    } as const;
    expect(failed(evaluateGates({ ...fest, pcm: { ...pcm, steadiness: 45 } as never }))).toEqual(['drift']);
  });

  it('caps the gain so the true peak after gain stays under -1 dBTP', () => {
    // A quiet target would allow 0 dB; a loud one is held by the ceiling.
    const g = gainFor(-20, -3, -10);
    expect(-3 + 20 * Math.log10(g)).toBeLessThan(-1);
    expect(-3 + 20 * Math.log10(g)).toBeGreaterThan(-1.01);
    expect(gainFor(-20, -3, -30)).toBeCloseTo(Math.pow(10, -10 / 20), 3);
  });

  it('holds a festival set to 100 to 130 bpm and wants cuts and an outro', () => {
    const fest = { ...base, kind: 'festival', askedBpm: 116, hasCuts: true, hasOutro: true } as const;
    expect(failed(evaluateGates({ ...fest, bpm: 116 }))).toEqual([]);
    expect(failed(evaluateGates({ ...fest, bpm: 140 }))).toEqual(['tempo', 'range']);
    expect(failed(evaluateGates({ ...fest, bpm: 116, hasCuts: false }))).toEqual(['cuts']);
  });
});
