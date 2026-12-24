// What the acts say: to a pair and to a founder alone, in the right order, on the counts it is judged by.
import { duetById, duets, frameCalls } from '@qoti/content';
import type { Duet, DuetsView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { mirrorOf, village } from '../../render/duets/kit';
import { callWords, inviteWords, nameOf, quietName, remark, tagWords } from './duetWords';

const duet = (over: Partial<Duet> = {}): Duet => ({
  act: 'frame',
  tile: 100,
  subject: 1,
  hands: [0, 1],
  helper: 0,
  count: 50,
  turn: 0,
  beat: 1,
  beats: 8,
  missed: 0,
  call: 60,
  said: [null, null],
  struck: null,
  slack: 0,
  idle: 0,
  data: [3, 2, 0, 0],
  things: [7],
  ...over,
});

const pair = mirrorOf(village('frame+pair'));
const solo = mirrorOf(village('frame'));
const view = (m: typeof pair): DuetsView => m.duets.value!;

describe('the tag', () => {
  it('says what is lying there by name, and who would take the other end', () => {
    const w = tagWords(pair, view(pair), view(pair).ready[0]!, 0)!;
    expect(w.title).toBe('Raise the frame');
    expect(w.here).toContain('the village sign');
    expect(w.here).not.toMatch(/\{/);
    expect(w.partner).toEqual({ name: 'Bo', here: true });
    expect(w.helper).toBe(view(pair).lender!.name);
  });

  it('never speaks of a partner to a founder who has none', () => {
    const w = tagWords(solo, view(solo), view(solo).ready[0]!, 0)!;
    expect(w.partner).toBeNull();
    for (const d of duets) {
      const lines = [d.name, d.how, d.take, d.notNow, ...d.here, ...d.news, ...(d.late ?? []), ...d.ask];
      for (const text of [...lines, ...d.closes.solo]) {
        expect(text, d.id).not.toMatch(/partner|both of you|the two of you|you two|each other/i);
        expect(text, d.id).not.toMatch(/!/);
      }
    }
  });

  it('is the same for everybody all day', () => {
    const row = view(pair).ready[0]!;
    expect(tagWords(pair, view(pair), row, 0)!.here).toBe(tagWords(pair, view(pair), row, 1)!.here);
  });
});

describe('the invitation', () => {
  it('names whoever has the first end', () => {
    expect(inviteWords(pair, duet({ hands: [1, null], subject: view(pair).ready[0]![3] }))).toMatch(/^Bo /);
    expect(inviteWords(pair, duet({ hands: [null, 0] }))).toMatch(/^Ada /);
  });
});

describe("the foreman's words", () => {
  const { say } = frameCalls[3]!;
  const from = 60 - say.at(-1)![1];

  it('have their places in the line from the start, and are said one by one, the last on the beat', () => {
    expect(callWords(duet(), from - 1).map((w) => w.text)).toEqual(say.map(([t]) => t));
    const said = (count: number): string[] =>
      callWords(duet(), count)
        .filter((w) => w.said)
        .map((w) => w.text);
    expect(said(from - 1)).toEqual([]);
    expect(said(from)).toEqual([say[0]![0]]);
    expect(said(59)).toEqual(say.slice(0, -1).map(([t]) => t));
    expect(callWords(duet(), 57).at(-1)).toMatchObject({ beat: true, coming: true, said: false });
    expect(said(60)).toEqual(say.map(([t]) => t));
    expect(callWords(duet(), 60).at(-1)).toMatchObject({ beat: true, coming: false });
    expect(callWords(duet({ call: -1 }), 60)).toEqual([]);
  });

  it('name whoever was early, by the name people call them', () => {
    const helper = pair.residents.values().next().value!;
    const d = duet({ hands: [0, -1], helper: helper.id });
    const early = { count: 50, why: 'early' as const, off: [0, -9] as [number, number] };
    for (let says = 0; says < 3; says++) {
      const data = [0, 2, 0, says];
      expect(remark(pair, { ...d, data, struck: { ...early, hand: 1 } })).toContain(helper.given);
      expect(remark(pair, { ...d, data, struck: { ...early, hand: 0 } })).toContain('Ada');
    }
    expect(nameOf(pair, d, 1)).toBe(helper.given);
  });

  it('are kind to somebody whose line has gone', () => {
    const away = mirrorOf(village('frame+pair'));
    away.seats.value = away.seats.value.map((s) => (s.seat === 1 ? { ...s, connected: false } : s));
    expect(quietName(away, duet())).toBe('Bo');
    expect(quietName(away, duet({ hands: [1, 0] }))).toBe('Bo');
  });

  it('are all on the page: none is left with a hole in it', () => {
    for (const why of ['true', 'good', 'early', 'late', 'none'] as const)
      for (let says = 0; says < 5; says++)
        for (const hand of [0, 1, 2] as const) {
          const text = remark(
            pair,
            duet({ data: [0, 2, 0, says], struck: { count: 1, why, hand, off: [0, 0] } }),
          );
          expect(text.length).toBeGreaterThan(3);
          expect(text).not.toMatch(/[{}]/);
        }
    expect(duetById.get('frame')!.said.length).toBeGreaterThan(1);
  });
});
