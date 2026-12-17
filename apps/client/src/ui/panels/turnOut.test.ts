// @vitest-environment happy-dom
// P12D: the turn-out card and its feed lines. Before the call the card says who would come, which
// workplaces lose the day and what would be spared, and only then offers the button; a blocked offer
// says why in its own words and keeps the button down; the feed offers it in both lenses; under way
// the card and the feed tell the day.
import type { TurnOutOffer, TurnOutView, ViewSnapshot } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { computeAlerts } from '../alerts';
import { mockBuildings } from '../mocks/hamlet';
import { mockSession, mockView } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { today } from '../seasons';
import { blockedLine, countWord, losingLine, sparedLine, underWayLine, whoLine } from '../turnOutWords';
import { TurnOutPanel } from './TurnOut';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

function offer(over: Partial<TurnOutOffer> = {}): TurnOutOffer {
  return {
    kind: 'flood',
    troubleDay: 2,
    day: 1,
    volunteers: [12, 13, 16, 17, 18, 20, 21, 22],
    losing: [[6, 2]],
    hours: 7,
    buildings: [2, 6],
    tiles: 0,
    left: 1,
    ...over,
  };
}

function setup(o: Partial<TurnOutView>, over: Partial<ViewSnapshot> = {}) {
  const turnOut: TurnOutView = { offers: [], active: null, lastSeason: -1, at: [], ...o };
  return mockSession(mockView({ buildings: mockBuildings, turnOut, ...over }));
}

const lookup = (id: number) => mockBuildings.find((b) => b.id === id);

describe('the turn-out words', () => {
  it('count in words, as the sim does', () => {
    expect([0, 1, 8, 12, 40, 62, 96, 140].map(countWord)).toEqual([
      'no',
      'one',
      'eight',
      'twelve',
      'forty',
      'sixty-two',
      'ninety-six',
      '140',
    ]);
  });

  it('say who would come, who loses the day and what would be spared', () => {
    const o = offer();
    expect(whoLine(o, 0)).toBe('Eight hands would turn out tomorrow, from nine to four.');
    expect(losingLine(o, lookup)).toContain('Losing hands for the day: the ');
    expect(losingLine(o, lookup)).toContain('(2)');
    expect(sparedLine(o, lookup)).toMatch(
      /^Sandbagged and dry: the storehouse and the .+\. One more on the floodplain/,
    );
    const late = offer({ hours: 3, day: 0 });
    expect(whoLine(late, 0)).toBe(
      'Eight hands would turn out now, for the three hours or so left before four.',
    );
    const raid = offer({ kind: 'raid', day: 1, troubleDay: 1, losing: [], buildings: [2] });
    expect(whoLine(raid, 0)).toBe('Eight hands would keep the door from dusk tomorrow evening.');
    expect(losingLine(raid, lookup)).toContain('No workplace loses an hour');
    expect(sparedLine(raid, lookup)).toContain("The storehouse's door would hold");
    const frost = offer({ kind: 'frost', buildings: [], tiles: 96, left: 24 });
    expect(sparedLine(frost, lookup)).toBe(
      'Straw over ninety-six patches of wheat, the ripest first. The other twenty-four would lose half of what they have.',
    );
  });

  it('give each refusal its own words', () => {
    const lines = (['ALREADY_SET', 'SEASON_SPENT', 'TOO_LATE', 'NOTHING_TO_SPARE'] as const).map((r) =>
      blockedLine(offer({ blocked: r })),
    );
    expect(new Set(lines).size).toBe(4);
    expect(blockedLine(offer())).toBeNull();
    expect(blockedLine(offer({ blocked: 'NOTHING_TO_SPARE', volunteers: [] }))).toContain(
      'Nobody is in the mood',
    );
    for (const l of lines) expect(l).not.toMatch(/\u2014|!|partner|both of you/);
  });

  it('tell the day once called, in a solo valley as well', () => {
    const t = {
      kind: 'flood' as const,
      calledBy: 0 as const,
      calledTick: 0,
      day: 1,
      troubleDay: 2,
      volunteers: [1, 2],
      buildings: [2],
      tiles: [],
    };
    expect(underWayLine(t, 1, 11, lookup)).toBe('Two hands are out: one building sandbagged so far.');
    expect(underWayLine(t, 1, 17, lookup)).toBe('Two hands turned out: one building sandbagged.');
    expect(underWayLine({ ...t, volunteers: [] }, 0, 10, lookup)).toBe(
      'A turn-out is called for tomorrow, from nine.',
    );
  });
});

describe('the turn-out card', () => {
  it('shows the preview before the button, and sends the call', async () => {
    const { session, submitted } = setup({
      offers: [offer({ day: today(0) + 1, troubleDay: today(0) + 2 })],
    });
    view = await mount(h(TurnOutPanel, { session }));
    expect(view.get('turnout-who').textContent).toContain('Eight hands would turn out');
    expect(view.get('turnout-losing').textContent).toContain('Losing hands for the day');
    expect(view.get('turnout-spared').textContent).toContain('Sandbagged and dry');
    const call = view.get('turnout-call-flood') as HTMLButtonElement;
    expect(call.disabled).toBe(false);
    await view.click(call);
    expect(submitted).toEqual([{ t: 'turnOut.call', kind: 'flood' }]);
  });

  it('keeps the button down with the reason when it cannot be called', async () => {
    const { session, submitted } = setup({ offers: [offer({ blocked: 'SEASON_SPENT' })] });
    view = await mount(h(TurnOutPanel, { session }));
    const call = view.get('turnout-call-flood') as HTMLButtonElement;
    expect(call.disabled).toBe(true);
    expect(view.get('turnout-blocked').textContent).toContain('once this season');
    await view.click(call);
    expect(submitted).toEqual([]);
  });

  it('under way, says how it goes', async () => {
    const { session } = setup({
      active: {
        kind: 'flood',
        calledBy: 0,
        calledTick: 0,
        day: 0,
        troubleDay: 1,
        volunteers: [12, 13],
        buildings: [],
        tiles: [],
      },
    });
    view = await mount(h(TurnOutPanel, { session }));
    expect(view.get('turnout-active').textContent).toContain('Under way, against the flood');
    expect(view.get('turnout-active').textContent).toContain('Called by you');
  });
});

describe('the feed', () => {
  it('offers a turn-out in both lenses, and opens the card', () => {
    const { session } = setup({ offers: [offer()] });
    const alerts = computeAlerts(session.mirror).filter((a) => a.key.startsWith('turn-out-flood'));
    expect(alerts.map((a) => a.lens).sort()).toEqual(['hearth', 'ledger']);
    for (const a of alerts) {
      expect(a.text).toBe('Call a turn-out against the flood? Eight hands could sandbag two buildings.');
      expect(a.note).toContain('Losing hands for the day');
      expect(a.title).toContain('Sandbagged and dry');
      expect(a.action).toEqual({ kind: 'panel', panel: 'turn-out' });
      expect(a.short!.split(' ').length).toBeLessThanOrEqual(8);
    }
  });

  it('does not nag about one it cannot call', () => {
    const { session } = setup({ offers: [offer({ blocked: 'SEASON_SPENT' })] });
    expect(computeAlerts(session.mirror).some((a) => a.key.startsWith('turn-out'))).toBe(false);
  });
});
