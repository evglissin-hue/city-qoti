// @vitest-environment happy-dom
// The Watch board reads the bandits' interest in words in both lenses (never the number on the
// Hearth) and names the weak spot while a dark-door gap is open.
import type { GapView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockThreat } from '../mocks/seasons';
import { mockSeasonsSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { moraleParts, PRESSURE_WORD, WatchPanel, weakSpots } from './Watch';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const dark: GapView = {
  id: 901,
  kind: 'darkDoor',
  subject: 'building:24',
  tile: 71 * 192 + 85,
  lane: 'hearth',
  text: "The storehouse keeps some of the town's best stores behind a door nobody can see after dark.",
  closes: 'A lit lantern by its door.',
  openedDay: 14,
  n: 1,
};

describe('the Watch board in both lenses', () => {
  it('the Hearth reads the band in words and never the number', async () => {
    const { session } = await mockSeasonsSession('threat');
    session.ui.lens.value = 'hearth';
    const band = mockThreat.pressureBand!;
    expect(band).toBe('high');
    view = await mount(h(WatchPanel, { session }));
    expect(view.get('watch-band').textContent).toBe(PRESSURE_WORD[band]);
    expect(view.find('watch-pressure')).toBeNull();
    const text = view.root.textContent ?? '';
    expect(text).not.toContain(String(mockThreat.pressure));
    expect(text).not.toMatch(/permille|\d+ ?%/);
  });

  it('says how the last raid went from what the Watch remembers, with none seen since the page opened', async () => {
    const { session } = await mockSeasonsSession('threat');
    const m = session.mirror;
    m.raidResult.value = null;
    const note = () => moraleParts(session, []).find((p) => p.label === 'Past victories')!;
    const { raids: _, ...fresh } = m.watch.value!;
    m.watch.value = fresh;
    expect(note()).toMatchObject({ note: 'Untested', good: false });
    m.watch.value = { ...fresh, raids: [false, true] };
    expect(note()).toMatchObject({ note: 'Saw the last lot off', good: true });
    m.watch.value = { ...fresh, raids: [true, false] };
    expect(note()).toMatchObject({ note: 'Lost the last one', good: false });
  });

  it('the Ledger keeps its meter and reads the same words', async () => {
    const { session } = await mockSeasonsSession('threat');
    session.ui.lens.value = 'ledger';
    view = await mount(h(WatchPanel, { session }));
    expect(view.find('watch-pressure')).not.toBeNull();
    expect(view.get('watch-band').dataset.band).toBe('high');
  });

  it('names the weak spot while a dark door is open, in either lens', async () => {
    for (const lens of ['hearth', 'ledger'] as const) {
      const { session } = await mockSeasonsSession('threat');
      session.ui.lens.value = lens;
      session.mirror.gaps.value = { open: [dark], closed: [], closedCount: 0, closedBySeat: [] };
      view = await mount(h(WatchPanel, { session }));
      expect(view.get('watch-weak-spot').textContent).toContain(dark.text);
      expect(view.get('watch-weak-spot').textContent).toContain(dark.closes);
      view.unmount();
      view = null;
    }
  });

  it('every band has words, warm and without a dash or a shout', () => {
    for (const w of Object.values(PRESSURE_WORD)) expect(w).not.toMatch(/\u2014|\u2013|!/);
    expect(weakSpots([dark, { ...dark, id: 2, kind: 'nowhereToGo' }]).map((g) => g.id)).toEqual([901]);
  });
});
