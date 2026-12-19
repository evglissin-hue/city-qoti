// P12E: scars and anniversaries in the feed and the picker. The eve and the day of a mark's
// anniversary are news in both lenses, with the memorial to look at; a memorial piece held over the
// map says whether it would stand for its mark or be just a piece. Read from the mirror's marks.
import { content, markPhrases } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  MAP_SIZE,
  TILE_FP,
  withinMarkReach,
  type Lens,
  type MarkKind,
  type MarkView,
} from '@qoti/sim';
import type { Mirror } from '../state/mirror';
import type { Alert } from './alerts';
import { hourOfDay, today } from './seasons';

const DAYS_PER_YEAR = DAYS_PER_SEASON * 4;
/** The eve's line shows from this hour the day before; the day's until the evening's close. */
const EVE_FROM_HOUR = 17;
const DAY_UNTIL_HOUR = 21;

/** What each trouble was, for the feed's line. */
const WHAT: Record<MarkKind, string> = {
  flood: 'the water stood in the town',
  raid: 'raiders came through the door',
  wolves: 'the wolves came down to the farm',
};

const YEARS = ['', 'A year', 'Two years', 'Three years'];

function yearsWord(n: number): string {
  return YEARS[n] ?? `${n} years`;
}

/** The memorial piece's name in a sentence ("high-water post"). */
export function pieceWord(mark: Pick<MarkView, 'piece'>): string {
  return (content.decorById.get(mark.piece)?.name ?? mark.piece).toLowerCase();
}

/**
 * The feed's lines for an anniversary: the eve (from 17:00 the day before) and the day (until its
 * evening closes), both lenses, pinned on the memorial. Nothing for a mark with no memorial or place.
 */
export function markAlerts(m: Mirror): Alert[] {
  const marks = m.marks.value?.marks ?? [];
  if (marks.length === 0 || m.settings.value.mode !== 'standard') return [];
  const now = m.tick.value;
  const day = today(now);
  const hour = hourOfDay(now);
  const out: Alert[] = [];
  for (const mark of marks) {
    if (mark.next < 0 || mark.memorialTile < 0) continue;
    const eve = day === mark.next - 1 && hour >= EVE_FROM_HOUR;
    const on = day === mark.next && hour < DAY_UNTIL_HOUR;
    if (!eve && !on) continue;
    const years = yearsWord(Math.round((mark.next - mark.first) / DAYS_PER_YEAR));
    const where = `the ${pieceWord(mark)}${mark.placeName ? ` by ${mark.placeName}` : ''}`;
    const text = on
      ? `${years} to the day since ${WHAT[mark.kind]}. Folk gather at ${where} this evening.`
      : `Tomorrow it is ${years.toLowerCase()} since ${WHAT[mark.kind]}. Folk will gather at ${where}.`;
    for (const lens of ['hearth', 'ledger'] as Lens[])
      out.push({
        key: `anniversary-${mark.kind}-${mark.next}`,
        lens,
        tone: 'news',
        news: true,
        icon: 'people',
        text,
        short: on ? `${capital(pieceWord(mark))}: the day` : `${capital(pieceWord(mark))}: tomorrow`,
        action: {
          kind: 'place',
          x: mark.memorialTile % MAP_SIZE,
          z: Math.floor(mark.memorialTile / MAP_SIZE),
        },
      });
  }
  return out;
}

function capital(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

/**
 * The picker's note for a memorial piece held at (fx, fz): close enough to its mark to stand for it,
 * or too far to. Null for any other piece, or before its mark exists.
 */
export function memorialHint(m: Mirror, defId: string, fx: number, fz: number): string | null {
  const mark = m.marks.value?.marks.find((x) => x.piece === defId);
  if (!mark) return null;
  const tile = Math.floor(fz / TILE_FP) * MAP_SIZE + Math.floor(fx / TILE_FP);
  return withinMarkReach(mark.tile, tile) ? markPhrases.near : markPhrases.farAway;
}
