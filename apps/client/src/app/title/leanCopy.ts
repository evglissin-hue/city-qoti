// The New Valley step's words. Warm, dry, US spelling; no exclamation marks.
import type { LeanId } from '@qoti/sim';
import type { Surveyed } from './valleySurvey';

const list = (items: readonly string[]): string =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')}${items.length > 2 ? ',' : ''} and ${items[items.length - 1]}`;

export const leanCopy = {
  pickHeading: 'What kind of village will it be?',
  deal: 'Draw three more',
  surveying: 'Surveying',
  /** What a valley of each lean mostly becomes: the big words on its card. */
  kinds: {
    river: 'Fishing village',
    plain: 'Farming village',
    works: 'Workshop village',
    garden: 'Garden village',
    shrine: 'Shrine village',
  } as Record<LeanId, string>,
  in: (name: string) => `in ${name}`,
  knownFor: (goods: readonly string[]) => `Known for ${list(goods.map((g) => g.toLowerCase()))}`,
  /** The survey's five, under the picture. */
  survey: {
    water: 'Water',
    soil: 'Soil',
    woods: 'Woods',
    stone: 'Stone',
    room: 'Room',
  } as Record<Surveyed, string>,
  /** Each of them in full, for a hover and for a reader. */
  surveyed: {
    water: 'River and lake within a walk',
    soil: 'Good soil within a walk',
    woods: 'Old trees within a walk',
    stone: 'Stone and clay within a walk',
    room: 'Level ground to build on',
  } as Record<Surveyed, string>,
  marks: (what: string, n: number) => `${what}: ${n} out of 5`,
  easy: 'What is easy',
  mind: 'What to mind',
  first: 'First things first',
  /** The first things to do in a valley of this kind, as one sentence. */
  firstThings: (titles: readonly string[]) =>
    `${titles.map((t, i) => (i === 0 ? t : t.charAt(0).toLowerCase() + t.slice(1))).join(', then ')}.`,
  /**
   * The fourth choice, and the one that stands until a card is picked: a valley with no lean. Never "plain": Plain is
   * one of the five leans, and its card can be right beside these words.
   */
  ordinary: {
    kind: 'An ordinary valley',
    name: 'an ordinary valley',
    good: 'A bit of everything: some river, some soil, some stone, and trees enough to be going on with.',
    mind: 'It is known for nothing at all yet. That part is up to you.',
  },
};
