// cards. A card is a moment (the rank-up, the era's title card and the raid's result: front and
// center, one at a time, in the order they arrived) or post (the away letter, the chapter, the evening edition, a
// festival's result, a season's pages, a story letter). Post that arrives by itself never opens by
// itself: it waits in a small stack on the table (ui/table/post.tsx) until the player clicks it. A card the player asks
// for (a click on a letter, a season chip) opens at once, as before. A waiting card stays mounted
// (hidden), so its own effects still run. Also paper by lamplight: dusk to dawn.
import { signal } from '@preact/signals';
import { calendar } from '@qoti/sim';
import { chapterName } from './chapter';
import { eraName } from './era';
import { SEASON_KEY, festivalName } from './seasons';
import type { UiState } from './state';

/** What the card queue reads: the interface state, nothing else. */
export interface CardHost {
  ui: UiState;
}

export interface CardKind {
  /** The overlay panel's id in the registry. */
  panel: string;
  /** A moment takes the middle of the screen when it arrives; post waits in the pile. */
  kind: 'moment' | 'post';
  /** The glyph on the pile and in its tooltip. */
  glyph: string;
  /**
   * The piece waiting to be read, or a falsy value when there is none. A new piece is a new value
   * (a new edition replaces the one before it), which is how a quiet piece stays quiet only until
   * it is replaced.
   */
  ref: (s: CardHost) => unknown;
  /**
   * The panel draws more than its card (the raid's live bar), so it is never hidden as a whole: it
   * asks `cardQueue` itself and shows its card only on its turn.
   */
  ownsTurn?: true;
}

// One line per card, in alphabetical order by panel id.
// prettier-ignore
export const CARDS: readonly CardKind[] = [
  { panel: 'away', kind: 'post', glyph: 'letter', ref: (s) => s.ui.letter.value },
  { panel: 'chapter', kind: 'post', glyph: 'rank', ref: (s) => s.ui.chapter.value },
  { panel: 'edition', kind: 'post', glyph: 'chronicle', ref: (s) => s.ui.edition.value },
  { panel: 'era', kind: 'moment', glyph: 'rank', ref: (s) => s.ui.eraCard.value },
  { panel: 'festival-result', kind: 'post', glyph: 'festival', ref: (s) => s.ui.festivalCard.value },
  { panel: 'raid', kind: 'moment', glyph: 'threat', ref: (s) => s.ui.raidCard.value, ownsTurn: true },
  { panel: 'rankup', kind: 'moment', glyph: 'rank', ref: (s) => s.ui.rankUp.value },
  { panel: 'season-card', kind: 'post', glyph: 'spring', ref: (s) => s.ui.almanac.value },
  { panel: 'show-results', kind: 'post', glyph: 'festival', ref: (s) => s.ui.showCard.value },
  { panel: 'story-letter', kind: 'post', glyph: 'letter', ref: (s) => s.ui.storyLetter.value },
  { panel: 'whats-new', kind: 'post', glyph: 'letter', ref: (s) => s.ui.whatsNew.value },
];

export const CARD_PANELS: ReadonlySet<string> = new Set(CARDS.map((c) => c.panel));
const OWN_TURN: ReadonlySet<string> = new Set(CARDS.filter((c) => c.ownsTurn).map((c) => c.panel));
const BY_PANEL: ReadonlyMap<string, CardKind> = new Map(CARDS.map((c) => [c.panel, c]));

/**
 * Whether GameUI keeps an overlay panel mounted but hidden: a card that is not at the front (unless
 * it handles its own turn), and the guide while any card is up.
 */
export function waitsBehind(id: string, front: string | undefined): boolean {
  if (id === 'guide') return !!front;
  return CARD_PANELS.has(id) && !OWN_TURN.has(id) && id !== front;
}

/**
 * Whether a card is waiting in the pile: it is post, and this very piece arrived quietly and has not
 * been opened. Read in a render, it subscribes to the pile.
 */
export function isQuiet(s: CardHost, panel: string): boolean {
  const c = BY_PANEL.get(panel);
  if (!c || c.kind !== 'post') return false;
  const piece = c.ref(s);
  if (!piece) return false;
  const marked = s.ui.quiet.value.get(panel);
  return marked !== undefined && marked === piece;
}

/** Sends the piece now waiting under this panel to the pile (called where post arrives by itself). */
export function postQuietly(ui: UiState, panel: string): void {
  const c = BY_PANEL.get(panel);
  if (!c || c.kind !== 'post') return;
  const piece = c.ref({ ui });
  if (!piece) return;
  // Note the arrival now, so pieces that arrive in one update keep the order they came in.
  const book = arrivalBook(ui);
  if (!book.at.has(panel)) book.at.set(panel, book.next++);
  ui.quiet.value = new Map(ui.quiet.value).set(panel, piece);
}

/** Opens a waiting piece (a click on the pile), or marks one the player asked for as open. */
export function openCard(ui: UiState, panel: string): void {
  if (!ui.quiet.value.has(panel)) return;
  const next = new Map(ui.quiet.value);
  next.delete(panel);
  ui.quiet.value = next;
}

/**
 * When each pending card first showed up, so the queue keeps arrival order. Kept per interface (a
 * WeakMap), and a card that is closed forgets its place.
 */
const arrivals = new WeakMap<object, { next: number; at: Map<string, number> }>();

function arrivalBook(ui: UiState): { next: number; at: Map<string, number> } {
  let book = arrivals.get(ui);
  if (!book) {
    book = { next: 0, at: new Map() };
    arrivals.set(ui, book);
  }
  return book;
}

function arrivalOrder(s: CardHost): { pending: string[]; at: Map<string, number> } {
  const book = arrivalBook(s.ui);
  const pending: string[] = [];
  for (const c of CARDS) {
    if (c.ref(s)) {
      if (!book.at.has(c.panel)) book.at.set(c.panel, book.next++);
      pending.push(c.panel);
    } else book.at.delete(c.panel);
  }
  const at = book.at;
  return { pending: pending.sort((a, b) => at.get(a)! - at.get(b)!), at };
}

/**
 * The cards that want the middle of the screen, oldest first; the first one is the one on show.
 * Post waiting in the pile is not in it.
 */
export function cardQueue(s: CardHost): string[] {
  return arrivalOrder(s).pending.filter((p) => !isQuiet(s, p));
}

/** One piece of post waiting in the pile. */
export interface PileEntry {
  panel: string;
  glyph: string;
  ref: unknown;
}

/** The post waiting in the pile, oldest first (the newest is last). */
export function pileEntries(s: CardHost): PileEntry[] {
  return arrivalOrder(s)
    .pending.filter((p) => isQuiet(s, p))
    .map((p) => {
      const c = BY_PANEL.get(p)!;
      return { panel: p, glyph: c.glyph, ref: c.ref(s) };
    });
}

const SEASON_NAME = SEASON_KEY.map((k) => k.charAt(0).toUpperCase() + k.slice(1));

/** The piece in a few words, for the pile and its tooltip ("The evening edition", "A letter from Tobias"). */
export function cardTitle(ui: UiState, panel: string): string {
  switch (panel) {
    case 'away':
      return 'While you were away';
    case 'chapter':
      return chapterName(ui.chapterOf.value);
    case 'edition':
      return 'The evening edition';
    case 'era': {
      const e = ui.eraCard.value;
      return e ? eraName(e.era) : 'A new age';
    }
    case 'festival-result': {
      const r = ui.festivalCard.value;
      return r ? `Morning after: ${festivalName(r.festival)}` : 'The morning after';
    }
    case 'season-card': {
      const a = ui.almanac.value;
      if (!a) return 'The almanac';
      return a.kind === 'card' ? a.view.name : `${SEASON_NAME[a.view.season] ?? 'The season'} in review`;
    }
    case 'story-letter': {
      const l = ui.storyLetter.value;
      return l ? `A letter from ${l.from.split(' ')[0] ?? l.from}` : 'A letter';
    }
    case 'whats-new':
      return 'A note from Tobias';
    case 'raid':
      return 'The raid';
    case 'rankup':
      return 'A proclamation';
    default:
      return panel;
  }
}

/** "1 more waiting", "3 more waiting". */
export function waitingWords(n: number): string {
  return `${n} more waiting`;
}

/** Dusk to dawn, as the valley's light has it: 19:30 until 06:00. */
export function lamplitHour(hour: number): boolean {
  return hour >= 19.5 || hour < 6;
}

/** Debug only: the renderer's debug hour pins the paper's light too (null follows the clock). */
export const lampOverride = signal<boolean | null>(null);

export function lamplit(tick: number): boolean {
  if (lampOverride.value !== null) return lampOverride.value;
  // The clock's own hour: tick 0 is six in the morning, not midnight.
  const { hour, minute } = calendar(tick);
  return lamplitHour(hour + minute / 60);
}
