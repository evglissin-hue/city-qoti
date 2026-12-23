import type { HandView } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { mockDraft, mockHand, mockSeasonHand, mockUnder } from '../mocks/hand';
import { along, between, halvesOf, tableOf, toPass } from './tableState';
import { leadOf } from './words';

describe('the table as a seat sees it', () => {
  it('puts each seat on the near side of its own screen', () => {
    const d = mockDraft();
    expect(tableOf(d, 0).mine.hand).toEqual(d.hands[0]);
    expect(tableOf(d, 0).theirs.hand).toEqual(d.hands[1]);
    expect(tableOf(d, 1).mine.hand).toEqual(d.hands[1]);
    expect(tableOf(d, 1).theirs.hand).toEqual(d.hands[0]);
  });

  it('has the three kept in hand when it is time to lay one', () => {
    const kept: [string[], string[]] = [
      ['goose', 'players', 'two-ends'],
      ['dry-summer', 'hill-fair', 'open-doors'],
    ];
    const t = tableOf(mockDraft({ round: 4, hands: [[], []], kept }), 0);
    expect(t.mine.hand).toEqual(kept[0]);
    expect(t.mine.kept).toEqual([]);
    expect(t.theirs.hand).toEqual(kept[1]);
  });

  it('knows whose side the town is playing', () => {
    expect(tableOf(mockDraft(), 0).theirs.helped).toBe(false);
    expect(tableOf(mockDraft({ lent: [1] }), 0).theirs.helped).toBe(true);
    expect(tableOf(mockDraft({ sits: [0, -1] }), 0).theirs.helped).toBe(true);
  });

  it('passes what is left when one is taken out', () => {
    const t = tableOf(mockDraft({ picked: ['goose', null] }), 0);
    expect(toPass(t.mine)).toEqual(['dry-summer', 'night-market', 'two-ends']);
    expect(toPass(t.theirs)).toEqual([]);
  });
});

describe('what is stopped at on the way', () => {
  const first = mockHand({ draft: mockDraft({ picked: ['goose', null] }) });
  const second = mockHand({
    draft: mockDraft({
      round: 2,
      hands: [
        ['tools-down', 'open-doors', 'hill-fair'],
        ['dry-summer', 'night-market', 'two-ends'],
      ],
      kept: [['goose'], ['players']],
    }),
  });

  it('is both choices of a round, whoever made the last of them', () => {
    expect(between(first, second)?.draft?.picked).toEqual(['goose', 'players']);
    expect(between(first, second)?.draft?.round).toBe(1);
  });

  it('is both cards face down before the season is seen', () => {
    const laying = mockHand({ draft: mockDraft({ round: 4, hands: [[], []] }) });
    const laid = mockHand({ season: mockSeasonHand() });
    expect(between(laying, laid)?.draft?.picked).toEqual(['dry-summer', 'players']);
  });

  it('is nothing for a choice changed, a hand played out unseen, or another season', () => {
    const changed: HandView = mockHand({ draft: mockDraft({ picked: ['two-ends', null] }) });
    expect(between(first, changed)).toBeNull();
    expect(between(first, mockHand({ season: mockSeasonHand() }))).toBeNull();
    expect(between(first, mockHand({ draft: mockDraft({ season: 2, round: 2 }) }))).toBeNull();
    expect(between(null, second)).toBeNull();
    expect(between(first, null)).toBeNull();
  });
});

describe('the season laid', () => {
  it('parts its name into what each card gave', () => {
    expect(halvesOf(mockSeasonHand(), leadOf)).toEqual({
      lead: 'The Dry Summer',
      tail: 'of the Traveling Players',
      first: 0,
    });
    expect(halvesOf(mockSeasonHand({ name: "The Players' Summer and the Wells" }), leadOf)?.first).toBe(1);
    expect(halvesOf(mockSeasonHand({ name: 'Another Name' }), leadOf)).toBeNull();
  });

  it('fills a gauge by how far along it is, and by how near where fewer is better', () => {
    expect(along(mockUnder('dry-summer', { value: 1, target: 4 }))).toBe(0.25);
    expect(along(mockUnder('dry-summer', { value: 9, target: 4 }))).toBe(1);
    expect(along(mockUnder('swarm', { value: 20, target: 5 }))).toBe(0.25);
    expect(along(mockUnder('swarm', { value: 4, target: 5 }))).toBe(1);
    expect(along(mockUnder('swarm', { value: 0, target: 5 }))).toBe(1);
  });
});
