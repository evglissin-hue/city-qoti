// Gaps in the left feed and as paper tags on the ground (docs/spec/19-evenings.md, Gaps). One
// line per open gap, in both lenses: what it reads like, and under it what would close it. A gap
// closed today shows once, quiet, crediting whoever built the piece that closed it.
import { MAP_SIZE, TICKS_PER_DAY, type GapView } from '@qoti/sim';
import type { CalmMark } from '../render/calm';
import type { Mirror } from '../state/mirror';
import type { Alert, AlertContext } from './alerts';
import { seatList } from './format';

/** A gap's tile as the ground point to center on (its middle). */
export function gapSpot(g: Pick<GapView, 'tile'>): { x: number; z: number } {
  return { x: (g.tile % MAP_SIZE) + 0.5, z: Math.floor(g.tile / MAP_SIZE) + 0.5 };
}

/** The ledger's gaps are about goods and takings (warm ink), the hearth's about evenings (rose). */
export function gapTone(g: Pick<GapView, 'lane'>): Alert['tone'] {
  return g.lane === 'ledger' ? 'warn' : 'news';
}

/**
 * The words on a gap's paper tag: what the gap is, in a few words (the place or street it is about is
 * right there on the ground; the full sentence and what would close it are in the hover and the feed).
 * The player's chair: a tag cut from the feed's sentence read "The well by the Featherston...".
 */
const TAG_WORDS: Record<GapView['kind'], string> = {
  nothingToSell: 'Nothing to sell here',
  nobodyPasses: 'Nobody walks this way',
  nowhereToGo: 'Nowhere to go of an evening',
  shortOfSupplies: 'Running short',
  darkDoor: 'A dark door',
};

export function gapLabel(g: Pick<GapView, 'kind'>): string {
  return TAG_WORDS[g.kind];
}

/** Each kind's glyph on its pin (no treats on the shelf, nobody walks this way, no seats, running short, a dark door). */
const PIN_GLYPH: Record<GapView['kind'], string> = {
  nothingToSell: 'market',
  nobodyPasses: 'people',
  nowhereToGo: 'lantern',
  shortOfSupplies: 'stores',
  darkDoor: 'lantern',
};

export function pinGlyph(g: Pick<GapView, 'kind'>): string {
  return PIN_GLYPH[g.kind];
}

/** The words a pin shows on hover and focus: what the gap is, and what would close it. */
export function gapPinWords(g: Pick<GapView, 'text' | 'closes'>): string {
  return `${g.text}\n${g.closes}`;
}

/**
 * Pins hide beyond the default camera's distance. `scale` is the pixels one tile covers on the
 * screen at the pin; below this, the valley is too far away for a pin to say anything.
 */
export const PIN_MIN_SCALE = 14;

export function pinSeen(scale: number): boolean {
  return scale >= PIN_MIN_SCALE;
}

/** The fewest groups of gap pins on show at the opening camera (more as it comes in). */
export const PIN_LEAST = 2;
/** Milliseconds the pointer rests over an area before its pins open (a pass across does not). */
export const PIN_DWELL_MS = 300;

/**
 * The open gaps as marks for the calm rule (`render/calm.ts`). They rank by what the player can
 * do about them now: the Ledger's (goods short or nothing on the shelf, closed by making and carrying)
 * before the Hearth's (a street nobody walks, nowhere to go, closed by building a place), then the
 * newest evening first.
 */
export function gapMarks(gaps: readonly Pick<GapView, 'id' | 'tile' | 'lane' | 'openedDay'>[]): CalmMark[] {
  return gaps.map((g) => {
    const { x, z } = gapSpot(g);
    return { id: g.id, x, z, tier: g.lane === 'ledger' ? 0 : 1, since: g.openedDay };
  });
}

/**
 * Each open gap's place in the pile of slips on its tile (0 the lowest, by id). Two gaps on one
 * tile (a well with nothing to sell and running short) drew one slip over the other and hid it (the
 * chair, round 2); the tag lifts each slip above the one below it.
 */
export function slipStack(gaps: readonly Pick<GapView, 'id' | 'tile'>[]): Map<number, number> {
  const onTile = new Map<number, number>();
  const out = new Map<number, number>();
  for (const g of [...gaps].sort((a, b) => a.id - b.id)) {
    const k = onTile.get(g.tile) ?? 0;
    onTile.set(g.tile, k + 1);
    out.set(g.id, k);
  }
  return out;
}

/** Gaps told in full on the evening's row; the Town Book has the rest. */
export const GAPS_TOLD = 3;

/**
 * The evening's gaps for the row's hover: the first few in the order their pins stand in, and a count
 * of the others. A grown village has eighteen of an evening, which was a card taller than the window.
 */
export function gapsInBrief(open: readonly GapView[]): string[] {
  const rank = new Map(gapMarks(open).map((m) => [m.id, m.tier]));
  const told = [...open].sort(
    (a, b) => rank.get(a.id)! - rank.get(b.id)! || b.openedDay - a.openedDay || a.id - b.id,
  );
  const more = told.length - GAPS_TOLD;
  // One more gap is as short as saying so.
  if (more <= 1) return told.map((g) => g.text);
  return [...told.slice(0, GAPS_TOLD).map((g) => g.text), `And ${more} more.`];
}

/** Both lenses' rows for the open gaps and the ones closed today. */
export function gapAlerts(m: Mirror, who: AlertContext): Alert[] {
  const view = m.gaps.value;
  if (!view) return [];
  const today = Math.floor(m.tick.value / TICKS_PER_DAY);
  const seats = m.seats.value;
  const out: Alert[] = [];
  const both = (a: Omit<Alert, 'lens'>): void => {
    out.push({ ...a, lens: 'hearth' }, { ...a, lens: 'ledger' });
  };
  // The evening's gaps are one line ("5 gaps this evening") that opens the evening's book; the
  // pins on the map carry each one's words. A single gap keeps its own line.
  if (view.open.length > 1) {
    both({
      key: 'gaps-open',
      tone: view.open.some((g) => g.lane === 'ledger') ? 'warn' : 'news',
      icon: 'lantern',
      text: `${view.open.length} gaps this evening`,
      short: `${view.open.length} gaps this evening`,
      title: `${gapsInBrief(view.open).join('\n')}\nClick to open the Town Book.`,
      action: { kind: 'panel', panel: 'town-book' },
    });
  }
  for (const g of view.open) {
    if (view.open.length > 1) break;
    const { x, z } = gapSpot(g);
    both({
      key: `gap-${g.id}`,
      tone: gapTone(g),
      icon: g.lane === 'ledger' ? 'market' : 'lantern',
      text: g.text,
      short: gapLabel(g),
      note: g.closes,
      title: `${g.text}\n${g.closes}`,
      action: { kind: 'place', x, z },
    });
  }
  for (const g of view.closed) {
    if (g.closedDay !== today) continue;
    const { x, z } = gapSpot(g);
    const by = g.closers?.length ? seatList(seats, g.closers, who.seat) : '';
    both({
      key: `gap-closed-${g.id}`,
      tone: 'quiet',
      news: true,
      icon: 'check',
      text: by ? `Closed by ${by}: ${g.text}` : `Closed: ${g.text}`,
      action: { kind: 'place', x, z },
    });
  }
  return out;
}
