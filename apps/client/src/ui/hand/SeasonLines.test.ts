// @vitest-environment happy-dom
// The season's undertakings away from the card table: the almanac's rows and its way back to the table, the
// season's own name on its pages, and the Chronicle's list of what the seasons were called.
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { showAlmanac } from '../../app/seasonsHook';
import { mockDraft, mockHand, mockSeasonHand, mockSoloDraft, mockUnder } from '../mocks/hand';
import { mockSeasonCard, mockSeasonReport } from '../mocks/seasons';
import { mockSeasonsSession, mockSession, mockView } from '../mocks/session';
import { ChroniclePanel } from '../panels/Chronicle';
import { SeasonCardPanel } from '../panels/SeasonCard';
import { mount, type Mounted } from '../test/dom';
import { SeasonsSoFar, seasonsSoFar } from './SeasonLines';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

/** The season the mock almanac is about, counted from the valley's first. */
const NOW = mockSeasonCard.year * 4 + mockSeasonCard.season;

async function almanac(hand: ReturnType<typeof mockHand>) {
  const { session } = await mockSeasonsSession('winter');
  session.mirror.hand.value = hand;
  showAlmanac(session.ui, { kind: 'card', view: mockSeasonCard });
  view = await mount(h(SeasonCardPanel, { session }));
  return session;
}

describe('the almanac', () => {
  it('names the season and shows both undertakings with a painting, a count and how each stands', async () => {
    const season = mockSeasonHand({
      season: NOW,
      cards: [mockUnder('dry-summer', { met: true }), mockUnder('players', { by: 1, broken: true })],
    });
    const session = await almanac(mockHand({ season }));
    expect(view!.get('season-given-name').textContent).toBe(season.name);
    const rows = [...view!.root.querySelectorAll('.almanac-hand-row')];
    expect(rows).toHaveLength(2);
    for (const [i, row] of rows.entries()) {
      expect(row.querySelector('svg.painting')).toBeTruthy();
      expect(row.textContent).toContain(season.cards[i]!.count);
    }
    // (The gauge under a count is made of the same element, with nothing in it.)
    const standing = (row: Element): string => row.querySelector(':scope > i')?.textContent ?? '';
    expect(standing(rows[0]!)).not.toBe('');
    expect(standing(rows[0]!)).not.toBe(standing(rows[1]!));
    // They lie on the table, and the page is a way to them.
    await view!.click('card-hand-open');
    expect(session.ui.panel.value).toBe('hand');
  });

  it('says the cards are out while they are, and is a way to the table', async () => {
    const session = await almanac(mockHand({ draft: mockDraft({ season: NOW }) }));
    expect(view!.get('card-hand').textContent).toContain('Come to the table');
    await view!.click('card-hand-open');
    expect(session.ui.panel.value).toBe('hand');
  });

  it('says nothing of a second player to a founder on their own', async () => {
    await almanac(mockHand({ draft: mockSoloDraft({ season: NOW }) }));
    expect(view!.get('card-hand').textContent).not.toMatch(/partner|both of you|the two of you/i);
  });

  it('keeps out of a page about another season, and off a page with no cards', async () => {
    await almanac(mockHand({ season: mockSeasonHand({ season: NOW + 1 }) }));
    expect(view!.find('card-hand')).toBeNull();
    expect(view!.find('season-given-name')).toBeNull();
  });
});

describe('the season report', () => {
  it('carries the name the season was given, when it was given one', async () => {
    const { session } = await mockSeasonsSession('winter');
    showAlmanac(session.ui, {
      kind: 'report',
      view: { ...mockSeasonReport, name: 'The Late Summer' },
      page: 0,
    });
    view = await mount(h(SeasonCardPanel, { session }));
    expect(view.get('season-given-name').textContent).toBe('The Late Summer');
  });
});

describe('what the seasons were called', () => {
  it('lists them newest first, the one that is on among them', () => {
    const past = [
      { season: 1, name: 'The Dry Summer', cards: [] },
      { season: 2, name: 'The Windy Autumn', cards: [] },
    ];
    expect(seasonsSoFar(past, mockSeasonHand({ season: 3 })).map((s) => s.season)).toEqual([3, 2, 1]);
    expect(past.map((s) => s.season)).toEqual([1, 2]);
  });

  it('says when each was and how its two came out, in the Chronicle', async () => {
    const { session } = mockSession(mockView());
    session.mirror.hand.value = mockHand({
      past: [
        {
          season: 5,
          name: 'The Dry Summer of the Traveling Players',
          cards: [
            ['dry-summer', true],
            ['players', false],
          ],
        },
      ],
    });
    view = await mount(h(ChroniclePanel, { session }));
    const list = view.get('seasons-so-far');
    expect(list.textContent).toContain('Summer, Year 2');
    expect(list.textContent).toContain('The Dry Summer of the Traveling Players');
    expect([...list.querySelectorAll('.so-far-cards > span')].map((x) => x.className)).toEqual([
      'kept',
      'missed',
    ]);
  });

  it('is not there before there is a season to name', async () => {
    const { session } = mockSession(mockView());
    view = await mount(h(SeasonsSoFar, { session }));
    expect(view.root.textContent).toBe('');
  });
});
