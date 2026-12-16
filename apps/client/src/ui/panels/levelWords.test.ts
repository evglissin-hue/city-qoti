// P3A: the business and home progress lines, every branch.
import { content } from '@qoti/content';
import { LEVEL_DOWN_DAYS, LEVEL_UP_DAYS, SHOP_CUSTOMERS } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { homeProgressLine, nextLevelLine, piecesPromise, piecesWord } from './levelWords';

const trade = (id: string) => content.tradeById.get(id)!;

describe('nextLevelLine', () => {
  it('uses the sim constants', () => {
    expect([LEVEL_UP_DAYS, LEVEL_DOWN_DAYS, SHOP_CUSTOMERS]).toEqual([2, 4, [6, 15]]);
  });
  it('says none yet at zero days', () => {
    expect(nextLevelLine({ level: 1, levelDays: 0 }, trade('baker'))).toBe(
      'Level 2 after 2 good days running: none yet. A good day sells four fifths of what it makes, never runs short of grain, with a lane at the door.',
    );
  });
  it('counts the good days so far', () => {
    expect(nextLevelLine({ level: 1, levelDays: 1 }, trade('baker'))).toContain('1 so far');
  });
  it('asks a street and a master for level 3', () => {
    expect(nextLevelLine({ level: 2, levelDays: 1 }, trade('baker'))).toBe(
      'Level 3 after 2 good days running: 1 so far. A good day sells four fifths of what it makes, never runs short of grain, with a street at the door, and a master of the trade on its crew.',
    );
  });
  it('asks farmland for a farmstead, and no raw good', () => {
    expect(nextLevelLine({ level: 1, levelDays: 0 }, trade('dairy'))).toBe(
      'Level 2 after 2 good days running: none yet. A good day sells four fifths of what it makes, with free Farmland nearby for a third hand.',
    );
    expect(nextLevelLine({ level: 2, levelDays: 1 }, trade('dairy'))).toContain('a fourth hand');
  });
  it('counts customers for a shop', () => {
    expect(nextLevelLine({ level: 1, levelDays: 1 }, trade('shop'))).toBe(
      'Level 2 after 2 good days running: 1 so far. A good day brings 6 customers, with a lane at the door.',
    );
    expect(nextLevelLine({ level: 2, levelDays: 0 }, trade('shop'))).toContain('15 customers');
  });
  it('warns of a slide, counting the days left', () => {
    expect(nextLevelLine({ level: 2, levelDays: -2 }, trade('baker'))).toBe(
      'A poor day: 2 more in a row and it shrinks to level 1.',
    );
    expect(nextLevelLine({ level: 3, levelDays: -1 }, trade('baker'))).toBe(
      'A poor day: 3 more in a row and it shrinks to level 2.',
    );
  });
  it('says a level 3 is held while its master is away, and a master on the crew is met', () => {
    expect(nextLevelLine({ level: 3, levelDays: 0, graceDays: 4 }, trade('dairy'))).toBe(
      'Level 3 while its master is away: 4 days before it slides to level 2, unless a master of the trade joins the crew.',
    );
    expect(nextLevelLine({ level: 3, levelDays: 0, graceDays: 1 }, trade('dairy'))).toContain('1 day before');
    expect(nextLevelLine({ level: 2, levelDays: 1, masterId: 7 }, trade('baker'))).toContain(
      'and its master on the crew already.',
    );
  });

  it('is content at the top', () => {
    expect(nextLevelLine({ level: 3, levelDays: 0 }, trade('baker'))).toBe('Level 3, the top of its trade.');
  });
  it('says nothing for an unknown trade', () => {
    expect(nextLevelLine({ level: 1, levelDays: 0 }, undefined)).toBeNull();
  });
});

describe('homeProgressLine', () => {
  it('names days and what is missing', () => {
    expect(
      homeProgressLine({
        next: 'craftsfolk',
        days: 1,
        needed: 3,
        missing: ['a second Food flavor', 'evenings of 50'],
      }),
    ).toBe('1 of 3 days toward a craftsfolk home. Still wants: a second Food flavor, evenings of 50.');
  });
  it('leads with the want when no days count yet', () => {
    expect(homeProgressLine({ next: 'craftsfolk', days: 0, needed: 3, missing: ['evenings of 50'] })).toBe(
      'Toward a craftsfolk home: still wants evenings of 50.',
    );
  });
  it('gives just the days when nothing is missing', () => {
    expect(homeProgressLine({ next: 'merchant', days: 2, needed: 3, missing: [] })).toBe(
      '2 of 3 days toward a merchant home.',
    );
  });
  it('adds nothing without progress', () => {
    expect(homeProgressLine(undefined)).toBeNull();
    expect(homeProgressLine({ next: 'merchant', days: 0, needed: 3 })).toBeNull();
  });
});

describe('P12G: the pieces a trade makes, on its road to level 2', () => {
  it('names them as several, and says so below level 2 until they are open', () => {
    expect(piecesWord('settle')).toBe('settles');
    expect(piecesWord('candle-stand')).toBe('candle stands');
    expect(piecesWord('awning')).toBe('awnings');
    expect(piecesPromise(trade('carpenter'))).toBe('At level 2: settles for the Hearth.');
    expect(piecesPromise(trade('carpenter'), ['settle'])).toBeNull();
    expect(piecesPromise(trade('baker'))).toBeNull();
    expect(nextLevelLine({ level: 1, levelDays: 0 }, trade('carpenter'))).toMatch(
      / At level 2: settles for the Hearth\.$/,
    );
    expect(nextLevelLine({ level: 1, levelDays: 0 }, trade('carpenter'), ['settle'])).not.toContain('Hearth');
    expect(nextLevelLine({ level: 2, levelDays: 0 }, trade('carpenter'))).not.toContain('Hearth');
    expect(nextLevelLine({ level: 1, levelDays: 0 }, trade('baker'))).not.toContain('Hearth');
  });
});
