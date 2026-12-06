import { describe, expect, it } from 'vitest';
import {
  CALM_FAR,
  CALM_NEAR,
  calmMarks,
  centerRadius,
  groupMarks,
  groupRadius,
  markBudget,
  rankMarks,
  type CalmMark,
} from './calm';
import { gapMarks } from '../ui/gaps';

const mark = (id: number, x: number, z: number, tier = 1, since = 0): CalmMark => ({ id, x, z, tier, since });

/** A grown village's worth of marks: twenty, spread over a 40 by 40 tile town, some in pairs. */
function town(): CalmMark[] {
  const out: CalmMark[] = [];
  for (let i = 0; i < 20; i++) {
    const x = 100 + ((i * 13) % 40);
    const z = 100 + ((i * 29) % 40);
    out.push(mark(i + 1, x, z, i % 5 === 0 ? 0 : 1, i * 10));
  }
  return out;
}

describe('P6A ranking', () => {
  it('puts blocking troubles first, then the newest, then the nearest the middle', () => {
    const ranked = rankMarks(
      [mark(1, 0, 0, 1, 50), mark(2, 9, 9, 0, 10), mark(3, 1, 1, 1, 50), mark(4, 5, 5, 1, 90)],
      0,
      0,
    );
    expect(ranked.map((m) => m.id)).toEqual([2, 4, 1, 3]);
  });

  it('ranks the Ledger gaps before the Hearth gaps, newest first', () => {
    const marks = gapMarks([
      { id: 1, tile: 0, lane: 'hearth', openedDay: 9 },
      { id: 2, tile: 5, lane: 'ledger', openedDay: 2 },
      { id: 3, tile: 9, lane: 'ledger', openedDay: 4 },
    ]);
    expect(rankMarks(marks, 0, 0).map((m) => m.id)).toEqual([3, 2, 1]);
  });
});

describe('P6A grouping', () => {
  it('merges neighbors under the best ranked one, and keeps far ones apart', () => {
    const groups = groupMarks(rankMarks([mark(1, 0, 0), mark(2, 2, 0, 0), mark(3, 20, 0)], 0, 0), 3);
    expect(groups.map((g) => [g.lead.id, g.members.length])).toEqual([
      [2, 2],
      [3, 1],
    ]);
  });

  it('opens a group as the camera comes in', () => {
    const marks = [mark(1, 0, 0), mark(2, 2.5, 0)];
    expect(calmMarks(marks, { distance: CALM_FAR, cx: 0, cz: 0 }, 4)).toEqual(new Map([[1, 2]]));
    expect(groupRadius(CALM_NEAR)).toBe(0);
    expect(calmMarks(marks, { distance: CALM_NEAR, cx: 0, cz: 0 }, 4)).toEqual(
      new Map([
        [1, 1],
        [2, 1],
      ]),
    );
  });

  it('opens a group when the pointer rests over it or on its mark', () => {
    const marks = [mark(1, 50, 50), mark(2, 52, 50), mark(9, 0, 0, 0, 99)];
    const far = { distance: 70, cx: 0, cz: 0 };
    expect(calmMarks(marks, far, 4).get(1)).toBe(2);
    expect(calmMarks(marks, { ...far, hover: { x: 52, z: 51 } }, 4)).toEqual(
      new Map([
        [9, 1],
        [1, 1],
        [2, 1],
      ]),
    );
    expect(calmMarks(marks, { ...far, hoverId: 1 }, 4).get(2)).toBe(1);
  });
});

describe('P6A budget by distance', () => {
  it('shows a handful at the opening camera, more closer in, all at street level', () => {
    expect(markBudget(CALM_FAR, 4)).toBe(4);
    expect(markBudget(90, 4)).toBe(4);
    expect(markBudget(30, 4)).toBeGreaterThan(4);
    expect(markBudget(12, 4)).toBe(Infinity);
    const marks = town();
    const counts = [60, 30, 12].map((d) => calmMarks(marks, { distance: d, cx: 120, cz: 120 }, 4).size);
    expect(counts[0]).toBeLessThanOrEqual(6);
    expect(counts[1]).toBeGreaterThan(counts[0]!);
    expect(counts[2]).toBe(marks.length);
  });

  it('always shows a mark close to the view middle, past the budget', () => {
    const marks = [...town(), mark(99, 300, 300, 1, -1)];
    const shown = calmMarks(marks, { distance: 70, cx: 300, cz: 300 }, 4);
    expect(shown.get(99)).toBe(1);
    expect(centerRadius(70)).toBeGreaterThanOrEqual(3);
  });

  it('spends the budget only on marks in sight, so closer in shows more on screen', () => {
    const marks = town();
    const inSight = (m: CalmMark): boolean => m.x >= 110 && m.x <= 130 && m.z >= 110 && m.z <= 130;
    const seen = (d: number): number =>
      [...calmMarks(marks, { distance: d, cx: 120, cz: 120, inSight }, 4).keys()].filter((id) =>
        inSight(marks.find((m) => m.id === id)!),
      ).length;
    expect(seen(30)).toBeGreaterThanOrEqual(seen(60));
    expect(seen(12)).toBe(marks.filter(inSight).length);
  });

  it('keeps the blocking troubles when the budget is tight', () => {
    const marks = town();
    const shown = calmMarks(marks, { distance: 80, cx: 0, cz: 0 }, 4);
    for (const m of marks.filter((m) => m.tier === 0)) expect(shown.has(m.id)).toBe(true);
  });
});

describe('P6A nothing lost', () => {
  it('every mark is reachable: counted in a shown group, by hover, and on its own closer in', () => {
    const marks = town();
    const far = { distance: CALM_FAR, cx: 120, cz: 120 };
    const shown = calmMarks(marks, far, 4);
    for (const m of marks) {
      // Coming closer: the view centered on it at street level shows it on its own.
      expect(calmMarks(marks, { distance: 12, cx: m.x, cz: m.z }, 4).get(m.id)).toBe(1);
      // Resting the pointer over it from the opening camera shows it too.
      expect(calmMarks(marks, { ...far, hover: { x: m.x, z: m.z } }, 4).get(m.id)).toBe(1);
      // A camera centered on it from the opening distance shows it, or the group mark it is counted in.
      const centered = calmMarks(marks, { ...far, cx: m.x, cz: m.z }, 4);
      const groups = groupMarks(rankMarks(marks, m.x, m.z), groupRadius(CALM_FAR));
      const lead = groups.find((g) => g.members.includes(m))!.lead;
      expect(centered.get(lead.id)).toBeGreaterThanOrEqual(1);
    }
    let counted = 0;
    for (const n of shown.values()) counted += n;
    expect(counted).toBeLessThanOrEqual(marks.length);
  });
});

describe('P6A steadiness', () => {
  /** Changes in what shows (marks and counts) while the view drifts back and forth by a tile and a half. */
  const flips = (cx: number, hold: boolean): number => {
    const marks = town();
    let showing = new Set<number>();
    let last = '';
    let changes = 0;
    for (let step = 0; step <= 40; step++) {
      const view = { distance: 50, cx: cx + (step % 2) * 1.5, cz: 120, showing: hold ? showing : undefined };
      const shown = calmMarks(marks, view, 4);
      const key = [...shown].sort((a, b) => a[0] - b[0]).join(';');
      if (last && key !== last) changes++;
      last = key;
      showing = new Set(shown.keys());
    }
    return changes;
  };

  it('holds what shows while the view drifts (it flickered on every step without the hold)', () => {
    let without = 0;
    for (let cx = 100; cx <= 140; cx += 2) {
      without = Math.max(without, flips(cx, false));
      expect(flips(cx, true)).toBeLessThanOrEqual(1);
    }
    expect(without).toBeGreaterThan(10);
  });

  it('holds a mark near the middle a little past its reach', () => {
    const marks = [...town(), mark(99, 300, 300, 1, -1)];
    const r = centerRadius(70);
    const view = { distance: 70, cx: 300 + r * 1.2, cz: 300 };
    expect(calmMarks(marks, view, 4).has(99)).toBe(false);
    expect(calmMarks(marks, { ...view, showing: new Set([99]) }, 4).has(99)).toBe(true);
  });
});
