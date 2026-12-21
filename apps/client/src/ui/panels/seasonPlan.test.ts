// @vitest-environment happy-dom
// The season plan's words on the season card.
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockVillageSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { buildFirstChoices, buildFirstNow, clampDays, dealWords, SeasonPlanQuestions } from './SeasonPlan';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

describe('the season plan questions', () => {
  it('words a deal from either side, with the neighbor by name', () => {
    expect(dealWords({ id: 'a', neighbor: 'millhaven', family: 'food', side: 'buy', percent: 110 })).toBe(
      'Millhaven sells us Food at 110% of their price',
    );
    expect(dealWords({ id: 'b', neighbor: 'stonecross', family: 'fuel', side: 'sell', percent: 95 })).toBe(
      'Stonecross buys our Fuel at 95% of their price',
    );
  });

  it('offers Shops as a place to build first only from Village rank', () => {
    expect(buildFirstChoices('hamlet').map((c) => c.word)).toEqual([
      'Homes',
      'Workshops',
      'Farmland',
      'Anywhere',
    ]);
    expect(buildFirstChoices('village').map((c) => c.id)).toEqual([
      'homes-low',
      'shops',
      'crafts',
      'farms',
      null,
    ]);
  });

  it('keeps the reserve between none and the most the sim allows', () => {
    expect(clampDays(-1)).toBe(0);
    expect(clampDays(99)).toBeLessThanOrEqual(30);
  });

  it('offers each district by name, ahead of Anywhere, as district:<id>', () => {
    const choices = buildFirstChoices('town', [{ id: 4, name: 'Mill Row' }]);
    expect(choices.map((c) => c.id)).toEqual(['homes-low', 'shops', 'crafts', 'farms', 'district:4', null]);
    expect(choices.find((c) => c.id === 'district:4')?.word).toBe('Mill Row');
  });

  it('reads a plan that names a district that is gone as no choice', () => {
    const choices = buildFirstChoices('town', [{ id: 4, name: 'Mill Row' }]);
    expect(buildFirstNow('district:4', choices)).toBe('district:4');
    expect(buildFirstNow('district:9', choices)).toBeNull();
    expect(buildFirstNow('shops', choices)).toBe('shops');
  });
});

describe('the build-first question with districts', () => {
  it('offers each district by name and sends district:<id>', async () => {
    const { session, submitted } = mockVillageSession();
    session.mirror.districts.value = [
      { id: 4, name: 'Mill Row', drawnBy: 0, policy: null, style: null, era: 'old', tiles: 6 },
    ];
    view = await mount(h(SeasonPlanQuestions, { session, winter: false }));
    expect(view.get('plan-first-district:4').textContent).toBe('Mill Row');
    await view.click('plan-first-district:4');
    expect(submitted.pop()).toEqual({ t: 'season.setPlan', plan: { buildFirst: 'district:4' } });
  });

  it('reads a plan naming a vanished district as Anywhere', async () => {
    const { session } = mockVillageSession();
    const b = session.mirror.balances.value!;
    session.mirror.balances.value = { ...b, plan: { ...b.plan, buildFirst: 'district:9' } };
    view = await mount(h(SeasonPlanQuestions, { session, winter: false }));
    expect(view.get('plan-first-anywhere').getAttribute('aria-checked')).toBe('true');
  });
});
