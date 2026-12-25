// One-shot sounds, from the band's own instruments so they belong with the music: a soft
// marimba knock for placing, a falling hush for removing, a kalimba for finished sites, small
// clinks for coins, paper and celesta for letters, little glockenspiel arpeggios for patterns,
// achievements and the rank-up; and the larger I3 sounds: the town bell (struck bronze, its hum
// and partials), a far howl, a cheer with claps, the watch horn, skates and thunder.
// Musical cues are written in C major; the engine tunes them to the music's key as they play, and
// renders them in the mode of what is playing: the third, sixth and seventh fall a semitone in
// a minor key and the seventh in a mixolydian one, so a chime never clashes with the tune.
import type { SoundCueId } from '../api';
import { SEAL_LANDS } from '../api';
import {
  Biquad,
  Brown,
  OnePole,
  Partial,
  Pink,
  RENDER_RATE,
  attack,
  dcBlock,
  fadeEdges,
  midiToHz,
  mixInto,
  noise,
  normalize,
  seeded,
  t60Per,
} from './dsp';
import { renderNote, type Instrument } from './instruments';
import type { Rand } from '../rng';

/** Cues tuned to the music's key (the rest are noises or bells with a pitch of their own). */
export const TUNED_CUES: ReadonlySet<SoundCueId> = new Set([
  'achievement',
  'built',
  'card-turn',
  'duet-bell',
  'duet-heave',
  'duet-lamp',
  'emote',
  'letter',
  'pattern',
  'ping',
  'place',
  'rank-up',
  'remove',
]);

function buf(seconds: number): Float32Array {
  return new Float32Array(Math.floor(seconds * RENDER_RATE));
}

/** The mode a tuned cue is rendered in; major is how they are written. */
export type CueMode = 'major' | 'minor' | 'mixolydian';
let cueMode: CueMode = 'major';

/** A note written in C major, brought into a mode. */
export function inMode(midi: number, mode: CueMode): number {
  const p = ((midi % 12) + 12) % 12;
  if (mode === 'minor' && (p === 4 || p === 9 || p === 11)) return midi - 1;
  if (mode === 'mixolydian' && p === 11) return midi - 1;
  return midi;
}

/** Notes on one instrument: [midi, at seconds, gain, layer]. */
function play(inst: Instrument, notes: [number, number, number, number?][], tail: number): Float32Array {
  const end = Math.max(...notes.map(([, at]) => at)) + tail;
  const out = buf(end);
  for (const [m, at, g, layer] of notes)
    mixInto(out, renderNote(inst, inMode(m, cueMode), layer ?? 1), at, g);
  return out;
}

function sum(...parts: Float32Array[]): Float32Array {
  const out = buf(Math.max(...parts.map((p) => p.length)) / RENDER_RATE);
  for (const p of parts) for (let i = 0; i < p.length; i++) out[i] = out[i]! + p[i]!;
  return out;
}

/** A short, soft wooden knock: a damped low mode and a dry tap. */
function knock(freq: number, rand: Rand, seconds = 0.25): Float32Array {
  const out = buf(seconds);
  const modes = [
    new Partial(freq, 0.7, t60Per(0.09)),
    new Partial(freq * 2.6, 0.25, t60Per(0.05)),
    new Partial(freq * 4.3, 0.1, t60Per(0.03)),
  ];
  const tap = new Biquad('bandpass', 1800, 1.5);
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (const m of modes) s += m.run();
    out[i] = s * attack(i, 0.001) + (i < 90 ? tap.run(noise(rand)) * (1 - i / 90) * 0.35 : 0);
  }
  return out;
}

/** Paper: a few quick rustles. */
function paper(rand: Rand, seconds: number): Float32Array {
  const out = buf(seconds);
  const bp = new Biquad('bandpass', 3200, 0.8);
  const hp = new Biquad('highpass', 1200);
  let env = 0;
  let target = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 300 === 0) target = rand() < 0.5 ? rand() : 0.1;
    env += (target - env) * 0.02;
    const t = i / out.length;
    out[i] = hp.run(bp.run(noise(rand))) * env * Math.sin(Math.PI * t);
  }
  return out;
}

function remove(rand: Rand): Float32Array {
  // A soft brush-off, then two low marimba notes falling.
  const hush = buf(0.35);
  const bp = new Biquad('bandpass', 2400, 0.9);
  for (let i = 0; i < hush.length; i++) {
    const t = i / hush.length;
    if (i % 64 === 0) bp.set(2600 - t * 1800, 0.9);
    hush[i] = bp.run(noise(rand)) * Math.sin(Math.PI * t) * 0.5;
  }
  return sum(
    hush,
    play(
      'marimba',
      [
        [62, 0.03, 0.55, 0],
        [57, 0.12, 0.45, 0],
      ],
      0.6,
    ),
  );
}

function coins(rand: Rand): Float32Array {
  // Two or three small coins meeting: bright, quick inharmonic rings.
  const out = buf(0.7);
  for (let c = 0; c < 3; c++) {
    const f = 1900 + rand() * 900;
    const at = Math.floor((c * 0.075 + rand() * 0.02) * RENDER_RATE);
    const parts = [
      new Partial(f, 0.4, t60Per(0.35)),
      new Partial(f * 1.53, 0.25, t60Per(0.2)),
      new Partial(f * 2.41, 0.12, t60Per(0.12)),
    ];
    for (let i = 0; at + i < out.length; i++) {
      let s = 0;
      for (const p of parts) s += p.run();
      out[at + i] = out[at + i]! + s * 0.5 * attack(i, 0.0008);
    }
  }
  return out;
}

/** A town bell: hum, prime, minor third, fifth, nominal and their kin, struck and ringing long. */
function bell(rand: Rand): Float32Array {
  const f = midiToHz(57);
  const out = buf(5.5);
  const partials: [number, number, number][] = [
    [0.5, 0.55, 4.5],
    [1, 0.7, 3.2],
    [1.183, 0.45, 2.6],
    [1.506, 0.3, 2.1],
    [2, 0.6, 1.9],
    [2.514, 0.22, 1.2],
    [2.662, 0.18, 1.1],
    [3.011, 0.15, 0.9],
    [4.166, 0.1, 0.6],
  ];
  // Each partial is a pair a hair apart: the bell's slow warble.
  const parts = partials.flatMap(([r, a, t]) => [
    new Partial(f * r, a * 0.6, t60Per(t), rand() * 6),
    new Partial(f * r * 1.0015, a * 0.4, t60Per(t * 0.9), rand() * 6),
  ]);
  const strike = new Biquad('bandpass', 1800, 1);
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (const p of parts) s += p.run();
    out[i] = s * attack(i, 0.002) + (i < 300 ? strike.run(noise(rand)) * (1 - i / 300) * 0.3 : 0);
  }
  return out;
}

function howl(rand: Rand): Float32Array {
  // Far off and more lonesome than fierce: a voice that glides up, holds, and falls away.
  const out = buf(3.4);
  const f1 = new Biquad('bandpass', 750, 4);
  const f2 = new Biquad('bandpass', 1150, 5);
  const air = new OnePole(1600);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const glide = t < 0.5 ? 360 + (t / 0.5) * 300 : 660 - Math.min(1, (t - 0.5) / 2.6) * 190;
    const f = glide * (1 + 0.012 * Math.sin(t * 31) + 0.004 * Math.sin(t * 7.3));
    phase += f / RENDER_RATE;
    const ph = phase % 1;
    const src = Math.sin(2 * Math.PI * ph) * 0.8 + (1 - 4 * Math.abs(ph - 0.5)) * 0.3 + noise(rand) * 0.04;
    const env = Math.min(1, t / 0.3) * Math.max(0, Math.min(1, (3.4 - t) / 1.4));
    out[i] = air.run(src * 0.6 + f1.run(src) * 0.8 + f2.run(src) * 0.4) * env;
  }
  return out;
}

function cheer(rand: Rand): Float32Array {
  // A happy crowd swelling on "hey!" and "ah", and a scatter of claps. No voice holds a pitch:
  // each is noise through two vowel formants, so it is a crowd's roar and not a chord.
  const out = buf(2.6);
  const vowels: [number, number][] = [
    [730, 1090],
    [660, 1720],
    [570, 840],
  ];
  for (let v = 0; v < 18; v++) {
    const [a, b] = vowels[v % vowels.length]!;
    const f1 = new Biquad('bandpass', a * (0.9 + rand() * 0.2), 2.4);
    const f2 = new Biquad('bandpass', b * (0.9 + rand() * 0.2), 3);
    const start = rand() * 0.3;
    for (let i = 0; i < out.length; i++) {
      const t = i / RENDER_RATE - start;
      if (t < 0) continue;
      const x = noise(rand);
      const env = Math.min(1, t / 0.15) * Math.max(0, 1 - t / 2.1);
      out[i] = out[i]! + (f1.run(x) + f2.run(x) * 0.6) * env * 0.16;
    }
  }
  const clap = new Biquad('bandpass', 1300, 1.1);
  for (let c = 0; c < 40; c++) {
    const at = Math.floor((0.15 + rand() * 2.1) * RENDER_RATE);
    const g = 0.25 + rand() * 0.3;
    for (let i = 0; i < 380 && at + i < out.length; i++)
      out[at + i] = out[at + i]! + clap.run(noise(rand)) * Math.exp(-i / 70) * g;
  }
  return out;
}

function horn(): Float32Array {
  // A cow horn from the watchtower: a swell that bends up into the note, breathy and round.
  const out = buf(2.4);
  const rand = seeded(5);
  const lp = new Biquad('lowpass', 1100, 1.4);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const f = 116 * (t < 0.25 ? 0.93 + (t / 0.25) * 0.07 : 1 + 0.003 * Math.sin(t * 30));
    phase += f / RENDER_RATE;
    const ph = phase % 1;
    let s = 0;
    for (let k = 1; k <= 8; k++) s += Math.sin(2 * Math.PI * k * ph) / (k * 0.9);
    const env = Math.min(1, t / 0.35) * Math.max(0, Math.min(1, (2.4 - t) / 0.7));
    out[i] = lp.run(s + noise(rand) * 0.08) * env;
  }
  return out;
}

function skates(rand: Rand): Float32Array {
  // Two long strokes of steel on ice.
  const out = buf(1.4);
  const bp = new Biquad('bandpass', 5000, 2.5);
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    if (i % 64 === 0) bp.set(4200 + 1800 * Math.sin(t * 4.5), 2.5);
    const stroke = Math.pow(Math.sin(Math.PI * ((t * 1.45) % 1)), 2);
    out[i] = bp.run(noise(rand)) * stroke * 0.8;
  }
  return out;
}

function thunder(rand: Rand): Float32Array {
  const out = buf(4.8);
  const brown = new Brown(rand);
  const lp = new Biquad('lowpass', 160);
  const crack = new Biquad('bandpass', 1100, 0.6);
  const pink = new Pink(rand);
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const roll =
      Math.min(1, t / 0.2) * Math.exp(-t / 1.5) * (0.65 + 0.35 * Math.sin(t * 6.2 + Math.sin(t * 2.1) * 3));
    const c = t < 0.3 ? crack.run(pink.run()) * Math.exp(-t / 0.08) * 0.6 : 0;
    out[i] = lp.run(brown.run()) * roll * 1.8 + c;
  }
  return out;
}

// --- The table at the hall ---------------------------------------------------------------------------

/** A palm laid flat on old wood: a low, soft pat with the ring of the board under it. */
function hand(rand: Rand): Float32Array {
  const out = buf(0.4);
  const skin = new Biquad('lowpass', 700, 0.7);
  const board = [new Partial(128, 0.8, t60Per(0.14)), new Partial(203, 0.3, t60Per(0.09))];
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    let s = 0;
    for (const b of board) s += b.run();
    out[i] = s * attack(i, 0.004) + skin.run(noise(rand)) * Math.exp(-t / 0.018) * 0.7;
  }
  return out;
}

/**
 * The hall's stamp: lifted off its brass foot, down on warm wax, and the whole table under it. The table is
 * lower than a laptop's speakers go, so it is the brass and the wax that carry it there.
 */
function seal(rand: Rand): Float32Array {
  const out = buf(1.7);
  mixInto(out, knock(540, rand, 0.14), 0, 0.3);
  const wax = new Biquad('bandpass', 760, 0.8);
  const table = new Biquad('lowpass', 260, 0.8);
  const boards = [
    new Partial(71, 1, t60Per(0.5)),
    new Partial(118, 0.5, t60Per(0.3)),
    new Partial(177, 0.22, t60Per(0.2)),
  ];
  const from = Math.floor(SEAL_LANDS * RENDER_RATE);
  let phase = 0;
  for (let i = 0; from + i < out.length; i++) {
    const t = i / RENDER_RATE;
    phase += (2 * Math.PI * (46 + 60 * Math.exp(-t / 0.05))) / RENDER_RATE;
    let s = 0;
    for (const b of boards) s += b.run();
    out[from + i] =
      out[from + i]! +
      s * 0.6 * attack(i, 0.002) +
      Math.sin(phase) * Math.exp(-t / 0.13) * 0.9 +
      table.run(noise(rand)) * Math.exp(-t / 0.05) * 0.8 +
      // The wax gives a little after the brass has landed.
      wax.run(noise(rand)) * Math.min(1, t / 0.02) * Math.exp(-t / 0.09) * 0.95;
  }
  // The brass itself, and whatever else was standing on the table.
  mixInto(out, knock(330, rand, 0.3), SEAL_LANDS, 0.95);
  mixInto(out, knock(910, rand, 0.12), SEAL_LANDS + 0.07, 0.24);
  mixInto(out, knock(760, rand, 0.12), SEAL_LANDS + 0.15, 0.15);
  return out;
}

// --- The card table -----------------------------------------------------------------------------------

/** Card on cloth, sliding: a breath of a hush whose pitch runs from `from` to `to`, loudest at `peak` of it. */
function slide(rand: Rand, seconds: number, from: number, to: number, peak = 0.4): Float32Array {
  const out = buf(seconds);
  const bp = new Biquad('bandpass', from, 0.9);
  const lp = new Biquad('lowpass', 5200, 0.7);
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    if (i % 48 === 0) bp.set(from + (to - from) * t, 0.9);
    const env = t < peak ? t / peak : (1 - t) / (1 - peak);
    out[i] = lp.run(bp.run(noise(rand))) * env * env;
  }
  return out;
}

/** The tick of one stiff card coming off another. */
function flick(rand: Rand, hz = 2300): Float32Array {
  const out = buf(0.09);
  const bp = new Biquad('bandpass', hz, 1.3);
  const stock = new Partial(hz * 0.19, 0.5, t60Per(0.025));
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    out[i] = bp.run(noise(rand)) * Math.exp(-t / 0.008) + stock.run() * attack(i, 0.0008) * 0.5;
  }
  return out;
}

/** A card put down on a cloth with a table under it: a flat pat, and hardly any wood. */
function cardDown(rand: Rand): Float32Array {
  const out = buf(0.3);
  const cloth = new Biquad('lowpass', 520, 0.8);
  const wood = new Partial(142, 0.35, t60Per(0.09));
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    out[i] = cloth.run(noise(rand)) * Math.exp(-t / 0.028) * 1.1 + wood.run() * attack(i, 0.003);
  }
  mixInto(out, flick(rand, 1700), 0, 0.35);
  return out;
}

/** Eight cards, two at a time, round the table. */
function cardDeal(rand: Rand): Float32Array {
  const out = buf(0.95);
  for (let i = 0; i < 8; i++) {
    const at = 0.04 + i * 0.072;
    mixInto(out, slide(rand, 0.11, 1500 + (i % 2) * 500, 2600, 0.5), at, 0.7);
    mixInto(out, flick(rand, 1900 + (i % 3) * 260), at + 0.075, 0.5);
  }
  return out;
}

/** Two small piles crossing in the middle of a cloth, and squared up at the other end. */
function cardPass(rand: Rand): Float32Array {
  const out = buf(0.85);
  mixInto(out, slide(rand, 0.5, 900, 2300), 0, 0.9);
  mixInto(out, slide(rand, 0.52, 2000, 1000, 0.6), 0.08, 0.75);
  mixInto(out, flick(rand, 1800), 0.53, 0.5);
  mixInto(out, flick(rand, 2200), 0.6, 0.55);
  return out;
}

/** Both of them turned over at once, and a chord for what they come to. */
function cardTurn(rand: Rand): Float32Array {
  const turn = buf(0.4);
  mixInto(turn, slide(rand, 0.2, 1200, 3000, 0.7), 0, 0.7);
  mixInto(turn, slide(rand, 0.2, 1400, 3300, 0.7), 0.05, 0.6);
  mixInto(turn, cardDown(rand), 0.22, 0.8);
  mixInto(turn, cardDown(rand), 0.27, 0.6);
  return sum(
    turn,
    play(
      'marimba',
      [
        [48, 0.34, 0.5],
        [55, 0.34, 0.4],
      ],
      1.6,
    ),
    play(
      'kalimba',
      [
        [67, 0.42, 0.5],
        [72, 0.54, 0.5],
        [76, 0.66, 0.5],
        [79, 0.8, 0.55],
        [84, 0.96, 0.6],
      ],
      2,
    ),
  );
}

// --- Fireworks: quiet, a little way off ---------------------------------------------------------

/** A rocket's launch: a soft whistle that climbs and thins, over a breath of air. */
function fireworkLaunch(rand: Rand): Float32Array {
  const out = buf(1.5);
  const air = new Biquad('bandpass', 2400, 1.2);
  const lp = new Biquad('lowpass', 3200, 0.7);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const f = 650 + 1500 * Math.pow(t / 1.5, 1.2);
    phase += (2 * Math.PI * f) / RENDER_RATE;
    const env = Math.min(1, t / 0.12) * Math.pow(1 - t / 1.5, 1.6);
    out[i] = lp.run(Math.sin(phase) * 0.5 * env + air.run(noise(rand)) * 0.5 * env);
  }
  return out;
}

/** The burst's report, muffled by distance: a low thump that falls in pitch and a dull wash of air. */
function fireworkThump(rand: Rand): Float32Array {
  const out = buf(1.1);
  const lp = new Biquad('lowpass', 420, 0.8);
  const wash = new Biquad('lowpass', 900, 0.7);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const f = 40 + 70 * Math.exp(-t / 0.07);
    phase += (2 * Math.PI * f) / RENDER_RATE;
    const env = Math.min(1, t / 0.006) * Math.exp(-t / 0.22);
    out[i] = lp.run(Math.sin(phase) * env) + wash.run(noise(rand)) * Math.exp(-t / 0.09) * 0.5;
  }
  return out;
}

/** The sparks' crackle: a scatter of tiny ticks that thins out over most of a second. */
function fireworkCrackle(rand: Rand): Float32Array {
  const out = buf(1.1);
  const bp = new Biquad('bandpass', 3400, 0.8);
  const lp = new Biquad('lowpass', 5200, 0.7);
  const hits = 22;
  for (let k = 0; k < hits; k++) {
    const u = (k + rand()) / hits;
    const at = Math.floor(Math.pow(u, 1.5) * 0.85 * RENDER_RATE);
    const n = Math.floor((0.002 + rand() * 0.004) * RENDER_RATE);
    const g = (0.25 + rand() * 0.6) * (1 - u * 0.6);
    for (let i = 0; i < n && at + i < out.length; i++)
      out[at + i] = out[at + i]! + noise(rand) * g * (1 - i / n);
  }
  for (let i = 0; i < out.length; i++) out[i] = lp.run(bp.run(out[i]!) * 1.4);
  return out;
}

/**
 * A rubber stamp on a card on a wooden table: the pad's dull slap, the table's knock under it, and a
 * moment later the small sticky sound of it letting go of the ink.
 */
function stamp(rand: Rand): Float32Array {
  const out = buf(0.42);
  const wood = [
    new Partial(118, 0.75, t60Per(0.13)),
    new Partial(203, 0.4, t60Per(0.08)),
    new Partial(431, 0.12, t60Per(0.04)),
  ];
  const slap = new Biquad('bandpass', 620, 0.8);
  const peel = new Biquad('bandpass', 1500, 1.4);
  const lifts = Math.floor(0.145 * RENDER_RATE);
  const lift = Math.floor(0.035 * RENDER_RATE);
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    let s = 0;
    for (const m of wood) s += m.run();
    s *= attack(i, 0.0015);
    s += slap.run(noise(rand)) * Math.exp(-t / 0.013) * 0.9;
    const u = (i - lifts) / lift;
    if (u >= 0 && u < 1) s += peel.run(noise(rand)) * Math.sin(Math.PI * u) * 0.09;
    out[i] = s;
  }
  return out;
}

/** A note pinned to cork: the paper settling, then the pin going in, a small dry tick and a dull give under it. */
function pin(rand: Rand): Float32Array {
  const out = paper(rand, 0.34);
  for (let i = 0; i < out.length; i++) out[i] = out[i]! * 0.55;
  const at = Math.floor(0.2 * RENDER_RATE);
  const tick = new Biquad('bandpass', 2600, 2.2);
  const cork = [new Partial(236, 0.6, t60Per(0.05)), new Partial(148, 0.45, t60Per(0.08))];
  for (let i = at; i < out.length; i++) {
    const t = (i - at) / RENDER_RATE;
    let s = tick.run(noise(rand)) * Math.exp(-t / 0.004) * 1.1;
    for (const c of cork) s += c.run();
    out[i] = out[i]! + s * attack(i - at, 0.0012) * 0.9;
  }
  return out;
}

/** Two strokes of a soft pencil, one across the other: a dry scratch that starts and lifts off. */
function pencil(rand: Rand): Float32Array {
  const out = buf(0.42);
  const lead = new Biquad('bandpass', 3100, 1.2);
  const wood = new Biquad('bandpass', 640, 1.1);
  for (const [from, long, loud] of [
    [0, 0.13, 1],
    [0.2, 0.15, 0.85],
  ] as const) {
    const start = Math.floor(from * RENDER_RATE);
    const n = Math.floor(long * RENDER_RATE);
    for (let i = 0; i < n && start + i < out.length; i++) {
      const u = i / n;
      const press = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (0.75 + 0.25 * Math.sin(u * 60));
      const grain = noise(rand);
      out[start + i] = out[start + i]! + (lead.run(grain) + wood.run(grain) * 0.4) * press * loud;
    }
  }
  return out;
}

// --- Things that take two: the raising -----------------------------------------------------------------

/** Something dry that sticks and slips under load: a train of small clicks from `from` to `to` a second. */
function creak(
  rand: Rand,
  seconds: number,
  from: number,
  to: number,
  bands: readonly (readonly [hz: number, q: number, gain: number])[],
): Float32Array {
  const out = buf(seconds);
  const filters = bands.map(([f, q]) => new Biquad('bandpass', f, q));
  let next = 0;
  let hit = 0;
  for (let i = 0; i < out.length; i++) {
    const u = i / out.length;
    if (i >= next) {
      hit = 0.6 + rand() * 0.8;
      const rate = from + (to - from) * u;
      next = i + (RENDER_RATE / rate) * (0.72 + rand() * 0.56);
    }
    const x = hit * (0.55 + 0.45 * noise(rand));
    hit *= 0.86;
    let s = 0;
    filters.forEach((f, k) => (s += f.run(x) * bands[k]![2]));
    out[i] = s * Math.min(1, u / 0.12) * Math.min(1, (1 - u) / 0.3);
  }
  return normalize(out, 1);
}

/** A thud in the ground: a low note that falls, and the dull air it moves. */
function thud(rand: Rand, seconds: number, hz: number, weight = 1): Float32Array {
  const out = buf(seconds);
  const air = new Biquad('lowpass', 320, 0.7);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    phase += (2 * Math.PI * (hz + hz * 0.9 * Math.exp(-t / 0.035))) / RENDER_RATE;
    const dies = 1 - i / out.length;
    out[i] =
      Math.sin(phase) * attack(i, 0.003) * Math.exp(-t / (0.12 * weight)) * dies +
      air.run(noise(rand)) * Math.exp(-t / 0.06) * 0.9 * dies;
  }
  return out;
}

/** A rope come tight through a block: it stretches, complains, and the wheel ticks round once. */
function duetRope(rand: Rand): Float32Array {
  const out = buf(0.46);
  mixInto(
    out,
    creak(rand, 0.34, 52, 128, [
      [620, 5, 1],
      [1240, 6, 0.7],
      [2350, 4, 0.35],
    ]),
    0,
    0.7,
  );
  mixInto(out, knock(310, rand, 0.12), 0.02, 0.28);
  mixInto(out, knock(720, rand, 0.09), 0.29, 0.2);
  return out;
}

/** A frame coming up a notch: a groan all along the timber, and the joints taking the weight again. */
function duetTimber(rand: Rand): Float32Array {
  const out = buf(1.05);
  mixInto(
    out,
    creak(rand, 0.62, 17, 39, [
      [188, 7, 1.5],
      [342, 8, 1.1],
      [705, 6, 0.6],
      [1320, 5, 0.25],
    ]),
    0.02,
    0.9,
  );
  mixInto(out, thud(rand, 0.42, 66), 0.5, 0.42);
  mixInto(out, knock(172, rand, 0.3), 0.52, 0.55);
  mixInto(out, knock(236, rand, 0.2), 0.62, 0.25);
  return out;
}

/** Rope running back through the blocks, the timber down after it, and everything on it that was loose. */
function duetSlip(rand: Rand): Float32Array {
  const out = buf(1.3);
  const run = buf(0.3);
  const bp = new Biquad('bandpass', 1500, 1.6);
  for (let i = 0; i < run.length; i++) {
    const u = i / run.length;
    if (i % 48 === 0) bp.set(900 + 2100 * u, 1.6);
    // The strands go through the wheel one after another.
    run[i] = bp.run(noise(rand)) * (0.55 + 0.45 * Math.sin(u * u * 190)) * Math.min(1, u / 0.1) * (0.3 + u);
  }
  mixInto(out, run, 0, 0.7);
  mixInto(out, thud(rand, 0.6, 49, 1.5), 0.28, 1.3);
  mixInto(out, knock(118, rand, 0.4), 0.28, 0.9);
  for (const [at, hz, g] of [
    [0.36, 260, 0.32],
    [0.44, 390, 0.2],
    [0.55, 310, 0.14],
    [0.63, 450, 0.09],
  ] as const)
    mixInto(out, knock(hz, rand, 0.16), at, g);
  return out;
}

/** What a heave is worth: a low wooden note, tuned to whatever is playing (the caller raises it a step a heave). */
function duetHeave(rand: Rand): Float32Array {
  return sum(
    knock(98, rand, 0.3),
    play(
      'marimba',
      [
        [48, 0, 0.62],
        [60, 0.012, 0.5],
        [67, 0.03, 0.22],
      ],
      1.5,
    ),
  );
}

/** Everybody pulling, or watching somebody pull, says the same word: breath through a round vowel. */
function duetHo(rand: Rand): Float32Array {
  const out = buf(0.62);
  for (let v = 0; v < 9; v++) {
    const deep = 0.86 + rand() * 0.34;
    const f1 = new Biquad('bandpass', 430 * deep, 3.4);
    const f2 = new Biquad('bandpass', 820 * deep, 3.2);
    const pitch = 96 * deep + rand() * 46;
    const start = rand() * 0.05;
    let phase = rand();
    for (let i = 0; i < out.length; i++) {
      const t = i / RENDER_RATE - start;
      if (t < 0) continue;
      phase += (pitch * (1.06 - t * 0.35)) / RENDER_RATE;
      // Half throat, half breath: nobody is singing.
      const x = ((phase % 1) - 0.5) * 0.9 + noise(rand) * 0.8;
      const env = Math.min(1, t / 0.035) * Math.exp(-Math.max(0, t - 0.1) / 0.11);
      out[i] = out[i]! + (f1.run(x) + f2.run(x) * 0.5) * env * 0.3;
    }
  }
  return out;
}

/** Pegs going home, a mallet on each: every knock a little higher, as wood sounds when it has nowhere left to go. */
function duetPegs(rand: Rand): Float32Array {
  const out = buf(2.2);
  const peg = (from: number, at: number): void => {
    for (let k = 0; k < 4; k++) {
      mixInto(out, knock(from * (1 + k * 0.13), rand, 0.16), at + k * 0.2, 0.55 + k * 0.12);
      mixInto(out, thud(rand, 0.16, 90), at + k * 0.2, 0.22);
    }
  };
  peg(330, 0);
  peg(292, 0.98);
  return out;
}

// --- Things that take two: the lamps --------------------------------------------------------------------

/** A wick taking behind glass: a soft breath in, and the little ring of the pane as the heat gets to it. */
function duetFlame(rand: Rand): Float32Array {
  const out = buf(0.7);
  const breath = new Biquad('lowpass', 620, 0.8);
  const hiss = new Biquad('bandpass', 2600, 0.7);
  const pane = [new Partial(2637, 0.05, t60Per(0.32)), new Partial(4310, 0.026, t60Per(0.2))];
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    if (i % 64 === 0) breath.set(300 + 640 * Math.exp(-t / 0.09), 0.8);
    const x = noise(rand);
    let s = 0;
    for (const p of pane) s += p.run();
    out[i] =
      breath.run(x) * Math.min(1, t / 0.03) * Math.exp(-t / 0.13) * 1.5 +
      hiss.run(x) * Math.exp(-t / 0.035) * 0.22 +
      s * Math.min(1, t / 0.05) * 1.4;
  }
  return out;
}

/** The note a lamp is: a tine and the wood under it, tuned to whatever is playing (the caller raises it a lamp). */
function duetLamp(): Float32Array {
  return sum(
    play(
      'kalimba',
      [
        [72, 0.05, 0.6],
        [84, 0.055, 0.16],
      ],
      2.2,
    ),
    play('marimba', [[60, 0.05, 0.26, 0]], 1.4),
  );
}

/** A handful of leaves, shaken once. */
function duetRustle(rand: Rand): Float32Array {
  const out = buf(0.5);
  const dry = new Biquad('bandpass', 4200, 0.8);
  const soft = new Biquad('bandpass', 1900, 0.9);
  let v = 0;
  let to = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    if (i % 150 === 0) to = rand() < 0.62 ? 0.25 + rand() * 0.75 : 0.05;
    v += (to - v) * 0.05;
    const env = Math.min(1, t / 0.02) * Math.exp(-t / 0.13);
    const x = noise(rand);
    out[i] = (dry.run(x) * 0.8 + soft.run(x) * 0.5) * v * env;
  }
  return out;
}

/** A spadeful: off the blade with a scrape, and down on the roots a third of a second after, in lumps. */
function duetSpade(rand: Rand): Float32Array {
  const out = buf(1);
  const scrape = new Biquad('bandpass', 3100, 1.6);
  const lump = new Biquad('lowpass', 420, 0.8);
  const crumbs = new Biquad('bandpass', 1300, 0.9);
  const drops = Array.from({ length: 9 }, () => ({ at: 0.3 + rand() * 0.16, loud: 0.35 + rand() * 0.65 }));
  drops[0] = { at: 0.33, loud: 1.7 };
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const x = noise(rand);
    let thud = 0;
    for (const d of drops) if (t > d.at) thud += d.loud * Math.exp(-(t - d.at) / 0.035);
    const after = t > 0.36 ? Math.exp(-(t - 0.36) / 0.14) * (rand() < 0.5 ? 1 : 0.3) : 0;
    out[i] =
      scrape.run(x) * Math.min(1, t / 0.01) * Math.exp(-t / 0.06) * 0.7 +
      lump.run(x) * thud * 1.5 +
      crumbs.run(x) * after * 0.22;
  }
  return out;
}

/** A boot on loose earth. */
function duetTread(rand: Rand): Float32Array {
  const out = buf(0.4);
  const low = new Biquad('lowpass', 260, 0.9);
  const grit = new Biquad('bandpass', 1500, 0.8);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    phase += (54 + 60 * Math.exp(-t / 0.03)) / RENDER_RATE;
    const x = noise(rand);
    out[i] =
      Math.sin(phase * Math.PI * 2) * Math.exp(-t / 0.075) * Math.min(1, t / 0.003) * 0.8 +
      low.run(x) * Math.exp(-t / 0.05) * 1.1 +
      grit.run(x) * Math.exp(-t / 0.06) * 0.3;
  }
  return out;
}

/**
 * The big one of three bells hung low on the grass, from beside it: the clapper's knock, the note, and the
 * hum of it going on. Cast to a tune, so what a bell has of a minor third is only a color; the other two are
 * the same bell played higher.
 */
function duetBell(rand: Rand): Float32Array {
  const f = midiToHz(72);
  const out = buf(3.4);
  const partials: [ratio: number, loud: number, rings: number][] = [
    [0.5, 0.34, 3.2],
    [1, 0.62, 2.4],
    [1.19, 0.13, 1.3],
    [1.5, 0.2, 1.4],
    [2, 0.5, 1.5],
    [2.51, 0.12, 0.7],
    [3.01, 0.17, 0.6],
    [4.1, 0.14, 0.36],
    [5.4, 0.08, 0.2],
    [6.9, 0.05, 0.12],
  ];
  const parts = partials.flatMap(([r, a, t]) => [
    new Partial(f * r, a * 0.62, t60Per(t), rand() * 6),
    new Partial(f * r * 1.0021, a * 0.38, t60Per(t * 0.92), rand() * 6),
  ]);
  const knock = new Biquad('bandpass', 2600, 0.8);
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (const p of parts) s += p.run();
    const t = i / RENDER_RATE;
    out[i] = s * attack(i, 0.0014) + knock.run(noise(rand)) * Math.exp(-t / 0.006) * 0.5;
  }
  return out;
}

/** A gust round the corner, down the street and gone: what it does to the leaves comes first. */
function duetWind(rand: Rand): Float32Array {
  const out = buf(3.1);
  const low = new Biquad('bandpass', 260, 0.8);
  const mid = new Biquad('bandpass', 620, 1.2);
  const dry = new Biquad('bandpass', 3600, 0.9);
  const pink = new Pink(rand);
  let rustle = 0;
  let to = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    // It is on the street from 1.3 to 2.4 seconds in; before that it is only on its way.
    const blow = Math.min(1, Math.max(0, (t - 0.15) / 1.2)) * Math.min(1, Math.max(0, (3.05 - t) / 0.8));
    if (i % 64 === 0) {
      const f = 1 + 0.55 * blow + 0.08 * Math.sin(t * 9);
      low.set(230 * f, 0.8);
      mid.set(520 * f, 1.3);
    }
    if (i % 260 === 0) to = rand() < 0.55 ? rand() : 0.06;
    rustle += (to - rustle) * 0.03;
    const p = pink.run();
    const leaves = Math.min(1, t / 0.25) * Math.min(1, Math.max(0, (2.7 - t) / 1.1));
    out[i] = (low.run(p) * 1.5 + mid.run(p) * 1.1) * blow + dry.run(noise(rand)) * rustle * leaves * 0.26;
  }
  return out;
}

/** A flame gone: a puff, and the wick after it. */
function duetOut(rand: Rand): Float32Array {
  const out = buf(0.6);
  const puff = new Biquad('bandpass', 900, 0.7);
  const wick = new Biquad('highpass', 3800, 0.7);
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    if (i % 64 === 0) puff.set(420 + 900 * Math.exp(-t / 0.05), 0.7);
    const x = noise(rand);
    out[i] =
      puff.run(x) * Math.min(1, t / 0.008) * Math.exp(-t / 0.06) * 1.3 +
      wick.run(x) * Math.min(1, t / 0.06) * Math.exp(-t / 0.16) * 0.12;
  }
  return out;
}

// --- The valley's own night ----------------------------------------------------------------------------

/** How loud something is that comes up, stays a while and goes: seconds each. */
function swell(t: number, up: number, stay: number, off: number): number {
  const a = Math.min(1, t / up);
  const b = Math.min(1, Math.max(0, (up + stay + off - t) / off));
  return a * a * (3 - 2 * a) * (b * b * (3 - 2 * b));
}

/** The river turning over in bed: a long wash that comes near and goes, bubbles in it, and gravel laid down after. */
function riverTurns(rand: Rand): Float32Array {
  const out = buf(5.6);
  const pink = new Pink(rand);
  const low = new Biquad('bandpass', 420, 0.7);
  const high = new Biquad('bandpass', 1350, 0.8);
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const n = pink.run();
    const lap = 0.72 + 0.28 * Math.sin(t * 3.1 + Math.sin(t * 1.3) * 2);
    out[i] = (low.run(n) * 1.1 + high.run(n) * 0.35 * lap) * swell(t, 1.6, 1.2, 2.2) * lap;
  }
  // A bubble rings higher as it comes up.
  for (let k = 0; k < 26; k++) {
    const at = 0.5 + rand() * 3.6;
    const f = 280 + rand() * 520;
    const long = 0.05 + rand() * 0.09;
    let phase = 0;
    const from = Math.floor(at * RENDER_RATE);
    for (let i = 0; i < long * RENDER_RATE && from + i < out.length; i++) {
      const u = i / (long * RENDER_RATE);
      phase += (f * (1 + u * 0.7)) / RENDER_RATE;
      out[from + i]! += Math.sin(phase * 2 * Math.PI) * Math.sin(Math.PI * u) * 0.1 * (0.4 + rand() * 0.02);
    }
  }
  pebbles(out, rand, 3.1, 9, 0.16, 1500);
  return out;
}

/** Small stones, one after another, slower and slower: how anything put down in the dark ends. */
function pebbles(out: Float32Array, rand: Rand, from: number, n: number, loud: number, hz: number): void {
  let at = from;
  for (let k = 0; k < n; k++) {
    const bp = new Biquad('bandpass', hz * (0.75 + rand() * 0.6), 5);
    const start = Math.floor(at * RENDER_RATE);
    const g = loud * (1 - k / (n + 2)) * (0.6 + rand() * 0.4);
    for (let i = 0; i < 0.07 * RENDER_RATE && start + i < out.length; i++)
      out[start + i]! += bp.run(noise(rand)) * Math.exp(-i / (0.012 * RENDER_RATE)) * g * attack(i, 0.0015);
    at += 0.06 + rand() * 0.1 + k * 0.022;
  }
}

/** The wood shifting its weight: wind in the tops, old timber easing under it, and an owl who has seen it all before. */
function woodTurns(rand: Rand): Float32Array {
  const out = buf(5.8);
  const pink = new Pink(rand);
  const leaves = new Biquad('bandpass', 2300, 0.5);
  const tops = new Biquad('lowpass', 700, 0.6);
  const grain = [
    new Biquad('bandpass', 310, 9),
    new Biquad('bandpass', 720, 8),
    new Biquad('bandpass', 1240, 7),
  ];
  let next = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const n = pink.run();
    const gust = swell(t, 1.8, 0.8, 2.6) * (0.8 + 0.2 * Math.sin(t * 2.3 + 1));
    let s = (leaves.run(n) * 0.34 + tops.run(n) * 0.5) * gust;
    // A creak is a great many small slips, closer together as the weight comes on.
    const u = (t - 1.15) / 1.35;
    let slip = 0;
    if (u > 0 && u < 1 && t >= next) {
      slip = Math.sin(Math.PI * u) * (0.8 + rand() * 0.4);
      next = t + 1 / (17 + 34 * u + rand() * 5);
    }
    s += (grain[0]!.run(slip) * 5 + grain[1]!.run(slip) * 3 + grain[2]!.run(slip) * 1.4) * 0.8;
    out[i] = s;
  }
  for (const [at, long, f] of [
    [3.0, 0.32, 392],
    [3.62, 0.18, 370],
    [3.88, 0.62, 384],
  ] as const) {
    const from = Math.floor(at * RENDER_RATE);
    let phase = 0;
    for (let i = 0; i < long * RENDER_RATE && from + i < out.length; i++) {
      const u = i / (long * RENDER_RATE);
      phase += (f * (1 - 0.06 * u) * (1 + 0.008 * Math.sin(u * 22))) / RENDER_RATE;
      const e = Math.sin(Math.PI * Math.sqrt(u)) ** 2;
      out[from + i]! += (Math.sin(phase * 2 * Math.PI) + 0.12 * Math.sin(phase * 4 * Math.PI)) * e * 0.15;
    }
  }
  return out;
}

/**
 * The hill letting its breath go: something very low, felt more than heard, the grit running with it (which is
 * all of it that a laptop can say), and a stone or two finding its feet.
 */
function hillTurns(rand: Rand): Float32Array {
  const out = buf(5.4);
  const brown = new Brown(rand);
  const lp = new Biquad('lowpass', 115);
  const grit = new Biquad('bandpass', 520, 0.8);
  const pink = new Pink(rand);
  for (let i = 0; i < out.length; i++) {
    const t = i / RENDER_RATE;
    const e = swell(t, 1.5, 0.6, 2.6);
    out[i] = lp.run(brown.run()) * e * 1.1 + grit.run(pink.run()) * e * e * 1.5;
  }
  pebbles(out, rand, 1.7, 15, 0.8, 980);
  return out;
}

const RENDER: Record<SoundCueId, (rand: Rand) => Float32Array> = {
  achievement: () =>
    sum(
      play(
        'glock',
        [
          [72, 0, 0.5],
          [76, 0.1, 0.5],
          [79, 0.2, 0.5],
          [84, 0.3, 0.6],
        ],
        2,
      ),
      play(
        'vibes',
        [
          [60, 0.3, 0.35],
          [64, 0.3, 0.3],
          [67, 0.3, 0.3],
        ],
        2.5,
      ),
    ),
  bell: (r) => bell(r),
  built: () =>
    play(
      'kalimba',
      [
        [67, 0, 0.6],
        [72, 0.09, 0.6],
        [76, 0.18, 0.7],
      ],
      1.6,
    ),
  'card-deal': (r) => cardDeal(r),
  'card-down': (r) => cardDown(r),
  'card-lift': (r) => flick(r),
  'card-pass': (r) => cardPass(r),
  'card-turn': (r) => cardTurn(r),
  coins: (r) => coins(r),
  'duet-bell': (r) => duetBell(r),
  'duet-flame': (r) => duetFlame(r),
  'duet-heave': (r) => duetHeave(r),
  'duet-ho': (r) => duetHo(r),
  'duet-lamp': () => duetLamp(),
  'duet-out': (r) => duetOut(r),
  'duet-pegs': (r) => duetPegs(r),
  'duet-rope': (r) => duetRope(r),
  'duet-rustle': (r) => duetRustle(r),
  'duet-slip': (r) => duetSlip(r),
  'duet-spade': (r) => duetSpade(r),
  'duet-timber': (r) => duetTimber(r),
  'duet-tread': (r) => duetTread(r),
  'duet-wind': (r) => duetWind(r),
  emote: () =>
    play(
      'marimba',
      [
        [79, 0, 0.6],
        [84, 0.07, 0.5],
      ],
      0.8,
    ),
  'festival-cheer': (r) => cheer(r),
  'firework-crackle': (r) => fireworkCrackle(r),
  'firework-launch': (r) => fireworkLaunch(r),
  'firework-thump': (r) => fireworkThump(r),
  hand: (r) => hand(r),
  howl: (r) => howl(r),
  letter: (r) =>
    sum(
      paper(r, 0.32),
      play(
        'celesta',
        [
          [79, 0.22, 0.55],
          [84, 0.36, 0.6],
        ],
        1.6,
      ),
    ),
  pattern: () =>
    play(
      'celesta',
      [
        [72, 0, 0.55],
        [76, 0.1, 0.55],
        [79, 0.2, 0.55],
        [83, 0.3, 0.6],
      ],
      2,
    ),
  pencil: (r) => pencil(r),
  pin: (r) => pin(r),
  ping: () =>
    play(
      'kalimba',
      [
        [84, 0, 0.7],
        [79, 0.11, 0.45],
      ],
      1.4,
    ),
  place: (r) => sum(knock(150, r), play('marimba', [[55, 0, 0.35, 0]], 0.8)),
  'raid-horn': () => horn(),
  'rank-up': () =>
    sum(
      play(
        'piano',
        [
          [48, 0, 0.5],
          [60, 0, 0.45],
          [64, 0, 0.4],
          [67, 0, 0.4],
          [53, 0.5, 0.45],
          [65, 0.5, 0.4],
          [69, 0.5, 0.4],
          [55, 1, 0.45],
          [67, 1, 0.4],
          [71, 1, 0.4],
          [48, 1.5, 0.55],
          [64, 1.5, 0.45],
          [67, 1.5, 0.45],
          [72, 1.5, 0.5],
        ],
        3,
      ),
      play(
        'glock',
        [
          [79, 1.5, 0.4],
          [84, 1.62, 0.45],
          [88, 1.74, 0.5],
        ],
        2.5,
      ),
    ),
  remove: (r) => remove(r),
  seal: (r) => seal(r),
  skates: (r) => skates(r),
  stamp: (r) => stamp(r),
  thunder: (r) => thunder(r),
  'turn-hill': (r) => hillTurns(r),
  'turn-river': (r) => riverTurns(r),
  'turn-wood': (r) => woodTurns(r),
};

export const CUE_IDS: readonly SoundCueId[] = Object.keys(RENDER) as SoundCueId[];

/** Small, bright cues: rolled off above SOFT_HZ and played quieter, so they never prick the ear. */
const CHIMES: ReadonlySet<SoundCueId> = new Set([
  'achievement',
  'built',
  'card-turn',
  'coins',
  'emote',
  'letter',
  'pattern',
  'ping',
  'rank-up',
]);
const SOFT_HZ = 3600;

/** A gentle two-pole lowpass, run twice (four poles): takes the glassy edge off a chime. */
function soften(buf: Float32Array, hz: number): Float32Array {
  for (let pass = 0; pass < 2; pass++) {
    const lp = new Biquad('lowpass', hz, 0.6);
    for (let i = 0; i < buf.length; i++) buf[i] = lp.run(buf[i]!);
  }
  return buf;
}

/** Renders a cue, normalized, with click-free edges. */
export function renderCue(id: SoundCueId, mode: CueMode = 'major'): Float32Array {
  const rand = seeded(id.length * 977 + id.charCodeAt(0));
  cueMode = TUNED_CUES.has(id) ? mode : 'major';
  const raw = RENDER[id](rand);
  cueMode = 'major';
  const chime = CHIMES.has(id);
  return fadeEdges(dcBlock(normalize(chime ? soften(raw, SOFT_HZ) : raw, chime ? 0.55 : 0.8)), 0.002, 0.05);
}
