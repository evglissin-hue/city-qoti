// P12I: the trade page, the Balances book's first tab (docs/build/cycle-p12-one-valley.md, The trade
// page). Three lists, We sell, We buy and We keep, one good a row in the steward's words, with its
// standing in words and, on a We sell row, a small switch to put it first. The head says what the cart
// took and what stayed behind; the orders (commissions and the season's deal) close the page, through
// the components the other tabs already use (the book passes them in as children).
import { calendar, type BalancesView, type TradeGoodView, type TradeList } from '@qoti/sim';
import type { ComponentChildren } from 'preact';
import type { Session } from '../../app/session';
import { GoodIcon } from '../goodIcons';
import { Empty, Heading, Toggle } from './parts';
import { headLines, refusalText, rowSentence, standingSentence, type TradeWordsCtx } from './tradeWords';

const LISTS: [TradeList, string, string][] = [
  ['sell', 'We sell', 'Nothing is on sale. Each family has a switch on the Families tab.'],
  ['buy', 'We buy', 'Nothing came in at the last visit. The stores are holding up.'],
  ['keep', 'We keep', 'Nothing is held back from the cart.'],
];

/** The words' context for a Balances view at the mirror's tick. */
export function tradeContext(session: Session, view: BalancesView): TradeWordsCtx | null {
  const page = view.trade;
  if (!page) return null;
  const hour = calendar(session.mirror.tick.value).hour;
  return { lines: view.lines, page, when: hour >= 10 ? 'today' : 'yesterday', passClosed: view.passClosed };
}

export function TradeTab({
  session,
  view,
  children,
}: {
  session: Session;
  view: BalancesView;
  children?: ComponentChildren;
}) {
  const ctx = tradeContext(session, view);
  if (!ctx) return <Empty>The steward has nothing to say yet.</Empty>;
  const page = ctx.page;
  return (
    <div class="trade-page" data-testid="trade-page">
      <div class="trade-head" data-testid="trade-head">
        {headLines(ctx).map((line) => (
          <p key={line} class="small">
            {line}
          </p>
        ))}
      </div>
      {LISTS.map(([list, title, empty]) => {
        const rows = page.goods.filter((g) => g.list === list);
        return (
          <section key={list} class={`trade-list trade-${list}`} data-testid={`trade-${list}`}>
            <Heading>{title}</Heading>
            {rows.length === 0 ? (
              <p class="small muted">{empty}</p>
            ) : (
              <ul>
                {rows.map((row) => (
                  <TradeRow key={row.good} session={session} row={row} ctx={ctx} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {children && (
        <section class="trade-orders" data-testid="trade-orders">
          <Heading>Orders</Heading>
          {children}
        </section>
      )}
    </div>
  );
}

function TradeRow({ session, row, ctx }: { session: Session; row: TradeGoodView; ctx: TradeWordsCtx }) {
  const standing = standingSentence(row, ctx);
  const page = ctx.page;
  const canFirst = row.list === 'sell' && page.firstLimit > 0;
  const refusal = row.first < 0 ? refusalText(row, page) : null;
  const name = row.known ? 'known for' : row.asked ? 'asked for' : null;
  return (
    <li class={`trade-row ${name ? 'named' : ''}`} data-testid={`trade-row-${row.good}`}>
      <GoodIcon good={row.good} />
      <div class="trade-words">
        <p class="trade-sentence">{rowSentence(row, ctx)}</p>
        {standing && <p class="small muted trade-standing">{standing}</p>}
      </div>
      <div class="trade-side">
        {name && (
          <span class={`trade-name ${row.known ? 'known' : 'asked'}`} data-testid={`trade-name-${row.good}`}>
            {name}
          </span>
        )}
        {canFirst && (
          <span title={refusal ?? 'Goes before the rest when the cart runs short.'}>
            <Toggle
              on={row.first >= 0}
              label="Put first"
              testid={`first-${row.good}`}
              disabled={row.first < 0 && row.refusal !== null}
              onChange={(on) => session.submit({ t: 'carrier.setFirst', good: row.good, on })}
            />
          </span>
        )}
      </div>
    </li>
  );
}
