// The eras as the town meets them (docs/spec/18-eras.md; docs/build/i4-wave-notes.md, Rulings 12 and
// 13). The words of the era moment and what each era opens, by lane, for the Charter board. I4A owns
// the words; the numbers are (tune).
import type { EraContent } from './types';

export const ERA: EraContent = {
  eras: [
    { id: 'old', name: 'The Old Age', chapter: 'The Old Age', letter: '', opens: { hearth: [], ledger: [] } },
    {
      id: 'steam',
      name: 'The Age of Steam',
      chapter: 'The Age of Steam',
      letter:
        'The County Clerk writes: the Town Charter of {town} is sealed, stamped and filed in the good cabinet. The builders have been told about brick.',
      opens: {
        hearth: [
          'New building goes up in brick and slate.',
          'Two new district styles: Brick Terrace and Stucco Crescent.',
          'Gas lamps, iron benches and railings.',
          'Old buildings keep their looks, unless you restyle them.',
        ],
        ledger: [
          'The Steam Engine can be worked out.',
          'The Glassworks and the Printing Press.',
          'Steam mills, which burn coal and smoke.',
        ],
      },
    },
    {
      id: 'bright',
      name: 'The Bright Age',
      chapter: 'The Bright Age',
      letter: '',
      opens: { hearth: [], ledger: [] },
    },
  ],
  clothesDays: 6,
};
