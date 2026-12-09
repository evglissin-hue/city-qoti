// The Build picker's brush cards (demandWords): P9C starts sites by day, so a waiting lot's hover
// says the hour of the next pass the sim wrote (9:00 to 16:00 by day, 1:00 at night), never a fixed one.
import { describe, expect, it } from 'vitest';
import { demandWhy, type DemandBarView } from '@qoti/sim';
import { demandSentence, demandTitle } from './demandWords';

function waiting(hour: number): DemandBarView {
  const reasons = [{ code: 'lotWaiting', value: hour } as const];
  return { kind: 'homes', value: 40, lit: false, reasons, why: reasons.map((r) => demandWhy(r)) };
}

describe('the brush cards', () => {
  it('say growth is on its way while a lot waits, and the hour it starts', () => {
    expect(demandSentence(waiting(10), 'Homes')).toBe('A lot is waiting, so growth is on its way.');
    expect(demandTitle(waiting(10), 'Homes')).toBe(
      'Homes: A lot is waiting, so growth is on its way. A lot is free and waiting. Building starts at 10:00.',
    );
    expect(demandTitle(waiting(1), 'Homes')).toMatch(/Building starts at 1:00\.$/);
  });

  it('never name the night when a day pass comes first', () => {
    for (let h = 9; h <= 16; h++) {
      const t = demandTitle(waiting(h), 'Homes');
      expect(t).toContain(`${h}:00`);
      expect(t).not.toMatch(/night|\b1:00/);
    }
  });
});
