// What the evening edition says of the walk (docs/spec/23-two-at-the-table.md, 3): who went out with a
// lantern and where to, and who has put right what was noticed on the last one. Pure, from the state.
import { sightById, walkPage } from '@qoti/content';
import type { EditionLine, Noticed, SeatId, WalkRecord, WorldState } from '../contracts';
import { findById } from '../state/entities';
import { shownName } from '../state/evenings';
import { streetsByTile } from '../systems/gaps/homeStreet';
import { countWord, fillAsk, placeWord } from '../systems/table/words';
import { recordOf } from '../systems/walk/record';
import { capitalized, seatNames } from './gaps';

/** The evening's walk: the one that is over, or the one still sitting at the end of its way at nine. */
export function walkOf(state: WorldState, day: number): WalkRecord | null {
  const { now, last } = state.walk;
  if (now && now.stage !== 'way' && now.day === day) return recordOf(state, now, 'nine');
  return last?.day === day ? last : null;
}

/** The first named street the walk went down. */
function streetOf(state: WorldState, w: WalkRecord): string | null {
  const streets = streetsByTile(state);
  for (let i = 0; i <= Math.min(w.got, 12); i++) {
    const id = streets.get(w.way[i]!);
    const street = id === undefined ? undefined : findById(state.streets, id);
    if (street) return shownName(street);
  }
  return null;
}

function wayWords(state: WorldState, w: WalkRecord): string {
  const from = streetOf(state, w);
  const end = w.end && placeWord(w.end);
  const words = walkPage.way;
  if (from && end)
    return fillAsk(words.both, [
      ['from', from],
      ['end', end],
    ]);
  if (end) return fillAsk(words.end, [['end', end]]);
  return from ? fillAsk(words.from, [['from', from]]) : '';
}

/** "one thing", "four things". */
function things(n: number): string {
  return `${countWord(n)} ${n === 1 ? 'thing' : 'things'}`;
}

function wentLine(state: WorldState, w: WalkRecord): EditionLine {
  const who = seatNames(state, w.walkers);
  const way = wayWords(state, w);
  if (w.lap)
    return {
      text: capitalized(
        fillAsk(walkPage.lap, [
          ['who', who],
          ['way', way],
        ]),
      ),
      seats: [...w.walkers],
      refs: [],
    };
  const how = w.walkers.length > 1 ? walkPage.two : w.companion ? walkPage.friend : walkPage.one;
  const went = fillAsk(how, [
    ['who', who],
    ['friend', w.companion ?? ''],
  ]);
  const saw = w.noticed > 0 ? fillAsk(walkPage.saw, [['n', things(w.noticed)]]) : walkPage.nothing;
  return { text: capitalized(`${went}${way}${saw}`), seats: [...w.walkers], refs: [] };
}

/** How many things a line names before it says how many more there were. */
const NAMED = 2;

function listOf(items: readonly string[]): string {
  if (items.length > NAMED + 1)
    return `${items.slice(0, NAMED).join(', ')} ${fillAsk(walkPage.more, [['n', items.length - NAMED]])}`;
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)!}`;
}

/** Who saw to what today, of what was noticed on a walk: each of the two of you, then the town by itself. */
function mendedLine(state: WorldState, done: readonly Noticed[]): EditionLine {
  const groups: { by: SeatId[]; what: string[]; about: string[] }[] = [];
  for (const n of done) {
    const by = n.done!.by;
    const what = sightById.get(n.kind)!.mended;
    let g = groups.find((x) => x.by.join() === by.join());
    if (!g) groups.push((g = { by, what: [], about: [] }));
    if (!g.what.includes(what)) g.what.push(what);
    g.about.push(...[n.subject, `tile:${n.tile}`]);
  }
  groups.sort((a, b) => (a.by.length === 0 ? 9 : a.by[0]!) - (b.by.length === 0 ? 9 : b.by[0]!));
  const end = groups.length - 1;
  const text = groups
    .map((g, i) =>
      fillAsk(i === 0 ? walkPage.first : i < end ? walkPage.next : walkPage.last, [
        ['who', g.by.length > 0 ? seatNames(state, g.by) : walkPage.town],
        ['what', listOf(g.what)],
      ]),
    )
    .join('');
  const seats = [...new Set(groups.flatMap((g) => g.by))].sort((a, b) => a - b);
  return { text: capitalized(`${text}${walkPage.end}`), seats, refs: groups.flatMap((g) => g.about) };
}

/** The walk's lines in the edition of a day: none on an evening at home with nothing left to put right. */
export function walkEditionLines(state: WorldState, day: number): EditionLine[] {
  const out: EditionLine[] = [];
  const w = walkOf(state, day);
  if (w) out.push(wentLine(state, w));
  const done = state.walk.noticed.filter((n) => n.done?.day === day && sightById.has(n.kind));
  if (done.length > 0) out.push(mendedLine(state, done));
  return out;
}
