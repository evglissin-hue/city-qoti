// @vitest-environment happy-dom
// The Ledger's feed lines for trade contracts: an offer while it waits, a result while it is news.
import { describe, expect, it } from 'vitest';
import { computeAlerts } from './alerts';
import { mockAgreement } from './mocks/contracts';
import { mockSession } from './mocks/session';
import { act } from './panels/Alerts';
import { today } from './seasons';

function lines(list: ReturnType<typeof mockAgreement>[]) {
  const { session } = mockSession();
  const m = session.mirror;
  m.agreements.value = list;
  const now = today(m.tick.value);
  return { now, alerts: computeAlerts(m) };
}

describe('contract lines in the feed', () => {
  it('one Ledger line while an offer waits, opening the trade page, and not worded like a commission', () => {
    const { alerts } = lines([mockAgreement({ id: 4 })]);
    const line = alerts.find((a) => a.key === 'contract-4')!;
    expect(line.lens).toBe('ledger');
    expect(line.action).toEqual({ kind: 'panel', panel: 'balances', page: 'trade' });
    expect(line.text).toContain('Port Amberly offers a contract for 20 glass');
    expect(line.text).not.toMatch(/commission|decline with thanks/i);
    expect(alerts.filter((a) => a.key.startsWith('contract-'))).toHaveLength(1);
  });

  it('no line once the offer is answered or lapsed', () => {
    for (const status of ['accepted', 'declined', 'lapsed'] as const) {
      const { alerts } = lines([mockAgreement({ status })]);
      expect(
        alerts.some((a) => a.key.startsWith('contract-')),
        status,
      ).toBe(false);
    }
  });

  it('a result stays news a couple of days past the deadline', () => {
    const { now } = lines([]);
    const fresh = mockAgreement({ id: 7, status: 'kept', delivered: 20, deadline: now });
    const short = mockAgreement({ id: 8, status: 'short', delivered: 5, deadline: now - 1 });
    const old = mockAgreement({ id: 9, status: 'kept', delivered: 20, deadline: now - 10 });
    const { alerts } = lines([fresh, short, old]);
    expect(alerts.find((a) => a.key === 'contract-kept-7')?.text).toContain('kept');
    expect(alerts.find((a) => a.key === 'contract-short-8')?.tone).toBe('warn');
    expect(alerts.some((a) => a.key === 'contract-kept-9')).toBe(false);
  });
});

describe('opening a contract line', () => {
  it('opens the Balances book on its trade page', () => {
    const { session } = mockSession();
    session.mirror.agreements.value = [mockAgreement({ id: 4 })];
    session.ui.balancesTab.value = 'families';
    const line = computeAlerts(session.mirror).find((a) => a.key === 'contract-4')!;
    act(session, line);
    expect(session.ui.panel.value).toBe('balances');
    expect(session.ui.balancesTab.value).toBe('trade');
  });
});
