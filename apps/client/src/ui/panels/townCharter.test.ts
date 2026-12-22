// @vitest-environment happy-dom
// The Town Charter on the board and after it: the bare board's line for each state, the trial card
// for a raid, the era's title card, the board's list of what the era opened, the Chronicle's chapter
// title page, and the solo readings of the lines that speak of two.
import { content } from '@qoti/content';
import { TICKS_PER_DAY, type ChronicleEntryView, type EraView, type TrialView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '../../app/session';
import { tickAtHour } from '../../render/eraMoment';
import { charterReadyLine } from '../alerts';
import { ERA_DUSK_LINE, eraKey, eraName, eraOpensTo, eraSeen } from '../era';
import { mockCharter } from '../mocks/village';
import { mockVillageSession } from '../mocks/session';
import { mount, settle, type Mounted } from '../test/dom';
import { bareBoardLine, CharterPanel, claimLine } from './Charter';
import { ChroniclePanel, eraTitleEntry } from './Chronicle';
import { EraCardPanel } from './EraCard';
import { TrialPanel } from './Trial';

let view: Mounted | null = null;
beforeEach(() => {
  try {
    localStorage.clear();
  } catch {
    // Not available: the tests that need it will say so.
  }
});
afterEach(() => {
  view?.unmount();
  view = null;
});

const raid = (status: TrialView['status'], measured: [string, number][] = []): TrialView => ({
  kind: 'raid',
  name: 'The Gang at the Gate',
  blurb: 'A gang has heard the town is worth the walk.',
  charter: 'town',
  season: 1,
  year: 1,
  status,
  measured,
});

const steam: EraView = {
  era: 'steam',
  since: 44,
  opens: { hearth: ['The clinic, for the coughs'], ledger: ['The steam mill, and belts off it'] },
};

/** A Town whose Charter is claimed (the trial ahead) or sealed (the era turned). */
function town(stage: 'claimed' | 'sealed', seat: 0 | 1 = 0): Session {
  const { session } = mockVillageSession(seat);
  const m = session.mirror;
  const sealed = stage === 'sealed';
  m.trial.value = raid(sealed ? 'passed' : 'upcoming');
  m.charter.value = {
    ...mockCharter,
    rank: 'town',
    next: null,
    charter: '',
    goals: [],
    ready: false,
    sealed: sealed ? ['village', 'town'] : ['village'],
  };
  if (sealed) m.era.value = steam;
  // The mock valley's dial is whatever the fixture founded with; these tests name theirs.
  m.settings.value = { ...m.settings.value, threat: 'standard' };
  return session;
}

describe('the bare board', () => {
  const base = { ...mockCharter, next: null, charter: '', goals: [], ready: false };

  it('says the raid is what seals the Town Charter, with its dusk', () => {
    const c = { ...base, rank: 'town' as const, sealed: ['village'] };
    expect(bareBoardLine(c, raid('upcoming'), 'Thistlecombe')).toBe(
      'The Gang at the Gate is next: a gang at dusk on day 5 of Summer, and seeing it off seals the Charter.',
    );
    expect(bareBoardLine(c, raid('running'), 'Thistlecombe')).toContain('is this season');
    expect(bareBoardLine(c, raid('failed'), 'Thistlecombe')).toContain('comes round again');
  });

  it('closes the chapter at the seal, and is honest that nothing follows the Town yet', () => {
    const c = { ...base, rank: 'town' as const, sealed: ['village', 'town'] };
    const line = bareBoardLine(c, raid('passed'), 'Thistlecombe');
    expect(line).toContain('The Town chapter of Thistlecombe is complete');
    expect(line).toContain('nothing more to ask for now');
    expect(line).not.toMatch(/\u2014|!/);
  });

  it('says a line once ticked stays ticked, on the Charter that keeps its goals and on no other', async () => {
    const { session } = mockVillageSession(0);
    const c = { ...mockCharter, rank: 'village' as const, next: 'town' as const, charter: 'town' };
    session.mirror.charter.value = c;
    view = await mount(h(CharterPanel, { session }));
    expect(view.get('charter-keeps').textContent).toContain('stays ticked');
    // With every box ticked there is nothing left to say it about.
    session.mirror.charter.value = { ...c, ready: true };
    await settle();
    expect(view.find('charter-keeps')).toBeNull();
    session.mirror.charter.value = mockCharter;
    await settle();
    expect(view.find('charter-keeps')).toBeNull();
  });

  it('leads to the trial, and keeps the chapter to read again', async () => {
    const session = town('claimed');
    view = await mount(h(CharterPanel, { session }));
    expect(view.get('charter-trial').textContent).toContain('seeing it off seals the Charter');
    expect(view.find('open-chapter')).not.toBeNull();
    expect(view.find('open-chapter-town')).toBeNull();
    expect(view.find('era-opened')).toBeNull();
    await view.click('open-trial');
    expect(session.ui.panel.value).toBe('trial');
  });

  it('lists what the era opened, in both lanes, once it has turned', async () => {
    view = await mount(h(CharterPanel, { session: town('sealed') }));
    const opened = view.get('era-opened');
    expect(opened.textContent).toContain(eraName('steam'));
    expect(view.get('era-opened-hearth').textContent).toContain('The clinic');
    expect(view.get('era-opened-ledger').textContent).toContain('The steam mill');
    expect(view.find('open-chapter-town')).not.toBeNull();
  });
});

describe('the trial card for a raid', () => {
  it('says when, what the signs show and what helps, and opens the Watch', async () => {
    const session = town('claimed');
    view = await mount(h(TrialPanel, { session }));
    const body = view.get('trial-upcoming');
    expect(body.getAttribute('data-trial')).toBe('raid');
    expect(view.get('trial-when').textContent).toContain('Dusk on day 5 of Summer');
    expect(view.get('trial-telegraph').textContent).toContain('No sign of them yet');
    const helps = view.get('trial-helps').textContent ?? '';
    for (const word of ['posted at a door', 'watchtower', 'Lanterns', 'Walls', 'turn-out']) {
      expect(helps, word).toContain(word);
    }
    expect(body.textContent).not.toMatch(/stock up/i);
    await view.click('trial-open-watch');
    expect(session.ui.panel.value).toBe('watch');
  });

  it('on the Peaceful dial it is a muster: no gang, no telegraph, no list of defenses', async () => {
    const session = town('claimed');
    session.mirror.settings.value = { ...session.mirror.settings.value, threat: 'peaceful' };
    view = await mount(h(TrialPanel, { session }));
    expect(view.get('trial-upcoming').textContent).toContain('The Watch musters');
    expect(view.find('trial-telegraph')).toBeNull();
    expect(view.find('trial-helps')).toBeNull();
  });

  it('says what the seal brought, and is kind about a bad evening', async () => {
    const session = town('sealed');
    view = await mount(h(TrialPanel, { session }));
    expect(view.get('trial-passed').textContent).toContain('the Age of Steam began');
    session.mirror.trial.value = raid('failed');
    await settle();
    expect(view.get('trial-failed').textContent).toContain('the Charter keeps');
  });
});

describe("the era's title card", () => {
  it('names the age, prints the County letter and what it opens, and is remembered once shown', async () => {
    const session = town('sealed');
    session.target.mode = 'online';
    expect(eraSeen('mock', 0, 'steam')).toBe(false);
    session.ui.eraCard.value = steam;
    view = await mount(h(EraCardPanel, { session }));
    expect(view.get('era-title').textContent).toBe('The Age of Steam');
    const text = view.get('era-card').textContent ?? '';
    const letter = content.era.eras.find((e) => e.id === 'steam')!.letter;
    expect(text).toContain(letter.split('{town}').join(session.mirror.settings.value.townName));
    expect(text).not.toContain('{town}');
    expect(text).toContain(eraOpensTo(false));
    expect(view.get('era-card-hearth').textContent).toContain('The clinic');
    expect(view.get('era-card-ledger').textContent).toContain('The steam mill');
    expect(text).not.toMatch(/\u2014|!/);
    expect(localStorage.getItem(eraKey('mock', 0, 'steam'))).toBe('1');
    // The other seat's memory is its own.
    expect(eraSeen('mock', 1, 'steam')).toBe(false);
    await view.click('era-card-close');
    expect(session.ui.eraCard.value).toBeNull();
    expect(view.find('era-card')).toBeNull();
  });

  it('promises the evening while it is ahead, and not to a seat that opens the valley a season on', async () => {
    for (const [day, hour, said] of [
      [steam.since, 8, true],
      [steam.since, 21, true],
      [steam.since, 22, false],
      [steam.since + 6, 8, false],
    ] as const) {
      const session = town('sealed');
      session.mirror.tick.value = tickAtHour(day, hour);
      session.ui.eraCard.value = steam;
      view = await mount(h(EraCardPanel, { session }));
      expect(view.get('era-card').textContent?.includes(ERA_DUSK_LINE), `day ${day} at ${hour}`).toBe(said);
      view.unmount();
      view = null;
    }
  });

  it('leads to the board, and in a solo valley speaks to one', async () => {
    const session = town('sealed');
    expect(session.target.mode).toBe('solo');
    session.ui.eraCard.value = steam;
    view = await mount(h(EraCardPanel, { session }));
    const text = view.get('era-card').textContent ?? '';
    expect(text).toContain(eraOpensTo(true));
    expect(text).not.toMatch(/you both|two of you|partner/i);
    await view.click('era-card-board');
    expect(session.ui.eraCard.value).toBeNull();
    expect(session.ui.panel.value).toBe('charter');
  });
});

describe("the Chronicle's chapter title page", () => {
  let id = 500;
  const entry = (day: number, kind: string, text = kind): ChronicleEntryView =>
    ({ id: id++, tick: day * TICKS_PER_DAY + 10, kind, text, refs: [], seats: [] }) as ChronicleEntryView;

  it('opens the new age at its own line, else at the first news of the age', () => {
    const before = entry(40, 'wedding');
    const began = entry(44, 'era-began');
    const sealed = entry(44, 'trial-passed');
    const after = entry(46, 'festival');
    expect(eraTitleEntry([before, sealed, began, after], steam)).toBe(began.id);
    expect(eraTitleEntry([after, before, sealed], steam)).toBe(sealed.id);
    expect(eraTitleEntry([before], steam)).toBeNull();
    expect(eraTitleEntry([before, began, after], null)).toBeNull();
    expect(eraTitleEntry([began], { era: 'old', since: 0, opens: { hearth: [], ledger: [] } })).toBeNull();
  });

  it('prints one title page, above the line that began the age', async () => {
    const session = town('sealed');
    session.mirror.chronicle.value = [
      entry(40, 'wedding', 'A wedding.'),
      entry(44, 'era-began', 'The Age of Steam begins in Thistlecombe.'),
      entry(46, 'festival', 'A festival.'),
    ];
    view = await mount(h(ChroniclePanel, { session }));
    const pages = view.root.querySelectorAll('[data-testid="chronicle-chapter"]');
    expect(pages.length).toBe(1);
    expect(pages[0]!.textContent).toContain('The Age of Steam');
    expect(pages[0]!.nextElementSibling?.textContent).toContain('begins in Thistlecombe');
    // A valley still in the Old Age has no such page.
    view.unmount();
    session.mirror.era.value = null;
    view = await mount(h(ChroniclePanel, { session }));
    expect(view.find('chronicle-chapter')).toBeNull();
  });
});

describe('the lines that speak of two, in a valley of one', () => {
  it('"ideally together" and "nicer together" have solo readings', () => {
    expect(charterReadyLine(false)).toContain('ideally together');
    expect(claimLine(false)).toContain('nicer together');
    for (const line of [charterReadyLine(true), claimLine(true)]) {
      expect(line).not.toMatch(/together|either of you|partner|you both/i);
      expect(line).not.toMatch(/\u2014|!/);
    }
  });
});
