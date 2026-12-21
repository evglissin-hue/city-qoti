// @vitest-environment happy-dom
// Trade contracts on the trade page: offers and their two buttons, progress, results, the cap, the
// undo for an answer just given, and contract loads in a good row's note.
import { content } from '@qoti/content';
import type { AgreementView, Command, TradeContractView, TradeGoodView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockAgreement } from '../mocks/contracts';
import { mockVillageSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { BalancesPanel } from './Balances';
import { ContractRows } from './balancesContracts';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

function rig(list: AgreementView[]) {
  const out = mockVillageSession();
  out.session.mirror.agreements.value = list;
  out.session.ui.balancesTab.value = 'trade';
  return out;
}

describe('contract rows', () => {
  it('shows an offer with exactly Take it on and Decline, and sends the answers', async () => {
    const { session, submitted } = rig([mockAgreement({ id: 5 })]);
    view = await mount(h(BalancesPanel, { session }));
    const row = view.get('contract-5');
    expect(row.textContent).toContain('Port Amberly asks for 20 glass');
    expect(row.textContent).toContain('The town holds 14 to spare now.');
    expect([...row.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Take it on', 'Decline']);
    await view.click('contract-accept-5');
    await view.click('contract-decline-5');
    expect(submitted.filter((c) => c.t.startsWith('agreement.'))).toEqual([
      { t: 'agreement.accept', id: 5 },
      { t: 'agreement.decline', id: 5 },
    ] satisfies Command[]);
  });

  it('says so when nothing is held, and cautions a winter deadline', async () => {
    const { session } = rig([mockAgreement({ id: 5, holds: 0, winter: true })]);
    view = await mount(h(ContractRows, { session }));
    expect(view.get('contract-5').textContent).toContain(
      'Nothing to spare right now; it would have to be made.',
    );
    expect(view.get('contract-5').textContent).toContain('snow can shut the pass');
  });

  it('turns Take it on off at the cap, with the reason as title and small text', async () => {
    const cap = content.agreements.acceptedMax;
    const taken = Array.from({ length: cap }, (_, i) =>
      mockAgreement({ id: 10 + i, status: 'accepted', delivered: 3 }),
    );
    const { session, submitted } = rig([...taken, mockAgreement({ id: 5 })]);
    view = await mount(h(ContractRows, { session }));
    const accept = view.get('contract-accept-5') as HTMLButtonElement;
    expect(accept.disabled).toBe(true);
    expect(accept.title).toMatch(/under way/);
    expect(view.get('contract-reason-5').textContent).toBe(accept.title);
    await view.click(accept);
    expect(submitted).toEqual([]);
    // Decline stays open.
    expect((view.get('contract-decline-5') as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows progress for a contract under way, and the last results quietly', async () => {
    const { session } = rig([
      mockAgreement({ id: 1, status: 'accepted', delivered: 6 }),
      mockAgreement({ id: 2, status: 'kept', delivered: 20 }),
      mockAgreement({ id: 3, status: 'short', delivered: 5 }),
      mockAgreement({ id: 4, status: 'lapsed' }),
      mockAgreement({ id: 6, status: 'declined' }),
    ]);
    view = await mount(h(ContractRows, { session }));
    expect(view.get('contract-progress-1').textContent).toMatch(/^6 of 20 sent, due /);
    expect(view.get('contract-2').textContent).toContain('Kept');
    expect(view.get('contract-3').textContent).toContain('Short');
    expect(view.find('contract-4')).toBeNull();
    expect(view.find('contract-6')).toBeNull();
    expect(view.find('contract-accept-1')).toBeNull();
  });

  it('renders nothing with no contracts', async () => {
    const { session } = rig([]);
    view = await mount(h(ContractRows, { session }));
    expect(view.find('contracts')).toBeNull();
  });
});

describe('the undo on a contract answer', () => {
  it('offers Undo on the answer the stack would take back, and sends reopen through it', async () => {
    const { session, submitted } = rig([mockAgreement({ id: 5, status: 'declined' })]);
    // The seat's own decline, as the stack holds it after the sim accepted it.
    const cmd: Command = { t: 'agreement.decline', id: 5 };
    const before = session.undo.prepare(cmd, session.mirror)!;
    session.undo.submitted(1, cmd, before, session.mirror.lastTurn.value);
    session.undo.sawTurn({ t: 1, cmds: [{ seat: 0, seq: 1, cmd }] });
    session.mirror.lastTurn.value = 1;
    session.undo.observe(
      { rejections: [], added: [], notices: [] } as unknown as Parameters<typeof session.undo.observe>[0],
      session.mirror,
    );
    expect(session.undo.size.value).toBe(1);
    // The mock session's undoLast is a recorder; go through the stack as the app does.
    (session as { undoLast: () => void }).undoLast = () => {
      session.undo.undo(session.mirror, (c) => session.submit(c, false));
    };
    view = await mount(h(ContractRows, { session }));
    expect(view.get('contract-5').textContent).toContain("You declined Port Amberly's offer with thanks.");
    await view.click('contract-undo-5');
    expect(submitted).toContainEqual({ t: 'agreement.reopen', id: 5 });
  });

  it('offers no Undo when the stack holds something else', async () => {
    const { session } = rig([mockAgreement({ id: 5, status: 'accepted', delivered: 0 })]);
    view = await mount(h(ContractRows, { session }));
    expect(view.find('contract-undo-5')).toBeNull();
  });
});

describe('contract loads on the trade page', () => {
  /** The village's first good on the sell list, with `owed` units on contract (or none). */
  function withOwed(owed: number | undefined, neighborName: string) {
    const out = mockVillageSession();
    const b = out.session.mirror.balances.value!;
    const goods = b.trade!.goods.map((g, i) =>
      i === 0 ? ({ ...g, list: 'sell', ...(owed ? { contract: owed } : {}) } as TradeGoodView) : g,
    );
    const contracts: TradeContractView[] | undefined = owed
      ? [
          {
            id: 1,
            neighborName,
            good: goods[0]!.good,
            amount: owed,
            delivered: 0,
            left: owed,
            price: 100,
            fee: 50,
            deadline: 40,
            holds: 0,
            winter: false,
          },
        ]
      : undefined;
    out.session.mirror.balances.value = {
      ...b,
      trade: { ...b.trade!, goods, ...(contracts ? { contracts } : {}) },
    };
    out.session.ui.balancesTab.value = 'trade';
    return { session: out.session, good: goods[0]!.good };
  }

  it('says units owed on a contract go first, by neighbor', async () => {
    const { session, good } = withOwed(8, 'Port Amberly');
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get(`trade-row-${good}`).textContent).toContain("8 owed to Port Amberly's contract go first");
  });

  it('says nothing without contract units', async () => {
    const { session } = withOwed(undefined, '');
    view = await mount(h(BalancesPanel, { session }));
    expect(view.get('trade-page').textContent).not.toContain('owed');
  });
});
