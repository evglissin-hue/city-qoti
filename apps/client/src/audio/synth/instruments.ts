// The band (C5G), synthesized with care for how real instruments make their sound:
// - a nylon guitar and an upright bass: tuned plucked strings (Karplus-Strong with a fractional
//   delay, so every note is in tune) with the pluck point, a soft fingertip and a wooden body;
// - a felt piano: up to 24 stretched partials per note from a hammer's spectrum, two strings a
//   hair apart for the slow beating, and the double decay (a quick fall, then a long ring);
// - an electric piano: two-operator FM (the warm tone and the bell of the tine);
// - mallets (marimba, vibraphone, celesta, glockenspiel, kalimba): struck bars, modal partials;
// - a flute with breath (and a clarinet, its odd harmonics), a harp, soft strings for pads;
//   brushes, a ride, a shaker, a soft kick and a rim click.
// Each note renders once (per loudness layer) into a Float32Array; the engine caches it. The
// instruments with recordings (audio/sampler.ts) play those instead; these stand in when a
// recording cannot load, and for the cues.
import {
  Biquad,
  OnePole,
  Partial,
  RENDER_RATE,
  TunedString,
  attack,
  dcBlock,
  fadeEdges,
  midiToHz,
  noise,
  normalize,
  seeded,
  t60Per,
} from './dsp';

export type Instrument =
  | 'accordion'
  | 'bass'
  | 'brush'
  | 'celesta'
  | 'clap'
  | 'clarinet'
  | 'drum'
  | 'epiano'
  | 'fiddle'
  | 'flute'
  | 'glock'
  | 'guitar'
  | 'harp'
  | 'kalimba'
  | 'kick'
  | 'marimba'
  | 'piano'
  | 'ride'
  | 'rim'
  | 'shaker'
  | 'strings'
  | 'tambourine'
  | 'vibes';

export const INSTRUMENTS: readonly Instrument[] = [
  'accordion',
  'bass',
  'brush',
  'celesta',
  'clap',
  'clarinet',
  'drum',
  'epiano',
  'fiddle',
  'flute',
  'glock',
  'guitar',
  'harp',
  'kalimba',
  'kick',
  'marimba',
  'piano',
  'ride',
  'rim',
  'shaker',
  'strings',
  'tambourine',
  'vibes',
];

/** Instruments with no pitch (the midi number picks a variation). */
export const UNPITCHED: ReadonlySet<Instrument> = new Set([
  'brush',
  'clap',
  'drum',
  'kick',
  'ride',
  'rim',
  'shaker',
  'tambourine',
]);

/** How a note ends: sustained instruments are held and released; struck ones ring out. */
export const SUSTAINED: ReadonlySet<Instrument> = new Set([
  'accordion',
  'clarinet',
  'fiddle',
  'flute',
  'strings',
]);

/** Seconds a note's buffer lasts at this pitch (high notes ring shorter). */
export function noteSeconds(inst: Instrument, midi: number): number {
  const hi = Math.max(0, Math.min(1, (midi - 48) / 40));
  switch (inst) {
    case 'accordion':
    case 'fiddle':
      return 3;
    case 'clap':
      return 0.3;
    case 'drum':
      return 0.45;
    case 'tambourine':
      return 0.5;
    case 'piano':
      return 4.2 - 2.2 * hi;
    case 'guitar':
      return 3 - 1.2 * hi;
    case 'harp':
      return 4 - 1.5 * hi;
    case 'bass':
      return 2.2;
    case 'epiano':
      return 3.2 - 1.2 * hi;
    case 'vibes':
      return 3.5;
    case 'marimba':
      return 1.4 - 0.6 * hi;
    case 'celesta':
    case 'glock':
      return 2.4;
    case 'kalimba':
      return 2;
    case 'clarinet':
    case 'flute':
      return 3.2;
    case 'strings':
      return 5;
    case 'brush':
      return 0.5;
    case 'kick':
      return 0.4;
    case 'rim':
      return 0.12;
    case 'ride':
      return 1.6;
    case 'shaker':
      return 0.18;
  }
}

const len = (s: number): number => Math.floor(s * RENDER_RATE);

// --- Plucked strings ------------------------------------------------------------------------------

/** A finger's pluck: noise, softened by the fingertip, with the pluck point's comb notch. */
function pluckBurst(period: number, soft: number, position: number, seed: number): Float32Array {
  const rand = seeded(seed);
  const out = new Float32Array(period);
  const lp = new OnePole(800 + (1 - soft) * 6000);
  for (let i = 0; i < period; i++) out[i] = lp.run(noise(rand));
  // Plucking a fraction `position` along the string cancels the harmonics with a node there.
  const d = Math.max(1, Math.round(period * position));
  const combed = new Float32Array(period);
  for (let i = 0; i < period; i++) combed[i] = out[i]! - (i >= d ? out[i - d]! : 0) * 0.9;
  let mean = 0;
  for (const v of combed) mean += v / period;
  for (let i = 0; i < period; i++) combed[i] = combed[i]! - mean;
  return combed;
}

function guitar(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('guitar', midi));
  const out = new Float32Array(n);
  const t60 = 3.4 * Math.pow(220 / f, 0.35);
  // Two strings a hair apart would be a twelve-string; one string, slightly detuned body modes.
  const s = new TunedString(f, t60, 0.55 + layer * 0.2);
  s.excite(pluckBurst(s.period + 2, layer ? 0.45 : 0.7, 0.18, midi * 31 + layer));
  // The wooden body: air resonance near 100 Hz and top plate modes around 200 and 400.
  const air = new Biquad('peak', 105, 4, 5);
  const top = new Biquad('peak', 215, 3, 3);
  const plate = new Biquad('peak', 430, 2.5, 2);
  const nylon = new Biquad('lowpass', 4200 + layer * 1800, 0.6);
  for (let i = 0; i < n; i++) out[i] = nylon.run(plate.run(top.run(air.run(s.run()))));
  return fadeEdges(dcBlock(normalize(out, 0.8)), 0.001, 0.08);
}

/** A harp string: a brighter, longer pluck than the guitar's, with a soundboard and no nylon. */
function harp(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('harp', midi));
  const out = new Float32Array(n);
  const s = new TunedString(f, 4.5 * Math.pow(220 / f, 0.3), 0.7 + layer * 0.15);
  s.excite(pluckBurst(s.period + 2, layer ? 0.5 : 0.65, 0.5, midi * 29 + layer));
  const board = new Biquad('peak', 260, 1.5, 3);
  const tone = new Biquad('lowpass', 3600 + layer * 1400, 0.6);
  for (let i = 0; i < n; i++) out[i] = tone.run(board.run(s.run()));
  return fadeEdges(dcBlock(normalize(out, 0.8)), 0.001, 0.1);
}

function bass(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('bass', midi));
  const out = new Float32Array(n);
  const s = new TunedString(f, 1.8 * Math.pow(55 / f, 0.25), 0.25 + layer * 0.15);
  s.excite(pluckBurst(s.period + 2, 0.85, 0.3, midi * 17 + layer));
  // The finger's thump against the fingerboard, and the big body's warmth.
  const thump = new Partial(f, 0.35, t60Per(0.12));
  const body = new Biquad('peak', 90, 2, 4);
  const lp = new Biquad('lowpass', 1100 + layer * 500, 0.7);
  for (let i = 0; i < n; i++) out[i] = lp.run(body.run(s.run() + thump.run() * attack(i, 0.004)));
  return fadeEdges(dcBlock(normalize(out, 0.85)), 0.002, 0.1);
}

// --- Piano ----------------------------------------------------------------------------------------

function piano(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('piano', midi));
  const out = new Float32Array(n);
  const rand = seeded(midi * 13 + layer);
  // Stiffness stretches the partials, more in the treble.
  const B = Math.min(0.004, 0.00012 * Math.exp(0.055 * (midi - 33)));
  // The felt hammer is a lowpass on the string's spectrum; a harder blow opens it.
  const hammerHz = (layer ? 4200 : 2600) * Math.pow(f / 262, 0.35);
  const ceiling = layer ? 12000 : 9000;
  const parts: Partial[] = [];
  const detune = 0.0006 + rand() * 0.0005;
  // Tuned so the partials that set the pitch we hear (more of them on low notes) sit on the note.
  const kRef2 = Math.max(10, Math.min(80, 5000 / f));
  const tuning = 1 / Math.sqrt(1 + kRef2 * B);
  for (let k = 1; k <= 18; k++) {
    const fk = f * k * Math.sqrt(1 + B * k * k) * tuning;
    if (fk > Math.min(ceiling, RENDER_RATE * 0.45)) break;
    // The hammer strikes about an eighth of the way along: the 8th, 16th... partials go quiet.
    const strike = Math.abs(Math.sin((Math.PI * k) / 8.3));
    const amp = (strike * 0.85 + 0.15) / Math.pow(k, 0.6) / (1 + (fk / hammerHz) ** 2);
    // Two decays: a quick prompt sound, then the long aftersound, both shorter up high.
    const reg = Math.pow(220 / f, 0.45);
    const long = (7 * reg) / (1 + 0.18 * (k - 1));
    const quick = long / 5;
    const phase = rand() * 6.28;
    parts.push(new Partial(fk, amp * 0.55, t60Per(quick), phase));
    parts.push(new Partial(fk * (1 + detune), amp * 0.45, t60Per(long), phase + 1));
    // The third string's slow beating matters only where it can be heard, in the low partials.
    if (k <= 5) parts.push(new Partial(fk * (1 - detune * 0.7), amp * 0.15, t60Per(long * 0.9), phase + 2));
  }
  const hammer = new Biquad('bandpass', Math.min(3500, f * 3), 0.7);
  const board = new Biquad('peak', 180, 1.5, 2);
  const tone = new Biquad('lowpass', Math.min(13000, f * (layer ? 16 : 10) + 2500), 0.6);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const p of parts) s += p.run();
    const knock = i < 220 ? hammer.run(noise(rand)) * (1 - i / 220) * (layer ? 0.2 : 0.08) : 0;
    out[i] = tone.run(board.run(s * attack(i, 0.0025) + knock));
  }
  return fadeEdges(dcBlock(normalize(out, 0.75)), 0.001, 0.1);
}

// --- Electric piano -------------------------------------------------------------------------------

function epiano(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('epiano', midi));
  const out = new Float32Array(n);
  const w = (2 * Math.PI * f) / RENDER_RATE;
  const decay = 2.2 * Math.pow(220 / f, 0.4);
  const idx = layer ? 1.6 : 0.9;
  let pc = 0;
  let pm = 0;
  let pt = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    const env = Math.exp(-t / decay) * attack(i, 0.002);
    // The warm body: carrier at the note, modulator at the note, index falling with time.
    const index = idx * Math.exp(-t / 0.5) + 0.25;
    const m = Math.sin(pm) * index;
    const body = Math.sin(pc + m);
    // The tine's bell: a high modulator ratio that fades within a fraction of a second.
    const tine = Math.sin(pc + Math.sin(pt) * (layer ? 1.2 : 0.6) * Math.exp(-t / 0.08)) - Math.sin(pc);
    out[i] = (body + tine * 0.6) * env;
    pc += w;
    pm += w;
    pt += w * 14;
  }
  return fadeEdges(dcBlock(normalize(out, 0.7)), 0.001, 0.1);
}

// --- Mallets --------------------------------------------------------------------------------------

/** A struck bar: modal partials [ratio, amplitude, seconds to fall 60 dB] and a mallet tap. */
function bar(
  midi: number,
  layer: number,
  modes: [number, number, number][],
  seconds: number,
  malletHz: number,
  tremolo = 0,
): Float32Array {
  const f = midiToHz(midi);
  const n = len(seconds);
  const out = new Float32Array(n);
  const rand = seeded(midi * 7 + layer + modes.length * 101);
  const reg = Math.pow(440 / f, 0.3);
  const parts = modes
    .filter(([r]) => f * r < RENDER_RATE * 0.45)
    .map(
      ([r, a, t], k) => new Partial(f * r, a * (k === 0 || layer ? 1 : 0.6), t60Per(t * reg), rand() * 6.28),
    );
  const tap = new Biquad('bandpass', malletHz, 1.2);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const p of parts) s += p.run();
    const knock = i < 120 ? tap.run(noise(rand)) * (1 - i / 120) * 0.15 : 0;
    const trem = tremolo ? 1 - tremolo * (0.5 + 0.5 * Math.sin((2 * Math.PI * 5.2 * i) / RENDER_RATE)) : 1;
    out[i] = (s * attack(i, 0.0015) + knock) * trem;
  }
  return fadeEdges(dcBlock(normalize(out, 0.7)), 0.001, 0.05);
}

const marimba = (m: number, l: number) =>
  bar(
    m,
    l,
    [
      [1, 1, 0.9],
      [3.99, 0.22, 0.25],
      [10.7, 0.05, 0.08],
    ],
    noteSeconds('marimba', m),
    900,
  );
const vibes = (m: number, l: number) =>
  bar(
    m,
    l,
    [
      [1, 1, 3.2],
      [3.98, 0.18, 0.9],
      [10.2, 0.04, 0.2],
    ],
    noteSeconds('vibes', m),
    2500,
    0.22,
  );
const celesta = (m: number, l: number) =>
  bar(
    m,
    l,
    [
      [1, 1, 1.8],
      [3.0, 0.2, 0.45],
      [4.1, 0.08, 0.2],
      [6.1, 0.03, 0.1],
    ],
    noteSeconds('celesta', m),
    3000,
  );
const glock = (m: number, l: number) =>
  bar(
    m,
    l,
    [
      [1, 1, 2.2],
      [2.71, 0.16, 0.6],
      [5.15, 0.05, 0.25],
      [8.43, 0.02, 0.12],
    ],
    noteSeconds('glock', m),
    2800,
  );
const kalimba = (m: number, l: number) =>
  bar(
    m,
    l,
    [
      [1, 1, 1.5],
      [5.8, 0.18, 0.15],
      [6.6, 0.06, 0.1],
    ],
    noteSeconds('kalimba', m),
    1800,
  );

// --- Flute and strings ----------------------------------------------------------------------------

/** A flute's harmonics fall away smoothly; a clarinet's closed pipe favors the odd ones. */
const WIND_HARMONICS = {
  clarinet: [1, 0.06, 0.5, 0.05, 0.24, 0.04, 0.1],
  flute: [1, 0.42, 0.16, 0.08, 0.03],
};

function flute(midi: number, layer: number, kind: 'clarinet' | 'flute' = 'flute'): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds(kind, midi));
  const out = new Float32Array(n);
  const rand = seeded(midi * 3 + layer);
  const breath = new Biquad('bandpass', f * 2, 3);
  const chiff = new Biquad('bandpass', f * 3, 2);
  const harm = WIND_HARMONICS[kind];
  const ph = harm.map(() => rand() * 6.28);
  const w = (2 * Math.PI * f) / RENDER_RATE;
  let vib = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    // Vibrato blooms after the note settles, as players do.
    const depth = 0.004 * Math.min(1, Math.max(0, (t - 0.35) / 0.5));
    vib += (2 * Math.PI * 5) / RENDER_RATE;
    const bend = 1 + depth * Math.sin(vib);
    let s = 0;
    for (let h = 0; h < harm.length; h++) {
      ph[h] = ph[h]! + w * (h + 1) * bend;
      s += Math.sin(ph[h]!) * harm[h]!;
    }
    const swell = Math.min(1, t / 0.07) * (0.92 + 0.08 * Math.sin(t * 2.1));
    const air = breath.run(noise(rand)) * (kind === 'flute' ? 0.12 : 0.04);
    const start = t < 0.06 ? chiff.run(noise(rand)) * (1 - t / 0.06) * 0.35 : 0;
    out[i] = (s * swell + air * swell + start) * (layer ? 1 : 0.8);
  }
  return fadeEdges(dcBlock(normalize(out, 0.7)), 0.002, 0.15);
}

function strings(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('strings', midi));
  const out = new Float32Array(n);
  const rand = seeded(midi * 5 + layer);
  // Three players a few cents apart, each a soft sawtooth (harmonics falling as 1/k).
  const voices = [-0.0035, 0, 0.004].map((d) => {
    const parts: Partial[] = [];
    for (let k = 1; k <= 10 && f * k < 5000; k++)
      parts.push(new Partial(f * k * (1 + d), 1 / k, 1, rand() * 6.28));
    return parts;
  });
  const lp = new Biquad('lowpass', 1800 + layer * 900, 0.6);
  const body = new Biquad('peak', 500, 1, 2);
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    let s = 0;
    for (const v of voices) for (const p of v) s += p.run();
    const env = Math.min(1, t / 0.45);
    out[i] = body.run(lp.run(s)) * env;
  }
  return fadeEdges(dcBlock(normalize(out, 0.6)), 0.002, 0.3);
}

// --- Drums ----------------------------------------------------------------------------------------

function brush(variant: number): Float32Array {
  const rand = seeded(variant * 101);
  const n = len(noteSeconds('brush', 0));
  const out = new Float32Array(n);
  const bp = new Biquad('bandpass', 4200 + variant * 300, 0.7);
  const hp = new Biquad('highpass', 1500);
  const skin = new Partial(185 + variant * 4, 0.25, t60Per(0.12));
  // A swish: wires drawn across the head, then the tap.
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    const swish = Math.min(1, t / 0.03) * Math.exp(-t / 0.09);
    out[i] = hp.run(bp.run(noise(rand))) * swish + skin.run() * Math.exp(-t / 0.05);
  }
  return fadeEdges(normalize(out, 0.6), 0.002, 0.05);
}

function ride(variant: number): Float32Array {
  const rand = seeded(variant * 211);
  const n = len(noteSeconds('ride', 0));
  const out = new Float32Array(n);
  // A cymbal's shimmer: many inharmonic partials, plus the stick's ping.
  const ratios = [1, 1.47, 1.83, 2.31, 2.76, 3.39, 4.03, 4.71];
  const base = 410 + variant * 9;
  const parts = ratios.map(
    (r, k) => new Partial(base * r * 2.2, 0.3 / (1 + k * 0.3), t60Per(1.3 - k * 0.1), rand() * 6.28),
  );
  const hp = new Biquad('highpass', 2500);
  const ping = new Partial(base * 7.1, 0.25, t60Per(0.25));
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const p of parts) s += p.run();
    const wash = noise(rand) * 0.15 * Math.exp(-i / (0.4 * RENDER_RATE));
    out[i] = hp.run(s + wash) + ping.run();
  }
  return fadeEdges(normalize(out, 0.5), 0.001, 0.1);
}

function shaker(variant: number): Float32Array {
  const rand = seeded(variant * 307);
  const n = len(noteSeconds('shaker', 0));
  const out = new Float32Array(n);
  const bp = new Biquad('bandpass', 7000 + variant * 400, 1.2);
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    const env = Math.min(1, t / 0.015) * Math.exp(-t / 0.04);
    out[i] = bp.run(noise(rand)) * env;
  }
  return fadeEdges(normalize(out, 0.5), 0.001, 0.02);
}

/** A soft kick: a sine that drops from 110 to 45 Hz in a quarter second. Gentle, not a club. */
function kick(): Float32Array {
  const n = len(noteSeconds('kick', 0));
  const out = new Float32Array(n);
  const lp = new Biquad('lowpass', 900);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    const f = 45 + 65 * Math.exp(-t / 0.05);
    phase += (2 * Math.PI * f) / RENDER_RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.09);
    out[i] = lp.run(Math.sin(phase) * env);
  }
  return fadeEdges(normalize(out, 0.55), 0.002, 0.05);
}

/** A rim click: a short burst of noise through a narrow band near 1.8 kHz, with a woody tick. */
function rim(variant: number): Float32Array {
  const rand = seeded(variant * 401);
  const n = len(noteSeconds('rim', 0));
  const out = new Float32Array(n);
  const bp = new Biquad('bandpass', 1600 + variant * 100, 2.5);
  const tick = new Partial(820 + variant * 20, 0.3, t60Per(0.04));
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    const env = Math.min(1, t / 0.0015) * Math.exp(-t / 0.014);
    out[i] = bp.run(noise(rand)) * env + tick.run() * Math.exp(-t / 0.02);
  }
  return fadeEdges(normalize(out, 0.5), 0.0005, 0.02);
}

// --- The festival band (P4G): accordion, fiddle, frame drum, tambourine, hand claps ----------------

/** A squeezebox: two reeds a few cents apart (the musette beat), a bellows' swell, a boxy body. */
function accordion(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('accordion', midi));
  const out = new Float32Array(n);
  const rand = seeded(midi * 19 + layer);
  const reeds = [-0.0028, 0.0028].map((d) => {
    const parts: Partial[] = [];
    // A free reed is rich and buzzy: the harmonics fall slowly, the evens a little behind the odds.
    for (let k = 1; k <= 14 && f * k < 6500; k++)
      parts.push(new Partial(f * k * (1 + d), (k % 2 ? 1 : 0.7) / Math.pow(k, 0.85), 1, rand() * 6.28));
    return parts;
  });
  const lp = new Biquad('lowpass', 2300 + layer * 1100, 0.7);
  const box = new Biquad('peak', 700, 1.2, 3);
  const air = new Biquad('bandpass', 2600, 1.5);
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    let s = 0;
    for (const r of reeds) for (const p of r) s += p.run();
    // The bellows: the note speaks in a few hundredths of a second, then swells a little.
    const env = Math.min(1, t / 0.035) * (0.9 + 0.1 * Math.min(1, t / 0.4));
    const puff = t < 0.05 ? air.run(noise(rand)) * (1 - t / 0.05) * 0.25 : 0;
    out[i] = (box.run(lp.run(s)) + puff) * env;
  }
  return fadeEdges(dcBlock(normalize(out, 0.6)), 0.002, 0.08);
}

/** A bowed fiddle: a bright sawtooth through a violin's body, rosin on the attack, a late vibrato. */
function fiddle(midi: number, layer: number): Float32Array {
  const f = midiToHz(midi);
  const n = len(noteSeconds('fiddle', midi));
  const out = new Float32Array(n);
  const rand = seeded(midi * 23 + layer);
  const harm: number[] = [];
  const phase: number[] = [];
  for (let k = 1; k <= 16 && f * k < 7000; k++) {
    harm.push(1 / Math.pow(k, 1.05));
    phase.push(rand() * 6.28);
  }
  // The body: the air and wood resonances near 290 and 520 Hz, the bridge's hill around 2.6 kHz.
  const air = new Biquad('peak', 290, 3, 4);
  const wood = new Biquad('peak', 520, 3, 3);
  const hill = new Biquad('peak', 2600, 1.6, 3);
  const lp = new Biquad('lowpass', 3600 + layer * 1500, 0.6);
  const scratch = new Biquad('bandpass', 3200, 1.1);
  const w = (2 * Math.PI * f) / RENDER_RATE;
  let vib = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    vib += (2 * Math.PI * 5.6) / RENDER_RATE;
    const depth = 0.005 * Math.min(1, Math.max(0, (t - 0.25) / 0.4));
    const bend = 1 + depth * Math.sin(vib);
    let s = 0;
    for (let h = 0; h < harm.length; h++) {
      phase[h] = phase[h]! + w * (h + 1) * bend;
      s += Math.sin(phase[h]!) * harm[h]!;
    }
    // A bow takes a moment to grip: a scratch of rosin, then a steady draw with a little bow noise.
    const grip = Math.min(1, t / 0.04);
    const rosin =
      t < 0.05 ? scratch.run(noise(rand)) * (1 - t / 0.05) * 0.5 : scratch.run(noise(rand)) * 0.03;
    out[i] = lp.run(hill.run(wood.run(air.run(s)))) * grip + rosin * 0.4;
  }
  return fadeEdges(dcBlock(normalize(out, 0.6)), 0.002, 0.1);
}

/**
 * A frame drum: 1 the centre (a low thump that falls in pitch, with the skin's slap), 2 the edge (a
 * higher, drier tone), 3 a ghost tap, 4 a rolled hit (the thump twice, close).
 */
function drum(variant: number): Float32Array {
  const rand = seeded(variant * 509);
  const n = len(noteSeconds('drum', 0));
  const out = new Float32Array(n);
  const skin = new Biquad('bandpass', variant === 2 ? 2400 : 1500, 1.1);
  const base = variant === 2 ? 170 : variant === 3 ? 120 : 82;
  const fall = variant === 2 ? 0.03 : 0.05;
  const hits = variant === 4 ? [0, 0.045] : [0];
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    let s = 0;
    for (const [h, at] of hits.entries()) {
      const u = t - at;
      if (u < 0) continue;
      const f = base * (0.72 + 0.28 * Math.exp(-u / fall));
      if (h === 0) phase += (2 * Math.PI * f) / RENDER_RATE;
      const decay = variant === 2 ? 0.07 : variant === 3 ? 0.06 : 0.13;
      s += Math.sin(h === 0 ? phase : phase * 1.01) * Math.exp(-u / decay) * Math.min(1, u / 0.002);
    }
    const slap = Math.exp(-t / (variant === 2 ? 0.02 : 0.012)) * (variant === 3 ? 0.18 : 0.45);
    out[i] = s * (variant === 3 ? 0.5 : 1) + skin.run(noise(rand)) * slap;
  }
  return fadeEdges(normalize(out, 0.7), 0.001, 0.06);
}

/** A tambourine: 1 a shake (jingles in a burst that rattles to a stop), 2 a tap, 3 a soft shake. */
function tambourine(variant: number): Float32Array {
  const rand = seeded(variant * 613);
  const n = len(noteSeconds('tambourine', 0));
  const out = new Float32Array(n);
  const jingles = [5200, 6100, 7300, 8400, 9500].map(
    (hz, k) => new Partial(hz * (1 + rand() * 0.03), 0.18, t60Per(0.16 + 0.03 * k), rand() * 6.28),
  );
  const hp = new Biquad('highpass', 3800);
  const bp = new Biquad('bandpass', 7000, 0.9);
  for (let i = 0; i < n; i++) {
    const t = i / RENDER_RATE;
    let s = 0;
    for (const j of jingles) s += j.run();
    const rattle = variant === 2 ? Math.exp(-t / 0.03) : Math.min(1, t / 0.012) * Math.exp(-t / 0.11);
    // A shake is a handful of little strikes spread over a tenth of a second.
    const strikes = variant === 2 ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(t * 150));
    out[i] = hp.run(bp.run(noise(rand)) * rattle * strikes * 0.9 + s * rattle * (variant === 3 ? 0.5 : 1));
  }
  return fadeEdges(normalize(out, 0.5), 0.001, 0.08);
}

/** Hands clapping: a few pairs of palms a few milliseconds apart, so it is a crowd's clap, not one's. */
function clap(variant: number): Float32Array {
  const rand = seeded(variant * 727);
  const n = len(noteSeconds('clap', 0));
  const out = new Float32Array(n);
  const hands = 3 + variant;
  const body = new Biquad('bandpass', 1250, 1.2);
  const snap = new Biquad('bandpass', 2600, 1.4);
  const at = Array.from({ length: hands }, () => Math.floor(rand() * 0.022 * RENDER_RATE));
  const level = Array.from({ length: hands }, () => 0.5 + rand() * 0.5);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let h = 0; h < hands; h++) {
      const u = (i - at[h]!) / RENDER_RATE;
      if (u < 0) continue;
      s += noise(rand) * Math.exp(-u / 0.014) * level[h]!;
    }
    out[i] = body.run(s) + snap.run(s) * 0.5;
  }
  return fadeEdges(normalize(out, 0.5), 0.0005, 0.05);
}

/**
 * Renders one note. `layer` 0 is a soft touch and 1 a firm one (brighter, not just louder).
 * Unpitched instruments read `midi` as a variation (1 to 4).
 */
export function renderNote(inst: Instrument, midi: number, layer = 1): Float32Array {
  switch (inst) {
    case 'accordion':
      return accordion(midi, layer);
    case 'bass':
      return bass(midi, layer);
    case 'brush':
      return brush(midi);
    case 'celesta':
      return celesta(midi, layer);
    case 'clap':
      return clap(midi);
    case 'clarinet':
      return flute(midi, layer, 'clarinet');
    case 'drum':
      return drum(midi);
    case 'epiano':
      return epiano(midi, layer);
    case 'fiddle':
      return fiddle(midi, layer);
    case 'flute':
      return flute(midi, layer);
    case 'glock':
      return glock(midi, layer);
    case 'guitar':
      return guitar(midi, layer);
    case 'harp':
      return harp(midi, layer);
    case 'kalimba':
      return kalimba(midi, layer);
    case 'kick':
      return kick();
    case 'marimba':
      return marimba(midi, layer);
    case 'piano':
      return piano(midi, layer);
    case 'ride':
      return ride(midi);
    case 'rim':
      return rim(midi);
    case 'shaker':
      return shaker(midi);
    case 'strings':
      return strings(midi, layer);
    case 'tambourine':
      return tambourine(midi);
    case 'vibes':
      return vibes(midi, layer);
  }
}

/** Mix level of each instrument, so a mezzo note on any of them sits at a similar loudness. */
export const INSTRUMENT_LEVEL: Record<Instrument, number> = {
  accordion: 0.5,
  bass: 0.95,
  brush: 1.0,
  celesta: 0.8,
  clap: 0.8,
  clarinet: 0.55,
  drum: 0.9,
  epiano: 0.75,
  fiddle: 0.45,
  flute: 0.6,
  glock: 0.6,
  guitar: 1.4,
  harp: 0.9,
  kalimba: 0.9,
  kick: 0.8,
  marimba: 0.85,
  piano: 0.9,
  ride: 0.7,
  rim: 0.7,
  shaker: 0.75,
  strings: 0.4,
  tambourine: 0.6,
  vibes: 0.7,
};

/** Seconds of release when a held note ends (a damper, a lifted finger, a bow leaving). */
export const RELEASE: Record<Instrument, number> = {
  accordion: 0.09,
  bass: 0.12,
  brush: 0.1,
  celesta: 0.6,
  clap: 0.05,
  clarinet: 0.15,
  drum: 0.08,
  epiano: 0.15,
  fiddle: 0.07,
  flute: 0.12,
  glock: 0.8,
  guitar: 0.25,
  harp: 0.6,
  kalimba: 0.5,
  kick: 0.05,
  marimba: 0.3,
  piano: 0.12,
  ride: 0.4,
  rim: 0.03,
  shaker: 0.05,
  strings: 0.6,
  tambourine: 0.1,
  vibes: 0.9,
};

/** Where each instrument sits, -1 left to 1 right (pianos also spread by pitch). */
export const INSTRUMENT_PAN: Record<Instrument, number> = {
  accordion: -0.25,
  bass: 0,
  brush: 0.3,
  celesta: 0.35,
  clap: 0.1,
  clarinet: 0.25,
  drum: -0.1,
  epiano: -0.3,
  fiddle: 0.35,
  flute: 0.3,
  glock: 0.45,
  guitar: -0.45,
  harp: -0.4,
  kalimba: 0.2,
  kick: 0,
  marimba: 0.3,
  piano: 0,
  ride: 0.4,
  rim: 0.3,
  shaker: 0.45,
  strings: -0.3,
  tambourine: 0.5,
  vibes: 0.4,
};
