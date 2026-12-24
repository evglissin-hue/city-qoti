// What a gardener puts in for a color: a red at the front of a border is a geranium, a red at the back of it a
// hollyhock. The kits plan a bed in colors, as people do; this says which flower of the plant sheet
// (gardenHerbs.ts) each of them turns out to be, what comes up in the same place before it in spring, and
// what follows it in the autumn.
import type { HerbId } from '../herbs';

/** A flower of the sheet in one of its colors, and how high it grows (tiles). */
export interface Sort {
  herb: HerbId;
  shape: number;
  tall: number;
}
const sort = (herb: HerbId, shape: number, tall: number): Sort => ({ herb, shape, tall });

export type Hue = 'blue' | 'gold' | 'orange' | 'pink' | 'red' | 'violet' | 'white';

/** Which of the seven a color is to a gardener. */
export function hueOf(hex: number): Hue {
  const [r, g, b] = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const [top, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (top - low < 52 && top > 200) return 'white';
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
    [sort('pinks', 1, 0.17), sort('geranium', 2, 0.2), sort('daisy', 0, 0.12)],
    [sort('rose', 2, 0.34), sort('ox-eye', 0, 0.36), sort('anemone', 1, 0.36)],
    [sort('hollyhock', 2, 0.72), sort('delphinium', 1, 0.6)],
  ],
  pink: [
    [sort('geranium', 1, 0.2), sort('pinks', 0, 0.17)],
    [sort('rose', 0, 0.34), sort('sweet-pea', 0, 0.55), sort('anemone', 0, 0.36)],
    [sort('hollyhock', 0, 0.72), sort('foxglove', 0, 0.62), sort('lupin', 0, 0.42)],
  ],
  red: [
    [sort('geranium', 0, 0.2), sort('pinks', 2, 0.17)],
    [sort('rose', 1, 0.34), sort('dahlia', 0, 0.35), sort('poppy', 0, 0.34)],
    [sort('hollyhock', 1, 0.72)],
  ],
  orange: [
    [sort('marigold', 0, 0.19)],
    [sort('dahlia', 1, 0.35), sort('marigold', 0, 0.19)],
    [sort('lupin', 2, 0.42), sort('hollyhock', 2, 0.72)],
  ],
  gold: [
    [sort('marigold', 1, 0.19), sort('marigold', 2, 0.19)],
    [sort('marigold', 1, 0.19), sort('buttercup', 0, 0.28)],
    [sort('hollyhock', 2, 0.72), sort('lupin', 2, 0.42)],
  ],
  blue: [
    [sort('catmint', 0, 0.19)],
    [sort('cornflower', 0, 0.36), sort('catmint', 0, 0.19), sort('scabious', 0, 0.38)],
    [sort('delphinium', 0, 0.6), sort('delphinium', 1, 0.6)],
  ],
  violet: [
    [sort('lavender', 0, 0.24), sort('catmint', 1, 0.19)],
    [sort('lavender', 1, 0.24), sort('scabious', 0, 0.38)],
    [sort('delphinium', 2, 0.6), sort('foxglove', 1, 0.62), sort('lupin', 1, 0.42)],
  ],
};

/** What stands where it will before it does, and after it has gone. */
const BULBS: Readonly<Record<Hue, readonly Sort[]>> = {
  white: [sort('daffodil', 2, 0.25), sort('snowdrop', 0, 0.12), sort('tulip', 2, 0.27)],
  pink: [sort('tulip', 2, 0.27), sort('forget-me-not', 2, 0.15), sort('peony', 0, 0.29)],
  red: [sort('tulip', 0, 0.27), sort('peony', 1, 0.29)],
  orange: [sort('daffodil', 1, 0.25), sort('tulip', 1, 0.27)],
  gold: [sort('daffodil', 0, 0.25), sort('crocus', 1, 0.13), sort('tulip', 1, 0.27)],
  blue: [sort('forget-me-not', 0, 0.15), sort('iris', 2, 0.37), sort('crocus', 0, 0.13)],
  violet: [sort('crocus', 0, 0.13), sort('iris', 0, 0.37), sort('forget-me-not', 1, 0.15)],
};
const LATE: Readonly<Record<Hue, readonly Sort[]>> = {
  white: [sort('anemone', 1, 0.36)],
  pink: [sort('aster', 2, 0.31), sort('anemone', 0, 0.36)],
  red: [sort('dahlia', 0, 0.35)],
  orange: [sort('dahlia', 1, 0.35)],
  gold: [sort('dahlia', 1, 0.35), sort('aster', 0, 0.31)],
  blue: [sort('aster', 0, 0.31)],
  violet: [sort('aster', 1, 0.31), sort('aster', 0, 0.31)],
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
