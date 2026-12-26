// What two who stand and talk do with their hands and heads: who has the word, what the hands say with it (a gesture
// with a meaning, and a rest between two of them) and how the other listens (a nod, two, the head a little to one side,
// now and then a word back). A pure sum of who they are and the clock, so both of a pair are of one mind about whose
// turn it is and nothing has to be kept. The agents layer tells the rig (`sayMotion`), the gallery's talk sheet too.
import { GESTURE, GESTURE_LEFT, MOTION, STAND, type Gait } from '@qoti/art';
import { hash2 } from './coords';
import type { RigMotion } from './gait';

/** Somebody has the word for this long (seconds), in so many phrases, each with a gesture or none. */
export const TURN = 4.4;
export const PHRASES = 2;
/** One turn in so many nobody says anything, and both look about. */
const PAUSE = 0.1;
/** A listener's answer in the middle of the other's turn: how often, and how long it takes (seconds). */
const ANSWER = 0.22;
const ANSWER_TAKES = 1.5;
/** A nod, and how long it takes: two dips, the second less. */
const NOD_TAKES = 0.95;

/** What each phrase is said with: the share of phrases that have it, in order; the rest go without. */
const SAID_WITH: readonly (readonly [gesture: number, share: number])[] = [
  [GESTURE.palm, 0.21],
  [GESTURE.palms, 0.15],
  [GESTURE.count, 0.08],
  [GESTURE.there, 0.1],
  [GESTURE.shrug, 0.08],
  [GESTURE.heart, 0.07],
  [GESTURE.wide, 0.09],
];

/** The gestures one hand can make on its own, for somebody whose other hand is in a pocket or full. */
const ONE_HANDED: ReadonlySet<number> = new Set([GESTURE.palm, GESTURE.there, GESTURE.heart]);

export interface Say {
  /** They have the word (`MOTION.talk`); else they listen. */
  speaks: boolean;
  /** Speaking: the gesture (`GESTURE`, `GESTURE_LEFT` more for the left hand) and how far through its phrase, 0 to 1. */
  gesture: number;
  u: number;
  /**
   * Listening: up to `HEED` how far their head has left what it was looking at for whoever is talking, to 0.3 how far it
   * comes over to one side, and a nod on top of that (to 1). 0 is no talk at all.
   */
  heed: number;
}

export const newSay = (): Say => ({ speaks: false, gesture: 0, u: 0, heed: 0 });

/** The head is with whoever is talking, and no more than that. */
const HEED = 0.06;

const smooth = (a: number, b: number, x: number): number => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** What somebody says a phrase with: by who they are and which phrase it is. `hand` is a hand that is not free (1 left, -1 right). */
export function gestureOf(id: number, phrase: number, hand: 1 | -1 | 0 = 0): number {
  let r = hash2(id, phrase, 1031);
  let gesture: number = GESTURE.none;
  for (const [g, share] of SAID_WITH) {
    if (r < share) {
      gesture = g;
      break;
    }
    r -= share;
  }
  if (gesture === GESTURE.none) return gesture;
  // Two in ten are left-handed, and everybody uses the other one now and then.
  let left = hash2(id, 5, 1033) < 0.2 !== hash2(id, phrase, 1039) < 0.14;
  if (hand !== 0) {
    if (!ONE_HANDED.has(gesture)) gesture = GESTURE.palm;
    left = hand < 0;
  }
  return gesture + (left ? GESTURE_LEFT : 0);
}

/** Somebody talking on with nobody to take turns with (a stallholder, one seen from across the street). */
export function sayAlone(id: number, clock: number, hand: 1 | -1 | 0 = 0, out: Say = newSay()): Say {
  const c = (clock + hash2(id, 7, 1049) * 50) / (TURN / PHRASES);
  const phrase = Math.floor(c);
  out.speaks = true;
  out.gesture = gestureOf(id, phrase, hand);
  out.u = c - phrase;
  out.heed = 0;
  return out;
}

/** What `id` is doing in a talk with `other` at a moment of the clock they share. */
export function sayAt(
  id: number,
  other: number,
  clock: number,
  hand: 1 | -1 | 0 = 0,
  out: Say = newSay(),
): Say {
  const lo = Math.min(id, other);
  const hi = Math.max(id, other);
  const c = clock / TURN + hash2(lo, hi, 23) * 60;
  const turn = Math.floor(c);
  const into = (c - turn) * TURN;
  out.speaks = false;
  out.gesture = GESTURE.none;
  out.u = 0;
  // A turn when nobody says anything, and each looks about (never two such running).
  const quiet = (n: number): boolean => hash2(lo + 1, hi * 7 + n, 1051) < PAUSE;
  if (quiet(turn) && !quiet(turn - 1)) {
    out.heed = HEED * (1 - smooth(0, 0.6, into) * (1 - smooth(TURN - 0.6, TURN, into)));
    return out;
  }
  // Turn about, but for now and then somebody who has more to say.
  const again = hash2(hi, lo * 5 + Math.floor(turn / 3), 1061) < 0.5;
  const mine = ((turn % 2 === 0) === id < other) !== again;
  if (mine) {
    const p = into / (TURN / PHRASES);
    const k = Math.min(PHRASES - 1, Math.floor(p));
    out.speaks = true;
    out.gesture = gestureOf(id, turn * PHRASES + k, hand);
    out.u = Math.min(1, p - k);
    return out;
  }
  // A word back, in the middle of what is being said.
  const word = hash2(id, turn, 1063);
  const from = 1 + hash2(id, turn, 1069) * (TURN - ANSWER_TAKES - 1.4);
  if (word < ANSWER && into >= from && into < from + ANSWER_TAKES) {
    out.speaks = true;
    out.gesture =
      gestureOf(id, turn * PHRASES, hand) === GESTURE.none ? GESTURE.none : gestureOf(id, 1, hand || -1);
    out.u = (into - from) / ANSWER_TAKES;
    return out;
  }
  // The head comes over to one side as the other gets going and back before the word comes round; a nod on top, or two
  // some way apart (none across a word of one's own).
  const over = smooth(0.1, 0.7, into) * (1 - smooth(TURN - 0.6, TURN - 0.05, into));
  let nod = 0;
  for (let k = 0; k < 2; k++) {
    if (k === 1 && hash2(id, turn, 1087) < 0.45) break;
    const at = 0.7 + k * 1.8 + hash2(id, turn * 2 + k, 1091) * 0.8;
    const x = (into - at) / NOD_TAKES;
    if (x < 0 || x > 1 || (word < ANSWER && at + NOD_TAKES > from && at < from + ANSWER_TAKES)) continue;
    const dip = Math.sin(x * Math.PI * 2);
    nod = dip * dip * (x < 0.5 ? 1 : 0.55);
  }
  const still =
    word < ANSWER
      ? smooth(0, 0.35, Math.min(Math.abs(into - from), Math.abs(into - from - ANSWER_TAKES)))
      : 1;
  out.heed = HEED + 0.24 * over * still + 0.7 * nod;
  return out;
}

/** Seconds for a gesture broken off to be let go of, for the head to come round to a talk or leave one, and to one side. */
const LETS_GO = 0.9;
const COMES_ROUND = 0.5;
const COMES_OVER = 0.4;

/**
 * What a figure in a talk is drawn doing (`c`, kept from frame to frame), on toward what the talk has it do (`say`; null
 * when it is in none): nobody begins in the middle of a gesture or drops one half made, whether a friend has only just come
 * up, walks off, or a hand has gone into a pocket meanwhile.
 */
export function chatStep(c: Say, say: Readonly<Say> | null, dt: number): Say {
  const begins = say !== null && say.speaks && say.u < 0.12;
  if (c.speaks) {
    if (say?.speaks && say.gesture === c.gesture && say.u >= c.u - 1e-6 && say.u - c.u < 0.12) c.u = say.u;
    else if (begins && c.u > 0.97) {
      c.gesture = say.gesture;
      c.u = say.u;
    } else {
      // (With nothing in the hands there is nothing to finish.)
      c.u = c.gesture === GESTURE.none ? 1 : Math.min(1, c.u + dt / LETS_GO);
      if (c.u >= 1 && !say?.speaks) {
        c.speaks = false;
        c.heed = HEED;
      }
    }
  } else if (begins && c.heed > HEED * 0.9) {
    c.speaks = true;
    c.gesture = say.gesture;
    c.u = say.u;
  } else {
    const to = say === null ? 0 : say.speaks ? HEED : say.heed;
    const rate =
      c.heed < HEED || (to < HEED && c.heed <= HEED)
        ? HEED / COMES_ROUND
        : to > 0.3 || c.heed > 0.3
          ? 6
          : 0.24 / COMES_OVER;
    c.heed += Math.min(rate * dt, Math.max(-rate * dt, to - c.heed));
  }
  return c;
}

/**
 * Tells the rig what somebody in a talk does, over what the gait told it of their standing (`gaitMotion`): the talk with
 * its gesture and how far through it they are, or the stand of somebody listening. An act of their own (a wave to a friend)
 * goes on.
 */
export function sayMotion(say: Readonly<Say>, rig: RigMotion, gait: Gait): void {
  if (say.speaks) {
    if (rig.motion === MOTION.stand && rig.kind !== STAND.still) return;
    rig.motion = MOTION.talk;
    rig.kind = say.gesture;
    gait.damp = Math.min(1, Math.max(0, say.u));
  } else if (rig.motion === MOTION.stand && rig.kind === STAND.still) gait.damp = say.heed;
}
