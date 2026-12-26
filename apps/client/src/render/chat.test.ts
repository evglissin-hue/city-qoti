// Two who talk: they agree whose turn it is, the hands say something and rest, the listener nods without a jump, and a
// hand that is not free says nothing.
import { GESTURE, GESTURE_LEFT, MOTION, STAND } from '@qoti/art';
import { describe, expect, it } from 'vitest';
import { chatStep, gestureOf, newSay, PHRASES, sayAlone, sayAt, sayMotion, TURN, type Say } from './chat';

const PAIRS: [number, number][] = [
  [3, 9],
  [12, 13],
  [40, 7],
  [101, 233],
];
const DT = 1 / 30;

describe('two who talk', () => {
  it('have the word in turn, both of one mind about whose it is, with a pause now and then', () => {
    for (const [a, b] of PAIRS) {
      let mine = 0;
      let theirs = 0;
      let both = 0;
      let none = 0;
      const n = Math.round(400 / DT);
      for (let i = 0; i < n; i++) {
        const t = i * DT;
        const x = sayAt(a, b, t, 0, newSay());
        const y = sayAt(b, a, t, 0, newSay());
        // (A turn of nobody's is so for both.)
        if (x.heed < 0.01 && !x.speaks) expect(y.speaks).toBe(false);
        if (x.speaks && y.speaks) both++;
        else if (x.speaks) mine++;
        else if (y.speaks) theirs++;
        else none++;
      }
      // Each has a fair share of it; a word back across the other's is short; now and then nobody says anything.
      expect(mine / n, `${a} and ${b}`).toBeGreaterThan(0.25);
      expect(theirs / n, `${a} and ${b}`).toBeGreaterThan(0.25);
      expect(both / n).toBeLessThan(0.12);
      expect(none / n).toBeGreaterThan(0.02);
      expect(none / n).toBeLessThan(0.3);
    }
  });

  it('say most phrases with the hands and some without, every gesture somebody has, each through its phrase once', () => {
    const seen = new Map<number, number>();
    let phrases = 0;
    for (let id = 1; id <= 60; id++)
      for (let p = 0; p < 40; p++) {
        const g = gestureOf(id, p) % GESTURE_LEFT;
        seen.set(g, (seen.get(g) ?? 0) + 1);
        phrases++;
      }
    for (const g of Object.values(GESTURE))
      expect(seen.get(g) ?? 0, `gesture ${g}`).toBeGreaterThan(phrases * 0.02);
    expect(seen.get(GESTURE.none)! / phrases).toBeGreaterThan(0.2);
    expect(seen.get(GESTURE.none)! / phrases).toBeLessThan(0.45);
    // Within a phrase the progress only grows, from its start to its end.
    let last = -1;
    let lastPhrase = -1;
    for (let t = 0; t < TURN * 6; t += DT) {
      const s = sayAlone(5, t);
      const phrase = Math.floor((t + 1e-9) / (TURN / PHRASES));
      expect(s.u).toBeGreaterThanOrEqual(0);
      expect(s.u).toBeLessThanOrEqual(1);
      if (s.u < last) expect(s.u).toBeLessThan(0.1);
      last = s.u;
      lastPhrase = phrase;
    }
    expect(lastPhrase).toBeGreaterThan(5);
  });

  it('gestures with the free hand alone when the other is full or in a pocket', () => {
    for (let id = 1; id <= 80; id++)
      for (let p = 0; p < 20; p++) {
        for (const hand of [1, -1] as const) {
          const g = gestureOf(id, p, hand);
          if (g === GESTURE.none) continue;
          expect([GESTURE.palm, GESTURE.there, GESTURE.heart]).toContain(g % GESTURE_LEFT);
          // The left hand full: the right one leads, and the other way about.
          expect(g >= GESTURE_LEFT).toBe(hand < 0);
        }
      }
  });

  it('listens with the head: over to one side and back before the word comes round, a nod or two, never with a jump', () => {
    for (const [a, b] of PAIRS) {
      let last = -1;
      let nods = 0;
      let nodding = false;
      let listened = 0;
      // (From the first turn that is seen whole.)
      let whole = false;
      for (let i = 0; i < 300 / DT; i++) {
        const s = sayAt(a, b, i * DT);
        if (!whole) {
          whole = s.speaks || s.heed < 0.01;
          continue;
        }
        if (s.speaks) {
          // The last of a listener's turn is nearly none of it.
          if (last >= 0) expect(last, 'at the end of a turn').toBeLessThan(0.12);
          last = -1;
          continue;
        }
        listened += DT;
        expect(s.heed).toBeGreaterThanOrEqual(0);
        expect(s.heed).toBeLessThanOrEqual(1);
        if (last >= 0) expect(Math.abs(s.heed - last)).toBeLessThan(0.3);
        else expect(s.heed, 'at the start of a turn').toBeLessThan(0.12);
        if (s.heed > 0.6 && !nodding) nods++;
        nodding = s.heed > 0.6 || (nodding && s.heed > 0.45);
        last = s.heed;
      }
      // A nod every few seconds of listening, not one after another.
      expect(nods / listened, `${a} hearing ${b}`).toBeGreaterThan(0.15);
      expect(nods / listened, `${a} hearing ${b}`).toBeLessThan(1);
    }
  });

  it('tells the rig the talk with its gesture, or the stand that listens, and leaves a wave be', () => {
    const rig = { motion: MOTION.stand as number, phase: 0.8, kind: STAND.still as number };
    const gait = { damp: 0, stride: 0, posture: 0 };
    sayMotion({ speaks: true, gesture: 11, u: 0.4, heed: 0 }, rig, gait);
    expect(rig).toEqual({ motion: MOTION.talk, phase: 0.8, kind: 11 });
    expect(gait.damp).toBe(0.4);
    const stands = { motion: MOTION.stand as number, phase: -1, kind: STAND.still as number };
    sayMotion({ speaks: false, gesture: 0, u: 0, heed: 0.3 }, stands, gait);
    expect(stands.motion).toBe(MOTION.stand);
    expect(gait.damp).toBe(0.3);
    const waves = { motion: MOTION.stand as number, phase: -1, kind: STAND.wave as number };
    gait.damp = 0.55;
    sayMotion({ speaks: true, gesture: 1, u: 0.4, heed: 0 }, waves, gait);
    expect(waves.kind).toBe(STAND.wave);
    expect(gait.damp).toBe(0.55);
  });

  it('begins at the beginning and finishes what it began: a friend comes up or walks off, a hand goes into a pocket', () => {
    // How far up a gesture is, as the rig has it (`ge` in materials.ts).
    const step = (a: number, b: number, x: number): number => {
      const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
      return u * u * (3 - 2 * u);
    };
    const up = (s: Readonly<Say>, g: number): number =>
      s.speaks && s.gesture === g && g !== GESTURE.none ? step(0, 0.2, s.u) * (1 - step(0.74, 1, s.u)) : 0;
    const dt = 1 / 60;
    let spoke = 0;
    for (const [a, b] of PAIRS)
      for (const meets of [3.1, 17.4]) {
        const c = newSay();
        const before = newSay();
        for (let t = meets - 0.5; t < meets + 14; t += dt) {
          Object.assign(before, c);
          const talks = t > meets && t < meets + 11.3;
          // (Half way through, the left hand is in a pocket.)
          chatStep(c, talks ? sayAt(a, b, t, t > meets + 5.2 ? 1 : 0, newSay()) : null, dt);
          for (const g of new Set([before.gesture, c.gesture]))
            expect(Math.abs(up(c, g) - up(before, g)), `${a} and ${b} at ${t}`).toBeLessThan(0.16);
          if (!c.speaks && !before.speaks) expect(Math.abs(c.heed - before.heed)).toBeLessThan(0.11);
          // The word is taken from a head that has come round, and given back to one.
          if (c.speaks !== before.speaks) expect((c.speaks ? before : c).heed).toBeGreaterThan(0.05);
          if (c.speaks) spoke += dt;
          if (t > meets + 13) expect(c.speaks || c.heed > 0).toBe(false);
        }
      }
    expect(spoke).toBeGreaterThan(20);
  });
});
