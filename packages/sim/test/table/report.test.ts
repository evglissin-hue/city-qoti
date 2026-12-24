// What the season report says of the card: how many of the season's evenings ended with a clear table.
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON } from '../../src/constants';
import { seasonReportView } from '../../src/view/season';
import { tableSeasonLines } from '../../src/view/season/table';
import { clock, morning } from './harness';

/** The hour the report is written, on the last evening of the first spring, with so many clear tables. */
function lastEvening(days: number, season = 0) {
  const w = morning();
  w.tick = clock(0, 0, DAYS_PER_SEASON, 23);
  w.table.clearSeason = { season, days };
  return w;
}

describe('the season report on the card', () => {
  it('counts the evenings the table was clear', () => {
    expect(tableSeasonLines(lastEvening(1))).toEqual([
      { track: 'evening', text: 'The table was clear on one evening of the six.', value: 1 },
    ]);
    expect(tableSeasonLines(lastEvening(4))[0]!.text).toBe(
      'The table was clear on four evenings of the six.',
    );
    expect(tableSeasonLines(lastEvening(6))[0]!.text).toMatch(/^The table was clear on all six evenings/);
  });

  it('says nothing of a season without one, nor of one gone by', () => {
    expect(tableSeasonLines(lastEvening(0))).toEqual([]);
    const w = lastEvening(3);
    w.tick = clock(0, 1, DAYS_PER_SEASON, 23);
    expect(tableSeasonLines(w)).toEqual([]);
  });

  it('stands between the two pages, with the other lines both lanes share', () => {
    const lines = seasonReportView(lastEvening(5)).together ?? [];
    expect(lines.map((l) => l.text)).toContain('The table was clear on five evenings of the six.');
  });
});
