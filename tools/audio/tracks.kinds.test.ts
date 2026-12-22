// The gates, targets, budgets, manifest checks and generated output for the new kinds: spot,
// stinger, theme and moment (docs/build/cycle-p7-voice-and-village.md, the music and sound plan).
import { describe, expect, it } from 'vitest';
import { isSound, trackUrl } from '../../apps/client/src/audio/tracks';
import {
  LENGTH_RANGE,
  PEAK_DBTP,
  SEAM_DB,
  SEAM_WIDE_S,
  SPOT_CAPPED_LU,
  SPOT_CAP_MARGIN_DB,
  SPOT_LEAD_S,
  evaluateGates,
  failed,
  type GateInput,
  type SoundGateInput,
} from './tracks.gates';
import {
  SOUND_BUDGET,
  EVENT_BUDGET,
  STINGER_IDS,
  budgets,
  creditsText,
  dataText,
  dirOf,
  fileOf,
  isEventKind,
  isSoundKind,
  manifestProblems,
  soundCreditsText,
  tracksOf,
  trackFromEntry,
  SOUND_DIR,
  MUSIC_DIR,
  type EntryAnalysis,
  type Manifest,
  type ManifestEntry,
} from './tracks.manifest';
import {
  SPOT_LOOP_LUFS,
  SPOT_SHOT_LUFS,
  analyzeSound,
  integratedLufs,
  matchGain,
  medianFrequency,
  momentaryMax,
  seamJump,
  soundPcm,
  spotMeasure,
  spotTarget,
} from './tracks.sounds';

const SR = 22050;

function tone(seconds: number, hz: number, db: number, shape: (t: number) => number = () => 1): Float32Array {
  const x = new Float32Array(Math.round(seconds * SR));
  const a = Math.pow(10, db / 20) * Math.SQRT2;
  for (let i = 0; i < x.length; i++) x[i] = a * shape(i / SR) * Math.sin((2 * Math.PI * hz * i) / SR);
  return x;
}

// ---------------------------------------------------------------- spots

const spotSound = (over: Partial<SoundGateInput> = {}): SoundGateInput => ({
  engineGain: 1,
  sparse: false,
  playSeconds: 3,
  fall: 55,
  median: 900,
  band: [400, 2000],
  ...over,
});

function spotInput(loops: boolean, over: Partial<GateInput> = {}, sound: Partial<SoundGateInput> = {}) {
  const x = tone(loops ? 12 : 3, 900, -30, (t) => (loops ? 1 : Math.exp(-3 * t)));
  const a = analyzeSound(x, SR, 'spot', spotMeasure(loops), loops);
  const target = spotTarget(loops);
  const gain = matchGain(a.level, target);
  const input: GateInput = {
    kind: 'spot',
    pcm: soundPcm(a),
    bpm: 0,
    hasCuts: false,
    hasOutro: false,
    lufs: a.level,
    truePeak: -27,
    gain,
    target,
    clipped: 0,
    sound: spotSound({
      playSeconds: a.tail - a.lead,
      fall: a.fall,
      ...(loops ? { seam: a.seam } : {}),
      ...sound,
    }),
    ...over,
  };
  return input;
}

describe('a spot', () => {
  it('has its own loudness target: steady loops at the beds, one-offs just under the shots', () => {
    expect(spotTarget(true)).toBe(SPOT_LOOP_LUFS);
    expect(spotTarget(false)).toBe(SPOT_SHOT_LUFS);
    expect(spotMeasure(true)).toBe('integrated');
    expect(spotMeasure(false)).toBe('momentary');
    const x = tone(12, 900, -30);
    const g = matchGain(integratedLufs(x, SR), SPOT_LOOP_LUFS);
    const out = x.map((v) => v * g);
    expect(Math.abs(integratedLufs(out, SR) - SPOT_LOOP_LUFS)).toBeLessThan(0.1);
    const one = tone(3, 900, -30);
    const g1 = matchGain(momentaryMax(one, SR), SPOT_SHOT_LUFS);
    expect(
      Math.abs(
        momentaryMax(
          one.map((v) => v * g1),
          SR,
        ) - SPOT_SHOT_LUFS,
      ),
    ).toBeLessThan(0.1);
  });

  it('passes a good one-off and a good loop, with no synth matching', () => {
    const one = evaluateGates(spotInput(false));
    expect(failed(one)).toEqual([]);
    expect(one.seam!.pass).toBeNull();
    expect(one.silence!.pass).toBeNull();
    const loop = evaluateGates(spotInput(true));
    expect(failed(loop)).toEqual([]);
    expect(loop.seam!.pass).toBe(true);
    expect(loop.silence!.pass).toBe(true);
    expect(loop.ending!.pass).toBeNull();
    expect(loop.tempo!.pass).toBeNull();
  });

  it('wants 0.3 to 30 s', () => {
    expect(LENGTH_RANGE.spot).toEqual([0.3, 30]);
    const base = spotInput(false);
    const len = (seconds: number) => failed(evaluateGates({ ...base, pcm: { ...base.pcm, seconds } }));
    expect(len(0.2)).toContain('length');
    expect(len(0.3)).not.toContain('length');
    expect(len(30)).not.toContain('length');
    expect(len(31)).toContain('length');
  });

  it('judges loudness within 1 LU of the target and the true peak under -1 dBTP as it plays', () => {
    const base = spotInput(false);
    expect(failed(evaluateGates({ ...base, target: base.target! + 2 }))).toEqual(['loudness']);
    // The gain brings it to its target; a peak that high over it breaks the ceiling.
    expect(failed(evaluateGates({ ...base, truePeak: -0.5, gain: 1 }))).toContain('truePeak');
    expect(failed(evaluateGates({ ...base, truePeak: -4, gain: 1 }))).not.toContain('truePeak');
    // A spot gets no bed's 0 dBTP ceiling: at its own ceiling the peak fails.
    expect(failed(evaluateGates({ ...base, truePeak: -0.5, gain: 1, lufs: base.lufs - 1.5 }))).toContain(
      'truePeak',
    );
  });

  it("caps a struck sound's gain at the -1 dBTP ceiling and lets it sit up to 12 LU under", () => {
    expect(SPOT_CAPPED_LU).toBe(12);
    const base = spotInput(false);
    // A thwack: its peak 24 dB over its loudest 400 ms, so its gain stops 9 dB short of the target.
    const thwack = { ...base, gain: 1, lufs: base.target! - 9, truePeak: PEAK_DBTP - 0.001 };
    expect(failed(evaluateGates(thwack))).toEqual([]);
    expect(evaluateGates(thwack).loudness!.value).toContain('up to 12 under');
    // Further under than the allowance: a take that is mostly one sharp click.
    expect(failed(evaluateGates({ ...thwack, lufs: base.target! - 12.5 }))).toEqual(['loudness']);
    // Not capped (its peak well under the ceiling): the 1 LU rule holds.
    expect(failed(evaluateGates({ ...thwack, truePeak: -6 }))).toEqual(['loudness']);
    // Never over the target, capped or not.
    expect(failed(evaluateGates({ ...thwack, lufs: base.target! + 1.5 }))).toContain('loudness');
    // The cap leaves a hair of room: a file that peaks at exactly -1.0 dBTP passes at the cap's gain.
    const atCeiling = { ...thwack, truePeak: PEAK_DBTP, gain: Math.pow(10, -SPOT_CAP_MARGIN_DB / 20) };
    expect(failed(evaluateGates(atCeiling))).toEqual([]);
    // A looping spot is capped alike (footsteps on stone, a ball on grass).
    const loop = spotInput(true);
    expect(
      failed(evaluateGates({ ...loop, gain: 1, lufs: loop.target! - 4, truePeak: PEAK_DBTP - 0.001 })),
    ).toEqual([]);
  });

  it('fails clipping', () => {
    expect(failed(evaluateGates({ ...spotInput(false), clipped: 4 }))).toEqual(['clipping']);
  });

  it('wants a clean head: it begins within a second', () => {
    const base = spotInput(false);
    const lead = (v: number) => failed(evaluateGates({ ...base, pcm: { ...base.pcm, lead: v } }));
    expect(lead(SPOT_LEAD_S)).toEqual([]);
    expect(lead(SPOT_LEAD_S + 0.5)).toEqual(['head']);
  });

  it('wants a clean tail: a one-off falls away, it does not stop', () => {
    const base = spotInput(false);
    expect(failed(evaluateGates({ ...base, sound: spotSound({ fall: 20 }) }))).toEqual(['ending']);
  });

  it('wants a loop to have a seam within 6 dB and no gap over 2 s', () => {
    const base = spotInput(true);
    expect(failed(evaluateGates({ ...base, sound: spotSound({ seam: SEAM_DB + 1 }) }))).toEqual(['seam']);
    expect(failed(evaluateGates({ ...base, sound: spotSound({ seam: -(SEAM_DB + 1) }) }))).toEqual(['seam']);
    expect(failed(evaluateGates({ ...base, sound: spotSound({ seam: SEAM_DB - 1 }) }))).toEqual([]);
    expect(failed(evaluateGates({ ...base, pcm: { ...base.pcm, silence: 3 } }))).toEqual(['silence']);
  });

  it("judges a struck loop's seam on the steadier of a quarter second and a second each side", () => {
    expect(SEAM_WIDE_S).toBe(1);
    // Steady steps: a quarter second catches a footfall on one side of the seam and none on the
    // other (13 dB), while a second each side holds two steps on both (2 dB).
    const steps = { seam: 13, seamWide: 2 };
    const base = spotInput(true);
    const struck = { ...base, gain: 1, lufs: base.target! - 3, truePeak: PEAK_DBTP - 0.001 };
    const capped = evaluateGates({ ...struck, sound: spotSound({ ...steps }) });
    expect(failed(capped)).toEqual([]);
    expect(capped.seam!.value).toContain('1000 ms');
    // The same seam on a loop whose peaks do not cap its gain is judged over the quarter second.
    const steady = evaluateGates({ ...base, sound: spotSound({ ...steps }) });
    expect(failed(steady)).toEqual(['seam']);
    expect(steady.seam!.value).toContain('250 ms');
    // A thump in the wider window: the quarter second reads the seam (the children's snowballs).
    const thump = evaluateGates({ ...struck, sound: spotSound({ seam: 4.2, seamWide: 8.3 }) });
    expect(failed(thump)).toEqual([]);
    expect(thump.seam!.value).toContain('4.2 dB between the 250 ms');
    // A struck loop whose level itself changes across the seam fails both readings.
    expect(failed(evaluateGates({ ...struck, sound: spotSound({ seam: 13, seamWide: 9 }) }))).toEqual([
      'seam',
    ]);
  });

  it('measures the seam as a level step between the loop end and the loop start', () => {
    const flat = tone(10, 300, -30);
    expect(Math.abs(seamJump(flat, SR, 1, 9))).toBeLessThan(0.5);
    // Loud at the start of the loop, dying off by its end.
    const dying = tone(10, 300, -20, (t) => Math.pow(10, -t * 0.6));
    expect(seamJump(dying, SR, 1, 9)).toBeGreaterThan(SEAM_DB);
    const a = analyzeSound(dying, SR, 'spot', 'integrated', true);
    expect(a.seam).toBeGreaterThan(SEAM_DB);
    expect(analyzeSound(flat, SR, 'spot', 'integrated', true).seam).toBeLessThan(1);
    // A one-off has no seam.
    expect(analyzeSound(flat, SR, 'spot', 'momentary', false).seam).toBeUndefined();
  });

  it('judges the median frequency against its band, when it has one', () => {
    const low = tone(6, 120, -30);
    const mid = tone(6, 900, -30);
    expect(Math.abs(medianFrequency(mid, SR) - 900)).toBeLessThan(60);
    const g = (median: number) => failed(evaluateGates(spotInput(false, {}, { median })));
    expect(g(medianFrequency(mid, SR))).toEqual([]);
    expect(g(medianFrequency(low, SR))).toEqual(['sameKind']);
    expect(g(5000)).toEqual(['sameKind']);
    const none = evaluateGates(spotInput(false, {}, { band: undefined }));
    expect(none.sameKind!.pass).toBeNull();
    expect(failed(none)).toEqual([]);
  });
});

// ---------------------------------------------------------------- stingers, themes, moments

const pcm = {
  seconds: 9,
  lead: 0.1,
  tail: 8.8,
  bpm: 90,
  downbeat: 0.5,
  beatsPerBar: 4,
  steadiness: 14,
  finalChord: 7,
  finalDownbeat: 7,
  key: {
    tonic: 'C',
    mode: 'major',
    finalRoot: 'C',
    bassTop: 'C',
    tonicShare: 0.5,
    bassByBar: [],
    modeFits: { major: 0.9, mixolydian: 0.8, minor: 0.6, dorian: 0.7 },
    modeMargin: 0.1,
  },
  silence: 0.2,
  settle: { fall: 40, endDb: -80 },
  candidates: [],
} as const;

function eventInput(kind: 'stinger' | 'theme' | 'moment', seconds: number, over: Partial<GateInput> = {}) {
  const input: GateInput = {
    kind,
    pcm: { ...pcm, seconds } as never,
    bpm: 90,
    hasCuts: false,
    hasOutro: false,
    lufs: -14,
    truePeak: -0.5,
    gain: 0.6,
    target: -17.7,
    clipped: 0,
    ...over,
  };
  return input;
}

describe('a stinger, a theme and a moment', () => {
  it('has the length asked of it, with the margin for the model', () => {
    expect(LENGTH_RANGE.stinger).toEqual([5, 14]);
    expect(LENGTH_RANGE.theme).toEqual([60, 120]);
    expect(LENGTH_RANGE.moment).toEqual([25, 45]);
    const len = (kind: 'stinger' | 'theme' | 'moment', s: number) =>
      failed(evaluateGates(eventInput(kind, s)));
    expect(len('stinger', 9)).toEqual([]);
    expect(len('stinger', 5)).toEqual([]);
    expect(len('stinger', 14)).toEqual([]);
    expect(len('stinger', 4.5)).toEqual(['length']);
    expect(len('stinger', 15)).toEqual(['length']);
    expect(len('theme', 90)).toEqual([]);
    expect(len('theme', 59)).toEqual(['length']);
    expect(len('theme', 121)).toEqual(['length']);
    expect(len('moment', 35)).toEqual([]);
    expect(len('moment', 24)).toEqual(['length']);
    expect(len('moment', 46)).toEqual(['length']);
  });

  it('is judged by the pieces: the loudness within 1 LU, the peak under -1 dBTP, no clipping', () => {
    for (const kind of ['stinger', 'theme', 'moment'] as const) {
      const s = kind === 'stinger' ? 9 : kind === 'theme' ? 90 : 35;
      const ok = eventInput(kind, s, { lufs: -17.7, truePeak: -5, gain: 1 });
      expect(failed(evaluateGates(ok)), kind).toEqual([]);
      expect(failed(evaluateGates({ ...ok, lufs: -20 })), kind).toEqual(['loudness']);
      expect(failed(evaluateGates({ ...ok, truePeak: -0.2 })), kind).toEqual(['truePeak']);
      expect(failed(evaluateGates({ ...ok, clipped: 2 })), kind).toEqual(['clipping']);
    }
  });

  it('wants a clean end that rings out, no fade-out', () => {
    for (const kind of ['stinger', 'theme', 'moment'] as const) {
      const s = kind === 'stinger' ? 9 : kind === 'theme' ? 90 : 35;
      const ok = eventInput(kind, s, { lufs: -17.7, truePeak: -5, gain: 1 });
      const stops = { ...ok, pcm: { ...ok.pcm, settle: { fall: 6, endDb: -25 } } } as GateInput;
      expect(failed(evaluateGates(stops)), kind).toEqual(['ending']);
      const gap = { ...ok, pcm: { ...ok.pcm, silence: 3 } } as GateInput;
      expect(failed(evaluateGates(gap)), kind).toEqual(['silence']);
    }
  });

  it('judges no tempo, key or grid (none asked, none followed)', () => {
    const g = evaluateGates(eventInput('stinger', 9, { lufs: -17.7, truePeak: -5, gain: 1 }));
    for (const name of ['drift', 'tempo', 'range', 'key', 'tonal', 'cuts', 'seam', 'head'])
      expect(g[name]!.pass, name).toBeNull();
  });
});

// ---------------------------------------------------------------- the manifest

const analysis = (bytes: number, file: string): EntryAnalysis => ({
  tool: 'audio:tracks 4',
  file,
  bytes,
  seconds: 9,
  lead: 0.1,
  tail: 8.8,
  lufs: -14,
  truePeak: -2,
  gain: 0.7,
  bpm: 90,
  downbeat: 0.5,
  beatsPerBar: 4,
  key: 'C',
  mode: 'major',
  steadiness: 10,
  finalChord: 7,
  evidence: { finalRoot: 'C', bassTop: 'C', tonicShare: 0.5, modeMargin: 0.1, bassByBar: '' },
  measured: { bpm: 90, downbeat: 0.5, key: 'C', mode: 'major' },
  overridden: [],
  gates: {},
});

const source = (kind: 'music' | 'sound') => ({
  service: 'ElevenLabs',
  model: kind === 'music' ? 'eleven_music_v2_5' : 'eleven_text_to_sound_v3',
  flow: 'flowid',
  node: 'nodeid',
  generation: 'genid',
  prompt: 'A prompt.',
  requestedSeconds: 9,
  plan: 'Starter',
  date: '2026-12-06',
  license: kind === 'music' ? 'ElevenLabs Music, Starter, Indie Game' : 'ElevenLabs Sound Effects, Starter',
  sha256: 'a'.repeat(64),
  bytes: 1000,
});

const stinger = (id: string, which: string, era: 'old' | 'steam' = 'old'): ManifestEntry =>
  ({
    id,
    kind: 'stinger',
    era,
    stinger: which,
    source: source('music'),
  }) as ManifestEntry;
const spot = (id: string, over: Partial<ManifestEntry> = {}): ManifestEntry => ({
  id,
  kind: 'spot',
  era: 'old',
  source: source('sound'),
  ...over,
});
const manifestOf = (...tracks: ManifestEntry[]): Manifest => ({ $comment: 'test', tracks });

describe('the manifest of the P7 kinds', () => {
  it('accepts one entry of each', () => {
    const m = manifestOf(
      stinger('old-stinger-charter', 'charter'),
      spot('old-spot-wheel', {
        loop: true,
        source: { ...source('sound'), asked: { band: [200, 1500] } },
      }),
      { id: 'old-theme', kind: 'theme', era: 'old', source: source('music') },
      { id: 'old-moment-wedding', kind: 'moment', era: 'old', source: source('music') },
    );
    expect(manifestProblems(m)).toEqual([]);
  });

  it('lists the stinger ids the engine knows', () => {
    expect([...STINGER_IDS]).toEqual(['charter', 'master', 'pattern', 'project', 'rosette', 'season']);
  });

  it('rejects a stinger with a bad id or none', () => {
    expect(manifestProblems(manifestOf(stinger('old-stinger-x', 'fanfare')))[0]).toMatch(/not one of/);
    expect(
      manifestProblems(manifestOf({ ...stinger('old-stinger-y', 'charter'), stinger: undefined })),
    ).toHaveLength(1);
  });

  it('rejects a stinger made twice in an era, and allows it in another', () => {
    const twice = manifestOf(stinger('a', 'charter'), stinger('b', 'charter'));
    expect(manifestProblems(twice)[0]).toMatch(/already made for the old era/);
    expect(manifestProblems(manifestOf(stinger('a', 'charter'), stinger('b', 'charter', 'steam')))).toEqual(
      [],
    );
  });

  it('rejects a spot band with low above high, equal or not positive', () => {
    const band = (b: [number, number]) =>
      manifestProblems(manifestOf(spot('s', { source: { ...source('sound'), asked: { band: b } } })));
    expect(band([2000, 400])[0]).toMatch(/low < high/);
    expect(band([400, 400])).toHaveLength(1);
    expect(band([0, 400])).toHaveLength(1);
    expect(band([400, 2000])).toEqual([]);
  });

  it('dates a piece by a day of its season, and nothing else', () => {
    const piece = (over: Partial<ManifestEntry>): ManifestEntry => ({
      id: 'old-moment-first-snow',
      kind: 'piece',
      era: 'old',
      phase: 'morning',
      energy: 'gentle',
      source: source('music'),
      ...over,
    });
    expect(manifestProblems(manifestOf(piece({ season: 3, day: 2 })))).toEqual([]);
    expect(manifestProblems(manifestOf(piece({ day: 2 })))[0]).toMatch(/needs a season/);
    expect(manifestProblems(manifestOf(piece({ season: 3, day: 7 })))).toHaveLength(1);
    expect(manifestProblems(manifestOf(piece({ season: 3, day: 0 })))).toHaveLength(1);
    expect(manifestProblems(manifestOf(spot('s', { day: 2 })))).toHaveLength(1);
    const dated = {
      ...piece({ season: 3, day: 2 }),
      analysis: analysis(400, 'old/old-moment-first-snow.m4a'),
    };
    expect(trackFromEntry(dated).day).toBe(2);
  });

  it("gives a festival's own set its season, one per era and season (P9M)", () => {
    const set = (id: string, over: Partial<ManifestEntry> = {}): ManifestEntry => ({
      id,
      kind: 'festival',
      era: 'old',
      ranks: [0, 1],
      source: source('music'),
      ...over,
    });
    expect(manifestProblems(manifestOf(set('a'), set('b', { season: 0 }), set('c', { season: 2 })))).toEqual(
      [],
    );
    expect(manifestProblems(manifestOf(set('a', { season: 1 }), set('b', { season: 1 })))[0]).toMatch(
      /already has a set for season 1/,
    );
    expect(
      manifestProblems(manifestOf(set('a', { season: 1 }), set('b', { season: 1, era: 'steam' }))),
    ).toEqual([]);
    expect(manifestProblems(manifestOf(set('a', { season: 4 })))).toHaveLength(1);
    const own = {
      ...set('old-festival-x', { season: 2 }),
      analysis: analysis(400, 'old/old-festival-x.m4a'),
    };
    expect(trackFromEntry(own).season).toBe(2);
  });

  it('keeps the provenance and the license of every kind', () => {
    const bad = spot('s', { source: { ...source('sound'), license: 'CC0', flow: '' } });
    expect(manifestProblems(manifestOf(bad)).join(' ')).toMatch(/license[\s\S]*no flow/);
  });

  it('keeps `loop`, `stinger` and `sound` on the kinds that have them, and one theme in all', () => {
    expect(manifestProblems(manifestOf({ ...stinger('a', 'charter'), kind: 'moment' }))[0]).toMatch(
      /only a stinger/,
    );
    expect(
      manifestProblems(manifestOf({ ...spot('s'), kind: 'shot', loop: true } as ManifestEntry))[0],
    ).toMatch(/only a spot/);
    expect(manifestProblems(manifestOf(spot('s', { sound: 'bell' })))[0]).toMatch(/no synth/);
    const theme = (id: string): ManifestEntry => ({ id, kind: 'theme', era: 'old', source: source('music') });
    expect(manifestProblems(manifestOf(theme('t1'), theme('t2')))[0]).toMatch(/one title theme/);
  });
});

describe('the budgets', () => {
  const sized = (e: ManifestEntry, bytes: number): ManifestEntry => ({
    ...e,
    analysis: analysis(bytes, fileOf(e)),
  });
  const mp = 1000 * 1000;
  it('counts beds, shots and spots as sounds, the three event kinds apart, and the rest per era', () => {
    const piece = { id: 'p', kind: 'piece', era: 'old', source: source('music') } as ManifestEntry;
    const m = manifestOf(
      sized(spot('s'), 2 * mp),
      sized({ ...spot('b'), kind: 'bed' }, 3 * mp),
      sized({ ...spot('h'), kind: 'shot' }, 1 * mp),
      sized(stinger('st', 'charter'), 0.5 * mp),
      sized({ id: 't', kind: 'theme', era: 'old', source: source('music') }, 1.5 * mp),
      sized({ id: 'm', kind: 'moment', era: 'steam', source: source('music') }, 0.5 * mp),
      sized(piece, 20 * mp),
    );
    expect(budgets(m)).toEqual({ sounds: 6 * mp, events: 2.5 * mp, everyday: { old: 20 * mp } });
  });

  it('has the budgets the plan sets: 12 MB of sounds, 6 MB of theme, stingers and moments', () => {
    expect(SOUND_BUDGET).toBe(12 * mp);
    expect(EVENT_BUDGET).toBe(6 * mp);
    expect(isSoundKind('spot')).toBe(true);
    for (const k of ['stinger', 'theme', 'moment'] as const) {
      expect(isEventKind(k)).toBe(true);
      expect(isSoundKind(k)).toBe(false);
    }
  });
});

describe('an era still to be recorded', () => {
  it('passes the checks and reaches the game table from the manifest alone', () => {
    const set: ManifestEntry = {
      id: 'steam-festival-fake',
      kind: 'festival',
      era: 'steam',
      ranks: [2, 3],
      source: source('music'),
      analysis: analysis(400, 'steam/steam-festival-fake.m4a'),
    };
    const m = manifestOf(set);
    expect(manifestProblems(m)).toEqual([]);
    expect(fileOf(set)).toBe('steam/steam-festival-fake.m4a');
    expect(tracksOf(m)).toEqual([expect.objectContaining({ id: set.id, era: 'steam', ranks: [2, 3] })]);
    expect(budgets(m).everyday).toEqual({ steam: 400 });
  });
});

describe('the generated output', () => {
  const m: Manifest = manifestOf(
    {
      ...stinger('old-stinger-charter', 'charter'),
      analysis: analysis(100, 'old/old-stinger-charter.m4a'),
    },
    {
      ...spot('old-spot-wheel', { loop: true }),
      analysis: { ...analysis(200, 'old/old-spot-wheel.m4a'), loopStart: 1.5, loopEnd: 9.5 },
    },
    { ...spot('old-spot-meow'), analysis: analysis(50, 'old/old-spot-meow.m4a') },
    {
      id: 'old-theme',
      kind: 'theme',
      era: 'old',
      source: source('music'),
      analysis: analysis(300, 'old/old-theme.m4a'),
    },
    {
      id: 'old-moment-wedding',
      kind: 'moment',
      era: 'old',
      source: source('music'),
      analysis: analysis(400, 'old/old-moment-wedding.m4a'),
    },
  );

  it('writes the stinger id and the loop points into the runtime table', () => {
    const t = Object.fromEntries(tracksOf(m).map((x) => [x.id, x]));
    expect(t['old-stinger-charter']!.stinger).toBe('charter');
    expect(t['old-spot-wheel']!.loopStart).toBe(1.5);
    expect(t['old-spot-wheel']!.loopEnd).toBe(9.5);
    expect(t['old-spot-meow']!.loopStart).toBeUndefined();
    expect(t['old-theme']!.kind).toBe('theme');
    expect(t['old-moment-wedding']!.kind).toBe('moment');
    expect(t['old-spot-meow']!.stinger).toBeUndefined();
  });

  it('serves spots as sounds and the stinger, theme and moment as music', () => {
    const t = tracksOf(m);
    for (const x of t) {
      const sound = x.kind === 'spot';
      expect(isSound(x), x.id).toBe(sound);
      expect(trackUrl(x).startsWith(sound ? '/audio/sound/' : '/audio/music/'), x.id).toBe(true);
    }
    for (const e of m.tracks) expect(dirOf(e) === SOUND_DIR, e.id).toBe(e.kind === 'spot');
    expect(dirOf(m.tracks[0]!)).toBe(MUSIC_DIR);
  });

  it('writes them into tracks.data.ts, and the credits file of their folder', async () => {
    const data = await dataText(m);
    expect(data).toContain("stinger: 'charter'");
    expect(data).toContain('loopStart: 1.5');
    const music = creditsText(m);
    const sounds = soundCreditsText(m);
    expect(music).toContain('old/old-stinger-charter.m4a');
    expect(music).toContain('the charter stinger');
    expect(music).toContain('old/old-theme.m4a');
    expect(music).toContain('old/old-moment-wedding.m4a');
    expect(music).not.toContain('old-spot');
    expect(sounds).toContain('old/old-spot-wheel.m4a');
    expect(sounds).toContain('old/old-spot-meow.m4a');
    expect(sounds).not.toContain('old-theme');
  });
});
