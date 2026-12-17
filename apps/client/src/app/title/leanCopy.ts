// P12H: the New Valley picker's words. Warm, dry, US spelling; no exclamation marks.

const list = (items: readonly string[]): string =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')}${items.length > 2 ? ',' : ''} and ${items[items.length - 1]}`;

export const leanCopy = {
  pickHeading: 'Pick a valley',
  deal: 'Draw three more',
  surveying: 'Surveying',
  knownFor: (goods: readonly string[]) => `Known for ${list(goods.map((g) => g.toLowerCase()))}`,
  /**
   * Under the cards when none is picked. Never "plain" for the valley with no lean: Plain is one of
   * the five leans, and its card sits right above this line.
   */
  plainNote: 'None picked: an ordinary valley, no lean. Type a seed under More, or leave it to chance.',
  /** Under the cards once one is picked. */
  pickedNote: 'Its seed sits under More. Change it and you have an ordinary valley, no lean.',
};
