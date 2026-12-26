// What a face does, said once. For everything a figure can be told to do (`MOTION`, the sim's own anims, a
// `TASK`) the table below has a mood: how far the mouth's corners go up, the jaw down, the lids over the eyes, the
// brows up or together, and where the eyes are. A mood has two ends, at rest and at the beat of the doing (the
// hammer's blow, the pipe at the mouth, a dance's step), and the face goes between them with it. On top of that
// everybody has a temper of their own from the seed, the weary droop, a talker's mouth goes in syllables, and
// people blink.
//
// It is written twice, as walk.ts writes the walk: `expressionGlsl` for the near figures' vertex shader and
// `expression` in TypeScript. A test runs the one against the other. What the numbers do to a face is
// facePaint.ts' business.
import { TASK, type TaskKind } from './tasks';

/** What a face can do, each a plain number (its range in `EXPRESSION_RANGE`). */
export interface Expression {
  /** The mouth's corners: 1 a broad smile that reaches the eyes; below 0 they droop. */
  smile: number;
  /** The jaw: 1 as far down as it goes; below 0 the lips are pressed together. */
  open: number;
  /** The lips drawn in to a small round (1: a whistle), or spread (below 0). */
  purse: number;
  /** The upper lids: 0 wide awake, 1 shut. */
  lids: number;
  /** The brows: 1 as high as they go, below 0 low over the eyes. */
  brow: number;
  /** The brows drawn together over the nose. */
  frown: number;
  /** Where the eyes are by the doing: 0 ahead and about, -1 down on the hands or a page, 1 up. */
  look: number;
}
export const EXPRESSION_KEYS = ['smile', 'open', 'purse', 'lids', 'brow', 'frown', 'look'] as const;
type Key = (typeof EXPRESSION_KEYS)[number];
export const EXPRESSION_RANGE: Readonly<Record<Key, readonly [number, number]>> = {
  smile: [-0.6, 1],
  open: [-1, 1],
  purse: [-0.4, 1],
  lids: [0, 1],
  brow: [-1, 1],
  frown: [0, 1],
  look: [-1, 1],
};

/** A mood at rest, and what changes of it at the beat. */
interface Mood {
  rest: Partial<Expression>;
  beat?: Partial<Expression>;
}

/** The moods, by what brings them on. What is left out is 0, but for the lids, which rest a quarter down. */
export const MOODS = {
  /** Standing, walking, sitting about: calm, with a trace of a smile. */
  calm: { rest: { smile: 0.12 } },
  /** Something heavy against the chest. */
  carry: { rest: { smile: 0.04, open: -0.3, frown: 0.16, brow: -0.08 } },
  /** The small acts of standing: a look about, hands on the hips, a stretch (and a yawn), the sky, the hat. */
  look: { rest: { smile: 0.12 }, beat: { brow: 0.25, lids: 0.16 } },
  hips: { rest: { smile: 0.12 }, beat: { smile: 0.22, lids: 0.32 } },
  stretch: { rest: { smile: 0.12 }, beat: { smile: 0.05, open: 0.42, lids: 0.9, brow: 0.3 } },
  sky: { rest: { smile: 0.12 }, beat: { smile: 0.14, lids: 0.48, frown: 0.34, open: 0.06, look: 0.7 } },
  hat: { rest: { smile: 0.12 }, beat: { smile: 0.3, lids: 0.34 } },
  /** Somebody waves: a real smile, and the brows go up as the hand does (`flash`). */
  wave: { rest: { smile: 0.3 }, beat: { smile: 0.86, open: 0.16, lids: 0.26 } },
  hail: { rest: { smile: 0.78, open: 0.12, brow: 0.16 }, beat: { smile: 0.86, open: 0.2, brow: 0.34 } },
  /** A hand to the hat, a nod. */
  greet: { rest: { smile: 0.5, brow: 0.22 }, beat: { smile: 0.62, brow: 0.05, lids: 0.42 } },
  /** Talking: the syllables are laid over it. */
  talk: { rest: { smile: 0.2 }, beat: { smile: 0.2 } },
  /** Dancing, skipping, jumping about, a throw, clapping, a rope turned. */
  dance: { rest: { smile: 0.8, open: 0.2, brow: 0.16 }, beat: { smile: 0.92, open: 0.36, brow: 0.3 } },
  hop: { rest: { smile: 0.86, open: 0.26, brow: 0.2 }, beat: { smile: 1, open: 0.55, brow: 0.45 } },
  throw: {
    rest: { smile: 0.42, open: 0.05, frown: 0.18, lids: 0.32 },
    beat: { smile: 0.82, open: 0.36, brow: 0.3 },
  },
  clap: { rest: { smile: 0.74, open: 0.14, brow: 0.12 }, beat: { smile: 0.84, open: 0.24, brow: 0.2 } },
  turn: { rest: { smile: 0.5 }, beat: { smile: 0.62, open: 0.1, brow: 0.15 } },
  /** An instrument: absorbed, the lids low. */
  fiddle: {
    rest: { smile: 0.12, lids: 0.6, brow: 0.14, open: -0.1, look: -0.35 },
    beat: { smile: 0.2, lids: 0.7, brow: 0.38, frown: 0.12, look: -0.35 },
  },
  lute: { rest: { smile: 0.26, lids: 0.46, look: -0.4 }, beat: { smile: 0.36, lids: 0.54, brow: 0.2 } },
  recorder: {
    rest: { purse: 0.72, lids: 0.46, look: -0.3 },
    beat: { purse: 0.86, lids: 0.56, brow: 0.3, look: -0.3 },
  },
  whistle: { rest: { purse: 0.8, open: 0.05, lids: 0.32 }, beat: { purse: 0.95, open: 0.08, brow: 0.32 } },
  /** Work: attention, and an effort at the stroke. */
  strain: {
    rest: { smile: 0.02, open: -0.3, frown: 0.24, brow: -0.06, lids: 0.3, look: -0.55 },
    beat: { smile: 0, open: -0.8, frown: 0.6, brow: -0.24, lids: 0.46, look: -0.6 },
  },
  effort: {
    rest: { smile: 0.05, open: -0.2, frown: 0.18, brow: -0.04, lids: 0.3, look: -0.55 },
    beat: { smile: 0.04, open: -0.5, frown: 0.38, brow: -0.14, lids: 0.36, look: -0.6 },
  },
  care: {
    rest: { smile: 0.08, open: -0.12, frown: 0.14, lids: 0.34, look: -0.65 },
    beat: { smile: 0.08, open: -0.26, frown: 0.26, brow: -0.05, lids: 0.36, look: -0.65 },
  },
  /** Light work that leaves the mind free: a broom, crumbs for the ducks, a line in the water. */
  ease: { rest: { smile: 0.2, lids: 0.32, look: -0.5 }, beat: { smile: 0.26, lids: 0.32, look: -0.5 } },
  /** The hands out to a fire. */
  warm: { rest: { smile: 0.36, lids: 0.5, look: -0.3 }, beat: { smile: 0.46, lids: 0.62, look: -0.3 } },
  /** A word held and called over a street. */
  call: {
    rest: { smile: 0.1, open: 0.16, brow: 0.1 },
    beat: { smile: 0.16, open: 0.95, brow: 0.55, lids: 0.3 },
  },
  /** Up at a washing line, a wick. */
  reach: { rest: { smile: 0.08, open: 0.05, brow: 0.24, lids: 0.14, look: 0.6 } },
  /** Something in both hands. */
  hold: { rest: { smile: 0.14, frown: 0.06, look: -0.3 } },
  /** Eyes down on a page. */
  read: { rest: { smile: 0.06, frown: 0.14, lids: 0.44, look: -0.9 } },
  /** A pipe, and a cup: the lips round it at the draw, content between. */
  pipe: { rest: { smile: 0.3, lids: 0.42 }, beat: { purse: 0.62, lids: 0.6, smile: 0.05, brow: 0.1 } },
  cup: {
    rest: { smile: 0.26, lids: 0.34 },
    beat: { purse: 0.45, open: 0.06, lids: 0.56, brow: 0.12, look: -0.5 },
  },
  /** Asleep: the lids shut, the jaw a little loose with the breath. */
  sleep: { rest: { smile: 0.06, open: 0.07, lids: 1 }, beat: { smile: 0.06, open: 0.2, lids: 1 } },
} as const satisfies Record<string, Mood>;
export type MoodKey = keyof typeof MOODS;
const MOOD_KEYS = Object.keys(MOODS) as MoodKey[];
const LIDS_REST = 0.26;

/** What each task (tasks.ts) is to the face that does it. */
export const TASK_MOOD: Readonly<Record<TaskKind, MoodKey>> = {
  [TASK.cast]: 'ease',
  [TASK.scatter]: 'ease',
  [TASK.pour]: 'care',
  [TASK.snip]: 'care',
  [TASK.draw]: 'effort',
  [TASK.chop]: 'strain',
  [TASK.saw]: 'effort',
  [TASK.sow]: 'ease',
  [TASK.hoe]: 'effort',
  [TASK.scythe]: 'effort',
  [TASK.bind]: 'effort',
  [TASK.warm]: 'warm',
  [TASK.browse]: 'look',
  [TASK.haul]: 'strain',
  [TASK.steady]: 'effort',
  [TASK.call]: 'call',
  [TASK.taper]: 'reach',
  [TASK.shelter]: 'care',
  [TASK.ring]: 'effort',
  [TASK.spade]: 'strain',
};
/** The four kinds of work (WORK_LEAN in walk.ts), standing's acts (`STAND`), instruments and seats, by their kind. */
const WORK_MOOD: readonly MoodKey[] = ['strain', 'effort', 'care', 'ease'];
const STAND_MOOD: readonly MoodKey[] = ['calm', 'look', 'hips', 'stretch', 'sky', 'hat', 'wave'];
const PLAY_MOOD: readonly MoodKey[] = ['fiddle', 'fiddle', 'dance', 'lute', 'recorder', 'whistle'];
const SIT_MOOD: readonly MoodKey[] = ['calm', 'read', 'pipe', 'cup'];
const HOLD_MOOD: readonly MoodKey[] = ['hold', 'read'];
/** The motions with one mood whatever their kind, by `MOTION`'s and the sim's own numbers (materials.ts). */
const MOTION_MOOD: Readonly<Record<number, MoodKey>> = {
  2: 'carry',
  3: 'hop',
  16: 'talk',
  18: 'hail',
  20: 'dance',
  21: 'clap',
  23: 'reach',
  24: 'throw',
  25: 'hop',
  26: 'pipe',
  27: 'turn',
  31: 'sleep',
};

/** What a figure is told, as its instance's attributes have it (`iMotion`, `iGait`), and the clock. */
export interface FaceInput {
  motion: number;
  kind: number;
  phase: number;
  seconds: number;
  seed: number;
  /** `iGait.x`: how far through an act of standing it is. */
  damp?: number;
  /** `iGait.z`: well below 0 is weary. */
  posture?: number;
  /** The doing's own beat where the rig has one, 0 to 1: a stroke of work, a task's, the draw at a pipe. */
  beat?: number;
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const fract = (v: number): number => v - Math.floor(v);
function smoothstep(a: number, b: number, x: number): number {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
}
/** A number from 0 to 1 out of a whole one. */
const dice = (n: number): number => fract(Math.sin(n * 12.9898 + 4.137) * 43758.5453);

/** Which mood a motion is, by `MOOD_KEYS`' count: the twin of the shader's `qMoodOf`. */
export function moodOf(motion: number, kind: number): MoodKey {
  const k = Math.max(0, Math.floor(kind + 0.01));
  if (motion === 4) return WORK_MOOD[Math.min(3, k)]!;
  if (motion === 17) return k > 3 ? 'greet' : 'hail';
  if (motion === 19) return SIT_MOOD[k % 4]!;
  if (motion === 22) return PLAY_MOOD[Math.min(5, k)]!;
  if (motion === 28) return HOLD_MOOD[Math.min(1, k)]!;
  if (motion === 29) return STAND_MOOD[Math.min(6, k)]!;
  if (motion === 30) return TASK_MOOD[Math.min(19, k) as TaskKind];
  return MOTION_MOOD[motion] ?? 'calm';
}

/**
 * How shut the eyes are for a blink, 0 to 1: one at no fixed time in every three seconds or so, a fifth of a second
 * long, now and then a second on its heels.
 */
export function blink(seconds: number, seed: number): number {
  const c = seconds * 0.34 + seed * 0.618;
  const i = Math.floor(c);
  const at = 0.12 + 0.7 * dice(i);
  const d = Math.abs(c - i - at);
  const again = dice(i + 0.5) > 0.8 ? 1 - smoothstep(0, 0.034, Math.abs(c - i - at - 0.1)) : 0;
  return Math.max(1 - smoothstep(0, 0.036, d), again);
}

/** A talker's mouth: how far open, and how round, and the lift of the brows on a stress. */
export function speech(seconds: number, seed: number): { open: number; purse: number; stress: number } {
  // Phrases of two seconds or so with a breath between them, no two as long.
  const p = seconds * 0.4 + seed * 1.71;
  const pi = Math.floor(p);
  const pf = p - pi;
  const end = 0.52 + 0.34 * dice(pi + 0.3);
  const on = smoothstep(0, 0.07, pf) * (1 - smoothstep(end, end + 0.08, pf));
  // Syllables, four and a half a second, each as wide as it happens to be; between two the lips meet or nearly.
  const s = seconds * (4.2 + 0.8 * dice(Math.floor(seed * 7))) + seed * 3.3;
  const si = Math.floor(s);
  const sf = s - si;
  const edge = (n: number): number => Math.max(0, dice(n + 0.11) - 0.42) * 0.55;
  const round = (n: number): number => {
    const r = dice(n + 0.77);
    return r < 0.3 ? 0.62 : r > 0.72 ? -0.22 : 0.08;
  };
  const w = sf * sf * (3 - 2 * sf);
  const e0 = edge(si);
  const e1 = edge(si + 1);
  const wide = 0.3 + 0.7 * dice(si + 0.41);
  const swell = Math.sin(sf * Math.PI);
  const open = mix(e0, e1, w) + (wide - (e0 + e1) * 0.5) * swell * swell;
  const at = 0.16 + 0.3 * dice(pi + 0.61);
  const stress = (dice(pi + 0.91) > 0.35 ? 1 : 0) * (1 - smoothstep(0, 0.13, Math.abs(pf - at)));
  return { open: open * on, purse: mix(round(si), round(si + 1), w) * on, stress };
}

/** The face at a moment (see `Expression`): the twin of the shader's `qExpression`. */
export function expression(
  o: FaceInput,
  out: Expression = { smile: 0, open: 0, purse: 0, lids: 0, brow: 0, frown: 0, look: 0 },
): Expression {
  const { motion, phase, seconds: t, seed } = o;
  const damp = clamp(o.damp ?? 0, 0, 1);
  const key = moodOf(motion, o.kind);
  const m: Mood = MOODS[key];
  // The beat: the rig's own for work, a task and a draw at a pipe; an act of standing by how far through it one is;
  // the step of what goes to music; a sleeper's breath.
  let b = clamp(o.beat ?? 0, 0, 1);
  if (motion === 29) b = smoothstep(0, 0.2, damp) * (1 - smoothstep(0.8, 1, damp));
  else if (motion === 3) b = Math.abs(Math.sin(t * 5.5 + seed));
  else if (motion === 24) b = smoothstep(0.42, 0.62, fract(phase / (Math.PI * 2)));
  else if (motion > 19.5 && motion < 25.5) b = 0.5 + 0.5 * Math.sin(phase * 2);
  else if (motion > 15.5 && motion < 18.5) b = 0.5 + 0.5 * Math.sin(t * 2.4 + seed);
  else if (motion === 27) b = 0.5 + 0.5 * Math.sin(phase);
  else if (motion === 31) b = 0.5 + 0.5 * Math.sin(t * 1.1 + seed * 1.3);
  if (motion === 24) b *= 1 - smoothstep(0.86, 1, fract(phase / (Math.PI * 2)));
  const at = (k: Key): number => {
    const rest = m.rest[k] ?? (k === 'lids' ? LIDS_REST : 0);
    return m.beat ? mix(rest, m.beat[k] ?? (k === 'lids' ? LIDS_REST : 0), b) : rest;
  };
  // A temper of one's own: some smile easily, some have heavier lids; and nobody's face is quite still.
  const easy = fract(seed * 7.13 + 0.21) - 0.4;
  const heavy = fract(seed * 3.77 + 0.57) - 0.5;
  const weary = smoothstep(0.3, 0.9, -(o.posture ?? 0));
  const awake = motion === 31 ? 0 : 1;
  let smile = at('smile') + (0.2 * easy + 0.05 * Math.sin(t * 0.37 + seed)) * awake - 0.34 * weary * awake;
  let open = at('open');
  let purse = at('purse');
  let lids = at('lids') + (0.13 * heavy + 0.03 * Math.sin(t * 0.29 + seed * 2.1) + 0.2 * weary) * awake;
  let brow = at('brow') + (0.05 * Math.sin(t * 0.23 + seed * 1.7) - 0.14 * weary) * awake;
  const frown = at('frown') + 0.08 * weary * awake;
  // The brows go up as the hand does, and come down while it waves.
  if (motion === 29 && key === 'wave')
    brow += 0.85 * smoothstep(0.02, 0.16, damp) * (1 - smoothstep(0.24, 0.5, damp));
  if (key === 'talk' || (motion === 28 && key === 'read')) {
    const talk = speech(t, seed);
    open += talk.open * (0.44 + 0.2 * (easy + 0.4));
    purse += talk.purse * 0.7;
    brow += talk.stress * 0.5;
    smile -= talk.open * 0.06;
  }
  // A smile narrows the eyes from below, and lids that look down come down.
  lids = mix(lids, 1, blink(t, seed) * awake);
  out.smile = clamp(smile, -0.6, 1);
  out.open = clamp(open, -1, 1);
  out.purse = clamp(purse, -0.4, 1);
  out.lids = clamp(lids, 0, 1);
  out.brow = clamp(brow, -1, 1);
  out.frown = clamp(frown, 0, 1);
  out.look = clamp(at('look'), -1, 1);
  return out;
}

const f = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/**
 * The shader's copy: `qExpression(anim, kind, ph, t, seed, damp, post, beat)` sets `qSmile`, `qOpen`, `qPurse`,
 * `qLids`, `qBrow`, `qFrown` and `qLook`. Plain statements and scalars, which the test reads back.
 */
export function expressionGlsl(): string {
  const id = (k: MoodKey): string => f(MOOD_KEYS.indexOf(k));
  const pick = (list: readonly MoodKey[], kind: string): string =>
    list.map((k, i) => (i === list.length - 1 ? id(k) : `${kind} < ${f(i + 0.5)} ? ${id(k)} : `)).join('');
  const rows = MOOD_KEYS.map((key, i) => {
    const m: Mood = MOODS[key];
    const set = EXPRESSION_KEYS.map((k, n) => {
      const none = k === 'lids' ? LIDS_REST : 0;
      const rest = m.rest[k] ?? none;
      const beat = m.beat ? (m.beat[k] ?? none) : rest;
      return rest === none && beat === none
        ? ''
        : rest === beat
          ? `v${n} = ${f(rest)};`
          : `v${n} = mix(${f(rest)}, ${f(beat)}, b);`;
    });
    return `${i === 0 ? 'if' : 'else if'} (m < ${f(i + 0.5)}) { ${set.filter(Boolean).join(' ')} }`;
  });
  return /* glsl */ `
float qSmile; float qOpen; float qPurse; float qLids; float qBrow; float qFrown; float qLook;
float qDice(float n) { return fract(sin(n * 12.9898 + 4.137) * 43758.5453); }
float qMoodOf(float anim, float kind) {
  float k = max(0.0, floor(kind + 0.01));
  float s = k - 4.0 * floor(k * 0.25);
  if (anim > 3.5 && anim < 4.5) return ${pick(WORK_MOOD, 'k')};
  if (anim > 16.5 && anim < 17.5) return k > 3.0 ? ${id('greet')} : ${id('hail')};
  if (anim > 18.5 && anim < 19.5) return ${pick(SIT_MOOD, 's')};
  if (anim > 21.5 && anim < 22.5) return ${pick(PLAY_MOOD, 'k')};
  if (anim > 27.5 && anim < 28.5) return ${pick(HOLD_MOOD, 'k')};
  if (anim > 28.5 && anim < 29.5) return ${pick(STAND_MOOD, 'k')};
  if (anim > 29.5 && anim < 30.5) return ${pick(
    Array.from({ length: 20 }, (_, i) => TASK_MOOD[i as TaskKind]),
    'k',
  )};
${Object.entries(MOTION_MOOD)
  .map(([m, k]) => `  if (anim > ${f(Number(m) - 0.5)} && anim < ${f(Number(m) + 0.5)}) return ${id(k)};`)
  .join('\n')}
  return ${id('calm')};
}
float qBlink(float t, float seed) {
  float c = t * 0.34 + seed * 0.618;
  float i = floor(c);
  float at = 0.12 + 0.7 * qDice(i);
  float d = abs(c - i - at);
  float again = qDice(i + 0.5) > 0.8 ? 1.0 - smoothstep(0.0, 0.034, abs(c - i - at - 0.1)) : 0.0;
  return max(1.0 - smoothstep(0.0, 0.036, d), again);
}
float qLipsMeet(float n) { return max(0.0, qDice(n + 0.11) - 0.42) * 0.55; }
float qLipsRound(float n) {
  float r = qDice(n + 0.77);
  return r < 0.3 ? 0.62 : (r > 0.72 ? -0.22 : 0.08);
}
float qSpeakOpen; float qSpeakPurse; float qSpeakStress;
void qSpeech(float t, float seed) {
  float p = t * 0.4 + seed * 1.71;
  float pi = floor(p);
  float pf = p - pi;
  float end = 0.52 + 0.34 * qDice(pi + 0.3);
  float on = smoothstep(0.0, 0.07, pf) * (1.0 - smoothstep(end, end + 0.08, pf));
  float s = t * (4.2 + 0.8 * qDice(floor(seed * 7.0))) + seed * 3.3;
  float si = floor(s);
  float sf = s - si;
  float w = sf * sf * (3.0 - 2.0 * sf);
  float e0 = qLipsMeet(si);
  float e1 = qLipsMeet(si + 1.0);
  float wide = 0.3 + 0.7 * qDice(si + 0.41);
  float swell = sin(sf * 3.14159265);
  float at = 0.16 + 0.3 * qDice(pi + 0.61);
  qSpeakOpen = (mix(e0, e1, w) + (wide - (e0 + e1) * 0.5) * swell * swell) * on;
  qSpeakPurse = mix(qLipsRound(si), qLipsRound(si + 1.0), w) * on;
  qSpeakStress = (qDice(pi + 0.91) > 0.35 ? 1.0 : 0.0) * (1.0 - smoothstep(0.0, 0.13, abs(pf - at)));
}
void qExpression(float anim, float kind, float ph, float t, float seed, float damp, float post, float beat) {
  float m = qMoodOf(anim, kind);
  float b = clamp(beat, 0.0, 1.0);
  float asleep = anim > 30.5 && anim < 31.5 ? 1.0 : 0.0;
  float acts = anim > 28.5 && anim < 29.5 ? 1.0 : 0.0;
  float thrown = fract(ph / 6.28318531);
  if (acts > 0.5) b = smoothstep(0.0, 0.2, damp) * (1.0 - smoothstep(0.8, 1.0, damp));
  else if (anim > 2.5 && anim < 3.5) b = abs(sin(t * 5.5 + seed));
  else if (anim > 23.5 && anim < 24.5) b = smoothstep(0.42, 0.62, thrown) * (1.0 - smoothstep(0.86, 1.0, thrown));
  else if (anim > 19.5 && anim < 25.5) b = 0.5 + 0.5 * sin(ph * 2.0);
  else if (anim > 15.5 && anim < 18.5) b = 0.5 + 0.5 * sin(t * 2.4 + seed);
  else if (anim > 26.5 && anim < 27.5) b = 0.5 + 0.5 * sin(ph);
  else if (asleep > 0.5) b = 0.5 + 0.5 * sin(t * 1.1 + seed * 1.3);
  float v0 = 0.0; float v1 = 0.0; float v2 = 0.0; float v3 = ${f(LIDS_REST)}; float v4 = 0.0; float v5 = 0.0; float v6 = 0.0;
  ${rows.join('\n  ')}
  float easy = fract(seed * 7.13 + 0.21) - 0.4;
  float heavy = fract(seed * 3.77 + 0.57) - 0.5;
  float weary = smoothstep(0.3, 0.9, -post);
  float awake = 1.0 - asleep;
  v0 += (0.2 * easy + 0.05 * sin(t * 0.37 + seed) - 0.34 * weary) * awake;
  v3 += (0.13 * heavy + 0.03 * sin(t * 0.29 + seed * 2.1) + 0.2 * weary) * awake;
  v4 += (0.05 * sin(t * 0.23 + seed * 1.7) - 0.14 * weary) * awake;
  v5 += 0.08 * weary * awake;
  if (acts > 0.5 && m > ${f(MOOD_KEYS.indexOf('wave') - 0.5)} && m < ${f(MOOD_KEYS.indexOf('wave') + 0.5)}) v4 += 0.85 * smoothstep(0.02, 0.16, damp) * (1.0 - smoothstep(0.24, 0.5, damp));
  if ((anim > 15.5 && anim < 16.5) || (anim > 27.5 && anim < 28.5 && kind > 0.5)) {
    qSpeech(t, seed);
    v1 += qSpeakOpen * (0.44 + 0.2 * (easy + 0.4));
    v2 += qSpeakPurse * 0.7;
    v4 += qSpeakStress * 0.5;
    v0 -= qSpeakOpen * 0.06;
  }
  v3 = mix(v3, 1.0, qBlink(t, seed) * awake);
  qSmile = clamp(v0, -0.6, 1.0);
  qOpen = clamp(v1, -1.0, 1.0);
  qPurse = clamp(v2, -0.4, 1.0);
  qLids = clamp(v3, 0.0, 1.0);
  qBrow = clamp(v4, -1.0, 1.0);
  qFrown = clamp(v5, 0.0, 1.0);
  qLook = clamp(v6, -1.0, 1.0);
}
`;
}
