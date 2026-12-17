// P12F: the bank's words, for the flood's alert and a building's card.
import { describe, expect, it } from 'vitest';
import { bankLine, exposedAlert, exposedLine, guardWords, wouldDo } from './bankWords';

function clean(text: string): void {
  expect(text).not.toMatch(/\u2014|!|undefined|NaN|\s\s/);
  expect(text).toMatch(/^[A-Z]/);
  expect(text.endsWith('.')).toBe(true);
  expect(text).not.toMatch(/partner|both of you/i);
}

describe('the bank words', () => {
  it('names a building on bare bank and what would shelter it', () => {
    const text = exposedLine({ name: 'the sawmill', shelter: 0 });
    expect(text).toBe('The sawmill stands on bare bank. Four reed beds would do it, or eight hedges.');
    clean(text);
    expect(exposedLine({ name: 'the bakery', shelter: 75 })).toBe(
      'The bakery has some shelter, not enough. One more reed bed would do it, or two more hedges.',
    );
    expect(wouldDo(98, true)).toBe('One more reed bed would do it, or one more hedge.');
  });

  it('a forecast names one building, two, or two and the rest; none when the bank is covered', () => {
    expect(exposedAlert(undefined)).toBeNull();
    expect(exposedAlert([])).toBeNull();
    const one = { id: 1, name: 'the sawmill', shelter: 0, reeds: 4 };
    expect(exposedAlert([one])).toBe(exposedLine(one));
    const two = exposedAlert([one, { id: 2, name: 'the Underbank bakery', shelter: 14, reeds: 4 }])!;
    expect(two.startsWith('The sawmill and the Underbank bakery stand on open bank.')).toBe(true);
    const four = exposedAlert([
      one,
      { id: 2, name: 'the bakery', shelter: 0, reeds: 4 },
      { id: 3, name: 'the store', shelter: 0, reeds: 4 },
      { id: 4, name: 'the mill', shelter: 0, reeds: 4 },
    ])!;
    expect(four.startsWith('The sawmill, the bakery and 2 more stand on open bank.')).toBe(true);
    for (const t of [two, four]) clean(t);
  });

  it('the card says what guards a building, or what would', () => {
    expect(guardWords([['reeds', 4]])).toBe('four reed beds');
    expect(
      guardWords([
        ['hedge', 5],
        ['reeds', 1],
        ['pond', 2],
      ]),
    ).toBe('five hedges, one reed bed and two tiles of pond');
    const lines = [
      bankLine({ shelter: 100, spared: 'shelter', guards: [['reeds', 4]], reeds: 0 }),
      bankLine({ shelter: 30, spared: 'sandbags', guards: [], reeds: 3 }),
      bankLine({ shelter: 0, spared: null, guards: [], reeds: 4 }),
      bankLine({ shelter: 28, spared: null, guards: [['hedge', 2]], reeds: 3 }),
    ];
    expect(lines[0]).toBe('On the floodplain, sheltered by four reed beds. The river can rise all it likes.');
    expect(lines[2]).toBe('On the floodplain, on bare bank. Four reed beds would do it, or eight hedges.');
    expect(lines[3]).toBe(
      'On the floodplain, sheltered by two hedges, not enough. Three more reed beds would do it, or six more hedges.',
    );
    for (const l of lines) clean(l);
  });
});
