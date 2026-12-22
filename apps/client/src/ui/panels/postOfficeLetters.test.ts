// @vitest-environment happy-dom
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockAgreement } from '../mocks/contracts';
import { mockSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { InspectorPanel } from './Inspector';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

/** A mock session with a post office standing as building 6 (the mock's workshop, re-defined). */
function postOffice() {
  const out = mockSession();
  const b = out.session.mirror.buildings.get(6)!;
  out.session.mirror.buildings.set(6, { ...b, def: 'post-office', trade: undefined } as typeof b);
  out.session.ui.selection.value = { kind: 'building', id: 6 };
  return out;
}

describe('the post office inspector', () => {
  it('says there are no letters when nothing waits', async () => {
    const { session } = postOffice();
    view = await mount(h(InspectorPanel, { session }));
    expect(view.get('post-letters-none').textContent).toBe('No letters today.');
  });

  it('lists offers waiting and contracts under way, and opens the trade page', async () => {
    const { session } = postOffice();
    session.mirror.agreements.value = [
      mockAgreement({ id: 1 }),
      mockAgreement({ id: 2, status: 'accepted', delivered: 6, good: 'tea' }),
      mockAgreement({ id: 3, status: 'kept' }),
    ];
    view = await mount(h(InspectorPanel, { session }));
    expect(view.get('post-letter-1').textContent).toMatch(/^Port Amberly: 20 glass offered, by /);
    expect(view.get('post-letter-2').textContent).toMatch(/^Port Amberly: 6 of 20 tea sent, by /);
    expect(view.find('post-letter-3')).toBeNull();
    session.ui.balancesTab.value = 'families';
    await view.click('post-letters-open');
    expect(session.ui.panel.value).toBe('balances');
    expect(session.ui.balancesTab.value).toBe('trade');
  });

  it('is only on a post office', async () => {
    const { session } = mockSession();
    session.ui.selection.value = { kind: 'building', id: 6 };
    view = await mount(h(InspectorPanel, { session }));
    expect(view.find('post-letters')).toBeNull();
  });
});
