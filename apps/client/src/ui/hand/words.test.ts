import { suits, undertakings } from '@qoti/content';
import type { DraftRound, DraftView, SeatView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { DEALT, mockDraft, mockHand, mockSeasonHand, mockSoloDraft, mockUnder } from '../mocks/hand';
import { tableOf } from './tableState';
import {
  doingWords,
  edgeWords,
  giveWords,
  laidBy,
  leadOf,
  nothingToGive,
  objectNews,
  objectTitle,
  otherAt,
  pairingWords,
  seasonWords,
  standingWords,
  untilWords,
} from './words';

const seat = (n: 0 | 1, name: string, connected = true): SeatView => ({
  seat: n,
  name,
  color: n,
  lens: 'hearth',
  connected,
  desiredSpeed: 1,
  lastSeenTick: 0,
});
const BOTH = [seat(0, 'Ada'), seat(1, 'Bo')];
const APART = [seat(0, 'Ada'), seat(1, 'Bo', false)];
const ALONE = [seat(0, 'Ada')];

const edge = (d: DraftView, seats = BOTH, me: 0 | 1 = 0, tick = DEALT) =>
  edgeWords(d, me, otherAt(d, me, seats), tick);

/** Everything the table can say about a draft, for reading it all at once. */
function said(d: DraftView, seats: readonly SeatView[]): string[] {
  const other = otherAt(d, 0, seats);
  return [
    edge(d, [...seats]),
    untilWords(d, DEALT),
    doingWords(tableOf(d, 0), other, false),
    doingWords(tableOf(d, 0), other, true),
    objectTitle(mockHand({ draft: d }), 0, seats),
  ];
}

describe('who is across the table', () => {
  it('is the other founder, here or away, or one of the town in their chair', () => {
    expect(otherAt(mockDraft(), 0, BOTH)).toMatchObject({ name: 'Bo', kind: 'founder', here: true });
    expect(otherAt(mockDraft(), 1, BOTH)).toMatchObject({ name: 'Ada', kind: 'founder' });
    expect(otherAt(mockDraft(), 0, APART)).toMatchObject({ name: 'Bo', here: false });
    expect(otherAt(mockDraft({ lent: [1] }), 0, APART)).toMatchObject({
      name: 'Marigold Fenwick',
      short: 'Marigold',
      kind: 'lent',
      chairOf: 'Bo',
    });
    expect(otherAt(mockSoloDraft(), 0, ALONE)).toMatchObject({ name: 'Marigold Fenwick', kind: 'neighbor' });
  });
});

describe('the line at the table’s edge', () => {
  it('says what each round wants', () => {
    const lines = ([1, 2, 3, 4] as DraftRound[]).map((round) => edge(mockDraft({ round })));
    expect(new Set(lines).size).toBe(4);
    expect(lines[0]).toContain('Keep one');
    expect(lines[3]).toContain('face down');
  });

  it('says when the other is waiting, thinking or away, and until when', () => {
    expect(edge(mockDraft({ picked: [null, 'players'] }))).toContain('Bo has chosen');
    expect(edge(mockDraft({ picked: ['goose', null] }))).toContain('Bo is still choosing');
    const away = edge(mockDraft({ picked: ['goose', null] }), APART);
    expect(away).toContain('Bo is away');
    expect(away).toContain('Marigold Fenwick sits in for them at six tomorrow');
    expect(edge(mockDraft({ picked: ['goose', 'players'] }))).toContain('across they go');
    expect(untilWords(mockDraft(), DEALT)).toContain('noon tomorrow');
    expect(untilWords(mockDraft(), DEALT + 4800)).toBe('They lie here until noon.');
  });

  it('tells whoever comes back that their chair was kept', () => {
    expect(edge(mockDraft({ lent: [1] }), BOTH, 1)).toContain(
      'Marigold Fenwick has been keeping your chair warm',
    );
  });

  it('never speaks of anybody else to a founder alone', () => {
    const drafts = [
      mockSoloDraft(),
      mockSoloDraft({ picked: [null, null] }),
      mockSoloDraft({ picked: ['goose', null] }),
      mockSoloDraft({ picked: ['goose', 'players'] }),
      ...([2, 3, 4] as DraftRound[]).map((round) => mockSoloDraft({ round })),
    ];
    for (const line of drafts.flatMap((d) => said(d, ALONE)))
      expect(line).not.toMatch(/partner|founder|both of you|two of you|Bo\b|Player/);
  });

  it('is written the way the game is written', () => {
    const s = mockSeasonHand();
    const all = [
      ...said(mockDraft(), BOTH),
      ...said(mockDraft({ picked: ['goose', null] }), APART),
      ...said(mockSoloDraft(), ALONE),
      ...suits.map((x) => pairingWords(x.id)!),
      seasonWords(s, DEALT),
      seasonWords(s, s.judged - 1),
      seasonWords({ ...s, cards: s.cards.map((u) => ({ ...u, kept: true })) }, s.judged),
      giveWords('coins', 10),
      giveWords('food', 10),
      giveWords('basket', 5),
      nothingToGive('coins'),
      nothingToGive('food'),
      nothingToGive('basket'),
    ];
    for (const line of all) {
      expect(line).not.toMatch(/[!—–]/);
      expect(line).not.toMatch(/undefined|NaN|\{|\}/);
    }
  });
});

describe('the season', () => {
  it('is judged tonight, tomorrow night or in so many nights', () => {
    const s = mockSeasonHand();
    expect(seasonWords(s, DEALT)).toContain("in five nights' time");
    expect(seasonWords(s, s.judged - 4800)).toContain('tomorrow night');
    expect(seasonWords(s, s.judged - 200)).toContain('tonight');
  });

  it('says who laid what, and how it stands', () => {
    const s = mockSeasonHand({ helper: 'Marigold Fenwick' });
    expect(laidBy({ by: 0 }, s, 0, BOTH)).toBe('You laid this');
    expect(laidBy({ by: 1 }, s, 0, BOTH)).toBe('Bo laid this');
    expect(laidBy({ by: -1 }, s, 0, ALONE)).toBe('Marigold Fenwick laid this');
    expect(standingWords(mockUnder('goose'))).toBeNull();
    expect(standingWords(mockUnder('goose', { met: true }))).toContain('done');
    expect(standingWords(mockUnder('swarm', { met: true }))).toContain('will do');
    expect(standingWords(mockUnder('goose', { broken: true }))).toBe('Past saving');
    expect(standingWords(mockUnder('goose', { kept: true, met: true }))).toBe('Brought off');
    expect(standingWords(mockUnder('goose', { kept: false }))).toBe('Not this time');
  });

  it('takes the front half of its name from a card', () => {
    expect(leadOf('dry-summer', 5)).toBe('The Dry Summer');
    for (const u of undertakings) expect(leadOf(u.id, u.seasons[0]!)).not.toContain('{');
  });
});

describe('the thing on the table', () => {
  it('names the season and both counts once it is laid', () => {
    const title = objectTitle(mockHand({ season: mockSeasonHand() }), 0, BOTH);
    expect(title).toContain('The Dry Summer of the Traveling Players');
    expect(title).toContain('A Dry Summer: 1 of 3 so far');
  });

  it('is news when there is something to come to the table for, not when a count ticks', () => {
    const deal = objectNews(mockHand({ draft: mockDraft() }), 0);
    expect(objectNews(mockHand({ draft: mockDraft({ picked: [null, 'players'] }) }), 0)).not.toBe(deal);
    expect(objectNews(mockHand({ draft: mockDraft({ round: 2 }) }), 0)).not.toBe(deal);
    // The town's own chose at once: that is no reason to hurry back.
    expect(objectNews(mockHand({ draft: mockSoloDraft() }), 0)).toBe(deal);
    const laid = objectNews(mockHand({ season: mockSeasonHand() }), 0);
    const ticked = mockSeasonHand({
      cards: [mockUnder('dry-summer', { value: 2, count: '2' }), mockUnder('players')],
    });
    expect(objectNews(mockHand({ season: ticked }), 0)).toBe(laid);
    const lost = mockSeasonHand({ cards: [mockUnder('dry-summer', { broken: true }), mockUnder('players')] });
    expect(objectNews(mockHand({ season: lost }), 0)).not.toBe(laid);
  });
});
