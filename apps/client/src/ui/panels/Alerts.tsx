import { content, type GoodFamily } from '@qoti/content';
import { TICKS_PER_DAY } from '@qoti/sim';
import type { Session } from '../../app/session';
import { useState } from 'preact/hooks';
import { alertsForLens, computeAlerts, type Alert } from '../alerts';
import { brief, rowTitle } from '../feedLine';
import { Glyph } from '../icons';
import { showPlan } from './Plans';
import { openLetter } from './StoryLetter';

/**
 * The left feed is the lens's list of what the town wants from you now: troubles, asks, letters
 * waiting, wishes and hints, in the order the alerts come (the gaps and what the town waits on
 * first). Three rest in view and the rest fold under "and N more", which unfolds them in place; news
 * (it happened, nothing is asked) waits under the wants and is not counted. Each line is one row, a
 * glyph and at most eight words; the whole sentence and the hint under it are in the tooltip.
 */
export const FEED_AT_REST = 3;

/** A line counts as new for half a day after this client first showed it. */
const NEW_FOR = TICKS_PER_DAY / 2;
/** When this client first showed each line (by key), in ticks. */
const firstShown = new Map<string, number>();

/** Whether any line is new; notes the lines seen for the first time. */
export function anyNew(keys: readonly string[], now: number): boolean {
  let fresh = false;
  for (const k of keys) {
    const at = firstShown.get(k) ?? now;
    if (!firstShown.has(k)) firstShown.set(k, now);
    if (now - at < NEW_FOR) fresh = true;
  }
  return fresh;
}

/** The feed's title in each lens. */
export const FEED_TITLE = { hearth: 'Wanted in the lanes', ledger: 'Wanted for the books' } as const;

/** The words on the fold for what waits under the lines at rest. */
export function moreWords(wants: number, news: number): string {
  const bits = news === 1 ? 'one bit of news' : `${news} bits of news`;
  if (wants > 0) return news > 0 ? `and ${wants} more, and ${bits}` : `and ${wants} more`;
  return bits.charAt(0).toUpperCase() + bits.slice(1);
}

/** The left feed: what the lens is asked for, each line a click away from what it is about. */
export function AlertsPanel({ session }: { session: Session }) {
  const [more, setMore] = useState(false);
  const [peek, setPeek] = useState(false);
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
  if (!all.length) return null;
  const wants = all.filter((a) => !a.news);
  const news = all.filter((a) => a.news);
  // With nothing new wanted, the feed rests as its title and count until asked; news alone never
  // unfolds it. The player's own fold (the minus) always wins.
  const fresh = anyNew(
    wants.map((a) => a.key),
    m.tick.value,
  );
  const chosen = session.ui.alertsOpen.value;
  const open = chosen && (fresh || peek);
  const toggle = () => {
    if (open) {
      if (fresh) session.ui.alertsOpen.value = false;
      setPeek(false);
    } else {
      session.ui.alertsOpen.value = true;
      setPeek(true);
    }
  };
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
    <section class={`panel alerts lens-${lens} ${open ? '' : 'folded'}`} data-testid="alerts">
      <header class="enamel">
        <h3>{FEED_TITLE[lens]}</h3>
        {wants.length > 0 && <span class="alert-count">{wants.length}</span>}
        <button
          type="button"
          class="close"
          title={open ? 'Fold away' : chosen ? 'Nothing new here: unfold to read them again' : 'Unfold'}
          data-testid="feed-fold"
          aria-expanded={open}
          onClick={toggle}
        >
          {open ? '−' : '+'}
        </button>
      </header>
      {open && (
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
      )}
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
