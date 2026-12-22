import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import {
  costLine,
  drawnByLine,
  emptyLines,
  eraLine,
  footLine,
  restyleLine,
  restyleProgress,
  styleEraTag,
  styleReached,
  waitsOnLine,
} from './districtWords';

const seats = [
  { seat: 0, name: 'Ada' },
  { seat: 1, name: 'Bo' },
] as never;

describe('the Districts words', () => {
  it('reads the era line and the era tag from content', () => {
    expect(eraLine('old')).toBe('Lamps and benches of the Old Age');
    expect(eraLine('steam')).toMatch(/^Lamps and benches of the Age of Steam$/);
    expect(styleEraTag('old')).toBeNull();
    expect(styleEraTag(undefined)).toBeNull();
    expect(styleEraTag('steam')).toBe(content.era.eras.find((e) => e.id === 'steam')!.name);
  });

  it('knows which styles an era has reached', () => {
    expect(styleReached(undefined, 'old')).toBe(true);
    expect(styleReached('steam', 'old')).toBe(false);
    expect(styleReached('steam', 'steam')).toBe(true);
    expect(styleReached('old', 'bright')).toBe(true);
  });

  it('says the cost from content, never from literals', () => {
    const t = content.districts;
    expect(costLine('old')).toBe(
      `Each building: 2 timber and 1 stone a tile, and paint at ${t.paintCoins} coins a tile. One building a day.`,
    );
    expect(costLine('steam')).toContain('3 brick and 1 glass a tile');
  });

  it('words the restyle under way and what it waits on', () => {
    expect(restyleLine(3, 5)).toBe('3 restyled, 5 to go');
    expect(waitsOnLine(undefined)).toBeNull();
    expect(waitsOnLine('coins')).toBe('Waiting on coins');
    expect(waitsOnLine('builders')).toBe('Waiting on a free builder');
    expect(waitsOnLine('brick')).toBe('Waiting on brick');
    expect(restyleProgress({ done: 1, left: 2 })).toBe('1 restyled, 2 to go.');
    expect(restyleProgress({ done: 1, left: 2, short: 'builders' })).toBe(
      '1 restyled, 2 to go. Waiting on a free builder.',
    );
  });

  it('names who drew a district only for a partner in a shared valley', () => {
    expect(drawnByLine(seats, 1, 0, false)).toBe('Drawn by Bo');
    expect(drawnByLine(seats, 0, 0, false)).toBeNull();
    expect(drawnByLine(seats, 1, 0, true)).toBeNull();
  });

  it('has a solo reading of the empty state and counts against the max', () => {
    expect(emptyLines(true).join(' ')).not.toMatch(/either of you|partner|both/i);
    expect(footLine(3)).toBe(`3 of ${content.districts.max} districts drawn`);
  });
});
