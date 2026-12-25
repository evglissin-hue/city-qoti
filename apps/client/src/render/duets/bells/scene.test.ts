// The bells rung in, on the screen of one of the two: one's own stroke is rung once, as it is made; the other
// end's come through in the time they were rung in; and the slate shows what has been heard here and no more.
import { BELLS } from '@qoti/content';
import {
  applyTurn,
  BELL_NOW,
  BELLS_AT,
  createTickCtx,
  phraseOf,
  type Command,
  type Duet,
  type WorldState,
} from '@qoti/sim';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { mirrorOf, playOnScreens, village } from '../kit';
import { mine as hands } from '../mine';
import type { StageNews } from '../scene';
import { bellsGround, BellsScene, endOf, ropeAt } from './scene';
import { forgetRung, hasRopes, LATE, mayRing, ring, slateOf } from './turn';

function begun(): WorldState {
  const state = village('bells');
  const cmd: Command = { t: 'duet.begin', act: 'bells', helper: true };
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat: 0, seq: 1, cmd }] }, ctx);
  if (!state.duets.now) throw new Error(JSON.stringify(ctx.events));
  return state;
}

// The first village a file builds takes by far the longest: no one test has to pay for it.
beforeAll(() => void village('bells'), 90_000);

beforeEach(() => {
  forgetRung();
  hands.hand = 0;
});
afterEach(() => {
  forgetRung();
  hands.hand = null;
});

interface Look {
  count: number;
  d: Duet;
  slate: ReturnType<typeof slateOf>;
}

/** Plays it on this screen at `wire` ms, `tune` the phrases this hand makes up, `slip` whether it gets one wrong. */
function play(wire: number, slip = false) {
  const state = begun();
  const heard: { count: number; news: StageNews; now: number }[] = [];
  const looks: Look[] = [];
  const strokes: number[] = [];
  let scene: BellsScene | null = null;
  let slipped = !slip;
  playOnScreens(state, [
    {
      seat: 0,
      wire,
      hand(d, count, mirror) {
        scene ??= new BellsScene(bellsGround(mirror, d.tile, d.subject), d);
        const now = d.data[BELLS_AT.now]!;
        for (const news of scene.step(d, count, 0.02)) heard.push({ count, news, now });
        const slate = slateOf(d, 0, count);
        const last = looks.at(-1);
        if (JSON.stringify(last?.slate) !== JSON.stringify(slate)) looks.push({ count, d, slate });
        if (!hasRopes(d, 0) || !mayRing(d, 0, Math.round(count))) return null;
        const { data } = d;
        const k = slate ? slate.notes.filter((n) => n.how === 'note').length : 0;
        let bell: number;
        if (data[BELLS_AT.now] === BELL_NOW.lead) {
          if (count < data[BELLS_AT.next]! + 6 + k * 4) return null;
          bell = 1 + ((data[BELLS_AT.round]! + k * 2) % 3);
        } else if (data[BELLS_AT.now] === BELL_NOW.answer) {
          const notes = phraseOf(d);
          const given = strokes.length ? strokes : [];
          // Not until the last of it has been heard here.
          if (count < data[BELLS_AT.next]! + LATE + 8) {
            strokes.length = 0;
            return null;
          }
          if (count < data[BELLS_AT.next]! + LATE + 8 + given.length * 4) return null;
          bell = notes[given.length]![0];
          if (!slipped && given.length === 1) {
            slipped = true;
            bell = (bell % 3) + 1;
          }
          strokes.push(bell);
        } else {
          if (Math.round(count) % 4 !== 0) return null;
          bell = 1 + (Math.round(count) % 3);
        }
        ring(d, bell, Math.round(count));
        scene.strike(0, bell);
        return bell;
      },
    },
  ]);
  return { state, heard, looks, scene: scene as unknown as BellsScene };
}

describe('the ropes', () => {
  it('has the big bell to the left of whoever faces the frame, from either end', () => {
    for (const hand of [0, 1] as const) {
      const end = endOf(hand);
      expect(Math.sign(ropeAt(hand, 0)[0])).toBe(end);
      // The first hand faces +x, and its left is -z; the other the other way about.
      expect(Math.sign(ropeAt(hand, 0)[1])).toBe(end);
      expect(Math.sign(ropeAt(hand, 2)[1])).toBe(-end);
    }
  });

  it('stands its people clear of the timber, and faces each to the rope they have', () => {
    const state = begun();
    const m = mirrorOf(state);
    const d = m.duets.value!.now!;
    const scene = new BellsScene(bellsGround(m, d.tile, d.subject), d);
    for (const hand of [0, 1] as const)
      for (const bell of [1, 2, 3]) {
        scene.reach(hand, bell);
        for (let i = 0; i < 30; i++) scene.step(d, 0, 0.03);
        const { x, z, heading } = scene.stand(hand);
        const [rx, rz] = ropeAt(hand, bell - 1);
        const far = Math.hypot(rx - x, rz - z);
        expect(far, `${hand}:${bell}`).toBeGreaterThan(0.09);
        expect(far, `${hand}:${bell}`).toBeLessThan(0.15);
        expect(Math.sin(heading) * (rx - x) + Math.cos(heading) * (rz - z)).toBeCloseTo(far, 5);
      }
  });
});

describe.each([0, 100, 250])('one founder and one neighbor, %i ms away', (wire) => {
  it('rings the other end in the time it was rung in, and one hand never twice', () => {
    const { state, heard } = play(wire);
    expect(state.duets.done).toHaveLength(1);
    const rings = heard.filter((h) => h.news.what === 'ring');
    // Nothing of one's own is ever rung a second time by the relay: only a phrase of one's own that has to be
    // heard again.
    expect(rings.every((r) => r.news.hand === 1 || r.now === BELL_NOW.again)).toBe(true);
    expect(rings.filter((r) => r.news.hand === 1).length).toBeGreaterThanOrEqual(12);
    const row = state.duets.done[0]!;
    expect(row.missed).toBeLessThan(3);
    expect(heard.filter((h) => h.news.what === 'right')).toHaveLength(BELLS.phrases.length);
    expect(heard.filter((h) => h.news.what === 'up')).toHaveLength(1);
  });

  it('never shows a note of the other end before it has been rung here', () => {
    const { heard, looks } = play(wire);
    const rings = heard.filter((h) => h.news.what === 'ring');
    for (const { count, d, slate } of looks) {
      if (d.data[BELLS_AT.now] !== BELL_NOW.lead || d.data[BELLS_AT.lead] !== 1 || !slate) continue;
      const shown = slate.notes.filter((n) => n.how === 'note').length;
      const since = d.data[BELLS_AT.next]!;
      const rung = rings.filter((r) => r.count >= since && r.count <= count + 0.25).length;
      expect(shown, `at ${count}`).toBeLessThanOrEqual(rung);
    }
  });
});

describe('a phrase that came back different', () => {
  it('says which note it was, rings it again from the end that made it up, and leaves it on the slate', () => {
    const { state, heard, looks } = play(100, true);
    expect(state.duets.done[0]!.missed).toBeGreaterThan(0);
    expect(heard.some((h) => h.news.what === 'wrong')).toBe(true);
    // The one this hand gave back, not one that the neighbor did.
    const wrong = looks.find(
      (l) => l.d.data[BELLS_AT.lead] === 1 && l.slate?.notes.some((n) => n.how === 'wrong'),
    )!;
    expect(wrong.slate!.notes.map((n) => n.how).slice(0, 2)).toEqual(['note', 'wrong']);
    const after = looks.filter((l) => l.count > wrong.count);
    // Heard again a note at a time, and then left there for the second try.
    const again = after.filter(
      (l) => l.d.data[BELLS_AT.now] === BELL_NOW.again && l.count > l.d.data[BELLS_AT.next]!,
    );
    expect(again.length).toBeGreaterThanOrEqual(3);
    expect(after.some((l) => l.slate?.notes.every((n) => n.how === 'ghost'))).toBe(true);
  });
});
