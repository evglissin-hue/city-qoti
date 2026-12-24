// What the card on the table says around its asks, and what the rest of the screen wants to know about
// it: the pins, the shelf, the top bar and the guide all read it here. Plain functions of the Mirror's
// table view (docs/spec/23-two-at-the-table.md, 1), so they can be tested without a screen.
import { clearTable } from '@qoti/content';
import {
  calendar,
  type GapView,
  type SeatId,
  type SeatView,
  type TableLane,
  type TableLine,
  type TableView,
} from '@qoti/sim';
import type { Session } from '../../app/session';
import { pinGlyph } from '../gaps';
import { guideShown } from '../guide';
import { groupOf } from '../shelf';

/** The source an ask came from: what stands before the colon of its key. */
export function sourceOf(line: Pick<TableLine, 'key'>): string {
  const at = line.key.indexOf(':');
  return at < 0 ? line.key : line.key.slice(0, at);
}

/** What stands behind the colon: the thing the ask is about, in its source's own words. */
function subjectOf(line: Pick<TableLine, 'key'>): string {
  return line.key.slice(line.key.indexOf(':') + 1);
}

/** One dealt line, told apart from the same ask dealt another day. */
export function lineId(line: Pick<TableLine, 'key' | 'since'>): string {
  return `${line.key}@${line.since}`;
}

export function isOpen(line: Pick<TableLine, 'done'>): boolean {
  return line.done === undefined;
}

/** The lines still wanted. */
export function openLines(view: TableView | null): TableLine[] {
  return (view?.lines ?? []).filter(isOpen);
}

/** Whether the first days guide lies on this seat's table: then its list is the card. */
export function guideOnTable(session: Session): boolean {
  const g = session.mirror.guide.value;
  return guideShown(g, session.seat) && !g.over;
}

// --- The pictogram ---------------------------------------------------------------------------------

/** The pictogram a source's lines are printed with, by its id. A source without a line takes its lane's. */
// prettier-ignore
const SOURCE_GLYPH: ReadonlyMap<string, string> = new Map([
  ['charter', 'charter'],
  ['civic', 'town'],
  ['commission', 'letter'],
  ['contract', 'caravan'],
  ['danger', 'threat'],
  ['deal', 'trade'],
  ['duets', 'thread'],
  ['evenings', 'lantern'],
  ['festival', 'festival'],
  ['gap', 'people'],
  ['hand', 'hand'],
  ['idle', 'wrench'],
  ['keepsakes', 'bow'],
  ['land', 'zone'],
  ['larder', 'stores'],
  ['meeting', 'comment'],
  ['name', 'note'],
  ['notebook', 'notebook'],
  ['outing', 'emote-tea'],
  ['pattern', 'patterns'],
  ['project', 'project'],
  ['purse', 'coin'],
  ['riddle', 'eye'],
  ['seats', 'people'],
  ['story', 'heart'],
  ['street', 'street'],
  ['surplus', 'cart'],
  ['walk', 'lantern'],
  ['water', 'pond'],
  ['wilds', 'tree'],
  ['wish', 'wishes'],
  ['work', 'person'],
  ['works', 'building'],
]);

/** What a line is about, when that says more than where it came from. */
// prettier-ignore
const TOPIC_GLYPH: ReadonlyMap<string, string> = new Map([
  ['evenings', 'lantern'],
  ['fuel', 'warmth'],
  ['light', 'lantern'],
  ['roads', 'road'],
  ['watch', 'watch'],
]);

const ZONE_GLYPH: readonly (readonly [start: string, glyph: string])[] = [
  ['homes', 'zone-homes'],
  ['shops', 'zone-shops'],
  ['crafts', 'zone-workshops'],
  ['farms', 'zone-farmland'],
];

const LANE_GLYPH: Record<TableLane, string> = { hearth: 'hearth', ledger: 'ledger', both: 'heart' };

/** The pictogram printed beside a line. */
export function askGlyph(line: TableLine, gaps: readonly GapView[] = []): string {
  const source = sourceOf(line);
  const ref = line.ref;
  if (ref?.kind === 'tool' && ref.tool === 'zone') {
    const zone = ZONE_GLYPH.find(([start]) => ref.variant?.startsWith(start));
    if (zone) return zone[1];
  }
  if (source === 'gap') {
    const gap = gaps.find((g) => String(g.id) === subjectOf(line));
    if (gap) return pinGlyph(gap);
  }
  if (source === 'danger') {
    if (subjectOf(line).startsWith('flood')) return 'floodplain';
    if (subjectOf(line).startsWith('frost')) return 'snowflake';
  }
  return (
    (line.about !== undefined ? TOPIC_GLYPH.get(line.about) : undefined) ??
    SOURCE_GLYPH.get(source) ??
    LANE_GLYPH[line.lane]
  );
}

// --- Words -----------------------------------------------------------------------------------------

/** "2 of 5", or null for a line with nothing to count (one of one is not a count). */
export function countWords(line: Pick<TableLine, 'value' | 'target'>): string | null {
  const { value, target } = line;
  if (value === undefined || target === undefined || target < 2) return null;
  return `${Math.max(0, Math.min(value, target))} of ${target}`;
}

/** The most characters that print under a line's picture. */
const COUNT_MOST = 6;

/** The count as it is printed under the picture: "2 of 5", "22/30" where that is wider, or not at all. */
export function countMark(line: Pick<TableLine, 'value' | 'target'>): string | null {
  const said = countWords(line);
  if (said === null || said.length <= COUNT_MOST) return said;
  const short = said.replace(' of ', '/');
  return short.length <= COUNT_MOST ? short : null;
}

/**
 * A sentence longer than this is set a size down. What a line wants has two rows of the card and no more,
 * so the card is one size all day: up to here it fits them in the card's own type, and from here to the
 * longest there is (`TABLE.most`) in the smaller (measured on the card at 1280 by 720, with long names in).
 */
export const FULL_SIZE_MOST = 70;

/** Whose work a line is, for the hover and for anybody who does not see the inks. */
export function laneWords(lane: TableLane, solo: boolean): string {
  if (lane === 'hearth') return 'for the Hearth';
  if (lane === 'ledger') return 'for the Ledger';
  return solo ? 'for the whole town' : 'for the two of you';
}

/** The hour on a stamp, by the town's clock: "14:20". */
export function stampHour(tick: number): string {
  const { hour, minute } = calendar(tick);
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export interface StampWords {
  hour: string;
  /** Under the hour: whose doing it was. Empty in a solo valley whose founder did it. */
  who: string;
  /** The seats' colors, in seat order; none when the town managed it by itself. */
  inks: string[];
  /** The whole of it for a reader of the text. */
  label: string;
}

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

/** A done line's stamp: the hour, and the seat (or both) whose doing it was, each in their own color. */
export function stampWords(
  line: Pick<TableLine, 'done' | 'by'>,
  seats: readonly Pick<SeatView, 'seat' | 'name' | 'color'>[],
  solo: boolean,
): StampWords {
  const hour = stampHour(line.done ?? 0);
  const by = (line.by ?? []).filter((s, i, all) => all.indexOf(s) === i).sort((a, b) => a - b);
  const inks = by.map((s) => hex(seats.find((x) => x.seat === s)?.color ?? 0x5e5267));
  const name = (s: SeatId) => seats.find((x) => x.seat === s)?.name ?? '';
  const who = by.length === 0 ? 'by itself' : solo ? '' : by.length > 1 ? 'both of you' : name(by[0]!);
  const said =
    by.length === 0
      ? ', by itself'
      : solo
        ? ''
        : by.length > 1
          ? ', by both of you'
          : who
            ? `, by ${who}`
            : '';
  return { hour, who, inks, label: `Done at ${hour}${said}` };
}

// prettier-ignore
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'] as const;

/** The foot of the card: how much more the town has thought of. */
export function behindWords(wants: number, news: number, clear: boolean): string {
  if (wants === 0) return news > 0 ? 'only news behind it' : 'nothing more behind it';
  const n = COUNT[wants] ?? String(wants);
  return clear
    ? `${n} more behind it, and ${wants === 1 ? 'it' : 'they'} will keep`
    : `and ${n} more behind it`;
}

/** The one dry line on a clear table: the same all evening, another tomorrow. */
export function clearWords(day: number): string {
  return clearTable[((day % clearTable.length) + clearTable.length) % clearTable.length]!;
}

/** What lies there while nothing has been dealt: it is early, or the other seat still has the guide out. */
export function waitingWords(partnerGuided: boolean): string {
  return partnerGuided
    ? "Your partner has the surveyor's list out still. The first card comes when it is put away."
    : 'The card is dealt at six.';
}

// --- What the rest of the screen asks -------------------------------------------------------------

/** The open gaps the card speaks of: theirs are the only pins on the ground while it lies face up. */
export function gapsOnCard(view: TableView | null): ReadonlySet<number> {
  const out = new Set<number>();
  for (const line of openLines(view)) if (sourceOf(line) === 'gap') out.add(Number(subjectOf(line)));
  return out;
}

/** The book a source's asks are settled in, when the line's own ref does not name one. */
// prettier-ignore
const SOURCE_BOOK: ReadonlyMap<string, string> = new Map([
  ['commission', 'balances'],
  ['contract', 'balances'],
  ['deal', 'balances'],
  ['festival', 'festival'],
  ['notebook', 'notebook'],
  ['pattern', 'patterns'],
  ['project', 'projects'],
  ['purse', 'purse'],
  ['story', 'letters'],
  ['surplus', 'balances'],
  ['wish', 'wishes'],
]);

/** The book a line is settled in, by its own id, or null for one settled on the ground. */
export function bookOf(line: TableLine): string | null {
  if (line.ref?.kind === 'panel') return line.ref.panel;
  if (line.ref?.kind === 'wish') return 'wishes';
  return SOURCE_BOOK.get(sourceOf(line)) ?? null;
}

/** The doors on the Books shelf with something of the card's behind them: they stand a little out of the row. */
export function doorsOnCard(view: TableView | null): ReadonlySet<string> {
  const out = new Set<string>();
  for (const line of openLines(view)) {
    const book = bookOf(line);
    if (book) out.add(groupOf(book)?.[0] ?? book);
  }
  return out;
}
