import { MAP_SIZE } from '@qoti/sim';
import { content, type GoodFamily } from '@qoti/content';
import type { Session } from '../../app/session';
import { useState } from 'preact/hooks';
import { alertsForLens, computeAlerts, type Alert } from '../alerts';
import { brief, rowTitle } from '../feedLine';
import { Glyph } from '../icons';
import { turnCard } from '../table/turn';
import { showPlan } from './Plans';
import { openLetter } from './StoryLetter';

/**
 * The feed, on the back of the card on the table (ui/table/TableCard.tsx): the lens's list of what the
 * town wants from you, everything the card's face leaves out. Troubles, asks, letters waiting, wishes
 * and hints, in the order the alerts come; the first few stand and the rest fold under "and N more",
 * which unfolds them in place. News (it happened, nothing is asked) waits under the wants and is not
 * counted. Each line is one row, a glyph and at most eight words; the whole sentence and the hint under
 * it are in the tooltip.
 */
export const FEED_AT_REST = 8;

/** The feed's title in each lens. */
export const FEED_TITLE = { hearth: 'Wanted in the lanes', ledger: 'Wanted for the books' } as const;

/** The words on the fold for what waits under the lines at rest. */
export function moreWords(wants: number, news: number): string {
  const bits = news === 1 ? 'one bit of news' : `${news} bits of news`;
  if (wants > 0) return news > 0 ? `and ${wants} more, and ${bits}` : `and ${wants} more`;
  return bits.charAt(0).toUpperCase() + bits.slice(1);
}

/** The back of the card: what the lens is asked for, each line a click away from what it is about. */
export function AlertsPanel({ session }: { session: Session }) {
  const [more, setMore] = useState(false);
  const m = session.mirror;
  void m.revision.value;
  void m.hamletRevision.value;
  void m.stocks.value;
  void m.budget.value;
  void m.clock.value;
  void m.demand.value;
  void m.villageRevision.value;
  void m.market.value;
  void m.charter.value;
  if (m.settings.value.mode !== 'standard') return null;
  const lens = session.ui.lens.value;
  const who = {
    seat: session.seat,
    lettersRead: session.ui.lettersRead.value,
    solo: session.target.mode === 'solo',
  };
  const all = alertsForLens(
    computeAlerts(m, session.ui.letters.value, who),
    lens,
    session.ui.dismissed.value,
  );
  const wants = all.filter((a) => !a.news);
  const news = all.filter((a) => a.news);
  const dismiss = (a: Alert) =>
    (session.ui.dismissed.value = new Set([...session.ui.dismissed.value, a.key]));
  const row = (a: Alert) => (
    <li key={a.key} class={`alert tone-${a.tone} ${a.news ? 'news' : ''}`} data-testid={`alert-${a.key}`}>
      <button type="button" class="alert-body" title={rowTitle(a)} onClick={() => act(session, a)}>
        <Glyph id={a.icon} />
        <span class="alert-line">{a.short ?? brief(a.text)}</span>
      </button>
      <button type="button" class="dismiss" title="Got it" onClick={() => dismiss(a)}>
        ×
      </button>
    </li>
  );
  const extra = Math.max(0, wants.length - FEED_AT_REST);
  return (
    <section class={`alerts lens-${lens}`} data-testid="alerts">
      <header>
        <h3>{FEED_TITLE[lens]}</h3>
        {wants.length > 0 && <span class="alert-count">{wants.length}</span>}
        <button
          type="button"
          class="alerts-turn"
          title="Turn the card face up again. (T)"
          aria-label="Turn the card face up again"
          data-testid="feed-fold"
          aria-expanded="true"
          onClick={() => turnCard(session, false)}
        >
          <svg viewBox="0 0 16 14" aria-hidden="true">
            <path d="M13.8 8.6 C13.8 4.6 11 2.6 8 2.6 C4.8 2.6 2.6 4.8 2.6 7.6" />
            <path d="M5.4 6 L2.5 8.6 L0.6 5.4" />
          </svg>
        </button>
      </header>
      <ul>
        {wants.length === 0 && (
          <li class="alert-none" data-testid="feed-none">
            Nothing wanted just now.
          </li>
        )}
        {wants.slice(0, more ? wants.length : FEED_AT_REST).map(row)}
        {more && news.length > 0 && (
          <li class="feed-news" data-testid="feed-news">
            News
          </li>
        )}
        {more && news.map(row)}
        {extra + news.length > 0 && (
          <li class="more">
            <button
              type="button"
              class="feed-more"
              aria-expanded={more}
              data-testid="feed-more"
              onClick={() => setMore(!more)}
            >
              {more ? 'Fold the rest away' : moreWords(extra, news.length)}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}

export function act(session: Session, a: Alert): void {
  const action = a.action;
  if (!action) return;
  const m = session.mirror;
  switch (action.kind) {
    case 'building': {
      const b = m.buildings.get(action.id);
      if (!b) return;
      session.ui.selection.value = { kind: 'building', id: b.id };
      session.render?.focus(b.x, b.z);
      break;
    }
    case 'wish': {
      const w = m.wishes.get(action.id);
      session.ui.panel.value = 'wishes';
      if (w?.area) {
        session.ui.wishFocus.value = w.id;
        session.render?.highlight?.({ ...w.area, tone: w.lane });
        session.render?.focus(w.area.x, w.area.z);
      }
      break;
    }
    case 'panel':
      session.ui.panel.value = action.panel;
      if (action.panel === 'patterns') session.ui.bookPage.value = action.page ?? null;
      if (action.panel === 'field-guide') session.ui.guidePage.value = action.page ?? null;
      // The Trade book became the Balances book's Neighbors tab.
      if (action.panel === 'balances')
        session.ui.balancesTab.value =
          action.page === 'families' ? 'families' : action.page === 'trade' ? 'trade' : 'neighbors';
      break;
    case 'place':
      session.render?.focus(action.x, action.z);
      break;
    case 'memory': {
      session.render?.focus(action.x, action.z);
      const tile = action.z * MAP_SIZE + action.x;
      for (const p of m.places.values())
        if (p.memories?.some((x) => x.tile === tile)) {
          session.ui.selection.value = { kind: 'place', id: p.id, turned: true };
          break;
        }
      break;
    }
    case 'letter': {
      const letter = m.letters.value.find((l) => l.arc === action.arc && l.step === action.step);
      if (letter) openLetter(session, letter);
      break;
    }
    case 'plan': {
      const p = m.plans.get(action.id);
      session.ui.panel.value = 'plans';
      if (p) showPlan(session, p);
      break;
    }
    case 'request': {
      session.ui.requestsOpen.value = true;
      const r = m.requests.get(action.id);
      if (r?.ask.kind === 'charm') {
        session.render?.focus(r.ask.x, r.ask.z);
        session.render?.highlight?.({ x: r.ask.x, z: r.ask.z, radius: r.ask.radius, tone: 'hearth' });
      } else if (r?.ask.kind === 'goods' && r.ask.at) {
        session.ui.selection.value = { kind: 'building', id: r.ask.at };
      }
      break;
    }
    case 'tool':
      session.tools?.select(action.tool, action.variant);
      break;
    case 'market':
      session.ui.lens.value = 'ledger';
      session.ui.balancesTab.value = 'families';
      session.ui.marketGood.value = action.good;
      {
        const family = content.goodById.get(action.good)?.family ?? (action.good as GoodFamily);
        session.ui.balancesFamily.value = family;
      }
      session.ui.panel.value = 'balances';
      break;
  }
}
