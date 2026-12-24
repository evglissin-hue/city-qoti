// The trade page, the Balances book's first tab (docs/spec/13-ledger.md, The trade page). The head
// gives the cart's figures and the steward's note; then We sell and We buy, a table each, one good a
// row (what moved at the last visit and what it fetched), grouped by family with the family's rule
// said once; then the goods We keep, one line a reason. A We sell row has a small switch to put it
// first. The orders (commissions and the season's deal) close the page, through the components the
// other tabs already use (the book passes them in as children).
import {
  calendar,
  type BalancesView,
  type GoodFamily,
  type TradeGoodView,
  type TradePageView,
} from '@qoti/sim';
import type { ComponentChildren } from 'preact';
import type { Session } from '../../app/session';
import { coins, goodName } from '../format';
import { GoodIcon } from '../goodIcons';
import { FAMILY_WORD } from '../village';
import { ownedNote } from './contractWords';
import { Empty, Heading, Toggle } from './parts';
import {
  buyNote,
  buyRule,
  factorTitle,
  familyOf,
  headFacts,
  keptLines,
  refusalText,
  sellNote,
  sellRule,
  stewardNote,
  type TradeWordsCtx,
} from './tradeWords';

/** The words' context for a Balances view at the mirror's tick. */
export function tradeContext(session: Session, view: BalancesView): TradeWordsCtx | null {
  const page = view.trade;
  if (!page) return null;
  const hour = calendar(session.mirror.tick.value).hour;
  return {
    lines: view.lines,
    page,
    when: hour >= 10 ? 'today' : 'yesterday',
    passClosed: view.passClosed,
    ...(view.passBarred && { passBarred: true }),
  };
}

/** Rows by family, the families in the order their first good comes (the page's order). */
function byFamily(rows: TradeGoodView[]): [GoodFamily, TradeGoodView[]][] {
  const groups = new Map<GoodFamily, TradeGoodView[]>();
  for (const row of rows) {
    const f = familyOf(row.good);
    groups.set(f, [...(groups.get(f) ?? []), row]);
  }
  return [...groups];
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
  const facts = headFacts(ctx);
  const sell = page.goods.filter((g) => g.list === 'sell');
  const buy = page.goods.filter((g) => g.list === 'buy');
  const kept = keptLines(ctx);
  const canFirst = page.firstLimit > 0;
  return (
    <div class="trade-page" data-testid="trade-page">
      <div class="trade-head" data-testid="trade-head">
        {facts.length > 0 && (
          <dl class="trade-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <div class="trade-note" data-testid="trade-note">
          {stewardNote(ctx).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>

      <section class="trade-list trade-sell" data-testid="trade-sell">
        <Heading>We sell</Heading>
        {sell.length === 0 ? (
          <p class="small muted">Nothing is on sale. Each family has a switch on the Families tab.</p>
        ) : (
          <table class="ledger-table trade-table">
            <thead>
              <tr>
                <th>Good</th>
                <th class="num">Went {ctx.when}</th>
                <th class="num">Fetched</th>
                {canFirst && <th class="first">First</th>}
              </tr>
            </thead>
            {byFamily(sell).map(([family, rows]) => (
              <tbody key={family}>
                <FamilyRow family={family} rule={sellRule(ctx, family)} span={canFirst ? 4 : 3} />
                {rows.map((row) => (
                  <tr key={row.good} class="trade-row" data-testid={`trade-row-${row.good}`}>
                    <GoodCell row={row} note={withContract(sellNote(row, ctx), row, ctx)} />
                    <td class="num">{row.sold > 0 ? row.sold : <span class="idle">·</span>}</td>
                    <td class="num">{row.sold > 0 ? coins(row.soldPennies) : ''}</td>
                    {canFirst && (
                      <td class="first">
                        <FirstSwitch session={session} row={row} ctx={ctx} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        )}
      </section>

      <section class="trade-list trade-buy" data-testid="trade-buy">
        <Heading>We buy</Heading>
        {buy.length === 0 ? (
          <p class="small muted">Nothing came in at the last visit. The stores are holding up.</p>
        ) : (
          <table class="ledger-table trade-table">
            <thead>
              <tr>
                <th>Good</th>
                <th class="num">Came {ctx.when}</th>
                <th class="num">Cost</th>
              </tr>
            </thead>
            {byFamily(buy).map(([family, rows]) => (
              <tbody key={family}>
                <FamilyRow family={family} rule={buyRule(ctx, family)} span={3} />
                {rows.map((row) => (
                  <tr key={row.good} class="trade-row" data-testid={`trade-row-${row.good}`}>
                    <GoodCell row={row} note={buyNote(row)} />
                    <td class="num">{row.bought > 0 ? row.bought : <span class="idle">·</span>}</td>
                    <td class="num">{row.bought > 0 ? coins(row.boughtPennies) : ''}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        )}
      </section>

      <section class="trade-list trade-keep" data-testid="trade-keep">
        <Heading>We keep</Heading>
        {kept.length === 0 ? (
          <p class="small muted">Nothing is held back from the cart.</p>
        ) : (
          <ul class="trade-kept">
            {kept.map((k) => (
              <li key={k.key}>
                <span class="trade-kept-icons" aria-hidden="true">
                  {k.goods.map((g) => (
                    <GoodIcon key={g} good={g} />
                  ))}
                </span>
                <span class="small">{k.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {children && (
        <section class="trade-orders" data-testid="trade-orders">
          <Heading>Orders</Heading>
          {children}
        </section>
      )}
    </div>
  );
}

/** The neighbors a good's owed units go to, from the page's contracts under way. */
function owedTo(page: TradePageView, good: string): string[] {
  const names: string[] = [];
  for (const c of page.contracts ?? [])
    if (c.good === good && !names.includes(c.neighborName)) names.push(c.neighborName);
  return names;
}

/** A row's note, with the units owed on contracts said first. */
function withContract(note: string, row: TradeGoodView, ctx: TradeWordsCtx): string {
  const owed = row.contract ?? 0;
  if (owed <= 0) return note;
  const own = ownedNote(owed, owedTo(ctx.page, row.good));
  return note ? `${own} · ${note}` : own;
}

function FamilyRow({ family, rule, span }: { family: GoodFamily; rule: string; span: number }) {
  return (
    <tr class="trade-family">
      <th colSpan={span} scope="rowgroup">
        <b>{FAMILY_WORD[family]}</b> <span class="muted">{rule}</span>
      </th>
    </tr>
  );
}

function GoodCell({ row, note }: { row: TradeGoodView; note: string }) {
  const mark = factorTitle(row);
  const name = row.known ? 'known for' : row.asked ? 'asked for' : null;
  return (
    <th scope="row" class="trade-good">
      <span class="trade-good-line">
        <GoodIcon good={row.good} />
        <span>{goodName(row.good)}</span>
        {mark && (
          <span class="trade-factor" title={mark}>
            ×{row.factor}
          </span>
        )}
        {name && (
          <span class={`trade-name ${row.known ? 'known' : 'asked'}`} data-testid={`trade-name-${row.good}`}>
            {name}
          </span>
        )}
      </span>
      {note && <span class="trade-row-note muted">{note}</span>}
    </th>
  );
}

function FirstSwitch({ session, row, ctx }: { session: Session; row: TradeGoodView; ctx: TradeWordsCtx }) {
  const refusal = row.first < 0 ? refusalText(row, ctx.page) : null;
  return (
    <span title={refusal ?? 'Goes before the rest when the cart runs short.'}>
      <Toggle
        on={row.first >= 0}
        label={<span class="sr-only">Put {goodName(row.good).toLowerCase()} first</span>}
        testid={`first-${row.good}`}
        disabled={row.first < 0 && row.refusal !== null}
        onChange={(on) => session.submit({ t: 'carrier.setFirst', good: row.good, on })}
      />
    </span>
  );
}
