// The raising as it moves: a hand shows the instant it pulls, the timber comes up late and heavy, a miss
// brings it down a notch, and the last heave leaves it standing. And where it is worked from: ground people
// can stand on, with nobody's face behind a tree.
import { FRAME, frameCalls } from '@qoti/content';
import type { Duet, DuetStroke } from '@qoti/sim';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { village, mirrorOf } from '../kit';
import { forget, mine } from '../mine';
import { callFrom, frameAtRest, frameLayout, FrameScene, leanAt, newFrameMotion, stepFrame } from './scene';

const LAST = frameCalls[0]!.say.at(-1)![1];

function duet(over: Partial<Duet> = {}): Duet {
  return {
    act: 'frame',
    tile: 100,
    subject: 1,
    hands: [0, 1],
    helper: 0,
    count: 50,
    turn: 0,
    beat: 0,
    beats: FRAME.heaves,
    missed: 0,
    call: 60,
    said: [null, null],
    struck: null,
    slack: 0,
    idle: 0,
    data: [0, 1, 0, 0],
    things: [7],
    ...over,
  };
}

const stroke = (count: number, why: DuetStroke['why'], off: DuetStroke['off'] = [0, 0]): DuetStroke => ({
  count,
  why,
  off,
});

// The first village a file builds takes by far the longest: no one test has to pay for it.
beforeAll(() => void village('frame'), 90_000);

afterEach(forget);

describe('a heave', () => {
  it('shows in this hand before the relay has said anything', () => {
    const m = newFrameMotion();
    stepFrame(m, duet(), 58, 0.016);
    mine.hand = 1;
    mine.did = { call: 1, at: 60, value: 1 };
    const news = stepFrame(m, duet(), 60, 0.016);
    expect(news).toEqual([{ what: 'pull', hand: 1 }]);
    for (let i = 0; i < 10; i++) stepFrame(m, duet(), 60, 0.016);
    expect(m.pull[1]).toBeGreaterThan(0.9);
    expect(m.pull[0]).toBeLessThan(0.3);
    // One rope does not lift it: it only leans on it.
    expect(m.lean).toBeLessThan(leanAt(1) - 0.05);
    // And the relay's word for the same pull is not another one.
    expect(stepFrame(m, duet({ said: [null, [60, 1]] }), 63, 0.016)).toEqual([]);
  });

  it('brings the frame up a notch once both have pulled, late and past where it stops', () => {
    const m = newFrameMotion();
    stepFrame(m, duet(), 58, 0.016);
    const after = duet({ beat: 1, call: -1, struck: stroke(62, 'true'), data: [0, 1, 75, 0] });
    const news = stepFrame(m, after, 62, 0.016).map((n) => n.what);
    expect(news).toContain('true');
    expect(news.filter((n) => n === 'pull')).toHaveLength(2);
    // It thinks about it first.
    for (let i = 0; i < 5; i++) stepFrame(m, after, 63, 0.016);
    expect(m.lean).toBeCloseTo(leanAt(0), 1);
    let most = -9;
    for (let i = 0; i < 120; i++) {
      stepFrame(m, after, 70, 0.016);
      most = Math.max(most, m.lean);
    }
    expect(m.lean).toBeCloseTo(leanAt(1), 2);
    expect(most).toBeGreaterThan(leanAt(1) + 0.02);
  });

  it('that is missed lets it down one, with a thump, and never below the trestles', () => {
    const m = newFrameMotion();
    stepFrame(m, duet({ beat: 3 }), 58, 0.016);
    expect(m.lean).toBeCloseTo(leanAt(3), 5);
    const after = duet({ beat: 2, missed: 1, call: -1, struck: { ...stroke(66, 'late', [0, 9]), hand: 1 } });
    expect(stepFrame(m, after, 66, 0.016).map((n) => n.what)).toContain('slip');
    for (let i = 0; i < 120; i++) stepFrame(m, after, 70, 0.016);
    expect(m.lean).toBeCloseTo(leanAt(2), 2);
    expect(leanAt(2)).toBeGreaterThanOrEqual(leanAt(0));
  });

  it('that is the last leaves it standing, and never leaning on whoever raised it', () => {
    const m = newFrameMotion();
    stepFrame(m, duet({ beat: 7 }), 58, 0.016);
    const up = duet({ beat: 8, call: 110, struck: stroke(62, 'good', [1, -4]) });
    expect(stepFrame(m, up, 62, 0.016).map((n) => n.what)).toContain('up');
    let most = -9;
    for (let i = 0; i < 200; i++) {
      stepFrame(m, up, 70, 0.016);
      most = Math.max(most, m.lean);
    }
    expect(m.lean).toBeCloseTo(0, 2);
    expect(most).toBeLessThan(0.05);
    expect(m.up).toBeGreaterThan(3);
  });

  it('nobody made lets nothing fall', () => {
    const m = newFrameMotion();
    stepFrame(m, duet({ beat: 3 }), 58, 0.016);
    const after = duet({ beat: 3, call: -1, struck: stroke(78, 'none', [null, null]) });
    expect(stepFrame(m, after, 78, 0.016)).toEqual([]);
  });

  it('is called from the first word to the beat', () => {
    expect(callFrom(duet())).toBe(60 - LAST);
  });
});

describe('where it is worked', () => {
  it.each(['sign', 'bandstand', 'beacon', 'barn'])(
    'the %s: on open ground, with the town looking on',
    (which) => {
      const state = village(`frame+pair+${which}`);
      const m = mirrorOf(state);
      const row = m.duets.value!.ready.find((r) => r[0] === 'frame')!;
      const l = frameLayout(m, row[3])!;
      const d = duet({ tile: row[2], subject: row[3], things: [state.residents[0]!.id] });
      const scene = new FrameScene(l);
      const people = scene.people(m, d);
      expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
      expect(people.length).toBeGreaterThan(6);
      for (const p of people) {
        const on = m.occupant(Math.floor(p.x), Math.floor(p.z));
        expect(on === 0 || on === row[3], `${p.id} stands on ${on}`).toBe(true);
      }
      // Each from their own side, over the ground, and neither with their nose in the timber.
      for (const hand of [0, 1] as const) {
        const { eye } = scene.shot(d, hand);
        expect(eye[1]).toBeGreaterThan(l.y + 0.3);
        expect(Math.hypot(eye[0] - l.x, eye[2] - l.z)).toBeGreaterThan(3);
      }
      const [a, b] = [scene.shot(d, 0).eye, scene.shot(d, 1).eye];
      expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(1.5);
      expect(frameAtRest(m, row[3], 'up')!.getAttribute('position').count).toBeGreaterThan(100);
    },
  );
});
