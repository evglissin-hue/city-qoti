// @vitest-environment happy-dom
// Port Amberly in the Neighbors tab: what it is and when it opens while the cart does not reach it,
// and a rank note once it trades.
import { content } from '@qoti/content';
import type { TradeView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockVillageSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { closedNeighborLine, Neighbors } from './balancesNeighbors';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const port = () => content.neighborById.get('port-amberly')!;

describe('Port Amberly in Neighbors', () => {
  it('reads in place before it trades: its blurb, when it opens, what it sells and how much it buys', async () => {
    const { session } = mockVillageSession();
    const trade = session.mirror.trade.value!;
    expect(trade.neighbors.some((n) => n.id === 'port-amberly')).toBe(false);
    view = await mount(h(Neighbors, { session, trade }));
    const card = view.get('neighbor-closed-port-amberly');
    expect(card.textContent).toContain('Port Amberly');
    expect(card.textContent).toContain(port().blurb);
    const line = view.get('neighbor-opens-port-amberly').textContent!;
    expect(line).toContain('until the town reaches Town rank');
    expect(line).toContain('coal');
    expect(line).toContain('tea');
    expect(line).toContain('glass');
    expect(line).toContain(`buys ${port().buys.length} of the goods you make`);
    expect(line).not.toMatch(/\u2014|!|partner/);
  });

  it('is a full card with its rank noted once it trades, and the closed card goes', async () => {
    const { session } = mockVillageSession();
    const base = session.mirror.trade.value!;
    const open: TradeView = {
      ...base,
      neighbors: [
        ...base.neighbors,
        {
          id: 'port-amberly',
          name: 'Port Amberly',
          blurb: port().blurb,
          prices: port().sells.map(([good]) => ({ good, buy: 500, sell: null })),
        },
      ],
    };
    view = await mount(h(Neighbors, { session, trade: open }));
    expect(view.find('neighbor-closed-port-amberly')).toBeNull();
    expect(view.get('neighbor-port-amberly').textContent).toContain('They sell');
    expect(view.get('neighbor-reach-port-amberly').textContent).toBe('The cart reaches it from Town rank.');
    // A neighbor with no rank gate carries no such note.
    expect(view.find('neighbor-reach-millhaven')).toBeNull();
  });

  it('words the closed line from content alone', () => {
    expect(closedNeighborLine(port())).toBe(
      `The cart does not call at Port Amberly until the town reaches Town rank. Then it sells coal, tea and glass and buys ${port().buys.length} of the goods you make.`,
    );
  });
});
