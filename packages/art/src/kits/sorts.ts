// What a gardener puts in for a color: a red at the front of a border is a geranium, a red at the back of it a
// hollyhock. The kits plan a bed in colors, as people do; this says which flower of the plant sheet
// (gardenHerbs.ts) each of them turns out to be, what comes up in the same place before it in spring, and
// what follows it in the autumn.
import { HERBS, type HerbId } from '../herbs';

/** A flower of the sheet in one of its colors, and how high it grows (tiles). */
export interface Sort {
  herb: HerbId;
  shape: number;
  tall: number;
}
export const sort = (herb: HerbId, shape: number): Sort => ({
  herb,
  shape,
  tall: HERBS.find((h) => h.id === herb)!.tall,
});

export type Hue = 'blue' | 'gold' | 'orange' | 'pink' | 'red' | 'violet' | 'white';

/** Which of the seven a color is to a gardener. */
export function hueOf(hex: number): Hue {
  const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const [top, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (top - low < 42 && top > 200) return 'white';
  if (b >= r && b >= g) return r > g ? 'violet' : 'blue';
  if (b > g) return r - g > 110 && top < 215 ? 'red' : 'pink';
  if (r - g > 105) return r - b > 150 && g > 105 ? 'orange' : 'red';
  if (g > 178) return 'gold';
  return 'orange';
}

/** The front, the middle and the back of a border in each color, what flowers longest first. */
const SORTS: Readonly<
  Record<Hue, readonly [low: readonly Sort[], mid: readonly Sort[], back: readonly Sort[]]>
> = {
  white: [
    [sort('pinks', 1), sort('geranium', 2), sort('daisy', 0)],
    [sort('rose', 2), sort('ox-eye', 0), sort('anemone', 1)],
    [sort('hollyhock', 2), sort('delphinium', 1)],
  ],
  pink: [
    [sort('geranium', 1), sort('pinks', 0)],
    [sort('rose', 0), sort('sweet-pea', 0), sort('anemone', 0)],
    [sort('hollyhock', 0), sort('foxglove', 0), sort('lupin', 0)],
  ],
  red: [
    [sort('geranium', 0), sort('pinks', 2)],
    [sort('rose', 1), sort('dahlia', 0), sort('poppy', 0)],
    [sort('hollyhock', 1)],
  ],
  orange: [
    [sort('marigold', 0)],
    [sort('dahlia', 1), sort('marigold', 0)],
    [sort('lupin', 2), sort('hollyhock', 2)],
  ],
  gold: [
    [sort('marigold', 1), sort('marigold', 2)],
    [sort('marigold', 1), sort('buttercup', 0)],
    [sort('hollyhock', 2), sort('lupin', 2)],
  ],
  blue: [
    [sort('catmint', 0)],
    [sort('cornflower', 0), sort('catmint', 0), sort('scabious', 0)],
    [sort('delphinium', 0), sort('delphinium', 1)],
  ],
  violet: [
    [sort('lavender', 0), sort('catmint', 1)],
    [sort('lavender', 1), sort('scabious', 0)],
    [sort('delphinium', 2), sort('foxglove', 1), sort('lupin', 1)],
  ],
};

/** What stands where it will before it does, and after it has gone. */
const BULBS: Readonly<Record<Hue, readonly Sort[]>> = {
  white: [sort('daffodil', 2), sort('snowdrop', 0), sort('tulip', 2)],
  pink: [sort('tulip', 2), sort('forget-me-not', 2), sort('peony', 0)],
  red: [sort('tulip', 0), sort('peony', 1)],
  orange: [sort('daffodil', 1), sort('tulip', 1)],
  gold: [sort('daffodil', 0), sort('crocus', 1), sort('tulip', 1)],
  blue: [sort('forget-me-not', 0), sort('iris', 2), sort('crocus', 0)],
  violet: [sort('crocus', 0), sort('iris', 0), sort('forget-me-not', 1)],
};
const LATE: Readonly<Record<Hue, readonly Sort[]>> = {
  white: [sort('anemone', 1)],
  pink: [sort('aster', 2), sort('anemone', 0)],
  red: [sort('dahlia', 0)],
  orange: [sort('dahlia', 1)],
  gold: [sort('dahlia', 1), sort('aster', 0)],
  blue: [sort('aster', 0)],
  violet: [sort('aster', 1), sort('aster', 0)],
};

/** Where in a border it stands: its front, its middle, its back. */
export type Row = 0 | 1 | 2;

const pick = (list: readonly Sort[], roll: number): Sort =>
  list[Math.min(list.length - 1, Math.floor(roll * roll * list.length))]!;

/** The flower a color is in a row of a border, by a roll of 0 to 1 (the first of its kind the likeliest). */
export const sortOf = (hex: number, row: Row, roll: number): Sort => pick(SORTS[hueOf(hex)][row], roll);
/** What comes up there in spring. */
export const bulbOf = (hex: number, roll: number): Sort => pick(BULBS[hueOf(hex)], Math.sqrt(roll));
/** And what flowers there when the summer's is over. */
export const lateOf = (hex: number, roll: number): Sort => pick(LATE[hueOf(hex)], roll);
