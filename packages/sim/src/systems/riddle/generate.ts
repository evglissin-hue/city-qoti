// Picks a riddle, and proves it fair before it opens (docs/spec/23-two-at-the-table.md, 4). Somebody a
// riddle's reason is true of, a spot they can get to, six people who could have done it, and three or four
// clues to a half, such that either half leaves two or three of the six, both together leave one, and any
// one clue can be missed and the rest still do it. What cannot be arranged so is not a riddle: another
// person is tried, then another riddle, and if nothing in town will do, the season has none.
import { content, RIDDLE, riddleById, riddles, type RiddleDef, type RiddleReason } from '@qoti/content';
import { DAYS_PER_SEASON } from '../../constants';
import type { EntityId, Resident, Riddle, RiddleClue, RiddleHalf, WorldState } from '../../contracts';
import { rollOrder } from '../../rng/roll';
import { findById } from '../../state/entities';
import { isStorehouse } from '../logistics/stores';
import { seasonIndex } from '../meeting/rules';
import { type Behind, whoCould } from './behind';
import { aboutOf, type Case, clueKinds, type Test } from './clues';
import { type Site, siteFor } from './deeds';
import { type Folk, readFolk, type Soul, stepsFrom } from './people';

/** A clue as it is planned: its kind and who it leaves standing. */
export interface PlannedClue {
  kind: string;
  half: RiddleHalf;
  leaves: EntityId[];
}

export interface Plan {
  def: RiddleDef;
  behind: Behind;
  site: Site;
  /** The street whoever it is for lives on, when it is for somebody. */
  theirStreet?: string;
  suspects: EntityId[];
  clues: PlannedClue[];
}

// --- Fairness ---------------------------------------------------------------------------------------

const standing = (suspects: readonly EntityId[], clues: readonly PlannedClue[]): EntityId[] =>
  suspects.filter((id) => clues.every((c) => c.leaves.includes(id)));

/** What is wrong with an arrangement, or null when it is fair. */
export function unfair(
  suspects: readonly EntityId[],
  culprit: EntityId,
  clues: readonly PlannedClue[],
  tuning = RIDDLE,
): string | null {
  const [least, most] = tuning.leave;
  if (suspects.length !== tuning.suspects) return `${suspects.length} suspects`;
  if (!suspects.includes(culprit)) return 'the culprit is not among them';
  if (clues.some((c) => !c.leaves.includes(culprit))) return 'a clue lets the culprit off';
  const kinds = clues.map((c) => c.kind);
  if (new Set(kinds).size !== kinds.length) return 'a clue twice';
  const abouts = kinds.map(aboutOf);
  if (new Set(abouts).size !== abouts.length) return 'two clues about one thing';
  for (const half of ['numbers', 'sights'] as const) {
    const mine = clues.filter((c) => c.half === half);
    if (mine.length < tuning.clues[0] || mine.length > tuning.clues[1]) return `${mine.length} ${half}`;
    const left = standing(suspects, mine).length;
    if (left < least || left > most) return `${half} leave ${left}`;
  }
  if (standing(suspects, clues).length !== 1) return 'together they leave more than one';
  for (let i = 0; i < clues.length; i++) {
    const rest = clues.filter((_, j) => j !== i);
    if (standing(suspects, rest).length !== 1) return `without ${clues[i]!.kind} they leave more than one`;
  }
  // A clue that nobody of the six fails, or that only the culprit passes, is not worth finding.
  for (const c of clues) {
    if (c.leaves.length === suspects.length) return `${c.kind} says nothing`;
    if (c.leaves.length < least) return `${c.kind} gives it away`;
  }
  return null;
}

/**
 * Why the riddle on the board can no longer be answered, or null while it can: for the hunt for dead ends
 * (view/health.ts). Every clue it has counts, found or not, and so does asking whoever is left, one a day.
 */
export function unsolvable(now: Riddle, today: number): string | null {
  if (now.opened < 0 || now.stage !== 'open') return null;
  if (!now.suspects.includes(now.culprit)) return 'whoever did it is not among the faces on the board';
  const left = standing(now.suspects, planned(now.clues)).filter(
    (id) => !now.asked.some((a) => a.who === id),
  );
  const asks = (now.season + 1) * DAYS_PER_SEASON - today;
  return left.length > asks
    ? `its clues leave ${left.length} of the faces and there are ${asks} days to ask in`
    : null;
}

/** Clues on the board as they were planned: what each is, and who it leaves. */
export const planned = (clues: readonly RiddleClue[]): PlannedClue[] =>
  clues.map((c) => ({ kind: c.kind, half: c.half, leaves: c.leaves }));

// --- Arranging --------------------------------------------------------------------------------------

interface Usable {
  kind: string;
  half: RiddleHalf;
  test: Test;
}

/** The kinds a riddle may use that say something here, for this person. */
export function usableKinds(c: Case): Usable[] {
  const out: Usable[] = [];
  for (const [half, list] of [
    ['numbers', c.def.numbers],
    ['sights', c.def.sights],
  ] as const) {
    for (const id of list) {
      const kind = clueKinds.get(id);
      const test = kind?.test(c);
      if (kind && test && test(c.s)) out.push({ kind: id, half, test });
    }
  }
  return out;
}

/** Six people and the clues that single one of them out, or null when no draw of them is fair. */
export function arrange(
  state: WorldState,
  c: Case,
  pool: readonly Soul[],
  salt: number,
): { suspects: EntityId[]; clues: PlannedClue[] } | null {
  const usable = usableKinds(c);
  const [fewest, most] = RIDDLE.clues;
  // Everybody else, in one rolled order; each try starts from somewhere else in it. One of each name, and
  // nobody with the culprit's: "Ask Sage" must be a question to one person. What each clue says of each of
  // them is asked once, and kept as a bit a clue: set when it rules them out.
  const names = new Set([c.s.r.given]);
  const others: Soul[] = [];
  for (const x of rollOrder(state, 'riddle-who', pool, salt)) {
    if (others.length >= RIDDLE.pool) break;
    if (names.has(x.r.given)) continue;
    names.add(x.r.given);
    others.push(x);
  }
  if (others.length < RIDDLE.suspects - 1) return null;
  const ruledOut = others.map((x) => usable.reduce((bits, u, i) => (u.test(x) ? bits : bits | (1 << i)), 0));
  for (let n = 0; n < RIDDLE.tries; n++) {
    const picked: number[] = [];
    const abouts = new Set<string>();
    const size = (half: number): number => fewest + ((n + half) % (most - fewest + 1));
    const need = { numbers: size(0), sights: size(1) };
    const bits = { numbers: 0, sights: 0 };
    for (const i of rollOrder(state, 'riddle-clues', [...usable.keys()], salt, n)) {
      const u = usable[i]!;
      if (need[u.half] === 0 || abouts.has(aboutOf(u.kind))) continue;
      need[u.half] -= 1;
      bits[u.half] |= 1 << i;
      abouts.add(aboutOf(u.kind));
      picked.push(i);
    }
    if (need.numbers > 0 || need.sights > 0) continue;
    const five = seatThem(ruledOut, bits.numbers, bits.sights, n * 13);
    if (!five) continue;
    const suspects = [...five.map((i) => others[i]!), c.s].sort((x, y) => x.r.id - y.r.id);
    const clues = picked.map((i) => ({
      kind: usable[i]!.kind,
      half: usable[i]!.half,
      leaves: suspects.filter((x) => usable[i]!.test(x)).map((x) => x.r.id),
    }));
    const ids = suspects.map((x) => x.r.id);
    if (unfair(ids, c.s.r.id, clues) === null) return { suspects: ids, clues };
  }
  return null;
}

/** How many of the five only the numbers rule out, and how many only the sights: one or two of each. */
const SEATINGS: readonly (readonly [numbers: number, sights: number])[] = [
  [1, 1],
  [2, 1],
  [1, 2],
  [2, 2],
];

const twice = (bits: number): boolean => (bits & (bits - 1)) !== 0;

/**
 * Five others (their places in the rolled order), by what the clues say of them: one or two only the numbers
 * rule out, one or two only the sights do, and the rest ruled out by both. Everybody is ruled out twice at
 * the least, so that any one clue may be missed.
 */
function seatThem(
  ruledOut: readonly number[],
  numbers: number,
  sights: number,
  from: number,
): number[] | null {
  const byNumbers: number[] = [];
  const bySights: number[] = [];
  const byBoth: number[] = [];
  const wanted = RIDDLE.suspects - 1;
  for (let k = 0; k < ruledOut.length; k++) {
    const x = (k + from) % ruledOut.length;
    const a = ruledOut[x]! & numbers;
    const b = ruledOut[x]! & sights;
    if (a !== 0 && b !== 0) byBoth.push(x);
    else if (twice(a)) byNumbers.push(x);
    else if (twice(b)) bySights.push(x);
    else continue;
    for (const [some, others] of SEATINGS) {
      const both = wanted - some - others;
      if (byNumbers.length >= some && bySights.length >= others && byBoth.length >= both)
        return [...byNumbers.slice(0, some), ...bySights.slice(0, others), ...byBoth.slice(0, both)];
    }
  }
  return null;
}

// --- The pick ---------------------------------------------------------------------------------------

export function caseOf(
  state: WorldState,
  folk: Folk,
  def: RiddleDef,
  culprit: EntityId,
  site: Pick<Site, 'tile' | 'thing' | 'spot' | 'step'>,
  first: number,
): Case | null {
  const s = folk.byId.get(culprit);
  return s
    ? {
        state,
        folk,
        def,
        s,
        tile: site.tile,
        thing: site.thing,
        spot: site.spot,
        step: site.step,
        first,
        been: null,
      }
    : null;
}

/** The people who could be suspects: near enough to have walked it. */
export function couldHave(folk: Folk): Soul[] {
  return folk.souls.filter((s) => s.steps >= 0 && s.steps <= RIDDLE.reach);
}

/** In a rolled order, the least often had before first. */
function fresh<T>(
  state: WorldState,
  name: string,
  list: readonly T[],
  season: number,
  had: (x: T) => number,
): T[] {
  return rollOrder(state, name, list, season).sort((a, b) => had(a) - had(b));
}

/** The town as it stands this evening, read once for everything tried in it. */
interface Look {
  state: WorldState;
  today: number;
  folk: Folk;
  /** Everybody in it, in the evening's rolled order: the others are drawn from the front. */
  order: readonly Soul[];
  /** The steps to each spot tried, from every door near enough. */
  fields: Map<number, Int16Array>;
  /** Everybody who has been behind one before, by name. */
  before: ReadonlySet<string>;
}

function lookAround(state: WorldState, today: number): Look {
  const folk = readFolk(state, null);
  return {
    state,
    today,
    folk,
    order: rollOrder(state, 'riddle-near', folk.souls, today),
    fields: new Map(),
    before: new Set(state.riddle.past.flatMap((p) => (p.who ? [p.who] : []))),
  };
}

/** What a riddle could be, and why. */
interface Choice {
  def: RiddleDef;
  reason: RiddleReason;
}

/**
 * Everything the season's riddle could be, in the order it is tried: the riddles the town has had least
 * first and none it had last time, each for the reasons it has not been told yet before the others.
 */
function choices(state: WorldState, today: number, only?: string): Choice[] {
  const past = state.riddle.past;
  const last = past[past.length - 1]?.id;
  const season = seasonIndex(today + 1);
  const defs = only
    ? [riddleById.get(only)].filter((d): d is RiddleDef => !!d)
    : fresh(state, 'riddle', riddles, season, (d) => past.filter((p) => p.id === d.id).length).filter(
        (d) => d.id !== last || riddles.length === 1,
      );
  return defs.flatMap((def) => {
    const told = new Set(past.filter((p) => p.id === def.id).map((p) => p.reason));
    return fresh(state, `riddle-why-${def.id}`, def.reasons, season, (q) => Number(told.has(q.id))).map(
      (reason) => ({ def, reason }),
    );
  });
}

/**
 * The season's riddle, chosen on the evening before its first night: the first of what it could be that
 * somebody could be behind and that comes out fair. All of the search at once; an evening does it a piece at
 * a time (`planPiece`), in the same order.
 */
export function planRiddle(state: WorldState, today: number, only?: string): Plan | null {
  const look = lookAround(state, today);
  for (const choice of choices(state, today, only)) {
    const plan = planFor(look, choice, 0, RIDDLE.people);
    if (plan) return plan;
  }
  return null;
}

/** Pieces the search comes in: a few of the people one reason is true of to each. */
const PIECES_EACH = Math.ceil(RIDDLE.people / RIDDLE.atOnce);
export const PLAN_PIECES = riddles.reduce((n, d) => n + d.reasons.length, 0) * PIECES_EACH;

/** One piece of the search: the `n`th few people it could be, so that no tick has a whole city to try. */
export function planPiece(state: WorldState, today: number, n: number): Plan | null {
  const choice = choices(state, today)[Math.floor(n / PIECES_EACH)];
  if (!choice) return null;
  const from = (n % PIECES_EACH) * RIDDLE.atOnce;
  return planFor(lookAround(state, today), choice, from, Math.min(RIDDLE.people, from + RIDDLE.atOnce));
}

/** Whoever is near enough to a spot to have walked it, with the steps they would take: as many as are looked over. */
function nearSpot(look: Look, field: Int16Array): Soul[] {
  const out: Soul[] = [];
  for (const s of look.order) {
    const steps = field[s.door]!;
    if (steps < 0 || steps > RIDDLE.reach) continue;
    out.push({ ...s, steps });
    if (out.length > RIDDLE.pool) break;
  }
  return out;
}

/** One reason, and the first of the people it is true of (from the `from`th to the `to`th) that comes out fair. */
function planFor(look: Look, { def, reason }: Choice, from: number, to: number): Plan | null {
  const { state, folk, today } = look;
  for (const behind of whoCould(state, folk, reason, today, look.before, to).slice(from)) {
    const site = siteFor(state, folk, def, behind.s, behind.other, RIDDLE.reach);
    if (!site) continue;
    const at = site.thing ? findById(state.buildings, site.thing) : undefined;
    if (reason.indoors && !isStorehouse(content.buildingById.get(at?.def ?? ''))) continue;
    let field = look.fields.get(site.tile);
    if (!field) look.fields.set(site.tile, (field = stepsFrom(state, site.tile, RIDDLE.reach + 12)));
    const s: Soul = { ...behind.s, steps: field[behind.s.door]! };
    if (s.steps < 4 || s.steps > (reason.who.within ?? RIDDLE.reach)) continue;
    const c: Case = {
      state,
      folk,
      def,
      s,
      tile: site.tile,
      thing: site.thing,
      spot: site.spot,
      step: site.step,
      first: today,
      been: null,
    };
    const drawn = arrange(state, c, nearSpot(look, field), today * 31 + s.r.id);
    if (!drawn) continue;
    const theirStreet = behind.other && folk.byId.get(behind.other.id)?.streets[0];
    return { def, behind: { ...behind, s }, site, ...drawn, ...(theirStreet && { theirStreet }) };
  }
  return null;
}

/** Somebody's name in full. */
export function fullNameOf(r: Pick<Resident, 'given' | 'family'>): string {
  return `${r.given} ${r.family}`;
}
