// What stands on the breakfast table while the cards are out, by the season: a jug of blossom, a bowl of
// strawberries, a basket of apples, a teapot and a pair of mittens. Drawn with the pictograms' brush.
import { painted } from './Painting';

const blossom = (x: number, y: number, r = 2.6): string[] => [
  `rose @${x},${y - r},${r} @${x + r},${y - r * 0.2},${r} @${x + r * 0.62},${y + r * 0.9},${r} @${x - r * 0.62},${y + r * 0.9},${r} @${x - r},${y - r * 0.2},${r}`,
  `~gold @${x},${y},${r * 0.62}`,
];
const berry = (x: number, y: number, r = 4.6): string[] => [
  `red M${x - r} ${y - r * 0.5}q${r}-${r * 0.8} ${2 * r} 0q-.2 ${r * 1.5}-${r} ${r * 2.1}q-${r * 0.8}-.6-${r}-${r * 2.1}z`,
  `leaf M${x - r} ${y - r * 0.86}l${r}-${r * 0.36} ${r} ${r * 0.36}-${r * 0.52} ${r * 0.62}-${r * 0.48}-${r * 0.24}-${r * 0.48} ${r * 0.24}z`,
  `~straw @${x - r * 0.3},${y + r * 0.1},.5 @${x + r * 0.4},${y + r * 0.2},.5 @${x},${y + r * 0.8},.5`,
];
const apple = (x: number, y: number, paint: string, r = 7): string[] => [
  `${paint} M${x} ${y - r * 0.72}c${r * 0.5}-${r * 0.5} ${r}-.2 ${r} ${r * 0.7}c0 ${r * 0.8}-${r * 0.5} ${r}-${r} ${r}s-${r}-.4-${r}-${r}c0-${r * 0.9} ${r * 0.5}-${r * 1.2} ${r}-${r * 0.7}z`,
  `line M${x} ${y - r * 0.7}q.2-2 1.6-3`,
  `hi M${x - r * 0.6} ${y - r * 0.1}q0-1.8 1.6-2.6`,
];

// prettier-ignore
const PIECES: readonly (readonly string[])[] = [
  [
    '~shade @50,74,27,5',
    'line M50 44C46 30 38 22 27 15M50 44c0-14 2-26 8-36M50 44c4-12 12-20 25-24M40 27c-5-.6-9 0-13 2M57 22c4-3 6-4 10-5',
    'leaf M34 21c-4 .4-7-1-9-4.6 4-.8 7.4.6 9 4.6zM62 12c.4-4 2.6-6.4 6.6-7-.2 4-2.6 6.4-6.6 7zM66 27c3.6-1.6 6.8-1 9.4 1.6-3.4 2.4-6.8 1.8-9.4-1.6z',
    ...blossom(26, 15), ...blossom(27, 29, 2.2), ...blossom(38, 20, 3), ...blossom(58, 8), ...blossom(55, 24, 3), ...blossom(67, 17, 2.4), ...blossom(75, 21), ...blossom(47, 31, 2.4),
    '+white M66 50c8-1.6 12 2.6 11 8.4s-6 8.2-12 7',
    'white M38 41h25l-2.6 6c4.6 4 7.4 9 7.4 14.6 0 8.4-7 12.8-17.6 12.8s-17.6-4.4-17.6-12.8C32.6 56 35.6 51 40 47z',
    '=river M34 58q4 3 8 0t8 0 8 0 8.6 0', 'fine M40 47h20.4', 'hi M38 66c1.6 2.6 4 4.2 7 5',
  ],
  [
    '~shade @50,74,34,5',
    ...berry(38, 40), ...berry(50, 34, 5.4), ...berry(62, 39), ...berry(44, 47, 5), ...berry(56, 46, 5), ...berry(30, 47, 4.4), ...berry(70, 47, 4.4),
    'white M18 50h64c-1 14-11 23-32 23S19 64 18 50z', 'white #16,47.6,68,5,2.4',
    '=river M22 58q3.5 2.6 7 0t7 0 7 0 7 0 7 0 7 0 7 0 7 0', '=coral M27 66.4h46', 'hi M25 60c1.4 4 4 7 8 9',
    ...berry(88, 68, 5), '~shade @88,79,6,1.4',
  ],
  [
    '~shade @50,76,35,5',
    '+wood M24 50C24 14 76 14 76 50',
    ...apple(36, 42, 'red', 8), ...apple(65, 42, 'gold', 8), ...apple(51, 37, 'red', 9), ...apple(27, 50, 'leaf', 6.4), ...apple(74, 50, 'red', 6.4),
    'coral M44 27c-6-2-9-6.6-9-13 6 1.6 9 6.2 9 13z', 'fine M44 27l-6-8.6',
    'wood M17 52h66l-6 22H23z', 'fine M19 59h62M21 66h58M30 52l3 22M43 52l1.4 22M57 52l-1.4 22M70 52l-3 22', 'bark #15,49,70,5,2.4',
  ],
  [
    '~shade @46,76,32,5',
    'line M20 26c-2.6-3 2.6-5 0-8.6M27 24c-2.6-3 2.6-5 0-8.6',
    '+river M70 44c12-3 17 3 15.6 11S76 67 68 65',
    'river M22 53C15 50 12 44 10 37l7-2c2 5 4.6 8 9 9z',
    'river M46 34c17 0 26 8 26 20.6S62 75 46 75 20 67 20 54.6 29 34 46 34z',
    'river M31 36.6c2-5 8-7.4 15-7.4s13 2.4 15 7.4z', 'gold @46,27.6,3', 'fine M31 36.6h30',
    '~white @37,54,3.4 @46,58,3.4 @55,54,3.4', '~red @37,54,1.5 @46,58,1.5 @55,54,1.5', 'hi M26 50c1.4-5 4.4-8.6 9-10.6',
    'red M79 79V66.4c0-7.6 11.4-7.6 11.4 0v2.2c2.4-2.6 5.8-.6 4.4 2.4l-4 5.4V79z', 'white #77.4,77,14.6,5.2,2.2', '~white @84.6,70,1.8',
  ],
];

export function Centerpiece({ season }: { season: number }) {
  return (
    <svg class="painting hand-centerpiece" viewBox="0 0 100 86" aria-hidden="true">
      {painted(PIECES[((season % 4) + 4) % 4]!)}
    </svg>
  );
}

export const centerpieces = PIECES;
