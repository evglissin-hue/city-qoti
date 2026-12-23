// Picks a riddle, and proves it fair before it opens (docs/spec/23-two-at-the-table.md, 4). Somebody a
// riddle's reason is true of, a spot they can get to, six people who could have done it, and three or four
// clues to a half, such that either half leaves two or three of the six, both together leave one, and any
// one clue can be missed and the rest still do it. What cannot be arranged so is not a riddle: another
// person is tried, then another riddle, and if nothing in town will do, the season has none.
import { content, RIDDLE, riddleById, riddles, type RiddleDef, type RiddleReason } from '@qoti/content';
import type { EntityId, Resident, RiddleHalf, WorldState } from '../../contracts';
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
  // Everybody else, in one rolled order; each try starts from somewhere else in it. What each clue says of
  // each of them is asked once.
  const others = rollOrder(
    state,
    'riddle-who',
    pool.filter((x) => x.r.id !== c.s.r.id),
    salt,
  );
  if (others.length < RIDDLE.suspects - 1) return null;
  const says = usable.map((u) => others.map((x) => u.test(x)));
  for (let n = 0; n < RIDDLE.tries; n++) {
    const picked: number[] = [];
    const abouts = new Set<string>();
    const size = (half: number): number => fewest + ((n + half) % (most - fewest + 1));
    const need = { numbers: size(0), sights: size(1) };
    for (const i of rollOrder(state, 'riddle-clues', [...usable.keys()], salt, n)) {
      const u = usable[i]!;
      if (need[u.half] === 0 || abouts.has(aboutOf(u.kind))) continue;
      need[u.half] -= 1;
      abouts.add(aboutOf(u.kind));
      picked.push(i);
    }
    if (need.numbers > 0 || need.sights > 0) continue;
    const five = seatThem(picked, usable, says, others.length, n * 13);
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

/**
 * Five others (their places in the rolled order), by what the clues say of them: one or two only the numbers
 * rule out, one or two only the sights do, and the rest ruled out by both. Everybody is ruled out twice at
 * the least, so that any one clue may be missed.
 */
function seatThem(
  picked: readonly number[],
  usable: readonly Usable[],
  says: readonly (readonly boolean[])[],
  size: number,
  from: number,
): number[] | null {
  const byNumbers: number[] = [];
  const bySights: number[] = [];
  const byBoth: number[] = [];
  const wanted = RIDDLE.suspects - 1;
  for (let k = 0; k < size; k++) {
    const x = (k + from) % size;
    let numbers = 0;
    let sights = 0;
    for (const i of picked) {
      if (says[i]![x]) continue;
      if (usable[i]!.half === 'numbers') numbers += 1;
      else sights += 1;
    }
    if (numbers + sights < 2) continue;
    if (numbers > 0 && sights > 0) byBoth.push(x);
    else if (numbers > 1) byNumbers.push(x);
    else if (sights > 1) bySights.push(x);
    // How many only the numbers rule out, and how many only the sights: one or two of each.
    for (const [a, b] of [
      [1, 1],
      [2, 1],
      [1, 2],
      [2, 2],
    ] as const) {
      const both = wanted - a - b;
      if (byNumbers.length >= a && bySights.length >= b && byBoth.length >= both)
        return [...byNumbers.slice(0, a), ...bySights.slice(0, b), ...byBoth.slice(0, both)];
    }
  }
  return null;
}

// --- The pick ---------------------------------------------------------------------------------------

/** The steps to a spot from every door, kept for the riddles tried this evening. */
function withSteps(folk: Folk, field: Int16Array): Folk {
  const souls = folk.souls.map((s) => ({ ...s, steps: field[s.door]! }));
  return { ...folk, souls, byId: new Map(souls.map((s) => [s.r.id, s])) };
}

export function caseOf(
  state: WorldState,
  folk: Folk,
  def: RiddleDef,
  culprit: EntityId,
  site: Pick<Site, 'tile' | 'thing' | 'spot'>,
  first: number,
): Case | null {
  const s = folk.byId.get(culprit);
  return s
    ? { state, folk, def, s, tile: site.tile, thing: site.thing, spot: site.spot, first, been: null }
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

/**
 * The season's riddle, chosen on the evening before its first night: the first of the riddles, the ones the
 * town has not had first, that somebody could be behind, for a reason not told yet if there is one, and
 * that comes out fair. None that was had last time.
 */
export function planRiddle(state: WorldState, today: number, only?: string): Plan | null {
  const folk = readFolk(state, null);
  const past = state.riddle.past;
  const last = past[past.length - 1]?.id;
  const before = new Set(past.flatMap((p) => (p.who ? [p.who] : [])));
  const season = seasonIndex(today + 1);
  const defs = only
    ? [riddleById.get(only)].filter((d): d is RiddleDef => !!d)
    : fresh(state, 'riddle', riddles, season, (d) => past.filter((p) => p.id === d.id).length).filter(
        (d) => d.id !== last || riddles.length === 1,
      );
  const fields = new Map<number, Int16Array>();
  for (const def of defs) {
    const told = new Set(past.filter((p) => p.id === def.id).map((p) => p.reason));
    for (const reason of fresh(state, `riddle-why-${def.id}`, def.reasons, season, (q) =>
      Number(told.has(q.id)),
    )) {
      const plan = planFor(state, folk, fields, def, reason, today, before);
      if (plan) return plan;
    }
  }
  return null;
}

/** One reason, and the first of the people it is true of that comes out fair. */
function planFor(
  state: WorldState,
  folk: Folk,
  fields: Map<number, Int16Array>,
  def: RiddleDef,
  reason: RiddleReason,
  today: number,
  before: ReadonlySet<string>,
): Plan | null {
  for (const behind of whoCould(state, folk, reason, today, before).slice(0, RIDDLE.people)) {
    const site = siteFor(state, folk, def, behind.s, behind.other, RIDDLE.reach);
    if (!site) continue;
    const at = site.thing ? findById(state.buildings, site.thing) : undefined;
    if (reason.indoors && !isStorehouse(content.buildingById.get(at?.def ?? ''))) continue;
    let field = fields.get(site.tile);
    if (!field) fields.set(site.tile, (field = stepsFrom(state, site.tile, RIDDLE.reach + 12)));
    const near = withSteps(folk, field);
    const c = caseOf(state, near, def, behind.s.r.id, site, today);
    if (!c || c.s.steps < 4 || c.s.steps > (reason.who.within ?? RIDDLE.reach)) continue;
    const drawn = arrange(state, c, couldHave(near), today * 31 + behind.s.r.id);
    if (!drawn) continue;
    const theirStreet = behind.other && near.byId.get(behind.other.id)?.streets[0];
    return { def, behind: { ...behind, s: c.s }, site, ...drawn, ...(theirStreet && { theirStreet }) };
  }
  return null;
}

/** Somebody's name in full. */
export function fullNameOf(r: Pick<Resident, 'given' | 'family'>): string {
  return `${r.given} ${r.family}`;
}
