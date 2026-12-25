// A riddle's course (docs/spec/23-two-at-the-table.md, 4): picked on the evening before its first night,
// its question up the morning after that night was seen, its clues dealt over four mornings, somebody
// named, and the choice, or the end of the season. The hourly pass (index.ts) keeps the clock; the commands
// (commands/riddle.ts) find, cross out, ask and choose, clock stopped or not.
import {
  content,
  reasonOf,
  RIDDLE,
  riddleById,
  type RiddleDef,
  riddleWords,
  type Temper,
} from '@qoti/content';
import {
  DAYS_PER_SEASON,
  DECOR_CAP,
  MAP_SIZE,
  PENNIES_PER_COIN,
  SEASON_NAMES,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
} from '../../constants';
import type {
  Decor,
  EntityId,
  Resident,
  Riddle,
  RiddleAnswer,
  RiddleClue,
  RiddleHalf,
  RiddleNight,
  RiddleRecord,
  SeatId,
  TickCtx,
  WorldState,
} from '../../contracts';
import { roll } from '../../rng/roll';
import { canPlaceDecor } from '../../rules/decor';
import { decorShutsDoor } from '../../rules/doorShut';
import { findById } from '../../state/entities';
import { placeState, shownName } from '../../state/evenings';
import { reachOf } from '../../state/reach';
import { worldIndex } from '../../state/worldIndex';
import { decorView } from '../../view';
import { chronicle } from '../chronicle/api';
import { emitMoney } from '../economy/emit';
import { pay } from '../economy/money';
import { dayIndex, hourOf } from '../economy/time';
import { soloValley } from '../guide/tasks';
import { markCharmDirty, markCharmSoon } from '../hearth/charm/dirty';
import { remember } from '../keepsakes/api';
import { temperOf } from '../meeting/choose';
import { dayOfSeason, seasonIndex } from '../meeting/rules';
import { workName } from '../meeting/town';
import { countWord, fillWords, type Words } from '../meeting/words';
import { doorTile } from '../movement/api';
import { bumpPlaceInputs } from '../places/inputs';
import { addBond, addMoodModifier } from '../residents/api';
import { befriend } from '../residents/friends';
import { doorOf, manhattan } from '../residents/places';
import { townHallOf } from '../supplies/crate';
import { hasOpened } from '../table/features';
import { alone, otherHand } from '../table/standIn';
import { type Case, clueKinds, wordClue } from './clues';
import { standingAt } from './deeds';
import { emitRiddle } from './errand';
import {
  arrange,
  caseOf,
  couldHave,
  fullNameOf,
  type Plan,
  PLAN_PIECES,
  planned,
  planPiece,
  planRiddle,
  type PlannedClue,
  unfair,
  usableKinds,
} from './generate';
import { readFolk, stepsFrom } from './people';

const S = MAP_SIZE;

export const defOf = (r: Pick<Riddle, 'id'>): RiddleDef | undefined => riddleById.get(r.id);

/** What everything about a riddle may be filled with: its own names, and the town's. */
export function wordsOf(state: WorldState, r: Pick<Riddle, 'words'>): Words {
  return [...r.words, ['town', state.settings.townName]];
}

const lastDayOf = (season: number): number => (season + 1) * DAYS_PER_SEASON - 1;

/** Whether this clue has been dealt: its morning has come and it has its words. */
export function isDealt(clue: RiddleClue, day: number): boolean {
  return clue.from <= day && clue.text !== '' && clue.ref !== undefined;
}

/** The clue as somebody looks at it from `seat`, or null when it is not theirs to find. */
export function ownHalf(r: Riddle, seat: SeatId): RiddleHalf[] {
  return r.halves.filter(([s]) => s === seat).map(([, half]) => half);
}

// --- Picking ----------------------------------------------------------------------------------------

/** The season a riddle picked this evening would be for, or -1 when none is due. */
export function dueSeason(state: WorldState, today: number): number {
  const day = dayOfSeason(today);
  const season = day === DAYS_PER_SEASON ? seasonIndex(today) + 1 : seasonIndex(today);
  if (day !== DAYS_PER_SEASON && day > RIDDLE.latest) return -1;
  if (!hasOpened(state, 'riddle')) return -1;
  const now = state.riddle.now;
  if (now && now.season === season) return -1;
  return state.riddle.past.some((p) => p.season === season) ? -1 : season;
}

/** The season's riddle, picked this evening for the nights from tonight on (`only`: that one, or none). */
export function pick(state: WorldState, today: number, only?: string): boolean {
  const season = dueSeason(state, today);
  const plan = season < 0 ? null : planRiddle(state, today, only);
  if (plan) begin(state, today, season, plan);
  return plan !== null;
}

/** The evening's search, a piece each time it is called, from the hour a riddle is picked in. */
export function searchOn(state: WorldState, piece: number): void {
  if (piece < 0 || piece >= PLAN_PIECES) return;
  const today = dayIndex(state.tick);
  const season = dueSeason(state, today);
  const plan = season < 0 ? null : planPiece(state, today, piece);
  if (plan) begin(state, today, season, plan);
}

/** Sets a riddle going: its people, its nights and its words, and nothing anybody can see yet. */
function begin(state: WorldState, today: number, season: number, plan: Plan): void {
  const { def, behind, site } = plan;
  const { r, h } = behind.s;
  const nights = def.nights.map((n) => today + n).filter((n) => n < lastDayOf(season));
  const at = seasonIndex(h.arrivedDay);
  const words: [string, string][] = [
    ['who', r.given],
    ['whole', fullNameOf(r)],
    ['spot', site.spot],
    ['step', site.step],
    ['arrived', `the ${SEASON_NAMES[at % 4]!.toLowerCase()} of year ${Math.floor(at / 4) + 1}`],
    ['street', behind.s.streets[0] ?? 'the lane'],
    ['work', workOf(state, r) ?? 'work'],
    ['size', countWord(h.members.length)],
    ['steps', countWord(behind.s.steps)],
    ['where', site.where],
    ...site.words,
  ];
  if (behind.other)
    words.push(
      ['other', behind.other.given],
      ['otherWhole', fullNameOf(behind.other)],
      ['theirStreet', plan.theirStreet ?? 'the lane'],
    );
  state.riddle.now = {
    id: def.id,
    reason: behind.reason.id,
    season,
    opened: -1,
    culprit: r.id,
    other: behind.other?.id ?? 0,
    tile: site.tile,
    thing: site.thing,
    words,
    suspects: plan.suspects,
    halves: [],
    clues: clueList(plan.clues),
    nights,
    been: [],
    out: null,
    asked: [],
    crossed: [],
    stage: 'open',
    hands: [],
  };
}

/** Where somebody works, as it follows "at". */
function workOf(state: WorldState, r: Resident): string | undefined {
  const b = r.jobId ? findById(state.buildings, r.jobId) : undefined;
  return b && workName(b);
}

/** The planned clues as the riddle holds them: the vaguest of each half first, numbered through. */
function clueList(plan: readonly PlannedClue[]): RiddleClue[] {
  const rows = (['numbers', 'sights'] as const).flatMap((half) =>
    plan.filter((c) => c.half === half).sort((a, b) => b.leaves.length - a.leaves.length),
  );
  return rows.map((c, i) => ({ id: i + 1, half: c.half, kind: c.kind, from: 0, text: '', leaves: c.leaves }));
}

// --- Opening ----------------------------------------------------------------------------------------

/** This riddle as its clues read it this morning. */
function caseNow(state: WorldState, r: Riddle, first: number): Case | null {
  const def = defOf(r);
  if (!def) return null;
  const folk = readFolk(state, stepsFrom(state, r.tile, RIDDLE.reach + 12));
  const word = (name: string): string | undefined => r.words.find(([k]) => k === name)?.[1];
  const spot = word('spot') ?? def.spot;
  const site = { tile: r.tile, thing: r.thing, spot, step: word('step') ?? spot };
  const c = caseOf(state, folk, def, r.culprit, site, first);
  if (!c) return null;
  let been = null;
  for (const b of r.been) if (b.did >= 0) been = b;
  return { ...c, been };
}

const firstDone = (r: Riddle): number => r.been.find((b) => b.did >= 0)?.night ?? -1;

/** A night that was no good for it, and not for the weather: the empty house is let, the candles are all burned. */
const cameToNothing = (b: RiddleNight): boolean =>
  b.skipped !== undefined && b.skipped !== 'weather' && b.skipped !== 'trouble';

/**
 * Puts the question up, the first morning after somebody has done it. One that came to nothing before anybody
 * saw a thing makes way for another, which is looked for this evening while the season has room for one.
 */
export function open(state: WorldState, ctx: TickCtx, day: number): void {
  const now = state.riddle.now;
  if (!now || now.opened >= 0) return;
  const first = firstDone(now);
  if (first < 0) {
    if (dayOfSeason(day) > RIDDLE.latest || !now.been.some(cameToNothing)) return;
    state.riddle.now = null;
    return emitRiddle(state, ctx);
  }
  const c = caseNow(state, now, first);
  if (!c) {
    state.riddle.now = null;
    return;
  }
  // The first night was seen: what the clues say is read again against the morning after it.
  let clues = reread(c, now.suspects, now.clues);
  if (unfair(now.suspects, now.culprit, planned(clues))) {
    const again = arrange(state, c, couldHave(c.folk), first * 31 + now.culprit);
    if (!again) {
      state.riddle.now = null;
      return emitRiddle(state, ctx);
    }
    now.suspects = again.suspects;
    clues = clueList(again.clues);
  }
  now.opened = day;
  now.clues = clues;
  // A riddle that opened late in its season has its clues closer together, all by the season's last day.
  const span = Math.max(1, Math.min(RIDDLE.dealDays, lastDayOf(now.season) - day));
  const seen = { numbers: 0, sights: 0 };
  for (const clue of now.clues) {
    clue.from = day + Math.min(seen[clue.half], span - 1);
    seen[clue.half] += 1;
    if (clueKinds.get(clue.kind)?.early) wordIt(c, clue);
  }
  dealHalves(state, now);
  announce(state, ctx, now);
  deal(state, ctx, day);
}

/** The clues that still say something true of the culprit, with who each leaves standing now. */
function reread(c: Case, suspects: readonly EntityId[], clues: readonly RiddleClue[]): RiddleClue[] {
  const out: RiddleClue[] = [];
  for (const clue of clues) {
    const test = clueKinds.get(clue.kind)?.test(c);
    if (!test || !test(c.s)) continue;
    const leaves = suspects.filter((id) => {
      const x = c.folk.byId.get(id);
      return !!x && test(x);
    });
    out.push({ ...clue, leaves });
  }
  return out;
}

function wordIt(c: Case, clue: RiddleClue): boolean {
  const ref = clueKinds.get(clue.kind)?.where(c);
  const text = wordClue(c, clue.kind, 'says', clue.id);
  if (!ref || !text) return false;
  clue.ref = ref;
  clue.text = text;
  return true;
}

/** Each seat takes the half its lens reads, and keeps it; a founder alone holds both. */
export function dealHalves(state: WorldState, now: Riddle): void {
  const seats = state.seats;
  if (seats.length < 2) {
    const seat = seats[0]?.seat ?? 0;
    now.halves = [
      [seat, 'numbers'],
      [seat, 'sights'],
    ];
    return;
  }
  const [a, b] = seats as [(typeof seats)[0], (typeof seats)[0]];
  const held = new Map(now.halves.map(([seat, half]) => [half, seat]));
  const halves: Riddle['halves'] = [];
  const numbersTo = (): SeatId =>
    a.lens === b.lens ? (now.season % 2 === 0 ? a.seat : b.seat) : a.lens === 'ledger' ? a.seat : b.seat;
  // A half already held by one of two seats stays with them; a second seat who came late takes the other.
  const numbers = held.get('numbers');
  const sights = held.get('sights');
  if (numbers !== undefined && sights !== undefined && numbers !== sights) return;
  const first = numbers ?? sights;
  const mine: SeatId = first ?? numbersTo();
  const theirs = mine === a.seat ? b.seat : a.seat;
  const mineHalf: RiddleHalf =
    first === undefined
      ? 'numbers'
      : (state.seats.find((s) => s.seat === mine)?.lens ?? 'ledger') === 'ledger'
        ? 'numbers'
        : 'sights';
  halves.push([mine, mineHalf], [theirs, mineHalf === 'numbers' ? 'sights' : 'numbers']);
  now.halves = halves.sort((x, y) => x[0] - y[0]);
}

/** The question goes up: the news of it, and with the first riddle a town has, a letter from somebody up early. */
function announce(state: WorldState, ctx: TickCtx, now: Riddle): void {
  const question = fillWords(questionOf(now), wordsOf(state, now));
  if (state.riddle.past.length === 0) {
    const w = riddleWords.letter;
    const from = otherHand(state);
    ctx.events.push({
      e: 'notify',
      kind: 'letter',
      text: fillWords(soloValley(state) ? w.solo : w.pair, [
        ['question', question],
        ['name', from ? fullNameOf(from) : w.nobody],
      ]),
    });
  }
  if (state.riddle.past.length === 0) return;
  const at: [number, number] = [now.tile % S, Math.floor(now.tile / S)];
  const said = riddleWords.opened;
  ctx.events.push({
    e: 'notify',
    kind: 'riddle',
    text: fillWords(said[roll(state, 'riddle-opened', said.length, now.season)]!, [['question', question]]),
    at,
  });
}

/** The question in town, by how many mornings it has been there to ask. */
export function questionOf(r: Riddle): string {
  const def = defOf(r);
  if (!def) return '';
  return def.question[r.been.filter((b) => b.did >= 0).length > 1 ? 1 : 0];
}

// --- Dealing ----------------------------------------------------------------------------------------

/**
 * The morning's clues: each planned for today is worded from what is so this morning, or another is found
 * for it when what it says has stopped being true. A clue nobody found that was left for a partner who is
 * away is brought in by whoever stands in for them.
 */
export function deal(state: WorldState, ctx: TickCtx, day: number): void {
  const now = state.riddle.now;
  if (!now || now.opened < 0 || now.stage !== 'open') return;
  dealHalves(state, now);
  drop(state, now);
  // Whoever it was has gone to live by the sea: it has stopped, and that is all anybody will know.
  if (!now.suspects.includes(now.culprit)) return close(state, ctx, day);
  const c = caseNow(state, now, firstDone(now));
  if (!c) return;
  const due = now.clues.filter((clue) => clue.from <= day && !isDealt(clue, day));
  for (const clue of due) {
    const test = clueKinds.get(clue.kind)?.test(c);
    if (test && test(c.s)) {
      const leaves = now.suspects.filter((id) => {
        const x = c.folk.byId.get(id);
        return !!x && test(x);
      });
      // Jobs and homes change: one that would give it away by now is swapped for another, if there is one.
      if (leaves.length > 1 && wordIt(c, clue)) {
        clue.leaves = leaves;
        continue;
      }
    }
    replaceClue(c, now, clue);
  }
  now.clues = now.clues.filter((clue) => clue.from > day || isDealt(clue, day));
  bringIn(state, now, day);
  emitRiddle(state, ctx);
}

/** Swaps a clue that stopped being true for another of its half that is, when there is one. */
function replaceClue(c: Case, now: Riddle, clue: RiddleClue): void {
  const used = new Set(now.clues.map((x) => x.kind));
  for (const u of usableKinds(c)) {
    if (u.half !== clue.half || used.has(u.kind)) continue;
    const leaves = now.suspects.filter((id) => {
      const x = c.folk.byId.get(id);
      return !!x && u.test(x);
    });
    if (leaves.length === now.suspects.length || leaves.length < 2) continue;
    const next: RiddleClue = { ...clue, kind: u.kind, leaves, text: '', ref: undefined };
    if (!wordIt(c, next)) continue;
    Object.assign(clue, next);
    return;
  }
  clue.text = '';
}

/** Suspects who have left town, or can no longer have done it, come off the board. */
function drop(state: WorldState, now: Riddle): void {
  const here = (id: EntityId): boolean => {
    const r = findById(state.residents, id);
    return !!r && r.activity.kind !== 'leave';
  };
  if (now.suspects.every(here)) return;
  now.suspects = now.suspects.filter(here);
  now.crossed = now.crossed.filter(([, who]) => here(who));
  for (const clue of now.clues) clue.leaves = clue.leaves.filter(here);
}

/** Whoever stands in for a partner who is away brings in their clues, a morning after they could be found. */
export function bringIn(state: WorldState, now: Riddle, day: number): void {
  if (soloValley(state) || !alone(state)) return;
  const here = new Set(state.time.connected);
  const away = now.halves.filter(([seat]) => !here.has(seat));
  if (away.length === 0) return;
  const who = otherHand(state);
  for (const clue of now.clues) {
    if (clue.found || clue.from >= day || !isDealt(clue, day)) continue;
    const seat = away.find(([, half]) => half === clue.half)?.[0];
    if (seat !== undefined && who) clue.found = { seat, tick: state.tick, by: fullNameOf(who) };
  }
}

// --- Asking -----------------------------------------------------------------------------------------

/** One of these by a roll, and not one that somebody has said already while there is another. */
function unsaid(
  state: WorldState,
  lines: readonly string[],
  now: Riddle,
  who: EntityId,
  night: number,
): string {
  const said = (line: string): boolean => {
    const [head, tail] = line.split('{place}');
    return now.asked.some((a) => a.says.startsWith(head!) && a.says.includes(tail ?? ''));
  };
  const left = lines.filter((line) => !said(line));
  const from = left.length > 0 ? left : lines;
  return from[roll(state, 'riddle-alibi', from.length, who, night)]!;
}

/** Where somebody was the evening before the last night it happened, in their own words. */
function alibi(state: WorldState, now: Riddle, who: Resident, night: number): string {
  const temper: Temper = temperOf(who);
  const A = riddleWords.alibi;
  if (who.roundDay === night && who.round) {
    for (let i = who.round.length - 1; i >= (who.roundEvening ?? 0); i--) {
      const stop = who.round[i]!;
      const row = placeState(state, stop.place);
      if (stop.arrived < 0 || !row) continue;
      return fillWords(unsaid(state, A.place[temper], now, who.id, night), [['place', shownName(row)]]);
    }
  }
  return unsaid(state, A.home[temper], now, who.id, night);
}

/** Asks somebody. Right, and they tell it (the page); wrong, and they say where they were, and what they saw. */
export function nameThem(state: WorldState, ctx: TickCtx, seat: SeatId, who: EntityId): void {
  const now = state.riddle.now!;
  const day = dayIndex(state.tick);
  if (who === now.culprit) {
    now.asked.push({ who, day, by: seat, says: '', leaves: [who] });
    now.stage = 'named';
    now.hands = [];
    return emitRiddle(state, ctx);
  }
  const r = findById(state.residents, who);
  let last = -1;
  for (const b of now.been) if (b.did >= 0) last = b.night;
  let says = r ? alibi(state, now, r, last) : '';
  let leaves = now.suspects.filter((id) => id !== who);
  const c = r ? caseNow(state, now, firstDone(now)) : null;
  if (c) {
    const used = new Set([
      ...now.clues.map((x) => x.kind),
      ...now.asked.flatMap((a) => (a.kind ? [a.kind] : [])),
    ]);
    const standing = now.suspects.filter((id) =>
      now.clues.every((x) => !isDealt(x, day) || x.leaves.includes(id)),
    );
    // What they say is a clue nobody has yet, and the best of them is one that rules out somebody still standing.
    const others = usableKinds(c)
      .filter((u) => !used.has(u.kind))
      .map((u) => ({
        u,
        rules: standing.filter((id) => id !== who && !u.test(c.folk.byId.get(id) ?? c.s)).length,
      }))
      .sort((a, b) => b.rules - a.rules || (a.u.kind < b.u.kind ? -1 : 1));
    const kind = others[0]?.u.kind;
    const aside = kind ? wordClue({ ...c, been: c.been }, kind, 'aside', day) : null;
    if (kind && aside) {
      const test = others[0]!.u.test;
      leaves = leaves.filter((id) => {
        const x = c.folk.byId.get(id);
        return !!x && test(x);
      });
      const but = riddleWords.butI;
      says += ` ${but[roll(state, 'riddle-but', but.length, who, day)]!} ${aside}`;
      now.asked.push({ who, day, by: seat, says, leaves, kind });
      return emitRiddle(state, ctx);
    }
  }
  now.asked.push({ who, day, by: seat, says, leaves });
  emitRiddle(state, ctx);
}

// --- The choice -------------------------------------------------------------------------------------

export function layAnswer(state: WorldState, ctx: TickCtx, seat: SeatId, answer: RiddleAnswer | null): void {
  const now = state.riddle.now!;
  now.hands = now.hands.filter(([s]) => s !== seat);
  if (answer) now.hands.push([seat, answer]);
  now.hands.sort((a, b) => a[0] - b[0]);
  // A founder's hand is enough; a partner who is away has somebody of the town's lay theirs.
  const helper = !soloValley(state) && alone(state) ? otherHand(state) : null;
  const agreed =
    answer !== null &&
    (helper !== null ||
      soloValley(state) ||
      state.seats.every((s) => now.hands.some(([seat2, a]) => seat2 === s.seat && a === answer)));
  if (!agreed) return emitRiddle(state, ctx);
  if (helper) now.lent = fullNameOf(helper);
  finish(state, ctx, now, answer!);
}

function finish(state: WorldState, ctx: TickCtx, now: Riddle, answer: RiddleAnswer): void {
  const def = defOf(now)!;
  const reason = reasonOf(def, now.reason);
  now.stage = 'settled';
  now.answer = answer;
  const day = dayIndex(state.tick);
  const words = wordsOf(state, now);
  const who = findById(state.residents, now.culprit);
  const seats = now.hands.map(([s]) => s);
  const at: [number, number] = [now.tile % S, Math.floor(now.tile / S)];
  if (answer === 'tell') {
    if (reason)
      chronicle(state, ctx, 'riddle-told', {
        lines: [fillWords(reason.told, words)],
        text: [],
        refs: [now.culprit, ...(now.other ? [now.other] : [])],
        seats,
        snapshot: { focus: at, radius: 8 },
      });
    putPiece(state, ctx, def, now, seats[0] ?? 0);
    remember(state, ctx, now.tile, 'riddle', [now.culprit, ...(now.other ? [now.other] : [])], {
      who: now.words.find(([k]) => k === 'who')?.[1],
      other: now.words.find(([k]) => k === 'other')?.[1],
      thing: def.title.toLowerCase(),
    });
    if (who)
      addMoodModifier(state, who.id, {
        kind: 'riddle-told',
        value: RIDDLE.shy.value,
        ticks: RIDDLE.shy.days * TICKS_PER_DAY,
      });
    const other = now.other ? findById(state.residents, now.other) : undefined;
    if (who && other && reason?.other?.friend !== undefined) befriend(state, who, other, 30);
  } else {
    if (who) {
      addBond(state, who.id, RIDDLE.heart, 'other');
      addMoodModifier(state, who.id, { kind: 'riddle-kept', value: 3, ticks: 3 * TICKS_PER_DAY });
      state.riddle.owed.push({ who: who.id, riddle: now.id, from: day + RIDDLE.owed.from * DAYS_PER_SEASON });
      state.riddle.owed.sort((a, b) => a.who - b.who);
    }
    chronicle(state, ctx, 'riddle-kept', {
      text: [
        ['title', def.title],
        ['who', who?.given ?? 'somebody'],
      ],
      refs: [now.culprit],
      seats,
      variant: roll(state, 'riddle-kept', 97, now.season),
    });
  }
  state.riddle.past.push(recordOf(now, day, answer));
  emitRiddle(state, ctx);
}

function recordOf(now: Riddle, day: number, answer?: RiddleAnswer): RiddleRecord {
  return {
    id: now.id,
    season: now.season,
    ...(answer && { who: now.words.find(([k]) => k === 'whole')?.[1] ?? '', answer, reason: now.reason }),
    day,
    words: now.words,
    tile: now.tile,
  };
}

/**
 * What telling leaves for good: a piece by the spot, put up by the town. Like anybody laying a piece, the
 * town may not stand it where it would shut a door: a wishing well is a fine thing and not a way through.
 */
function putPiece(state: WorldState, ctx: TickCtx, def: RiddleDef, now: Riddle, seat: SeatId): void {
  const piece = content.decorById.get(def.told.piece);
  if (!piece || state.decor.length >= DECOR_CAP) return;
  const spot = standingAt(state, now.tile);
  if (spot < 0) return;
  const { reader } = worldIndex(state);
  const sx = spot % S;
  const sz = Math.floor(spot / S);
  for (let reach = 1; reach <= 4; reach++)
    for (let dz = -reach; dz <= reach; dz++)
      for (let dx = -reach; dx <= reach; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== reach) continue;
        const x = sx + dx;
        const z = sz + dz;
        if (x < 1 || z < 1 || x >= S - 1 || z >= S - 1) continue;
        if (
          reader.road(x, z) !== 0 ||
          state.map.lot[z * S + x] !== 0 ||
          state.map.fieldOwner[z * S + x] !== 0
        )
          continue;
        const fx = x * TILE_FP + TILE_FP / 2;
        const fz = z * TILE_FP + TILE_FP / 2;
        if (!canPlaceDecor(reader, piece, fx, fz, 0).ok) continue;
        const laid = [{ def: piece.id, fx, fz }];
        if (decorShutsDoor(reader, state.buildings, state.decor, laid, undefined, reachOf(state))) continue;
        const d: Decor = { id: state.nextId++, def: piece.id, fx, fz, rot: 0, builtBy: seat };
        state.decor.push(d);
        bumpPlaceInputs(state);
        worldIndex(state).decorGrid.add(d);
        ctx.events.push({ e: 'decor.added', d: decorView(d) });
        markCharmDirty(state, [x - 1, z - 1, x + 1, z + 1]);
        markCharmSoon(state);
        return;
      }
}

// --- The end ----------------------------------------------------------------------------------------

/**
 * The season is out. A riddle still open stops, and the Chronicle says so; one named and not settled is a
 * secret nobody told, which is a secret kept.
 */
export function close(state: WorldState, ctx: TickCtx, day: number): void {
  const now = state.riddle.now;
  if (!now || now.stage === 'settled' || now.stage === 'stopped') return;
  if (now.opened < 0) {
    state.riddle.now = null;
    return;
  }
  if (now.stage === 'named') {
    now.hands = now.hands.filter(([, a]) => a === 'keep');
    return finish(state, ctx, now, 'keep');
  }
  now.stage = 'stopped';
  now.out = null;
  const def = defOf(now)!;
  chronicle(state, ctx, 'riddle-stopped', {
    lines: [fillWords(def.stopped, wordsOf(state, now))],
    text: [],
    refs: [],
    seats: [],
  });
  ctx.events.push({
    e: 'notify',
    kind: 'riddle',
    text: fillWords(def.stopped, wordsOf(state, now)),
    at: [now.tile % S, Math.floor(now.tile / S)],
  });
  state.riddle.past.push(recordOf(now, day));
  emitRiddle(state, ctx);
}

// --- Secrets paid back ------------------------------------------------------------------------------

/** What a day asks of somebody who owes the town a kindness: a thin purse, a storm, or only a day like any. */
type Kindness = 'purse' | 'door' | 'cake';

/** The kindness a secret kept comes back as today, or null when today is not the day. */
function kindnessFor(
  state: WorldState,
  who: Resident,
  from: number,
  day: number,
  hour: number,
): Kindness | null {
  const h = findById(state.households, who.householdId);
  if (!h) return null;
  if (hour === DOOR_HOUR) return state.weather.today === 'storm' ? 'door' : null;
  const { lean, least } = RIDDLE.purse;
  if (state.economy.treasury < lean * PENNIES_PER_COIN && h.savings >= least * PENNIES_PER_COIN)
    return 'purse';
  const kindly = from + (RIDDLE.owed.kindly - RIDDLE.owed.from) * DAYS_PER_SEASON;
  return day >= kindly ? 'cake' : null;
}

const PAY_HOUR = 10;
const DOOR_HOUR = 18;

/** One secret a day at the most is paid back, by whoever has owed it longest and can. */
export function payBack(state: WorldState, ctx: TickCtx, day: number, hour: number): void {
  const owed = state.riddle.owed;
  // Somebody who has gone to live by the sea took it with them.
  state.riddle.owed = owed.filter((o) => findById(state.residents, o.who) !== undefined);
  for (const o of [...state.riddle.owed].sort((a, b) => a.from - b.from || a.who - b.who)) {
    if (o.from > day) continue;
    const who = findById(state.residents, o.who)!;
    const kind = kindnessFor(state, who, o.from, day, hour);
    if (!kind) continue;
    const n = doKindness(state, ctx, who, kind);
    state.riddle.owed = state.riddle.owed.filter((x) => x !== o);
    const def = riddleById.get(o.riddle);
    const list = riddleWords.paid[kind];
    const text = fillWords(list[roll(state, 'riddle-paid', list.length, day, who.id)]!, [
      ['who', fullNameOf(who)],
      ['n', n],
      ['thing', def?.thanks ?? 'it'],
    ]);
    chronicle(state, ctx, 'riddle-paid', { lines: [text], text: [], refs: [who.id], seats: [] });
    ctx.events.push({ e: 'notify', kind: 'riddle', text });
    return emitRiddle(state, ctx);
  }
}

/** Does it, and answers with the number its line has in it (coins given, people let in). */
function doKindness(state: WorldState, ctx: TickCtx, who: Resident, kind: Kindness): number {
  const home = findById(state.households, who.householdId);
  if (kind === 'purse') {
    const { least, most } = RIDDLE.purse;
    const coins = Math.max(least, Math.min(most, Math.floor((home?.savings ?? 0) / PENNIES_PER_COIN / 2)));
    const paid = pay(state, { household: who.householdId }, 'treasury', coins * PENNIES_PER_COIN, null);
    emitMoney(state, ctx);
    return Math.round(paid / PENNIES_PER_COIN);
  }
  if (kind === 'door') {
    const door = doorOf(state, home?.homeId ?? 0);
    const wet = state.residents.filter(
      (r) =>
        r.householdId !== who.householdId &&
        r.inside === 0 &&
        r.activity.kind !== 'arrive' &&
        manhattan(r.tile, door) <= RIDDLE.cake.radius,
    );
    // If nobody happened to be out by the door, the neighbors came in anyway, for the company.
    const dry = wet.length > 0 ? wet : nearestNeighbors(state, who, door, 4);
    for (const r of dry) {
      addMoodModifier(state, r.id, { kind: 'door-held', value: RIDDLE.cake.value, ticks: TICKS_PER_DAY });
      if (r.stage !== 'child') befriend(state, who, r, 20);
    }
    return dry.length;
  }
  const hall = townHallOf(state);
  const at = hall ? doorTile(hall) : -1;
  for (const r of state.residents) {
    if (at >= 0 && manhattan(r.tile, at) > RIDDLE.cake.radius * 2) continue;
    addMoodModifier(state, r.id, {
      kind: 'cake',
      value: RIDDLE.cake.value,
      ticks: RIDDLE.cake.hours * TICKS_PER_HOUR,
    });
  }
  return 1;
}

/** Grown-ups of other homes, the nearest first. */
function nearestNeighbors(state: WorldState, who: Resident, door: number, most: number): Resident[] {
  return state.residents
    .filter((r) => r.householdId !== who.householdId && r.stage !== 'child')
    .map((r) => ({
      r,
      d: manhattan(doorOf(state, findById(state.households, r.householdId)?.homeId ?? 0), door),
    }))
    .sort((a, b) => a.d - b.d || a.r.id - b.r.id)
    .slice(0, most)
    .map((x) => x.r);
}

/** The hour of the day things about a riddle happen in, on the hour. */
export function riddleHour(state: WorldState, ctx: TickCtx): void {
  const hour = hourOf(state.tick);
  const day = dayIndex(state.tick);
  const now = state.riddle.now;
  if (now && seasonIndex(day) > now.season) close(state, ctx, day);
  if (hour === RIDDLE.openHour) {
    if (now && now.opened < 0) open(state, ctx, day);
    else deal(state, ctx, day);
    return;
  }
  if (
    hour === RIDDLE.stopHour &&
    now &&
    dayOfSeason(day) >= RIDDLE.lastDay &&
    now.season === seasonIndex(day)
  )
    return close(state, ctx, day);
  if (state.riddle.owed.length > 0 && (hour === PAY_HOUR || hour === DOOR_HOUR))
    payBack(state, ctx, day, hour);
}
