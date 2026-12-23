// Which petition goes up, and who brings it (docs/spec/23-two-at-the-table.md, 5). A petition is one the
// town has what it needs for, has not settled and can argue about today; the two who bring it are people
// it belongs to, with a couple of hearts for the town, and for choice people who know each other.
import {
  type BetweenId,
  type Bringer,
  MEETING,
  type PetitionDef,
  type PetitionNeed,
  type PetitionSide,
  petitionById,
  petitions,
  type Temper,
  TEMPERS,
} from '@qoti/content';
import { DAYS_PER_SEASON } from '../../constants';
import type { Resident } from '../../contracts';
import { findById } from '../../state/entities';
import { roll, rollBits, rollOrder } from '../../rng/roll';
import { manhattan } from '../residents/places';
import { lanternsStanding } from '../supplies/crate';
import { guestsOpen, innsStanding } from '../tourism/inns';
import { type Brief, briefFor, seatPieces } from './facts';
import { doorOfResident, isRiver, eachTileWithin, type Spot, spotFor, type Town, worksAt } from './town';

/** How far from the hall a home is by it, and from a spot. */
const NEAR_HALL = 12;
const NEAR_SPOT = 10;
/** How far from the hall the river may run and still be the town's. */
const RIVER_REACH = 26;
/** People weighed for a side, the likeliest first. */
const WEIGHED = 24;
/** Steps from door to door that make two people neighbors. */
const NEIGHBORS = 9;
/**
 * What knowing each other is worth in choosing the two, and how much of it is the season's whim: some
 * years it is a husband and a wife, some years two who share a workbench.
 */
const KNOWN = 10;
const WHIM = 14;
const KINDS: readonly BetweenId[] = ['married', 'couple', 'house', 'friends', 'work', 'neighbors'];

/** What each need asks of the town. The two about a spot are met by there being one (`spotFor`). */
const NEEDS: Record<PetitionNeed, (t: Town) => boolean> = {
  bandits: (t) => t.state.settings.threat !== 'peaceful',
  baker: (t) => t.grown.some((r) => worksAt(t.state, r, 'baker')),
  barrows: (t) => t.grown.some((r) => worksAt(t.state, r, 'porter') || worksAt(t.state, r, 'cart-shed')),
  benches: (t) => seatPieces(t.state) >= 3,
  'facing-homes': () => true,
  farm: (t) => t.grown.some((r) => worksAt(t.state, r, 'farm')),
  gate: (t) => t.state.buildings.some((b) => b.def === 'gate' && b.stage === 'built'),
  inn: (t) => guestsOpen(t.state) && innsStanding(t.state).length > 0,
  'lane-tree': () => true,
  lanterns: (t) => lanternsStanding(t.state) >= 6,
  orchard: (t) => t.grown.some((r) => worksAt(t.state, r, 'orchard')),
  river: (t) => {
    let near = false;
    eachTileWithin(t.heart, RIVER_REACH, (tile) => (near ||= isRiver(t.state, tile)));
    return near;
  },
  stalls: (t) => t.state.buildings.some((b) => b.stage === 'built' && isCounter(b.def)),
  tavern: (t) => t.tavern !== undefined,
};

/** A stall, a market or a corner shop. */
function isCounter(def: string): boolean {
  return def === 'market-stall' || def === 'market-square' || def === 'corner-shop';
}

/** Somewhere it could be heard today: the town has what it is about, in a season it can go up in. */
export function meets(t: Town, p: PetitionDef): boolean {
  return (!p.seasons || p.seasons.includes(t.season)) && p.needs.every((n) => NEEDS[n](t));
}

// --- Who brings it ---------------------------------------------------------------------------------

export function temperOf(r: Resident): Temper {
  for (const trait of r.traits) {
    const row = TEMPERS.find(([id]) => id === trait);
    if (row) return row[1];
  }
  return 'quiet';
}

function isNear(t: Town, r: Resident, spot: Spot | undefined): boolean {
  const door = doorOfResident(t, r);
  if (door < 0) return false;
  if (spot?.run?.has(door)) return true;
  return manhattan(door, spot ? spot.tile : t.heart) <= (spot ? NEAR_SPOT : NEAR_HALL);
}

function fits(t: Town, r: Resident, b: Bringer, spot: Spot | undefined): boolean {
  if (b.trait !== undefined && !r.traits.includes(b.trait)) return false;
  if (b.folk !== undefined && r.species !== b.folk) return false;
  if (b.stage !== undefined && r.stage !== b.stage) return false;
  if (b.works !== undefined && !worksAt(t.state, r, b.works)) return false;
  return !b.near || isNear(t, r, spot);
}

/** Somebody who could bring a side, and how much less likely than the best (0). */
interface Asker {
  r: Resident;
  cost: number;
}

/** Nobody in the rows: anybody would do, but not before anybody who would. */
const ANYBODY = 12;
/** Without the hearts they would hardly come to a meeting; somebody has to, in a town that is new to you. */
const COLD = 40;
/** They have nailed something up before. */
const AGAIN = 6;

function askers(t: Town, side: PetitionSide, spot: Spot | undefined, seen: ReadonlySet<number>): Asker[] {
  const out: Asker[] = [];
  for (const r of t.grown) {
    const row = side.by.findIndex((b) => fits(t, r, b, spot));
    // A keeper's side is a keeper's: only somebody from the bakery can say when the baker gets up.
    if (row < 0 && side.by.every((b) => b.works !== undefined && b.trait === undefined && !b.near)) continue;
    out.push({
      r,
      cost:
        (row < 0 ? ANYBODY : row) * 2 +
        (r.bond >= MEETING.hearts ? 0 : COLD + (MEETING.hearts - r.bond) * 4) +
        (seen.has(r.id) ? AGAIN : 0),
    });
  }
  const { state } = t;
  out.sort(
    (a, b) => a.cost - b.cost || rollBits(state, side.custom, a.r.id) - rollBits(state, side.custom, b.r.id),
  );
  return out.slice(0, WEIGHED);
}

/** How two people stand to each other, when they stand anyhow. */
export function between(t: Town, a: Resident, b: Resident): { kind: BetweenId; n: number } | null {
  const [from, to] = [doorOfResident(t, a), doorOfResident(t, b)];
  const n = from >= 0 && to >= 0 ? manhattan(from, to) : 0;
  if (a.partner === b.id) return { kind: a.marriedDay ? 'married' : 'couple', n };
  if (a.householdId === b.householdId) return { kind: 'house', n };
  if (a.friends.some((f) => f.id === b.id && f.level >= 2)) return { kind: 'friends', n };
  if (a.jobId !== 0 && a.jobId === b.jobId) return { kind: 'work', n };
  return n >= 2 && n <= NEIGHBORS ? { kind: 'neighbors', n } : null;
}

export interface Pair {
  people: [Resident, Resident];
  between?: { kind: BetweenId; n: number };
}

/** The two who bring it: the likeliest pair, the ones who know each other before two who do not. */
export function petitioners(t: Town, p: PetitionDef, spot: Spot | undefined): Pair | null {
  const seen = new Set(t.state.meeting.settled.flatMap((s) => s.people));
  const [one, two] = p.sides.map((side) => askers(t, side, spot, seen)) as [Asker[], Asker[]];
  const whim = KINDS.map((_, i) => KNOWN + roll(t.state, `between-${p.id}`, WHIM, t.today, i));
  let best: Pair | null = null;
  let least = Infinity;
  for (const a of one) {
    for (const b of two) {
      if (a.r.id === b.r.id) continue;
      const how = between(t, a.r, b.r);
      const cost = a.cost + b.cost - (how ? whim[KINDS.indexOf(how.kind)]! : 0);
      if (cost >= least) continue;
      least = cost;
      best = { people: [a.r, b.r], ...(how && { between: how }) };
    }
  }
  return best;
}

// --- Which one ---------------------------------------------------------------------------------------

export interface Choice {
  def: PetitionDef;
  spot: Spot | undefined;
  pair: Pair;
  briefs: [Brief, Brief];
}

/** One petition made ready to go up, or null when the town cannot hear it today. */
export function ready(
  t: Town,
  def: PetitionDef,
  people?: [Resident, Resident],
  tile?: number,
): Choice | null {
  if (!meets(t, def)) return null;
  const spot = spotFor(t, def);
  if (spot === null) return null;
  // One that was put off is about the same tree as before, while it stands.
  if (spot && tile !== undefined && spot.tile !== tile) return null;
  const how = people && between(t, ...people);
  const pair: Pair | null = people ? { people, ...(how && { between: how }) } : petitioners(t, def, spot);
  if (!pair) return null;
  const briefs = def.sides.map((_, i) => briefFor(t, def, i as 0 | 1, pair.people, spot)) as [Brief, Brief];
  return { def, spot, pair, briefs };
}

/** True when both sides have a brief's worth to say. */
function arguable(c: Choice): boolean {
  return c.briefs.every((b) => b.length >= MEETING.facts);
}

/**
 * The season's petition: the one put off last time, if it can still be heard; the first a town ever hears
 * from the best of them to begin with; and otherwise one it has not settled, by a roll of the season. One
 * with too little to argue about today gives way to one with more.
 */
export function choosePetition(t: Town): Choice | null {
  const { state } = t;
  const back = state.meeting.back;
  if (back) {
    const def = petitionById.get(back.petition);
    const [a, b] = back.people.map((id) => findById(state.residents, id));
    const same: [Resident, Resident] | undefined =
      a && b && t.grown.includes(a) && t.grown.includes(b) ? [a, b] : undefined;
    const c = def && (ready(t, def, same, back.tile) ?? ready(t, def));
    if (c) return c;
  }
  const left = petitions.filter((p) => !state.meeting.heard.includes(p.id));
  const season = Math.floor(t.today / DAYS_PER_SEASON);
  const order =
    state.meeting.heard.length === 0
      ? [
          ...MEETING.first.flatMap((id) => left.filter((p) => p.id === id)),
          ...rollOrder(
            state,
            'petition',
            left.filter((p) => !MEETING.first.includes(p.id)),
            season,
          ),
        ]
      : rollOrder(state, 'petition', left, season);
  let spare: Choice | null = null;
  for (const def of order) {
    const c = ready(t, def);
    if (c && arguable(c)) return c;
    spare ??= c;
  }
  return spare;
}

/** One of several, by a roll of the seed on the season and what it is for. */
export function pickLine(t: Town, name: string, list: readonly string[]): string {
  return list[roll(t.state, `meeting-${name}`, list.length, t.today)]!;
}
