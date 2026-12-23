// @vitest-environment happy-dom
// Quiet news. Nothing interrupts play but a rank-up and a raid; everything else that arrives waits
// in one corner pile. The pile, the edition rule, Esc and backdrop clicks, and the gap pins.
import { TICKS_PER_DAY, TICKS_PER_HOUR, type EveningView } from '@qoti/sim';
import { h, type FunctionComponent } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeAlmanac, fileAll, seasonsAfterUpdate, seasonsEscape, showAlmanac } from '../app/seasonsHook';
import type { Session } from '../app/session';
import type { MirrorChange } from '../state/mirror';
import {
  CARDS,
  cardQueue,
  cardTitle,
  isQuiet,
  openCard,
  pileEntries,
  postQuietly,
  waitsBehind,
} from './cards';
import { editionFeedAlerts } from './eveningFeed';
import { GapTags } from './GapTags';
import { mockTally, overlayEveningMocks } from './mocks/evening';
import { mockFestivalResult, mockRaidResult, mockSeasonCard, mockSeasonReport } from './mocks/seasons';
import { mockSession, mockVillageSession } from './mocks/session';
import { mockShowResult } from './mocks/show';
import { mockTable } from './mocks/table';
import { mockLetters } from './mocks/village';
import { AwayLetterPanel } from './panels/AwayLetter';
import { EditionPanel } from './panels/Edition';
import { FestivalResultPanel } from './panels/Festival';
import { RaidPanel } from './panels/Raid';
import { RankUpPanel } from './panels/RankUp';
import { SeasonCardPanel } from './panels/SeasonCard';
import { StoryLetterPanel } from './panels/StoryLetter';
import { TableThings } from './table/Things';
import { mount, settle, type Mounted } from './test/dom';
import { WHATS_NEW } from './whatsNew';

let view: Mounted | null = null;
beforeEach(() => localStorage.clear());
afterEach(() => {
  view?.unmount();
  view = null;
});

function edition(day = 6): EveningView {
  return {
    tally: mockTally({ day }),
    lines: [{ text: 'The well drew a crowd.', seats: [], refs: [] }],
    places: [],
  };
}

const change = (over: Record<string, unknown> = {}) =>
  ({ sightings: [], together: [], ...over }) as unknown as MirrorChange;

describe('moments and post', () => {
  it('only the era, the rank-up and the raid are moments; the rest is post', () => {
    // The era's title card joins the two (the wave's ruling 45: it alone takes the middle by itself,
    // as the rank-up does).
    expect(CARDS.filter((c) => c.kind === 'moment').map((c) => c.panel)).toEqual(['era', 'raid', 'rankup']);
    expect(CARDS.filter((c) => c.kind === 'post').map((c) => c.panel)).toEqual([
      'away',
      'chapter',
      'edition',
      'festival-result',
      'season-card',
      'show-results',
      'story-letter',
      'whats-new',
    ]);
  });

  it('every card kind has a glyph and words for the pile', () => {
    const { session } = mockSession();
    for (const c of CARDS) {
      expect(c.glyph.length).toBeGreaterThan(0);
      expect(cardTitle(session.ui, c.panel).length).toBeGreaterThan(0);
    }
  });
});

describe('no post opens by itself', () => {
  it('a season card, a report, an edition and a festival result go to the pile, not to the screen', () => {
    const { session } = mockSession();
    session.mirror.festivalResult.value = mockFestivalResult;
    seasonsAfterUpdate(
      session as never,
      change({ seasonCard: mockSeasonCard, seasonReport: mockSeasonReport, evening: edition() }),
    );
    expect(session.ui.almanac.value).not.toBeNull();
    expect(session.ui.edition.value).not.toBeNull();
    expect(session.ui.festivalCard.value).toBe(mockFestivalResult);
    expect(cardQueue(session)).toEqual([]);
    expect(pileEntries(session).map((e) => e.panel)).toEqual(['season-card', 'edition', 'festival-result']);
    for (const c of CARDS.filter((k) => k.kind === 'post'))
      expect(waitsBehind(c.panel, cardQueue(session)[0])).toBe(true);
  });

  it('the raid result is a moment and takes the middle at once', () => {
    const { session } = mockSession();
    seasonsAfterUpdate(session as never, change({ raidResult: mockRaidResult, evening: edition() }));
    expect(cardQueue(session)).toEqual(['raid']);
    expect(pileEntries(session).map((e) => e.panel)).toEqual(['edition']);
  });

  it('a card the player asked for opens at once', () => {
    const { session } = mockSession();
    session.ui.almanac.value = { kind: 'card', view: mockSeasonCard };
    expect(cardQueue(session)).toEqual(['season-card']);
    session.ui.storyLetter.value = mockLetters[0]!;
    expect(cardQueue(session)).toEqual(['season-card', 'story-letter']);
  });

  it('opening one piece opens only that one; closing it brings nothing else up', () => {
    const { session } = mockSession();
    session.mirror.festivalResult.value = mockFestivalResult;
    seasonsAfterUpdate(session as never, change({ evening: edition() }));
    seasonsAfterUpdate(session as never, change());
    expect(pileEntries(session).map((e) => e.panel)).toEqual(['edition', 'festival-result']);
    openCard(session.ui, 'edition');
    expect(cardQueue(session)).toEqual(['edition']);
    expect(pileEntries(session).map((e) => e.panel)).toEqual(['festival-result']);
    expect(seasonsEscape(session.ui)).toBe(true);
    expect(cardQueue(session)).toEqual([]);
    expect(pileEntries(session).map((e) => e.panel)).toEqual(['festival-result']);
    expect(seasonsEscape(session.ui)).toBe(false);
  });

  it('season pages behind the one on the desk go back to the pile, one at a time', () => {
    const { session } = mockSession();
    showAlmanac(session.ui, { kind: 'report', view: mockSeasonReport, page: 0 });
    showAlmanac(session.ui, { kind: 'card', view: mockSeasonCard });
    expect(session.ui.almanacQueue.value).toHaveLength(1);
    expect(cardQueue(session)).toEqual([]);
    openCard(session.ui, 'season-card');
    expect(cardQueue(session)).toEqual(['season-card']);
    closeAlmanac(session.ui);
    // The card behind it did not come up; it waits in the pile.
    expect(cardQueue(session)).toEqual([]);
    expect(session.ui.almanac.value).toMatchObject({ kind: 'card' });
    expect(isQuiet(session, 'season-card')).toBe(true);
  });
});

describe('the evening edition', () => {
  it('replaces the one before it, and the pile never holds two', () => {
    const { session } = mockSession();
    const first = edition(6);
    const second = edition(7);
    seasonsAfterUpdate(session as never, change({ evening: first }));
    seasonsAfterUpdate(session as never, change({ evening: second }));
    expect(session.ui.edition.value).toBe(second);
    expect(pileEntries(session).filter((e) => e.panel === 'edition')).toHaveLength(1);
  });

  it('files itself when the next morning begins, unless it is being read', () => {
    const { session } = mockSession();
    const m = session.mirror;
    seasonsAfterUpdate(session as never, change({ evening: edition(6) }));
    m.tick.value = 7 * TICKS_PER_DAY + 5 * TICKS_PER_HOUR;
    seasonsAfterUpdate(session as never, change());
    expect(session.ui.edition.value).not.toBeNull();
    m.tick.value = 7 * TICKS_PER_DAY + 6 * TICKS_PER_HOUR;
    seasonsAfterUpdate(session as never, change());
    expect(session.ui.edition.value).toBeNull();
    // One being read stays up.
    seasonsAfterUpdate(session as never, change({ evening: edition(7) }));
    openCard(session.ui, 'edition');
    m.tick.value = 8 * TICKS_PER_DAY + 7 * TICKS_PER_HOUR;
    seasonsAfterUpdate(session as never, change());
    expect(session.ui.edition.value).not.toBeNull();
  });

  it('stays in the feed hover for the day it closed, whether it is filed or not', () => {
    const { session } = mockSession();
    const m = session.mirror;
    m.evening.value = edition(6);
    m.tick.value = 6 * TICKS_PER_DAY + 100;
    seasonsAfterUpdate(session as never, change({ evening: m.evening.value }));
    fileAll(session.ui);
    expect(session.ui.edition.value).toBeNull();
    expect(editionFeedAlerts(m, true)).toHaveLength(2);
  });

  it('with the setting on it never reaches the pile: a line in the feed, no card at all', () => {
    localStorage.setItem('qoti.settings.v1', JSON.stringify({ editionInFeed: true }));
    const { session } = mockSession();
    seasonsAfterUpdate(session as never, change({ evening: edition() }));
    expect(session.ui.edition.value).toBeNull();
    expect(pileEntries(session)).toEqual([]);
  });
});

describe('filing', () => {
  it('"file all" puts every piece away and leaves what the books keep', () => {
    const { session } = mockSession();
    const m = session.mirror;
    m.festivalResult.value = mockFestivalResult;
    seasonsAfterUpdate(
      session as never,
      change({ seasonCard: mockSeasonCard, seasonReport: mockSeasonReport, evening: edition() }),
    );
    session.ui.letter.value = { days: 1 } as never;
    postQuietly(session.ui, 'away');
    expect(pileEntries(session).length).toBe(4);
    fileAll(session.ui);
    expect(pileEntries(session)).toEqual([]);
    expect(cardQueue(session)).toEqual([]);
    expect(session.ui.almanac.value).toBeNull();
    expect(session.ui.almanacQueue.value).toEqual([]);
    expect(session.ui.festivalCard.value).toBeNull();
    // What lives in the Mirror (the Chronicle, the Letters book, the Field Guide) is untouched.
    expect(m.festivalResult.value).toBe(mockFestivalResult);
  });

  it('a chapter filed away can be opened again and is not quiet the second time', () => {
    const { session } = mockSession();
    session.ui.chapter.value = true;
    postQuietly(session.ui, 'chapter');
    expect(cardQueue(session)).toEqual([]);
    fileAll(session.ui);
    session.ui.chapter.value = true;
    expect(cardQueue(session)).toEqual(['chapter']);
  });
});

describe('Esc closes the card on show', () => {
  it('each kind, one at a time', () => {
    const { session } = mockSession();
    const ui = session.ui;
    const set: Record<string, () => void> = {
      away: () => (ui.letter.value = { days: 1 } as never),
      chapter: () => (ui.chapter.value = true),
      edition: () => (ui.edition.value = edition()),
      era: () => (ui.eraCard.value = { era: 'steam', since: 40, opens: { hearth: [], ledger: [] } }),
      'festival-result': () => (ui.festivalCard.value = mockFestivalResult),
      raid: () => (ui.raidCard.value = mockRaidResult),
      rankup: () => (ui.rankUp.value = { rank: 'village', text: '' }),
      'season-card': () => (ui.almanac.value = { kind: 'card', view: mockSeasonCard }),
      'show-results': () => (ui.showCard.value = mockShowResult),
      'story-letter': () => (ui.storyLetter.value = mockLetters[0]!),
      'whats-new': () => (ui.whatsNew.value = WHATS_NEW),
    };
    for (const c of CARDS) {
      set[c.panel]!();
      expect(cardQueue(session), c.panel).toEqual([c.panel]);
      expect(seasonsEscape(ui), c.panel).toBe(true);
      expect(cardQueue(session), c.panel).toEqual([]);
      expect(c.ref(session), c.panel).toBeFalsy();
    }
  });
});

describe('a click on the backdrop closes every card', () => {
  const backdrop = (v: Mounted) => v.root.querySelector<HTMLElement>('.modal-backdrop')!;

  it('the away letter, a story letter, the rank-up, a festival result and a season page', async () => {
    const { session } = mockVillageSession();
    const ui = session.ui;
    const cases: [string, () => void, () => unknown, FunctionComponent<{ session: Session }>][] = [
      [
        'away',
        () => (ui.letter.value = { days: 1, stats: [], entries: [], notes: [], seat: 0 } as never),
        () => ui.letter.value,
        AwayLetterPanel,
      ],
      ['story', () => (ui.storyLetter.value = mockLetters[0]!), () => ui.storyLetter.value, StoryLetterPanel],
      ['rankup', () => (ui.rankUp.value = { rank: 'village', text: '' }), () => ui.rankUp.value, RankUpPanel],
      [
        'festival',
        () => (ui.festivalCard.value = mockFestivalResult),
        () => ui.festivalCard.value,
        FestivalResultPanel,
      ],
      [
        'season',
        () => (ui.almanac.value = { kind: 'card', view: mockSeasonCard }),
        () => ui.almanac.value,
        SeasonCardPanel,
      ],
      ['raid', () => (ui.raidCard.value = mockRaidResult), () => ui.raidCard.value, RaidPanel],
    ];
    for (const [name, open, read, Panel] of cases) {
      open();
      view = await mount(h(Panel, { session }));
      expect(backdrop(view), name).toBeTruthy();
      await view.click(backdrop(view));
      expect(read(), name).toBeFalsy();
      view.unmount();
      view = null;
    }
  });

  it('the edition has no backdrop: a press anywhere outside the card puts it down', async () => {
    const { session } = mockSession();
    session.ui.edition.value = edition();
    view = await mount(h(EditionPanel, { session }));
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect(session.ui.edition.value).toBeNull();
  });

  it('a press on the edition card itself leaves it be', async () => {
    const { session } = mockSession();
    session.ui.edition.value = edition();
    view = await mount(h(EditionPanel, { session }));
    view.get('edition').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 0));
    expect(session.ui.edition.value).not.toBeNull();
  });
});

describe('the pile', () => {
  it('names what waits, newest first, opens the newest on a click, and files all', async () => {
    const { session } = mockSession();
    session.mirror.festivalResult.value = mockFestivalResult;
    seasonsAfterUpdate(session as never, change({ evening: edition() }));
    seasonsAfterUpdate(session as never, change());
    view = await mount(h(TableThings, { session }));
    const pile = view.get('table-object-post');
    const names = pile.getAttribute('title')!.split('\n');
    expect(names).toHaveLength(2);
    expect(names[0]).toContain('Morning after');
    expect(names[1]).toBe('The evening edition');
    expect(pile.getAttribute('title')).not.toMatch(/\u2014/);
    await view.click(pile);
    expect(cardQueue(session)).toEqual(['festival-result']);
    // The pile steps back while a card is on show.
    expect(view.find('table-object-post')).toBeNull();
    seasonsEscape(session.ui);
    await settle();
    await view.click('table-object-post');
    expect(cardQueue(session)).toEqual(['edition']);
    seasonsEscape(session.ui);
    await settle();
    seasonsAfterUpdate(session as never, change({ evening: edition(8) }));
    await settle();
    await view.click('post-file-all');
    expect(pileEntries(session)).toEqual([]);
    expect(view.find('table-things')).toBeNull();
  });

  it('is empty, and absent, with nothing waiting', async () => {
    const { session } = mockSession();
    view = await mount(h(TableThings, { session }));
    expect(view.find('table-things')).toBeNull();
  });

  it('names a story letter by its sender, and a report by its season', () => {
    const { session } = mockSession();
    session.ui.storyLetter.value = mockLetters[0]!;
    expect(cardTitle(session.ui, 'story-letter')).toBe(`A letter from ${mockLetters[0]!.from.split(' ')[0]}`);
    session.ui.almanac.value = { kind: 'report', view: { ...mockSeasonReport, season: 1 }, page: 0 };
    expect(cardTitle(session.ui, 'season-card')).toBe('Summer in review');
  });
});

describe('gap pins', () => {
  it('carry no text at rest: a glyph, with the words in data-tip and the label', async () => {
    const mock = mockSession();
    overlayEveningMocks(mock.session);
    const open = mock.session.mirror.gaps.value!.open;
    expect(open.length).toBeGreaterThan(0);
    // Every gap has its pin while the back of the card is up.
    mock.session.ui.tableBack.value = true;
    view = await mount(h(GapTags, { session: mock.session }));
    const pins = [...view.root.querySelectorAll<HTMLElement>('.gap-pin')];
    expect(pins).toHaveLength(open.length);
    for (const [i, pin] of pins.entries()) {
      expect(pin.textContent, 'no text at rest').toBe('');
      expect(pin.querySelector('svg')).toBeTruthy();
      expect(pin.getAttribute('data-tip')).toContain(open[i]!.text);
      expect(pin.getAttribute('data-tip')).toContain(open[i]!.closes);
      expect(pin.getAttribute('aria-label')).toContain(open[i]!.text);
    }
  });

  it('centers the camera on its tile when clicked', async () => {
    const mock = mockSession();
    overlayEveningMocks(mock.session);
    mock.session.ui.tableBack.value = true;
    view = await mount(h(GapTags, { session: mock.session }));
    await view.click(view.root.querySelector('.gap-pin')!);
    expect(mock.calls.some((c) => c.method === 'focus')).toBe(true);
  });

  it('stand only for what the card asks while it lies face up, and go with its stamp', async () => {
    const mock = mockSession();
    overlayEveningMocks(mock.session);
    const m = mock.session.mirror;
    const gap = m.gaps.value!.open[0]!;
    view = await mount(h(GapTags, { session: mock.session }));
    expect(view.root.querySelectorAll('.gap-pin')).toHaveLength(0);
    m.table.value = mockTable([
      { key: `gap:${gap.id}`, lane: 'hearth' },
      { key: 'purse:red', lane: 'ledger' },
    ]);
    await settle();
    const ids = () => [...view!.root.querySelectorAll('.gap-pin')].map((p) => p.getAttribute('data-testid'));
    expect(ids()).toEqual([`gap-tag-${gap.id}`]);
    m.table.value = mockTable([{ key: `gap:${gap.id}`, lane: 'hearth', done: 4000 }]);
    await settle();
    expect(ids()).toEqual([]);
  });
});
