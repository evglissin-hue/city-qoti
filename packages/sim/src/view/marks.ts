// P12E: the marks' views (docs/build/cycle-p12-one-valley.md, Scars and anniversaries): `marks.updated`
// for the feed and the picker, a building's mark for its card, the evening edition's lines, and the
// anniversaries' pages at the back of the Town Book. Pure reads of saved state and the derived place
// index; nothing here writes.
import { markPhrases, townBookPhrases } from '@qoti/content';
import type {
  AnniversaryPageView,
  Building,
  BuildingMarkView,
  EditionLine,
  Mark,
  MarkLine,
  MarksView,
  MarkView,
  WorldState,
} from '../contracts';
import { findById } from '../state/entities';
import { dayIndex } from '../systems/economy/time';
import {
  anniversaryOf,
  anniversaryYear,
  ANNIVERSARY_VISITORS,
  buildingWords,
  decorTile,
  firstDay,
  lastVisitors,
  markDateText,
  markHasPage,
  memorialOf,
  memorialPiece,
  memorialPlace,
  nextAnniversary,
  placeNameOf,
  wordsOf,
  yearDayText,
} from '../systems/marks/api';
import { fillText } from './hamlet';

const NUMBER_WORDS = [
  'None',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
  'Twenty',
];

/** "Twelve" (figures past twenty): a count in words; the line is capitalized after. */
function countWord(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

/** One line of a mark in the card's words ("The water stood here, Spring 3 of year 2."). */
export function markLineText(mark: Mark, line: MarkLine, first: boolean): string {
  const w = wordsOf(mark.kind);
  const date = markDateText(line.day);
  const template = line.spared ? (w.spared[line.spared] ?? w.again) : first ? w.first : w.again;
  return fillText(template, [['date', date]]);
}

/** Every line of a mark, oldest first. */
export function markLines(mark: Mark): string[] {
  return mark.lines.map((l, i) => markLineText(mark, l, i === 0));
}

/** The mark's building, while it stands. */
function markBuilding(state: WorldState, mark: Mark): Building | undefined {
  return mark.buildingId === 0 ? undefined : findById(state.buildings, mark.buildingId);
}

/** A mark as both lenses see it. */
export function markView(state: WorldState, mark: Mark): MarkView {
  const d = memorialOf(state, mark);
  const place = d ? memorialPlace(state, mark) : null;
  const today = dayIndex(state.tick);
  return {
    kind: mark.kind,
    tile: mark.tile,
    buildingId: markBuilding(state, mark) ? mark.buildingId : 0,
    lines: markLines(mark),
    piece: memorialPiece(mark.kind),
    memorialId: d ? d.id : 0,
    memorialTile: d ? decorTile(d) : -1,
    placeId: place ? place.id : null,
    placeName: place ? placeNameOf(state, place.id) || null : null,
    first: firstDay(mark),
    next: place ? nextAnniversaryFrom(mark, today) : -1,
    kept: [...mark.kept],
    page: markHasPage(mark),
  };
}

/** Today while it is the day, else the next one. */
function nextAnniversaryFrom(mark: Mark, today: number): number {
  return anniversaryYear(mark, today) >= 0 ? today : nextAnniversary(mark, today);
}

/** Every mark, in MARK_KINDS order. */
export function marksView(state: WorldState): MarksView {
  return { marks: state.marks.map((m) => markView(state, m)) };
}

/**
 * The anniversary's standing for the card: what would make one (a memorial, or a place near it),
 * else when it comes next and where; then the years kept.
 */
export function markStanding(state: WorldState, mark: Mark): string[] {
  const w = wordsOf(mark.kind);
  const out: string[] = [];
  const d = memorialOf(state, mark);
  const place = d ? memorialPlace(state, mark) : null;
  if (!d) out.push(w.noMemorial);
  else if (!place) out.push(w.noPlace);
  else
    out.push(
      fillText(markPhrases.next, [
        ['day', markDateText(nextAnniversaryFrom(mark, dayIndex(state.tick)))],
        ['place', placeNameOf(state, place.id) || townBookPhrases.anyPlace],
      ]),
    );
  const n = mark.kept.length;
  if (n === 0) out.push(markPhrases.keptNone);
  else if (markHasPage(mark)) out.push(fillText(markPhrases.keptPage, [['n', String(n)]]));
  else out.push(markPhrases.keptOne);
  return out;
}

/** The building's mark for its card, or undefined when no mark names it. */
export function buildingMarkDetail(state: WorldState, b: Building): { mark?: BuildingMarkView } {
  for (const m of state.marks) {
    if (m.buildingId !== b.id) continue;
    return { mark: { kind: m.kind, lines: markLines(m), standing: markStanding(state, m) } };
  }
  return {};
}

/** An anniversary's page words: its day of the year and the place its memorial belongs to. */
export function anniversaryText(state: WorldState, mark: Mark): string {
  const def = anniversaryOf(mark.kind);
  if (!def) return '';
  const place = memorialPlace(state, mark);
  return fillText(def.text, [
    ['day', yearDayText(firstDay(mark))],
    ['place', (place && placeNameOf(state, place.id)) || townBookPhrases.anyPlace],
  ]);
}

/** The anniversaries kept two years, as pages at the back of the Town Book (outside its count). */
export function anniversaryPages(state: WorldState): AnniversaryPageView[] {
  const out: AnniversaryPageView[] = [];
  for (const m of state.marks) {
    if (!markHasPage(m)) continue;
    const def = anniversaryOf(m.kind);
    if (!def) continue;
    const place = memorialPlace(state, m);
    out.push({
      def: def.id,
      kind: m.kind,
      name: def.name,
      text: anniversaryText(state, m),
      placeName: (place && placeNameOf(state, place.id)) || townBookPhrases.anyPlace,
      kept: [...m.kept],
    });
  }
  return out;
}

/**
 * The evening edition's lines for `day` (P12E): a mark made today, and each anniversary today with a
 * memorial and a place, kept or not (read from the visitors, so the edition at 21:00 says what the
 * close a moment later records).
 */
export function marksEditionLines(state: WorldState, day: number): EditionLine[] {
  const out: EditionLine[] = [];
  for (const m of state.marks) {
    const w = wordsOf(m.kind);
    if (m.lines.length === 1 && m.lines[0]!.day === day) {
      const b = markBuilding(state, m);
      out.push({
        text: fillText(w.edition, [['building', buildingWords(state, b)]]),
        seats: [],
        refs: b ? [`building:${b.id}`] : [],
      });
    }
    if (anniversaryYear(m, day) < 0) continue;
    const d = memorialOf(state, m);
    const place = d ? memorialPlace(state, m) : null;
    if (!d || !place) continue;
    const n = lastVisitors(state, place.id);
    const text =
      n >= ANNIVERSARY_VISITORS
        ? fillText(w.kept, [['count', countWord(n).toLowerCase()]])
        : n === 0
          ? w.nobody
          : fillText(w.missed, [['count', countWord(n).toLowerCase()]]);
    out.push({ text: capitalize(text), seats: [], refs: [place.id] });
  }
  return out;
}

function capitalize(s: string): string {
  return s.length > 0 ? s[0]!.toUpperCase() + s.slice(1) : s;
}

