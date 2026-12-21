// The Districts book's words, in one place and as pure functions of content and the view, so they
// can be read and tested without a screen. Solo valleys never hear of a partner.
import { content, type Era } from '@qoti/content';
import type { SeatView } from '@qoti/sim';
import { goodName } from '../format';

/** The eras in order, the Old Age first (content lists them so). */
export function eraIds(): Era[] {
  return content.era.eras.map((e) => e.id);
}

/** An era's rank in that order, so a later era reads higher. */
function eraRank(era: Era | undefined): number {
  const i = eraIds().indexOf(era ?? 'old');
  return i < 0 ? 0 : i;
}

/** True when the valley (null is the Old Age) has reached the era a style belongs to. */
export function styleReached(styleEra: Era | undefined, valleyEra: Era | undefined): boolean {
  return eraRank(styleEra) <= eraRank(valleyEra);
}

/** "The Age of Steam", the era's name from content. */
export function eraName(era: Era): string {
  return content.era.eras.find((e) => e.id === era)?.name ?? era;
}

/** "Lamps and benches of the Old Age": what the district's era puts on its streets. */
export function eraLine(era: Era): string {
  const name = eraName(era);
  return `Lamps and benches of ${name.startsWith('The ') ? `the ${name.slice(4)}` : name}`;
}

/** The era tag beside a style that is past the Old Age, or null for an Old Age style. */
export function styleEraTag(styleEra: Era | undefined): string | null {
  return styleEra && styleEra !== 'old' ? eraName(styleEra) : null;
}

const NUMBER_WORD = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];

/**
 * What one restyle costs, from content: goods a tile of footprint for the style's era, paint in
 * coins a tile, and how many buildings the builders restyle in a day.
 */
export function costLine(styleEra: Era | undefined): string {
  const t = content.districts;
  const goods = t.restyleGoods.find((g) => g.era === (styleEra ?? 'old'))?.goods ?? [];
  const mats = goods.map(([g, n]) => `${n} ${goodName(g).toLowerCase()}`);
  const matWords = mats.length > 1 ? `${mats.slice(0, -1).join(', ')} and ${mats[mats.length - 1]}` : mats[0];
  const paint = `paint at ${t.paintCoins} coins a tile`;
  const per = t.restylesPerDay;
  const rate = per === 1 ? 'One building a day.' : `${NUMBER_WORD[per] ?? per} buildings a day.`;
  return `Each building: ${matWords ? `${matWords} a tile, and ${paint}` : `${paint[0]!.toUpperCase()}${paint.slice(1)}`}. ${rate}`;
}

/** "3 restyled, 5 to go". */
export function restyleLine(done: number, left: number): string {
  return `${done} restyled, ${left} to go`;
}

/** What the next building waits for: a good id, 'coins' or 'builders' (absent while it is not waiting). */
export function waitsOnLine(short: string | undefined): string | null {
  if (!short) return null;
  if (short === 'coins') return 'Waiting on coins';
  if (short === 'builders') return 'Waiting on a free builder';
  return `Waiting on ${goodName(short).toLowerCase()}`;
}

/** The one line under the restyle button's meter: how far it is, and what it waits on. */
export function restyleProgress(r: { done: number; left: number; short?: string }): string {
  const wait = waitsOnLine(r.short);
  return wait ? `${restyleLine(r.done, r.left)}. ${wait}.` : `${restyleLine(r.done, r.left)}.`;
}

/** A restyle that has finished. */
export const RESTYLE_DONE = 'All in the style.';

/** What calling a restyle off does to the bill. */
export const CALL_OFF_NOTE = 'Calling it off keeps what is done. Paid work is not refunded.';

/** An old town keeps the old ways. */
export const OLD_TOWN_STYLE_LINE = 'This quarter keeps the old ways, so nothing here is ever restyled.';

/** "Drawn by Bo" for a district the other seat drew; nothing at all in a solo valley or for your own. */
export function drawnByLine(
  seats: readonly SeatView[],
  drawnBy: number,
  me: number,
  solo: boolean,
): string | null {
  if (solo || drawnBy === me) return null;
  const name = seats.find((s) => s.seat === drawnBy)?.name || 'your partner';
  return `Drawn by ${name}`;
}

/** What districts are for, as the empty book says it. */
export function emptyLines(solo: boolean): [string, string] {
  return [
    'A district is a patch of the town you give a character: a policy for how it works, and a style for how it looks.',
    solo
      ? 'Draw one with the district brush, and the town will take the hint. Nobody else needs to agree.'
      : 'Draw one with the district brush, and the town will take the hint. Either of you can set its policy and style.',
  ];
}

/** "3 of 15 districts drawn". */
export function footLine(n: number): string {
  return `${n} of ${content.districts.max} districts drawn`;
}

/** The guardrail's question, asked before removing a district the partner drew. */
export function removeAsk(name: string, owner: string): { title: string; body: string } {
  return {
    title: `${owner} drew ${name}.`,
    body: 'Take it off the map anyway? The buildings and streets stay just as they are.',
  };
}
