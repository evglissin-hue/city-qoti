// P12E: an anniversary's page sits outside the Town Book's count (docs/build/cycle-p12-one-valley.md:
// "Its pages carry no leaning and sit outside the book's count and hints"). The page is read from the
// mark and never written among the book's pages, so every reader of those pages reads the same with it
// as without: the page counts, the leanings, the hints, the callings, and every count and condition in
// content (feats, wishes, stories, the Charter, requests, the Show) that a page could move.
import { content, type Condition } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { LEANINGS } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { countOf, evaluate } from '../../src/conditions';
import { deserialize, serialize } from '../../src/state/serialize';
import { anniversaryFound } from '../../src/systems/marks/api';
import { judgeAnniversaries } from '../../src/systems/marks/write';
import { HINT_ORDER, closeTownBook } from '../../src/systems/townbook/close';
import { defPossible } from '../../src/systems/townbook/achievable';
import { customFound, pagesFound, pagesTogether } from '../../src/systems/townbook/api';
import { createTickCtx } from '../../src/turn';
import { townBookView } from '../../src/view/townBook';
import { anniversaryTick, benchBy, eveningWith, markedTown, placeAt } from './helpers';
import { decorTile } from '../../src/systems/marks/api';
import { findById } from '../../src/state/entities';

/** Every `count` leaf and every whole condition in content, found by walking it. */
function contentConditions(): { counts: [string, string | undefined][]; conds: Condition[] } {
  const counts = new Map<string, [string, string | undefined]>();
  const conds: Condition[] = [];
  const seen = new Set<unknown>();
  const walk = (v: unknown, key: string): void => {
    if (v === null || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (Array.isArray(v)) {
      for (const x of v) walk(x, key);
      return;
    }
    const o = v as Record<string, unknown>;
    const c = o.count as { what?: unknown; ref?: unknown } | undefined;
    if (c && typeof c.what === 'string') {
      const ref = typeof c.ref === 'string' ? c.ref : undefined;
      counts.set(`${c.what}|${ref ?? ''}`, [c.what, ref]);
    }
    if (['condition', 'goal', 'target', 'when', 'arrival'].includes(key)) conds.push(v as Condition);
    // A test's walk over content, never sim state: the order of keys changes nothing it asserts.
    // eslint-disable-next-line no-restricted-properties
    for (const [k, x] of Object.entries(o)) walk(x, k);
  };
  walk(content, '');
  return { counts: [...counts.values()], conds };
}

/** The readers of the Town Book's pages, as numbers and words. */
function readers(state: WorldState) {
  const { counts, conds } = contentConditions();
  const book = townBookView(state);
  return {
    pages: [
      pagesFound(state),
      pagesFound(state, 'specialty'),
      pagesFound(state, 'custom'),
      ...LEANINGS.map((l) => pagesFound(state, l)),
      pagesTogether(state),
    ],
    book: { ...book, anniversaries: undefined },
    townBook: JSON.parse(JSON.stringify(state.townBook)),
    calling: state.calling ?? null,
    counts: counts.map(([what, ref]) => [what, ref, countOf(state, what, ref)]),
    conds: conds.map((c) => {
      try {
        return evaluate(state, c);
      } catch {
        return 'throws';
      }
    }),
  };
}

/** A flood-marked town with a memorial, a place, and two book pages of its own (a custom, a leaning). */
function townWithPages(): { state: WorldState; place: string } {
  const { state, mark } = markedTown();
  const memorial = placeAt(state, 'high-water-post', mark.tile, 2);
  const place = benchBy(state, decorTile(findById(state.decor, memorial)!));
  for (const def of ['market-night', 'promenade']) {
    const c = content.customById.get(def)!;
    state.townBook.pages.push({
      id: state.nextId++,
      kind: 'custom',
      def,
      place,
      dayOfSeason: 2,
      name: c.name,
      day: 1,
      seats: [0],
      leaning: c.leaning,
    });
  }
  return { state, place };
}

/** Keeps the anniversary on `years` (its evening with 20 at the place). */
function keep(state: WorldState, place: string, years: readonly number[]): void {
  const m = state.marks[0]!;
  for (const y of years) {
    state.tick = anniversaryTick(m, y, 21) + 20;
    eveningWith(state, place, 20);
    judgeAnniversaries(state, createTickCtx(state));
  }
}

describe('an anniversary page', () => {
  it('moves no page count, leaning, hint, calling, feat, wish, story, request or condition', () => {
    const { state, place } = townWithPages();
    keep(state, place, [1]);
    const before = deserialize(serialize(state));
    keep(state, place, [2]);
    expect(anniversaryFound(state, 'high-water-day')).toBe(true);
    expect(anniversaryFound(before, 'high-water-day')).toBe(false);
    // Read at the same moment on both, so nothing but the page differs.
    before.tick = state.tick;
    expect(readers(state)).toEqual(readers(before));
    // The book's evening close (hints refilled, callings earned) does the same on both.
    closeTownBook(state, createTickCtx(state));
    closeTownBook(before, createTickCtx(before));
    expect(state.townBook).toEqual(before.townBook);
    expect(state.calling ?? null).toBe(before.calling ?? null);
    // And the view shows it, at the back, outside the count.
    const book = townBookView(state);
    expect(book.anniversaries).toHaveLength(1);
    expect(book.pages).toHaveLength(2);
    expect(book.leanings.reduce((a, b) => a + b, 0)).toBe(2);
  });

  it('is never a hint, never possible as a page, never a found custom', () => {
    for (const a of content.anniversaries) {
      expect(HINT_ORDER).not.toContain(a.id);
      expect(content.customs).not.toContain(a);
      const { state } = markedTown();
      expect(defPossible(state, a.id)).toBe(false);
      expect(customFound(state, a.id)).toBe(false);
    }
  });

  it('the walk finds the Town Book counts it guards', () => {
    const whats = new Set(contentConditions().counts.map(([w]) => w));
    expect(whats.has('townBookPages') || whats.has('callings') || whats.has('pagesTogether')).toBe(true);
    expect(contentConditions().conds.length).toBeGreaterThan(20);
  });
});
