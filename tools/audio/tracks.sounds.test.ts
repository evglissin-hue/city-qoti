import { describe, expect, it } from 'vitest';
import { seededRand } from '../../apps/client/src/audio/rng';
import { AMBIENCE_IDS } from '../../apps/client/src/audio/synth/ambience';
import { CUE_IDS, TUNED_CUES } from '../../apps/client/src/audio/synth/cues';
import { shotGain } from '../../apps/client/src/audio/sounds';
import { evaluateGates, failed, type GateInput, type SoundGateInput } from './tracks.gates';
import {
  SOUND_RATE,
  SPARSE_BEDS,
  analyzeSound,
  bedSilence,
  integratedLufs,
  matchGain,
  measureOf,
  momentaryMax,
  shotTrims,
  soundPcm,
  medianFrequency,
  synthReference,
} from './tracks.sounds';

const SR = SOUND_RATE;

/** White noise at an RMS level (dBFS), `seconds` long. */
function noise(seconds: number, db: number, seed = 3): Float32Array {
  const r = seededRand(seed);
  const x = new Float32Array(Math.round(seconds * SR));
  const a = Math.pow(10, db / 20) * Math.sqrt(3);
  for (let i = 0; i < x.length; i++) x[i] = (r() * 2 - 1) * a;
  return x;
}

function sine(seconds: number, hz: number, db: number): Float32Array {
  const x = new Float32Array(Math.round(seconds * SR));
  const a = Math.pow(10, db / 20) * Math.SQRT2;
  for (let i = 0; i < x.length; i++) x[i] = a * Math.sin((2 * Math.PI * hz * i) / SR);
  return x;
}

/** A shot: silence, then a noise burst that decays with the time constant `tau`. */
function shot(lead: number, seconds: number, tau: number, cut = false): Float32Array {
  const r = seededRand(9);
  const x = new Float32Array(Math.round((lead + seconds) * SR));
  for (let i = Math.round(lead * SR); i < x.length; i++) {
    const t = i / SR - lead;
    x[i] = (r() * 2 - 1) * 0.5 * (cut ? 1 : Math.exp(-t / tau));
  }
  return x;
}

describe('loudness', () => {
  it('reads a 997 Hz sine at -23 dBFS RMS as -23 LUFS', () => {
    expect(integratedLufs(sine(10, 997, -23), SR)).toBeCloseTo(-23, 0);
  });

  it('takes the momentary maximum from the loudest 400 ms, and integrates a steady bed to the same', () => {
    const x = noise(10, -30);
    const loud = new Float32Array(x);
    for (let i = 5 * SR; i < 5.4 * SR; i++) loud[i] = x[i]! * 10;
    expect(momentaryMax(loud, SR)).toBeGreaterThan(momentaryMax(x, SR) + 15);
    expect(Math.abs(integratedLufs(x, SR) - momentaryMax(x, SR))).toBeLessThan(1);
  });

  it('measures a cue shorter than one block as a whole', () => {
    expect(Number.isFinite(momentaryMax(noise(0.2, -20), SR))).toBe(true);
  });

  it("matches a noise bed's gain to a target, within a tenth of a dB, and applies a trim", () => {
    const bed = noise(20, -41);
    const target = -27.5;
    const g = matchGain(integratedLufs(bed, SR), target);
    const out = bed.map((v) => v * g);
    expect(Math.abs(integratedLufs(out, SR) - target)).toBeLessThan(0.1);
    const g2 = matchGain(integratedLufs(bed, SR), target, -2);
    const trimmed = bed.map((v) => v * g2);
    expect(Math.abs(integratedLufs(trimmed, SR) - (target - 2))).toBeLessThan(0.1);
  });
});

describe('a shot', () => {
  it('is trimmed to its first onset and to where it has fallen 60 dB', () => {
    const x = shot(0.5, 4, 0.15);
    const t = shotTrims(x, SR);
    expect(t.lead).toBeGreaterThan(0.45);
    expect(t.lead).toBeLessThan(0.51);
    // 60 dB under the peak is ln(1000) = 6.9 time constants after the start.
    expect(t.tail).toBeGreaterThan(0.5 + 0.15 * 6.9 - 0.15);
    expect(t.tail).toBeLessThan(0.5 + 0.15 * 6.9 + 0.2);
    expect(t.fall).toBeGreaterThan(40);
  });

  it('has not fallen when the file cuts it off while it is loud', () => {
    const t = shotTrims(shot(0.2, 2, 1, true), SR);
    expect(t.tail).toBeCloseTo(2.2, 1);
    expect(t.fall).toBeLessThan(10);
  });

  it('has not fallen when it is cut off at -33 dB and the file is padded after it', () => {
    // A bell still ringing 33 dB under its strike when the take ends, then 40 ms of zeros, or a
    // 15 ms fade and 10 ms of zeros as an AAC encoder leaves it: the fall is read where the ring
    // stops, not in the padding.
    const ring = shot(0.1, 2, 2 / Math.log(Math.pow(10, 33 / 20)));
    const padded = new Float32Array(ring.length + Math.round(0.04 * SR));
    padded.set(ring);
    const fade = Math.round(0.015 * SR);
    const encoded = new Float32Array(ring.length + fade + Math.round(0.01 * SR));
    encoded.set(ring);
    for (let i = 0; i < fade; i++) encoded[ring.length + i] = ring[ring.length - fade + i]! * (1 - i / fade);
    for (const x of [ring, padded, encoded]) {
      const t = shotTrims(x, SR);
      expect(t.fall).toBeGreaterThan(25);
      expect(t.fall).toBeLessThan(40);
    }
  });

  it('is analyzed with its trims, fall, median frequency and momentary level', () => {
    const a = analyzeSound(shot(0.3, 3, 0.2), SR, 'shot');
    expect(a.tail - a.lead).toBeGreaterThan(1.2);
    expect(a.fall).toBeGreaterThan(40);
    expect(a.median).toBeGreaterThan(4000);
    expect(a.level).toBeLessThan(-5);
  });
});

describe('a bed', () => {
  it('is matched by its loudest 400 ms when sparse (strikes and calls with pauses), else integrated', () => {
    expect(measureOf('bed', 'anvil')).toBe('momentary');
    expect(measureOf('bed', 'owl')).toBe('momentary');
    expect(measureOf('bed', 'rain')).toBe('integrated');
    expect(measureOf('shot', 'bell')).toBe('momentary');
    // A strike every 4 s over the forge's quiet crackle: the loudest 400 ms is well over the
    // integrated level (pure silence between would be gated out of the integrated level).
    const strikes = noise(12, -30, 5);
    const burst = noise(0.2, -12);
    for (let s = 0; s < 12; s += 4) strikes.set(burst, s * SR);
    const momentary = analyzeSound(strikes, SR, 'bed', 'momentary').level;
    const integrated = analyzeSound(strikes, SR, 'bed').level;
    expect(momentary).toBeCloseTo(Math.round(momentaryMax(strikes, SR) * 100) / 100, 2);
    expect(integrated).toBeCloseTo(Math.round(integratedLufs(strikes, SR) * 100) / 100, 2);
    expect(momentary - integrated).toBeGreaterThan(3);
  });

  it('is judged for quiet stretches as it plays, after its gain', () => {
    // A soft rustle at -56 dBFS reads as silence in the file, and as a bed once brought up 20 dB.
    const x = noise(10, -56);
    const a = analyzeSound(x, SR, 'bed');
    expect(bedSilence(x, SR, 1, 0, 10)).toBeGreaterThan(5);
    expect(bedSilence(x, SR, 10, 0, 10)).toBe(0);
    expect(a.silence).toBeGreaterThan(5);
  });

  it('gets loop points half a second inside its trims and its longest quiet stretch', () => {
    const x = noise(30, -35);
    // A 3 s hole in the middle.
    x.fill(0, 12 * SR, 15 * SR);
    const a = analyzeSound(x, SR, 'bed');
    expect(a.loopStart).toBeCloseTo(a.lead + 0.5, 2);
    expect(a.loopEnd).toBeCloseTo(a.tail - 0.5, 2);
    expect(a.silence).toBeGreaterThanOrEqual(2.9);
    expect(a.silence).toBeLessThan(3.2);
  });
});

describe('the same kind of sound', () => {
  const lowpass = (x: Float32Array): Float32Array => {
    const y = new Float32Array(x.length);
    let s = 0;
    for (let i = 0; i < x.length; i++) {
      s += (x[i]! - s) * 0.02;
      y[i] = s;
    }
    return y;
  };

  it('tells a low rumble from a high chirp by the median frequency', () => {
    const rumble = medianFrequency(lowpass(noise(6, -20)), SR);
    const chirp = medianFrequency(sine(6, 4200, -30), SR);
    expect(rumble).toBeLessThan(400);
    expect(Math.abs(chirp - 4200)).toBeLessThan(60);
  });

  it('fails a wind take for the crickets (band 2500 to 12000 Hz) and passes a chirping one', () => {
    const sound = (median: number): SoundGateInput => ({
      engineGain: 1,
      sparse: false,
      playSeconds: 0,
      fall: 0,
      median,
      band: [2500, 12000],
    });
    const g = (median: number) => failed(evaluateGates(bedInput(sound(median))));
    expect(g(medianFrequency(lowpass(noise(6, -20)), SR))).toContain('sameKind');
    expect(g(medianFrequency(sine(6, 4200, -30), SR))).not.toContain('sameKind');
    // No band asked: the gate does not apply.
    const none = evaluateGates(bedInput({ ...sound(100), band: undefined }));
    expect(none.sameKind!.pass).toBeNull();
  });
});

function bedInput(sound: SoundGateInput, over: Partial<GateInput> = {}): GateInput {
  const a = analyzeSound(noise(30, -30), SR, 'bed');
  return {
    kind: 'bed',
    pcm: soundPcm(a),
    bpm: 0,
    hasCuts: false,
    hasOutro: false,
    requestedSeconds: 30,
    lufs: a.level,
    truePeak: -12,
    gain: 1,
    target: a.level,
    clipped: 0,
    sound,
    ...over,
  };
}

describe('the gates for a sound', () => {
  const ok: SoundGateInput = {
    engineGain: 1,
    sparse: false,
    playSeconds: 3,
    fall: 55,
    median: 3000,
    band: [1000, 8000],
  };

  it('passes a good bed', () => {
    expect(failed(evaluateGates(bedInput(ok)))).toEqual([]);
  });

  it("judges a bed's peak against 0 dBTP and a shot's against -1", () => {
    const base = bedInput(ok, { truePeak: -0.5, gain: 1 });
    expect(failed(evaluateGates(base))).not.toContain('truePeak');
    expect(failed(evaluateGates({ ...base, truePeak: 0.5 }))).toContain('truePeak');
    expect(failed(evaluateGates({ ...base, kind: 'shot' }))).toContain('truePeak');
  });

  it('wants a bed within 10% of its length, loudness within 1 LU, and no gap over 2 s (6 s if sparse)', () => {
    expect(failed(evaluateGates(bedInput(ok, { requestedSeconds: 40 })))).toContain('length');
    const base = bedInput(ok);
    expect(failed(evaluateGates({ ...base, lufs: base.lufs - 2 }))).toContain('loudness');
    const gappy = { ...base, pcm: { ...base.pcm, silence: 3 } };
    expect(failed(evaluateGates(gappy))).toContain('silence');
    expect(failed(evaluateGates({ ...gappy, sound: { ...ok, sparse: true } }))).not.toContain('silence');
    expect(
      failed(evaluateGates({ ...gappy, pcm: { ...gappy.pcm, silence: 7 }, sound: { ...ok, sparse: true } })),
    ).toContain('silence');
  });

  it('lets a bed whose peaks cap its gain sit up to 2 LU under its target, and no other', () => {
    // Rain: its drops cap the gain at 0 dBTP, 1.5 LU short of the synth's loudness.
    const base = bedInput(ok);
    const capped = { ...base, lufs: base.lufs - 1.5, truePeak: -0.001 };
    expect(failed(evaluateGates(capped))).not.toContain('loudness');
    expect(failed(evaluateGates({ ...capped, lufs: base.lufs - 2.5 }))).toContain('loudness');
    // Not capped (its peak is well under the ceiling): the 1 LU rule holds.
    expect(failed(evaluateGates({ ...capped, truePeak: -3 }))).toContain('loudness');
    // Capped but over its target: no allowance that way.
    expect(failed(evaluateGates({ ...capped, lufs: base.lufs + 1.5 }))).toContain('loudness');
    // A shot gets no allowance.
    expect(failed(evaluateGates({ ...capped, kind: 'shot' }))).toContain('loudness');
  });

  it("judges a shot's peak with the engine's own gain and wants it 0.3 to 8 s and falling away", () => {
    const base: GateInput = { ...bedInput(ok), kind: 'shot', truePeak: -2, gain: 1.2 };
    // -2 dBTP + 1.6 dB of gain is -0.4 over the ceiling at unity, and -8 dBTP under the bell's 0.8.
    expect(failed(evaluateGates({ ...base, sound: { ...ok, engineGain: 1 } }))).toContain('truePeak');
    expect(failed(evaluateGates({ ...base, sound: { ...ok, engineGain: 0.8 } }))).not.toContain('truePeak');
    expect(failed(evaluateGates({ ...base, sound: { ...ok, playSeconds: 0.2 } }))).toContain('length');
    expect(failed(evaluateGates({ ...base, sound: { ...ok, playSeconds: 9 } }))).toContain('length');
    expect(failed(evaluateGates({ ...base, sound: { ...ok, fall: 20 } }))).toContain('ending');
    expect(failed(evaluateGates({ ...base, clipped: 3 }))).toContain('clipping');
  });
});

describe('the synth sounds they stand in for', () => {
  it('renders and measures one bed and one cue, and knows the engine gain of each shot', () => {
    for (const [kind, id] of [
      ['bed', 'hearth'],
      ['shot', 'bell'],
    ] as const) {
      const r = synthReference(kind, id);
      expect(Number.isFinite(r.level), id).toBe(true);
    }
    const untuned = CUE_IDS.filter((id) => !TUNED_CUES.has(id));
    // The bell, the horn and the thunder are the loudest; cards, pins and pencils lie under everything else.
    for (const id of untuned) {
      expect(shotGain(id), id).toBeGreaterThanOrEqual(0.05);
      expect(shotGain(id), id).toBeLessThanOrEqual(0.8);
    }
    for (const id of ['bell', 'raid-horn', 'thunder'] as const) expect(shotGain(id), id).toBe(0.8);
    for (const id of ['card-lift', 'pencil', 'pin'] as const) expect(shotGain(id), id).toBeLessThan(0.3);
    expect(AMBIENCE_IDS).toHaveLength(14);
    expect([...SPARSE_BEDS].every((id) => (AMBIENCE_IDS as readonly string[]).includes(id))).toBe(true);
  });
});
