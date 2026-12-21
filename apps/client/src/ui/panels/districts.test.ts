// @vitest-environment happy-dom
import { content } from '@qoti/content';
import type { DistrictView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { removalRequest } from '../../input/removal';
import { mockSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { DistrictsPanel } from './Districts';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
  removalRequest.value?.resolve(null);
});

const district = (over: Partial<DistrictView> = {}): DistrictView => ({
  id: 1,
  name: 'Mill Row',
  drawnBy: 0,
  policy: null,
  style: null,
  era: 'old',
  tiles: 12,
  ...over,
});

function setup(
  list: DistrictView[],
  opts: { era?: 'old' | 'steam'; mode?: 'solo' | 'online'; tools?: boolean } = {},
) {
  const out = mockSession();
  const { session } = out;
  session.mirror.districts.value = list;
  session.mirror.era.value = opts.era
    ? ({ era: opts.era, since: 0, opens: { hearth: [], ledger: [] } } as never)
    : null;
  (session as { target: unknown }).target = {
    valleyId: 'x',
    seat: 0,
    token: 't',
    mode: opts.mode ?? 'online',
  };
  const selected: string[] = [];
  if (opts.tools) (session as { tools: unknown }).tools = { select: (id: string) => selected.push(id) };
  return { ...out, selected };
}

describe('the Districts book', () => {
  it('says what districts are for when there are none, and takes out the brush', async () => {
    const { session, selected } = setup([], { tools: true });
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.find('districts-empty')).not.toBeNull();
    expect(view.text()).toContain(`0 of ${content.districts.max} districts drawn`);
    await view.click('districts-brush');
    expect(selected).toEqual(['district']);
  });

  it('is a no-op to ask for the brush when the tool is not there', async () => {
    const { session } = setup([]);
    view = await mount(h(DistrictsPanel, { session }));
    await view.click('districts-brush');
  });

  it('lists each district with its size and era, and the foot line counts them', async () => {
    const { session } = setup([district(), district({ id: 2, name: 'Garden Row', tiles: 1 })]);
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.get('district-1').textContent).toContain('12 tiles');
    expect(view.get('district-2').textContent).toContain('1 tile');
    expect(view.text()).toContain('Lamps and benches of the Old Age');
    expect(view.get('districts-foot').textContent).toContain(`2 of ${content.districts.max} districts drawn`);
    // The foot keeps the way back to the brush once districts are drawn.
    expect(view.get('districts-foot').textContent).toContain('Take out the district brush');
  });

  it('sends the policy and shows its line', async () => {
    const { session, submitted } = setup([district({ policy: 'garden' })]);
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.get('district-policy-1').textContent).toContain(
      content.districtPolicyById.get('garden')!.line,
    );
    expect(view.get('district-policy-1-mill').getAttribute('title')).toBe(
      content.districtPolicyById.get('mill')!.line,
    );
    await view.click('district-policy-1-mill');
    await view.click('district-policy-1-none');
    expect(submitted).toEqual([
      { t: 'district.setPolicy', id: 1, policy: 'mill' },
      { t: 'district.setPolicy', id: 1, policy: null },
    ]);
  });

  it('lists only the styles of eras the valley has reached', async () => {
    const late = content.styles.find((s) => (s.era ?? 'old') !== 'old');
    const old = setup([district()]);
    view = await mount(h(DistrictsPanel, { session: old.session }));
    for (const s of content.styles) {
      const there = view.find(`district-style-1-${s.id}`) !== null;
      expect(there, s.id).toBe((s.era ?? 'old') === 'old');
    }
    view.unmount();
    if (!late) return;
    const steam = setup([district()], { era: 'steam' });
    view = await mount(h(DistrictsPanel, { session: steam.session }));
    expect(view.find(`district-style-1-${late.id}`)).not.toBeNull();
    expect(view.get(`district-style-1-${late.id}`).textContent).toContain('Steam');
  });

  it('sets a style without a restyle, then offers the restyle with its cost', async () => {
    const { session, submitted } = setup([district()]);
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.find('district-restyle-go-1')).toBeNull();
    await view.click('district-style-1-brick');
    expect(submitted).toEqual([{ t: 'district.setStyle', id: 1, style: 'brick', restyle: false }]);
    view.unmount();
    const styled = setup([district({ style: 'brick' })]);
    view = await mount(h(DistrictsPanel, { session: styled.session }));
    expect(view.get('district-cost-1').textContent).toContain(
      `paint at ${content.districts.paintCoins} coins a tile`,
    );
    await view.click('district-restyle-go-1');
    expect(styled.submitted).toEqual([{ t: 'district.setStyle', id: 1, style: 'brick', restyle: true }]);
  });

  it('offers an old town no restyle, and says why', async () => {
    const { session } = setup([district({ style: 'brick', policy: 'old-town' })]);
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.find('district-restyle-go-1')).toBeNull();
    expect(view.get('district-oldtown-1').textContent).toContain('old ways');
  });

  it('shows a restyle under way, what it waits on, and calls it off', async () => {
    const under = district({
      style: 'brick',
      restyle: { style: 'brick', done: 2, left: 3, short: 'coins' } as never,
    });
    const { session, submitted } = setup([under]);
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.get('district-progress-1').textContent).toBe('2 restyled, 3 to go. Waiting on coins.');
    expect(view.get('district-meter-1').textContent).toContain('2 of 5');
    expect(view.text()).toContain('not refunded');
    await view.click('district-calloff-1');
    expect(submitted).toEqual([{ t: 'district.setStyle', id: 1, style: 'brick', restyle: false }]);
  });

  it('says it is all in the style when nothing is left', async () => {
    const done = district({ style: 'brick', restyle: { style: 'brick', done: 4, left: 0 } });
    const { session } = setup([done]);
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.get('district-restyle-done-1').textContent).toBe('All in the style.');
    expect(view.find('district-calloff-1')).toBeNull();
  });

  it('renames through the prompt', async () => {
    const { session, submitted } = setup([district()]);
    view = await mount(h(DistrictsPanel, { session }));
    await view.click('district-name-1');
    const d = session.ui.dialog.value;
    expect(d?.kind).toBe('prompt');
    if (d?.kind === 'prompt') d.resolve('Lantern Lane');
    await new Promise((r) => setTimeout(r, 0));
    expect(submitted).toEqual([{ t: 'district.rename', id: 1, name: 'Lantern Lane' }]);
  });

  it("removes your own at once, and asks before removing a partner's", async () => {
    const mine = setup([district()]);
    view = await mount(h(DistrictsPanel, { session: mine.session }));
    await view.click('district-remove-1');
    expect(mine.submitted).toEqual([{ t: 'district.remove', id: 1 }]);
    view.unmount();
    const theirs = setup([district({ drawnBy: 1 })]);
    view = await mount(h(DistrictsPanel, { session: theirs.session }));
    expect(view.get('district-1').textContent).toContain('Drawn by Bo');
    await view.click('district-remove-1');
    expect(removalRequest.value?.title).toContain('Bo');
    expect(theirs.submitted).toEqual([]);
  });

  it('never mentions a partner in a solo valley', async () => {
    const { session } = setup([district({ drawnBy: 1 })], { mode: 'solo' });
    view = await mount(h(DistrictsPanel, { session }));
    expect(view.text()).not.toMatch(/partner|Bo|both|either of you/i);
    const empty = setup([], { mode: 'solo' });
    view.unmount();
    view = await mount(h(DistrictsPanel, { session: empty.session }));
    expect(view.text()).not.toMatch(/partner|both|either of you/i);
  });
});
