// A hand of undertakings on the table, and a season with two of them on the go, for component tests: the
// deck's own words with small numbers where a rule would print this town's.
import { undertakingById } from '@qoti/content';
import type { CardFace, DraftView, HandView, SeasonHandView, UndertakenView } from '@qoti/sim';
import { mockResidents } from './hamlet';

/** The morning of a summer's first day, just after the cards are dealt. */
export const DEALT = 6 * 4800 + 1;

const filled = (line: string): string =>
  line.replace(/\{(\w+)\}/g, (_, w: string) => (w === 'place' ? 'the green' : '3'));

export function mockFace(card: string): CardFace {
  const def = undertakingById.get(card)!;
  return {
    card,
    says: filled(def.says),
    edge: filled(def.edge),
    snag: filled(def.snag),
    ask: filled(def.ask),
    left: filled(def.left[0]!),
  };
}

const ADAS = ['dry-summer', 'night-market', 'goose', 'two-ends'];
const BOS = ['players', 'tools-down', 'open-doors', 'hill-fair'];

/** Four each, and nobody has chosen: Ada (seat 0) across from Bo. */
export function mockDraft(over: Partial<DraftView> = {}): DraftView {
  return {
    season: 1,
    opened: 6,
    round: 1,
    sits: [0, 1],
    hands: [[...ADAS], [...BOS]],
    kept: [[], []],
    picked: [null, null],
    lent: [],
    faces: [...ADAS, ...BOS].sort().map(mockFace),
    helper: { id: mockResidents[0]!.id, name: 'Marigold Fenwick' },
    sitsIn: 7 * 4800,
    closes: 7 * 4800 + 1200,
    ...over,
  };
}

/** The same table with one of the town's own on the far side of it, who has chosen already. */
export function mockSoloDraft(over: Partial<DraftView> = {}): DraftView {
  return mockDraft({
    sits: [0, -1],
    picked: [null, 'players'],
    helper: {
      id: mockResidents[0]!.id,
      name: 'Marigold Fenwick',
      says: 'I do not care for it.',
      about: 'goose',
    },
    ...over,
  });
}

export function mockUnder(card: string, over: Partial<UndertakenView> = {}): UndertakenView {
  const def = undertakingById.get(card)!;
  return {
    ...mockFace(card),
    by: 0,
    value: 1,
    target: 3,
    ...(def.fewer && { fewer: true as const }),
    count: '1 of 3 so far',
    how: 'Seats, and a light.',
    met: false,
    ...over,
  };
}

export function mockSeasonHand(over: Partial<SeasonHandView> = {}): SeasonHandView {
  return {
    season: 1,
    laid: 6,
    name: 'The Dry Summer of the Traveling Players',
    cards: [
      mockUnder('dry-summer'),
      mockUnder('players', { by: 1, value: 0, target: 2, count: '0 of 2 full houses' }),
    ],
    judged: 11 * 4800 + 3400,
    ...over,
  };
}

export function mockHand(over: Partial<HandView> = {}): HandView {
  return { draft: null, season: null, past: [], ...over };
}
