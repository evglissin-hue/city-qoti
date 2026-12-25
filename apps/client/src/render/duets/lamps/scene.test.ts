// The walk lit from both ends, on the screen of one of the two: their own flame answers to them and not to the
// relay, what the relay says afterward is what they have seen already, and the lamps are dark till they are lit.
import { DUETS, LAMPS } from '@qoti/content';
import {
  applyTurn,
  createTickCtx,
  LAMP_DOES,
  LAMP_WORD,
  LAMPS_AT,
  type Command,
  type Duet,
  type SimEvent,
  type WorldState,
} from '@qoti/sim';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { walkable, type MomentReads } from '../../moments';
import { groundY, type SurfaceReader } from '../../surface';
import { mirrorOf, playOnScreens, village } from '../kit';
import { mine as hands } from '../mine';
import type { StageNews } from '../scene';
import { heldLamps, holdLamps } from './hold';
import { forgetTaper, mine, say } from './mine';
import { lampsLayout, LampsScene } from './scene';

function send(state: WorldState, seat: 0 | 1, cmd: Command): SimEvent[] {
  const ctx = createTickCtx(state);
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat, seq: 1, cmd }] }, ctx);
  return ctx.events;
}

function begun(): WorldState {
  const state = village('lamps');
  const no = send(state, 0, { t: 'duet.begin', act: 'lamps', helper: true }).find(
    (e) => e.e === 'command.rejected',
  );
  if (no) throw new Error(JSON.stringify(no));
  return state;
}

// The first village a file builds takes by far the longest: no one test has to pay for it.
beforeAll(() => void village('lamps'), 90_000);

beforeEach(() => {
  forgetTaper();
  hands.hand = 0;
});
afterEach(() => {
  forgetTaper();
  hands.hand = null;
  holdLamps([]);
});

describe('one founder, one neighbor and a wire', () => {
  /** Plays it on this screen; `heed` says whether the k-th gust is noticed. Returns what was seen and when. */
  function play(wire: number, heed: (k: number) => boolean) {
    const state = begun();
    const seen: { count: number; news: StageNews; d: Duet }[] = [];
    let scene: LampsScene | null = null;
    let held = false;
    playOnScreens(state, [
      {
        seat: 0,
        wire,
        hand(d, count, mirror) {
          const layout = scene?.ground ?? lampsLayout(mirror, d)!;
          scene ??= new LampsScene(mirror, layout, d, null);
          let word: number | null = null;
          for (const news of scene.step(d, count, 0.02)) {
            seen.push({ count, news, d });
            if (news.what === 'out' && news.hand === 0) word = LAMP_WORD.out;
          }
          if (word !== null) return word;
          const t = mine.taper!;
          const gust = d.data[LAMPS_AT.gust]!;
          const near = gust >= 0 && mine.past !== gust && count >= gust - 2 && heed(d.data[LAMPS_AT.gusts]!);
          const does = (w: Parameters<typeof say>[1], n: number): number | null =>
            say(d, w, count) ? n : null;
          if (t.does === LAMP_DOES.shelter)
            return count > gust + LAMPS.gust.lasts || gust < 0 ? does('open', LAMP_WORD.open) : null;
          if (near) {
            held = true;
            return does('shelter', LAMP_WORD.shelter);
          }
          const soon = gust >= 0 && mine.past !== gust && gust - count < LAMPS.takes + 3 && count < gust + 9;
          if (scene.wants(0) && t.does === LAMP_DOES.nothing && !(soon && heed(d.data[LAMPS_AT.gusts]!)))
            return t.burns ? does('wick', LAMP_WORD.toWick) : does('back', LAMP_WORD.back);
          return null;
        },
      },
    ]);
    return { state, seen, held };
  }

  it.each([0, 100, 250])('sees each lamp take when it takes, %i ms from the relay', (wire) => {
    const { state, seen, held } = play(wire, () => true);
    const done = state.duets.done[0]!;
    expect(done.act).toBe('lamps');
    expect(held).toBe(true);
    const own = seen.filter((s) => s.news.what === 'lit' && s.news.hand === 0);
    expect(own).toHaveLength((state.duets.over!.beats - 1) / 2);
    // Their own flame never went out, on either side of the wire.
    expect(seen.filter((s) => s.news.what === 'out' && s.news.hand === 0)).toEqual([]);
    expect(seen.filter((s) => s.news.what === 'last')).toHaveLength(1);
    expect(done.took).toBeLessThan(700);
  });

  it('knows at once that the wind has had a flame, and the town hears of it a wire later', () => {
    const { state, seen } = play(250, (k) => k > 0);
    const out = seen.find((s) => s.news.what === 'out' && s.news.hand === 0)!;
    const gust = out.d.data[LAMPS_AT.gust]!;
    expect(out.count).toBeGreaterThan(gust + DUETS.window);
    expect(out.count).toBeLessThan(gust + DUETS.window + 1.5);
    const again = seen.find((s) => s.news.what === 'again' && s.news.hand === 0)!;
    expect(again.count).toBeGreaterThan(out.count + LAMPS.again);
    expect(state.duets.done).toHaveLength(1);
    expect(state.duets.done[0]!.missed).toBeGreaterThan(0);
  });
});

describe('the road', () => {
  const state = begun();
  const mirror = mirrorOf(state);
  const d = state.duets.now!;
  const l = lampsLayout(mirror, d)!;

  it('has its lamps in order, at a height an arm and a taper come to', () => {
    expect(l.lamps).toHaveLength(d.beats);
    for (let i = 1; i < l.lamps.length; i++) expect(l.lamps[i]!.along).toBeGreaterThan(l.lamps[i - 1]!.along);
    for (const p of l.lamps) {
      const high = p.glass[1] - groundY(mirror as unknown as SurfaceReader, p.glass[0], p.glass[2]);
      expect(high).toBeGreaterThan(0.3);
      expect(high).toBeLessThan(0.55 + l.taper);
    }
  });

  it('is walked from both ends to the two sides of one lamp', () => {
    const [a, b] = [l.stands[0].at(-1)!, l.stands[1].at(-1)!];
    const mid = l.lamps[(l.lamps.length - 1) / 2]!;
    expect(a.along).toBeLessThan(mid.along);
    expect(b.along).toBeGreaterThan(mid.along);
    expect(b.along - a.along).toBeLessThan(0.7);
    for (const hand of [0, 1] as const)
      for (const s of l.stands[hand]) expect(Math.abs(s.aside)).toBeLessThan(LAMPS.beside);
  });

  it('has the town at its doors, nobody twice and nobody in a wall', () => {
    const scene = new LampsScene(mirror, l, d, null);
    const people = scene.people(mirror, d);
    expect(new Set(people.map((p) => p.id)).size).toBe(people.length);
    expect(people.length).toBeGreaterThan(6);
    for (const p of people)
      expect(walkable(mirror as unknown as MomentReads, p.x, p.z), `${p.id}`).toBe(true);
  });

  it('is looked down from behind each of them, from their own ends', () => {
    const scene = new LampsScene(mirror, l, d, null);
    const [a, b] = [scene.shot(d, 0).eye, scene.shot(d, 1).eye];
    const along = (p: readonly [number, number, number]): number => (l.axis === 0 ? p[0] : p[2]);
    expect(along(a)).toBeLessThan(l.lamps[0]!.along);
    expect(along(b)).toBeGreaterThan(l.lamps.at(-1)!.along);
  });
});

describe('the lamps they have to light', () => {
  it('are dark whatever the supplies say, till each is lit, and only of an evening', () => {
    holdLamps([3, 5, 7]);
    expect(heldLamps([1, 3, 5, 7, 9], 19)).toEqual([1, 9]);
    holdLamps([3, 5, 7], [5]);
    expect(heldLamps([1, 3, 9], 19)).toEqual([1, 5, 9]);
    // Nobody leaves a street dark all night: by eleven somebody has been round.
    expect(heldLamps([1, 3, 5, 7, 9], 23.5)).toEqual([1, 3, 5, 7, 9]);
    holdLamps([]);
    expect(heldLamps([1, 3, 5], 19)).toEqual([1, 3, 5]);
  });
});
