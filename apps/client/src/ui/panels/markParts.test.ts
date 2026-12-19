// @vitest-environment happy-dom
// P12E: a mark on a building's card, and anniversaries at the back of the Town Book, outside its count.
import { h } from 'preact';
import type { AnniversaryPageView, BuildingMarkView } from '@qoti/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { eveningMocks } from '../mocks/evening';
import { townMocks } from '../mocks/town';
import { mockVillageSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { BuildingMarkLines, keptWords } from './markParts';
import { tallyWords, TownBookPanel } from './TownBook';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const MARK: BuildingMarkView = {
  kind: 'flood',
  lines: [
    'The water stood here, Spring 3 of year 2.',
    'The water came again on Spring 2 of year 4, and the sandbags held.',
  ],
  standing: [
    'Remembered next on Spring 3 of year 5, at the Benches by the Well.',
    'Kept once so far. One more year kept gives it a page in the Town Book.',
  ],
};

const PAGE: AnniversaryPageView = {
  def: 'high-water-day',
  kind: 'flood',
  name: 'High Water Day',
  text: 'On Spring 3 each year, the town gathers at the high-water post by the Benches by the Well, looks at the notch, and looks at the river. The river looks elsewhere.',
  placeName: 'the Benches by the Well',
  kept: [1, 3],
};

describe('a mark on the card', () => {
  it('says every line, oldest first, then the standing', async () => {
    view = await mount(h(BuildingMarkLines, { mark: MARK }));
    const lines = [...view.get('building-mark').querySelectorAll('p')].map((p) => p.textContent);
    expect(lines).toEqual([...MARK.lines, ...MARK.standing]);
  });

  it('says the years kept in words', () => {
    expect(keptWords([1])).toBe('Kept in year 2.');
    expect(keptWords([1, 3])).toBe('Kept in years 2 and 4.');
    expect(keptWords([1, 2, 3])).toBe('Kept in years 2, 3 and 4.');
  });
});

describe('the back of the Town Book', () => {
  function withBook(anniversaries?: AnniversaryPageView[]) {
    const out = mockVillageSession();
    const m = out.session.mirror;
    m.setPlaces({ places: eveningMocks(m).places });
    const mocks = townMocks(m);
    m.townBook.value = anniversaries ? { ...mocks.townBook, anniversaries } : mocks.townBook;
    return { ...out, mocks };
  }

  it('keeps anniversaries outside the count, the tally and the folios', async () => {
    const plain = withBook();
    view = await mount(h(TownBookPanel, { session: plain.session }));
    const before = view.text();
    const tally = tallyWords(plain.mocks.townBook, 'pilgrimage');
    view.unmount();

    const { session, mocks } = withBook([PAGE]);
    view = await mount(h(TownBookPanel, { session }));
    const text = view.text();
    expect(text).toContain('4 pages found');
    expect(before).toContain('4 pages found');
    expect(tallyWords(session.mirror.townBook.value!, 'pilgrimage')).toBe(tally);
    expect(view.get('town-book-back').textContent).toContain('At the back');
    expect(view.get('town-book-back').textContent).toContain('High Water Day');
    // The pages' folios run as before: the back has none.
    expect(view.get('town-book-back').querySelector('.folio')).toBeNull();
    expect(mocks.townBook.pages.length).toBe(4);

    await view.click('town-book-back-high-water-day');
    const page = view.get('town-book-anniversary');
    expect(page.textContent).toContain('High Water Day');
    expect(page.textContent).toContain('Kept in years 2 and 4.');
    expect(page.textContent).toContain('count toward nothing');
    expect(view.root.querySelectorAll('[data-testid="town-book-page"]')).toHaveLength(0);
  });

  it('shows no back with no anniversaries', async () => {
    const { session } = withBook();
    view = await mount(h(TownBookPanel, { session }));
    expect(view.root.querySelector('[data-testid="town-book-back"]')).toBeNull();
  });
});
