// The festival band (P4G): a village dance. A set is a jig (6/8) played twice, a polka (2/4) twice and
// the jig once more, each tune the classic AABB (eight-bar parts, each played twice) in one key and
// one mode (Ionian or Mixolydian) for the whole set, after a one-bar count-in on the drum. Every bar
// is two beats of the same length (a dotted quarter in the jig, a quarter in the polka), so the set
// can change tune without changing pace. The band grows with the town: a whistle (or clarinet), a
// boom-chick guitar and a frame drum at a hamlet; a plucked bass and a tambourine in a village; an
// accordion in a town; a fiddle in a market town; a second line in a city; and the crowd's hand
// claps (the `crowd` voice) in every B part but a hamlet's. The first time through a tune is plain;
// the second adds the cuts (a quick grace note) and the accordion and fiddle double the tune.
//
// A set stops only at the end of a part (`cuts`), and the band always plays the written `ending`
// from there: a short run, a drum roll and a held chord, never a cut. Pure; deterministic from the
// choice, so both seats hear the same set.
import {
  chordInfo,
  fit,
  nearestPc,
  pc,
  voice,
  type ChordInfo,
  type Note,
  type Piece,
  type Voice,
} from './composer';
import type { Phrase, PieceChoice, Style } from './director';
import { pick, seededRand, type Rand } from './rng';
import type { Instrument } from './synth/instruments';

export type FestivalKind = 'jig' | 'polka';
export type FestivalMode = 'major' | 'mixolydian';

const IONIAN = [0, 2, 4, 5, 7, 9, 11];
const MIXOLYDIAN = [0, 2, 4, 5, 7, 9, 10];

/** The mode's scale, in semitones above the tonic. */
export function festivalScale(mode: FestivalMode): readonly number[] {
  return mode === 'mixolydian' ? MIXOLYDIAN : IONIAN;
}

/** Beats in a bar (a dotted quarter in a jig, a quarter in a polka): always two. */
const BAR = 2;
const EIGHTHS: Record<FestivalKind, number> = { jig: 3, polka: 2 };
/** Eighth-note positions in a bar where the tune stands on a chord tone. */
const STRONG: Record<FestivalKind, readonly number[]> = { jig: [0, 3], polka: [0, 2] };

/** [onset, length] in eighths, filling the bar (6 in a jig, 4 in a polka). */
type Rhythm = readonly (readonly [number, number])[];
const RHYTHMS: Record<FestivalKind, readonly Rhythm[]> = {
  jig: [
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 1],
    ],
    [
      [0, 3],
      [3, 1],
      [4, 1],
      [5, 1],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 3],
    ],
    [
      [0, 2],
      [2, 1],
      [3, 2],
      [5, 1],
    ],
    [
      [0, 1],
      [1, 2],
      [3, 1],
      [4, 2],
    ],
    [
      [0, 2],
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 1],
    ],
  ],
  polka: [
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
    [
      [0, 2],
      [2, 1],
      [3, 1],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 2],
    ],
    [
      [0, 1.5],
      [1.5, 0.5],
      [2, 1],
      [3, 1],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 0.5],
      [3.5, 0.5],
    ],
  ],
};
/** A bar that ends a phrase: two long notes (the last may leave a breath). */
const CADENCES: Record<FestivalKind, readonly Rhythm[]> = {
  jig: [
    [
      [0, 3],
      [3, 3],
    ],
    [
      [0, 3],
      [3, 2],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 3],
    ],
  ],
  polka: [
    [
      [0, 2],
      [2, 2],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 2],
    ],
  ],
};

/**
 * The harmony of the festival's eight-bar parts: each is an `open` phrase (ends away from home, on
 * the dominant) and a `close` one (comes home), one chord to a bar, in the major (Ionian) key; a
 * Mixolydian set plays its V as the flat seventh.
 */
export const FESTIVAL_A: { open: readonly Phrase[]; close: readonly Phrase[] } = {
  open: [
    ['I', 'I', 'IV', 'V'],
    ['I', 'V', 'I', 'V'],
    ['I', 'vi', 'IV', 'V'],
    ['I', 'I', 'V', 'V'],
  ],
  close: [
    ['I', 'IV', 'V', 'I'],
    ['I', 'IV', 'I', 'I'],
    ['vi', 'IV', 'V', 'I'],
  ],
};
export const FESTIVAL_B: { open: readonly Phrase[]; close: readonly Phrase[] } = {
  open: [
    ['vi', 'vi', 'IV', 'V'],
    ['IV', 'I', 'IV', 'V'],
    ['vi', 'IV', 'I', 'V'],
  ],
  close: [
    ['vi', 'IV', 'V', 'I'],
    ['IV', 'I', 'V', 'I'],
    ['IV', 'IV', 'V', 'I'],
  ],
};

/** The festival's `Style` entry: the director picks it; `compose` hands it to `composeFestival`. */
export const FESTIVAL_STYLE: Style = {
  id: 'festival',
  tempo: [110, 120],
  meter: 3,
  swing: 0.5,
  mode: 'major',
  lead: ['flute', 'clarinet'],
  range: [65, 91],
  comp: { inst: 'guitar', pattern: 'oompah' },
  bass: { inst: 'bass', pattern: 'root5' },
  drums: 'shaker',
  a: FESTIVAL_A,
  b: FESTIVAL_B,
  rhythms: [[0, 1, 2]],
  level: 0.9,
};

/** One melody note: the bar it is in (0 to 7 in a part), its eighth, length in eighths, pitch. */
interface Tn {
  bar: number;
  e: number;
  len: number;
  midi: number;
  vel: number;
}

interface Part {
  notes: Tn[];
  chords: ChordInfo[];
}

interface Tune {
  kind: FestivalKind;
  A: Part;
  B: Part;
}

/** Harmony for a part: the symbols, with the dominant made the flat seventh in Mixolydian. */
function harmony(
  rand: Rand,
  set: { open: readonly Phrase[]; close: readonly Phrase[] },
  mode: FestivalMode,
): ChordInfo[] {
  const syms = [...pick(rand, set.open), ...pick(rand, set.close)] as string[];
  return syms.map((s) => chordInfo(mode === 'mixolydian' && s === 'V' ? 'bVII' : s, 'major'));
}

/** A part's melody over its chords: chord tones on the strong beats, steps between, an answer in bar 2. */
function writePart(
  rand: Rand,
  kind: FestivalKind,
  mode: FestivalMode,
  tonic: number,
  chords: ChordInfo[],
  lift: number,
): Tn[] {
  const pcs = festivalScale(mode);
  const lo = tonic - 5;
  const hi = tonic + 12;
  const sc: number[] = [];
  for (let m = lo - 12; m <= hi + 12; m++) if (pcs.includes(pc(m - tonic))) sc.push(m);
  const inRange = (m: number): boolean => m >= lo && m <= hi;
  const rhythms = RHYTHMS[kind];
  const cads = CADENCES[kind];
  const rA = pick(rand, rhythms);
  const rB = pick(rand, rhythms);
  const rC = pick(rand, rhythms);
  const cadOpen = pick(rand, cads);
  const cadClose = pick(rand, cads);
  const plan: Rhythm[] = [rA, rA, rB, cadOpen, rA, rC, rB, cadClose];
  const center = tonic + 3 + lift;
  const span = 4 + Math.floor(rand() * 4);
  const out: Tn[] = [];
  let p = fit(tonic + 7, lo + 2, hi - 4);
  let leap = 0;
  const shift = pick(rand, [-1, 1, -2, 2]);
  const first: number[] = [];
  plan.forEach((rhythm, b) => {
    const chord = chords[b]!;
    const tones = chord.triad.map((t) => tonic + t);
    const phrase = b < 4 ? 0 : 1;
    rhythm.forEach(([e, len], i) => {
      const last = i === rhythm.length - 1 && (b === 3 || b === 7);
      const strong = STRONG[kind].includes(e);
      const x = ((b % 4) + e / (kind === 'jig' ? 6 : 4)) / 4;
      const target = center + Math.round(Math.sin(Math.PI * Math.min(1, x * 1.1)) * span) - (phrase ? 2 : 0);
      let midi: number;
      if (last) {
        // The question ends on the second or fifth of the key if the chord has one; the answer comes home.
        const want =
          phrase === 1
            ? [0]
            : chord.triad.map((t) => pc(t)).filter((t) => t === 2 || t === 7).length
              ? [2, 7]
              : chord.triad.map((t) => pc(t));
        const cands: number[] = [];
        for (let o = -24; o <= 24; o += 12) for (const w of want) cands.push(tonic + w + o);
        const ok = cands.filter(inRange);
        const pool = ok.length ? ok : cands;
        midi = pool.reduce(
          (a, c) =>
            Math.abs(c - target) + Math.abs(c - p) * 0.5 < Math.abs(a - target) + Math.abs(a - p) * 0.5
              ? c
              : a,
          pool[0]!,
        );
      } else if (b % 4 === 1 && rhythm === plan[b - 1] && first.length > i) {
        // The second bar answers the first: its shape a step or two away, nudged onto the chord where strong.
        const src = first[i]!;
        const idx = Math.max(
          0,
          sc.findIndex((n) => n >= src),
        );
        midi = sc[Math.max(0, Math.min(sc.length - 1, idx + shift))]!;
        if (strong && !tones.some((t) => pc(t - midi) === 0)) {
          midi = tones
            .map((t) => nearestPc(pc(t), midi))
            .reduce((a, c) => (Math.abs(c - midi) < Math.abs(a - midi) ? c : a));
        }
      } else if (strong) {
        const cands: number[] = [];
        for (const t of tones) for (let o = -24; o <= 24; o += 12) cands.push(t + o);
        const ok = cands.filter(inRange);
        const near = ok.filter((c) => Math.abs(c - p) <= 9);
        const pool = near.length ? near : ok;
        const cost = (n: number): number => Math.abs(n - target) + Math.abs(n - p) * 0.8 + (n === p ? 2 : 0);
        midi = pool.reduce((a, c) => (cost(c) < cost(a) ? c : a), pool[0]!);
      } else {
        const dir = leap > 4 ? -1 : leap < -4 ? 1 : target > p ? 1 : target < p ? -1 : rand() < 0.5 ? 1 : -1;
        const idx = Math.max(
          0,
          sc.findIndex((n) => n >= p),
        );
        const by = rand() < 0.75 ? 1 : 2;
        let q = sc[Math.max(0, Math.min(sc.length - 1, idx + dir * by))]!;
        if (!inRange(q)) q = sc[Math.max(0, Math.min(sc.length - 1, idx - dir * by))]!;
        midi = q;
      }
      leap = midi - p;
      p = midi;
      if (b === 0) first.push(midi);
      const final = b === 7 && last;
      const eighths = kind === 'jig' ? 6 : 4;
      out.push({
        bar: b,
        e,
        len: final ? eighths - e : len,
        midi,
        vel: 0.64 + (strong ? 0.07 : 0) + 0.05 * Math.sin(Math.PI * x) + (rand() - 0.5) * 0.05,
      });
    });
  });
  return out;
}

function writeTune(rand: Rand, kind: FestivalKind, mode: FestivalMode, tonic: number): Tune {
  const cA = harmony(rand, FESTIVAL_A, mode);
  const cB = harmony(rand, FESTIVAL_B, mode);
  return {
    kind,
    A: { chords: cA, notes: writePart(rand, kind, mode, tonic, cA, 0) },
    B: { chords: cB, notes: writePart(rand, kind, mode, tonic, cB, 3) },
  };
}

/** What the band can field at a given rank of town (0 hamlet to 4 city). */
export interface Band {
  lead: Instrument;
  bass: boolean;
  tambourine: boolean;
  claps: boolean;
  accordion: boolean;
  fiddle: boolean;
  second: boolean;
}

export function bandFor(rank: number, lead: Instrument): Band {
  const r = Math.max(0, Math.min(4, Math.floor(rank)));
  return {
    lead,
    bass: r >= 1,
    tambourine: r >= 1,
    claps: r >= 1,
    accordion: r >= 2,
    fiddle: r >= 3,
    second: r >= 4,
  };
}

/** The set, in order: [tune, which time through it]. */
const SET: readonly [FestivalKind, number][] = [
  ['jig', 0],
  ['jig', 1],
  ['polka', 0],
  ['polka', 1],
  ['jig', 2],
];

interface Draft {
  beat: number;
  beats: number;
  midi: number;
  inst: Instrument;
  voice: Voice;
  vel: number;
  staccato?: boolean;
}

/** Writes the festival set a director's choice names. */
export function composeFestival(choice: PieceChoice): Piece {
  const { key } = choice;
  const rand = seededRand(choice.seed * 7919 + key * 31 + 4093);
  const rank = Math.max(0, Math.min(4, Math.floor(choice.ensemble ?? 2)));
  const mode: FestivalMode = rand() < 0.35 ? 'mixolydian' : 'major';
  const tempo = 110 + Math.floor(rand() * 11);
  const spb = 60 / tempo;
  const lead: Instrument = rand() < 0.65 ? 'flute' : 'clarinet';
  const band = bandFor(rank, lead);
  // The lead's tonic sits in the comfortable octave of the whistle.
  const tonic = key + (key >= 53 ? 12 : 24);
  const tunes: Record<FestivalKind, Tune> = {
    jig: writeTune(rand, 'jig', mode, tonic),
    polka: writeTune(rand, 'polka', mode, tonic),
  };
  const drafts: Draft[] = [];
  const cuts: number[] = [];
  const add = (d: Draft): void => {
    drafts.push(d);
  };
  const clapVar = (): number => 1 + Math.floor(rand() * 4);

  // A bar of count-in: the drum says two, and the tambourine shakes into the downbeat.
  add({ beat: 0, beats: 0.25, midi: 1, inst: 'drum', voice: 'drums', vel: 0.8 });
  add({ beat: 1, beats: 0.25, midi: 1, inst: 'drum', voice: 'drums', vel: 0.9 });
  add({ beat: 1.5, beats: 0.25, midi: 3, inst: 'drum', voice: 'drums', vel: 0.5 });
  if (band.tambourine) add({ beat: 1.5, beats: 0.25, midi: 1, inst: 'tambourine', voice: 'drums', vel: 0.5 });

  let bar = 1;
  for (const [kind, time] of SET) {
    const tune = tunes[kind];
    const epb = EIGHTHS[kind];
    const eights = kind === 'jig' ? 6 : 4;
    for (const name of ['A', 'A', 'B', 'B'] as const) {
      const part = tune[name === 'A' ? 'A' : 'B'];
      const isB = name === 'B';
      const at = (b: number, e: number): number => (bar + b) * BAR + e / epb;
      // The tune.
      for (const n of part.notes) {
        const beats = n.len / epb;
        const beat = at(n.bar, n.e);
        const dur = beats * 0.9;
        add({ beat, beats: dur, midi: n.midi, inst: band.lead, voice: 'lead', vel: n.vel });
        if (time >= 1 && n.len >= 2 && (n.bar + Math.floor(n.e)) % 2 === 0) {
          // A cut: a quick grace note a scale step above the long one.
          const pcs = festivalScale(mode);
          let up = n.midi + 1;
          while (!pcs.includes(pc(up - tonic))) up++;
          add({ beat: beat - 0.07, beats: 0.06, midi: up, inst: band.lead, voice: 'lead', vel: 0.42 });
        }
        if (band.fiddle && time >= 1)
          add({ beat, beats: dur * 0.85, midi: n.midi, inst: 'fiddle', voice: 'lead', vel: n.vel * 0.55 });
        if (band.accordion && time >= 1 && isB)
          add({ beat, beats: dur, midi: n.midi - 12, inst: 'accordion', voice: 'comp', vel: n.vel * 0.4 });
        if (band.second && isB)
          add({
            beat,
            beats: dur,
            midi: n.midi - 12,
            inst: band.lead === 'flute' ? 'clarinet' : 'flute',
            voice: 'lead',
            vel: n.vel * 0.4,
          });
      }
      // The accompaniment, bar by bar.
      let prev: number[] | null = null;
      for (let b = 0; b < 8; b++) {
        const chord = part.chords[b]!;
        const v = voice(chord, key, prev, 52, 69, false);
        prev = v;
        const root = fit(key + chord.tones[0]!, 40, 52);
        const fifth = fit(key + chord.tones[2]!, 43, 55);
        const down = b % 2 === 0 ? root : fifth;
        const second = kind === 'jig' ? 3 : 2;
        // The guitar's boom-chick: a bass note on the first beat, the chord on the second (and a
        // light upstroke), every one stopping when it is written to.
        add({
          beat: at(b, 0),
          beats: 0.6,
          midi: down,
          inst: 'guitar',
          voice: 'comp',
          vel: band.bass ? 0.55 : 0.7,
          staccato: true,
        });
        for (const m of v)
          add({
            beat: at(b, second),
            beats: 0.3,
            midi: m,
            inst: 'guitar',
            voice: 'comp',
            vel: 0.5,
            staccato: true,
          });
        const upAt = kind === 'jig' ? 5 : 3;
        for (const m of v.slice(1))
          add({
            beat: at(b, upAt),
            beats: 0.2,
            midi: m,
            inst: 'guitar',
            voice: 'comp',
            vel: 0.3,
            staccato: true,
          });
        // The drum: a thump on each beat, a ghost tap before the next bar.
        add({ beat: at(b, 0), beats: 0.25, midi: 1, inst: 'drum', voice: 'drums', vel: 0.85 });
        add({ beat: at(b, second), beats: 0.25, midi: 1, inst: 'drum', voice: 'drums', vel: 0.6 });
        add({ beat: at(b, eights - 1), beats: 0.25, midi: 3, inst: 'drum', voice: 'drums', vel: 0.28 });
        if (band.bass) {
          add({
            beat: at(b, 0),
            beats: 0.85,
            midi: b % 2 === 0 ? root : fifth,
            inst: 'bass',
            voice: 'bass',
            vel: 0.62,
            staccato: true,
          });
          add({
            beat: at(b, second),
            beats: 0.6,
            midi: b % 2 === 0 ? fifth : root,
            inst: 'bass',
            voice: 'bass',
            vel: 0.5,
            staccato: true,
          });
        }
        if (band.tambourine) {
          const offs = kind === 'jig' ? [2, 5] : [1, 3];
          offs.forEach((o, k) =>
            add({
              beat: at(b, o),
              beats: 0.25,
              midi: 2,
              inst: 'tambourine',
              voice: 'drums',
              vel: k ? 0.5 : 0.4,
            }),
          );
          if (b % 4 === 3)
            add({
              beat: at(b, offs[1]!),
              beats: 0.25,
              midi: 1,
              inst: 'tambourine',
              voice: 'drums',
              vel: 0.55,
            });
        }
        if (band.claps && isB) {
          const claps = kind === 'jig' ? [0, 3] : [2];
          claps.forEach((o) =>
            add({
              beat: at(b, o),
              beats: 0.2,
              midi: clapVar(),
              inst: 'clap',
              voice: 'crowd',
              vel: o === 0 ? 0.5 : 0.6,
            }),
          );
        }
        if (band.accordion) {
          const av = voice(chord, key, null, 55, 70, false);
          if (isB) {
            // A long squeeze, the bellows swelling through the bar.
            for (const m of av)
              add({
                beat: at(b, 0),
                beats: BAR * 0.95,
                midi: m,
                inst: 'accordion',
                voice: 'comp',
                vel: 0.36,
              });
          } else {
            for (const o of [0, second])
              for (const m of av)
                add({
                  beat: at(b, o),
                  beats: (second / epb) * 0.85,
                  midi: m,
                  inst: 'accordion',
                  voice: 'comp',
                  vel: o ? 0.3 : 0.36,
                });
          }
        }
      }
      // A roll into the end of each tune's second B.
      if (isB && part === tune.B && name === 'B') {
        for (let k = 0; k < 3; k++)
          add({
            beat: at(7, eights - 3 + k),
            beats: 0.2,
            midi: 4,
            inst: 'drum',
            voice: 'drums',
            vel: 0.4 + k * 0.1,
          });
      }
      bar += 8;
      cuts.push(bar * BAR * spb);
    }
  }
  // The set's own end is the written ending too.
  const end = bar * BAR;
  const ending = writeEnding(rand, band, mode, tonic, key, tempo);
  cuts.pop();
  const notes = [
    ...toNotes(drafts, spb, rand),
    ...ending.notes.map((n) => ({ ...n, time: n.time + end * spb })),
  ].sort((a, b) => a.time - b.time || a.midi - b.midi);
  return {
    style: 'festival',
    key,
    tempo,
    meter: 3,
    bars: bar + 2,
    notes,
    seconds: end * spb + ending.seconds,
    mode,
    cuts,
    ending,
  };
}

/** Beats to seconds, with a player's looseness (the drum and bass tight, the tune a little behind). */
function toNotes(drafts: Draft[], spb: number, rand: Rand): Note[] {
  return drafts.map((d) => {
    const loose = d.voice === 'bass' || d.voice === 'drums' ? 0.004 : d.voice === 'lead' ? 0.01 : 0.007;
    const time = Math.max(0, d.beat * spb + (rand() - 0.5) * 2 * loose);
    const dur = Math.max(0.04, d.beats * spb - 0.02);
    const out: Note = {
      time,
      dur,
      midi: d.midi,
      inst: d.inst,
      voice: d.voice,
      vel: Math.max(0.05, Math.min(1, d.vel * 0.9)),
    };
    if (d.staccato) out.staccato = true;
    return out;
  });
}

/**
 * The band's ending, from the top of a bar: a run down to the tonic over a drum roll, then a held
 * chord with the whole band on it and the crowd's clap. Times are from its start.
 */
export function writeEnding(
  rand: Rand,
  band: Band,
  mode: FestivalMode,
  tonic: number,
  key: number,
  tempo: number,
): { notes: Note[]; seconds: number } {
  const spb = 60 / tempo;
  const d: Draft[] = [];
  const pcs = festivalScale(mode);
  const up = (from: number, steps: number): number => {
    let m = from;
    let k = steps;
    while (k !== 0) {
      m += k > 0 ? 1 : -1;
      if (pcs.includes(pc(m - tonic))) k += k > 0 ? -1 : 1;
    }
    return m;
  };
  const home = fit(tonic, tonic - 5, tonic + 12);
  // Down the scale into the tonic: five, four, three, two, then home held.
  const line = [up(home, 4), up(home, 3), up(home, 2), up(home, 1)];
  line.forEach((m, i) =>
    d.push({ beat: i * 0.5, beats: 0.45, midi: m, inst: band.lead, voice: 'lead', vel: 0.62 + i * 0.03 }),
  );
  d.push({ beat: 2, beats: 2.4, midi: home, inst: band.lead, voice: 'lead', vel: 0.7 });
  // The drum rolls into it and the band lands together.
  for (const [b, v] of [
    [0, 0.5],
    [0.5, 0.5],
    [1, 0.6],
    [1.25, 0.6],
    [1.5, 0.7],
    [1.75, 0.8],
  ] as const)
    d.push({ beat: b, beats: 0.2, midi: 4, inst: 'drum', voice: 'drums', vel: v });
  d.push({ beat: 2, beats: 0.3, midi: 1, inst: 'drum', voice: 'drums', vel: 1 });
  if (band.tambourine) d.push({ beat: 2, beats: 0.3, midi: 1, inst: 'tambourine', voice: 'drums', vel: 0.6 });
  if (band.claps) {
    d.push({ beat: 2, beats: 0.3, midi: 4, inst: 'clap', voice: 'crowd', vel: 0.8 });
    d.push({ beat: 2.02, beats: 0.3, midi: 2, inst: 'clap', voice: 'crowd', vel: 0.55 });
  }
  // The held chord: the tonic triad.
  const triad = voice(chordInfo('I', 'major'), key, null, 52, 69, false);
  for (const m of triad) d.push({ beat: 2, beats: 1.2, midi: m, inst: 'guitar', voice: 'comp', vel: 0.55 });
  d.push({
    beat: 2,
    beats: 2.2,
    midi: fit(key, 40, 52),
    inst: band.bass ? 'bass' : 'guitar',
    voice: 'bass',
    vel: 0.65,
  });
  if (band.accordion)
    for (const m of triad)
      d.push({ beat: 2, beats: 2.2, midi: m, inst: 'accordion', voice: 'comp', vel: 0.4 });
  if (band.fiddle) d.push({ beat: 2, beats: 2.2, midi: home, inst: 'fiddle', voice: 'lead', vel: 0.4 });
  return { notes: toNotes(d, spb, rand), seconds: 2 * spb + 3.2 };
}
