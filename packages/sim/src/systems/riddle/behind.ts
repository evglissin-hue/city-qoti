// Who could be behind a riddle, and why (content/riddleTypes.ts, ReasonWho and ReasonOther): the people a
// reason is true of, each with whoever it is for. Everything is read from the town as it stands.
import type { ReasonOther, ReasonWho, RiddleReason } from '@qoti/content';
import type { EntityId, Resident, WorldState } from '../../contracts';
import { rollOrder } from '../../rng/roll';
import { findById } from '../../state/entities';
import { worksAt } from '../meeting/town';
import { manhattan } from '../residents/places';
import { coinsAt, type Folk, type Soul } from './people';

const friendLevel = (r: Resident, id: EntityId): number => r.friends.find((f) => f.id === id)?.level ?? 0;

/** Whether a reason's `who` is true of somebody (but for how near the spot they live, which the pick asks). */
export function fitsWho(state: WorldState, today: number, s: Soul, who: ReasonWho): boolean {
  const { r, h } = s;
  if (who.traits && !who.traits.some((t) => r.traits.includes(t))) return false;
  if (who.stage && !who.stage.includes(r.stage as 'young' | 'adult' | 'elder')) return false;
  if (who.works && !who.works.some((w) => worksAt(state, r, w))) return false;
  if (who.idle && r.jobId !== 0) return false;
  const here = today - h.arrivedDay;
  if (who.newer !== undefined && here > who.newer) return false;
  if (who.older !== undefined && here < who.older) return false;
  if (who.child && !s.kids) return false;
  if (who.alone && s.size !== 1) return false;
  if (who.crowd !== undefined && s.size < who.crowd) return false;
  if (who.paired && !r.partner) return false;
  if (who.single && r.partner) return false;
  if (who.apart && !livesApart(state, r)) return false;
  if (who.savings !== undefined && coinsAt(s) < who.savings) return false;
  if (who.commute !== undefined && !walksFar(state, s, who.commute)) return false;
  return true;
}

function livesApart(state: WorldState, r: Resident): boolean {
  const other = r.partner ? findById(state.residents, r.partner) : undefined;
  return !!other && other.householdId !== r.householdId;
}

function walksFar(state: WorldState, s: Soul, steps: number): boolean {
  const job = findById(state.buildings, s.r.jobId);
  return !!job && Math.abs(job.x - s.home.x) + Math.abs(job.z - s.home.z) >= steps;
}

/** The one with the most, the lowest id when level, or null of nobody. */
function bestOf(list: readonly { o: Resident; rank: number }[]): Resident | null {
  let best: { o: Resident; rank: number } | null = null;
  for (const x of list)
    if (!best || x.rank > best.rank || (x.rank === best.rank && x.o.id < best.o.id)) best = x;
  return best?.o ?? null;
}

/** Who it would be for, or null when a reason needs somebody and there is nobody. */
export function otherFor(folk: Folk, s: Soul, other: ReasonOther): Resident | null {
  const { r } = s;
  if (other.ownChild) {
    const kids = folk.people.filter((o) => o.stage === 'child' && o.householdId === r.householdId);
    // The youngest.
    return bestOf(kids.map((o) => ({ o, rank: o.bornDay })));
  }
  // A partner or a friend is known by name; a neighbor or a stranger has to be looked for.
  const known = other.partner ? [r.partner] : other.friend !== undefined ? r.friends.map((f) => f.id) : null;
  const pool = known ? known.flatMap((id) => (id ? (folk.byId.get(id) ?? []) : [])) : folk.souls;
  const out: { o: Resident; rank: number }[] = [];
  for (const o of pool) {
    if (o.r.id === r.id) continue;
    if (!other.partner && o.r.householdId === r.householdId) continue;
    const level = other.friend !== undefined ? friendLevel(r, o.r.id) : 0;
    if (other.friend !== undefined && level < other.friend) continue;
    if (other.single && o.r.partner) continue;
    const apart = manhattan(o.door, s.door);
    if (other.neighbor !== undefined && apart > other.neighbor) continue;
    if (other.far !== undefined && apart < other.far) continue;
    let rank = level * 100;
    if (other.neighbor !== undefined) rank -= apart;
    if (other.poorest) rank -= o.h.savings;
    out.push({ o: o.r, rank });
  }
  return bestOf(out);
}

/** Somebody a riddle could be about, and why. */
export interface Behind {
  s: Soul;
  reason: RiddleReason;
  other: Resident | null;
}

/**
 * The first `most` people one reason is true of, in a rolled order, with whoever it is for. Anybody who has
 * been behind a riddle before comes last.
 */
export function whoCould(
  state: WorldState,
  folk: Folk,
  reason: RiddleReason,
  today: number,
  before: ReadonlySet<string>,
  most: number,
): Behind[] {
  const out: Behind[] = [];
  const rolled = rollOrder(state, `riddle-${reason.id}`, folk.souls, today);
  for (const again of [false, true])
    for (const s of rolled) {
      if (out.length >= most) return out;
      if (before.has(`${s.r.given} ${s.r.family}`) !== again || !fitsWho(state, today, s, reason.who))
        continue;
      const other = reason.other ? otherFor(folk, s, reason.other) : null;
      if (reason.other && !other) continue;
      out.push({ s, reason, other });
    }
  return out;
}
