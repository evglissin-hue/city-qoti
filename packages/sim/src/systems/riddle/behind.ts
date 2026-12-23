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

/** Whether a reason's `who` is true of somebody. */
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
  if (who.within !== undefined && (s.steps < 0 || s.steps > who.within)) return false;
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

/** Who it could be for, best first, or an empty list when a reason needs somebody and there is nobody. */
export function othersFor(state: WorldState, folk: Folk, s: Soul, other: ReasonOther): Resident[] {
  const { r } = s;
  const apart = (o: Resident): number => {
    const door = folk.t.homeOf.get(o.id)?.door;
    return door === undefined ? Infinity : manhattan(door, s.door);
  };
  const pool = other.child
    ? folk.t.people
    : folk.t.people.filter((o) => o.stage !== 'child' && folk.byId.has(o.id));
  const out: { o: Resident; rank: number }[] = [];
  for (const o of pool) {
    if (o.id === r.id) continue;
    const together = o.householdId === r.householdId;
    if (other.partner) {
      if (r.partner !== o.id) continue;
    } else if (together) continue;
    if (other.friend !== undefined && friendLevel(r, o.id) < other.friend) continue;
    if (other.single && o.partner) continue;
    const steps = apart(o);
    if (other.neighbor !== undefined && steps > other.neighbor) continue;
    if (other.far !== undefined && steps < other.far) continue;
    let rank = 0;
    if (other.friend !== undefined) rank += friendLevel(r, o.id) * 100;
    if (other.neighbor !== undefined) rank -= Number.isFinite(steps) ? steps : 999;
    if (other.poorest) rank -= findById(state.households, o.householdId)?.savings ?? 0;
    out.push({ o, rank });
  }
  out.sort((a, b) => b.rank - a.rank || a.o.id - b.o.id);
  return out.map((x) => x.o);
}

/** Somebody a riddle could be about, and why. */
export interface Behind {
  s: Soul;
  reason: RiddleReason;
  other: Resident | null;
}

/**
 * Everybody a riddle's reasons are true of, in a rolled order: each person once, with one of the reasons that
 * fits them. A person who has been behind a riddle before is last.
 */
export function whoCould(
  state: WorldState,
  folk: Folk,
  reasons: readonly RiddleReason[],
  today: number,
  salt: string,
  before: ReadonlySet<string>,
): Behind[] {
  const out: Behind[] = [];
  const order = rollOrder(state, `${salt}-who`, folk.souls, today);
  for (const s of order) {
    const fits = reasons.filter((q) => fitsWho(state, today, s, q.who));
    for (const reason of rollOrder(state, `${salt}-why`, fits, today, s.r.id)) {
      let other: Resident | null = null;
      if (reason.other) {
        other = othersFor(state, folk, s, reason.other)[0] ?? null;
        if (!other) continue;
      }
      out.push({ s, reason, other });
      break;
    }
  }
  return out.sort((a, b) => Number(before.has(nameOf(a))) - Number(before.has(nameOf(b))));
}

function nameOf(b: Behind): string {
  return `${b.s.r.given} ${b.s.r.family}`;
}
