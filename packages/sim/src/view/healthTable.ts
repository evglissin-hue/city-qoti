// The health checks of what lies on the table (docs/spec/23-two-at-the-table.md, Acceptance): what could
// leave two people stuck, bored or cheated by any of it. A line on the card that never goes; a lane with
// nothing in it for days; a riddle that never opens or leaves whoever it is out in the street; an
// undertaking that was past saving the day it was laid; a petition nobody in town brought; a memory lost
// with somewhere to sit still standing on its spot; a walk that is never over; an act that takes two and is
// never to be begun; a turn of the valley that parts somebody from the town; somebody who stands in and is
// not there. `HealthWatch` (health.ts) calls `check` with the rest and says what each kind
// means. Read-only, like the watch: what it has seen is kept here, never in state.
import { content, KEEPSAKES, TABLE } from '@qoti/content';
import { DAYS_PER_SEASON, MAP_SIZE, TABLE_LANES, TICKS_PER_DAY, TICKS_PER_HOUR, TILE_FP } from '../constants';
import type { OrphanMemories, WorldState } from '../contracts';
import { findById } from '../state/entities';
import { townReachesDoor } from '../state/reach';
import { rankAtLeast } from '../state/village';
import { actById } from '../systems/duets/acts';
import { isOpen } from '../systems/duets/act';
import { dayIndex, hourOf } from '../systems/economy/time';
import { closesAt } from '../systems/hand/sides';
import type { HealthIssue } from './health';

/** Days a line may lie on the card, and one that cannot wait. */
export const LINE_DAYS = 7;
export const URGENT_LINE_DAYS = 12;
/** Days running a lane may have nothing in it from Village rank on. */
export const EMPTY_LANE_DAYS = 3;
/** Days an act that takes two may wait with no hour in it when it could be begun: three seasons. */
export const SHUT_ACT_DAYS = 3 * DAYS_PER_SEASON;
/** The hour everybody out on an errand of the night ought to be in again, and a walk to be over by. */
const IN_BY = 8;
const HOME_BY = 22;
/** Nights a riddle may come to nothing by itself before it opens. */
const IDLE_NIGHTS = 3;
/** The hour a lane is looked at: the morning's deal and the noon's second look are both behind it. */
const LANE_HOUR = 14;

const S = MAP_SIZE;

/** What the watch remembers of the table between looks. */
export class TableWatch {
  private hour = -1;
  /** Ticks each waiting thing (keyed) was first seen waiting. */
  private readonly since = new Map<string, number>();
  private readonly reported = new Set<string>();
  /** Days running each lane has had nothing in it, and the day they were counted. */
  private readonly empty = new Map<string, number>();
  private laneDay = -1;
  /** The spots that were waiting for a seat at the last look, and how many memories had been lost. */
  private orphans: readonly OrphanMemories[] = [];
  private lost = 0;
  /** The buildings the town could walk to before the valley's night, by id, and the day index of it. */
  private before: { due: number; reached: Set<number> } | null = null;

  check(state: WorldState, out: HealthIssue[]): void {
    const hour = Math.floor(state.tick / TICKS_PER_HOUR);
    if (hour === this.hour) return;
    this.hour = hour;
    const live = new Set<string>();
    this.lines(state, out);
    this.lanes(state, out);
    this.riddle(state, out);
    this.undertakings(state, out);
    this.petition(state, out);
    this.memories(state, out);
    this.walk(state, out);
    this.acts(state, live, out);
    this.standsIn(state, live, out);
    this.valley(state, out);
    for (const k of [...this.since.keys()]) if (!live.has(k)) this.since.delete(k);
  }

  /** True once `key` has been waiting (seen by every look) for `ticks`. */
  private waited(state: WorldState, live: Set<string>, key: string, ticks: number): boolean {
    live.add(key);
    const from = this.since.get(key) ?? state.tick;
    this.since.set(key, from);
    return state.tick - from >= ticks;
  }

  private once(key: string): boolean {
    if (this.reported.has(key)) return false;
    this.reported.add(key);
    return true;
  }

  /** card-lies: a line that has lain a week, whatever it is about. */
  private lines(state: WorldState, out: HealthIssue[]): void {
    for (const l of state.table.lines) {
      if (l.done !== undefined) continue;
      const days = state.table.day - l.day;
      const most = l.weight >= TABLE.urgent ? URGENT_LINE_DAYS : LINE_DAYS;
      if (days >= most && this.once(`lies ${l.day} ${l.key}`))
        out.push({
          kind: 'card-lies',
          id: 0,
          text: `${l.key} has lain on the card for ${days} days: ${l.text}`,
        });
    }
  }

  /** lane-empty: a Village whose card has had nothing in a lane for days, when the lane was the town's to fill. */
  private lanes(state: WorldState, out: HealthIssue[]): void {
    const day = dayIndex(state.tick);
    if (hourOf(state.tick) !== LANE_HOUR || day === this.laneDay || state.table.day < 0) return;
    this.laneDay = day;
    if (!rankAtLeast(state, 'village')) return this.empty.clear();
    // On the morning after a walk a lane may be what was noticed on it, and nothing where nothing was.
    const walked = state.table.lines.some((l) => l.key.startsWith('walk:'));
    for (const lane of TABLE_LANES) {
      const ours = !walked || TABLE.afterWalk.includes(lane);
      const n = !ours || state.table.lines.some((l) => l.lane === lane) ? 0 : (this.empty.get(lane) ?? 0) + 1;
      this.empty.set(lane, n);
      if (n === EMPTY_LANE_DAYS)
        out.push({ kind: 'lane-empty', id: 0, text: `nothing in the ${lane} lane for ${n} days running` });
    }
  }

  /** riddle-unopened and riddle-astray: one nobody will ever hear of, and somebody still out on it by day. */
  private riddle(state: WorldState, out: HealthIssue[]): void {
    const r = state.riddle.now;
    if (!r) return;
    const day = dayIndex(state.tick);
    // A storm, wolves or a raid keep anybody in. Three nights of nothing to do it to, or no way there, are
    // a riddle that was never going to be one.
    const idle = r.been.filter((b) => b.skipped && b.skipped !== 'weather' && b.skipped !== 'trouble');
    if (r.opened < 0 && idle.length >= IDLE_NIGHTS && this.once(`unopened ${r.season}`)) {
      const why = idle.map((b) => b.skipped).join(', ');
      out.push({
        kind: 'riddle-unopened',
        id: r.culprit,
        text: `${r.id} was picked and nobody has seen it in ${r.been.length} nights: ${why}`,
      });
    }
    if (r.out && hourOf(state.tick) >= IN_BY && hourOf(state.tick) < 12 && this.once(`astray ${day}`))
      out.push({
        kind: 'riddle-astray',
        id: r.culprit,
        text: `${r.id}: still out on it at ${IN_BY} in the morning`,
      });
  }

  /** undertaking-lost: past saving before anybody has had a day to see to it. */
  private undertakings(state: WorldState, out: HealthIssue[]): void {
    const s = state.hand.season;
    if (s && dayIndex(state.tick) <= s.laid + 1)
      for (const u of s.cards)
        if (u.broken && this.once(`lost ${s.season} ${u.card}`))
          out.push({
            kind: 'undertaking-lost',
            id: 0,
            text: `${u.card} could not be kept from its first day`,
          });
    const d = state.hand.draft;
    if (d && state.tick > closesAt(d) + TICKS_PER_HOUR && this.once(`draft ${d.season}`))
      out.push({
        kind: 'draft-stuck',
        id: 0,
        text: `the hand of season ${d.season} is still on the table past its noon`,
      });
  }

  /** petition-nobody: it went up today, and somebody it is said to come from does not live here. */
  private petition(state: WorldState, out: HealthIssue[]): void {
    const m = state.meeting.now;
    if (!m || m.posted !== dayIndex(state.tick)) return;
    for (const s of m.sides)
      if (!findById(state.residents, s.by) && this.once(`petition ${m.season} ${s.by}`))
        out.push({
          kind: 'petition-nobody',
          id: s.by,
          text: `${m.petition} is ${s.name}'s, who is not in town`,
        });
  }

  /** memory-lost: forgotten at six with somewhere to sit still there, within reach of the very spot. */
  private memories(state: WorldState, out: HealthIssue[]): void {
    const k = state.keepsakes;
    if (k.lost > this.lost) {
      const waits = new Set(k.orphans.map((o) => o.tile));
      const kept = new Set(state.places.flatMap((p) => (p.memories ?? []).map((m) => m.tile)));
      for (const o of this.orphans) {
        if (waits.has(o.tile) || kept.has(o.tile)) continue;
        const by = state.decor.find(
          (d) => (content.decorById.get(d.def)?.seats ?? 0) > 0 && !d.festival && near(d, o.tile),
        );
        if (by)
          out.push({
            kind: 'memory-lost',
            id: by.id,
            text: `${o.memories.length} memories of ${o.from} are gone with a ${by.def} standing on the spot`,
          });
      }
    }
    this.lost = k.lost;
    this.orphans = k.orphans.map((o) => ({ ...o, memories: [...o.memories] }));
  }

  /** walk-endless: out when everybody is in bed, or the next day. */
  private walk(state: WorldState, out: HealthIssue[]): void {
    const w = state.walk.now;
    if (!w || w.stage === 'way') return;
    const late = hourOf(state.tick) >= HOME_BY || dayIndex(state.tick) !== w.day;
    if (late && this.once(`walk ${w.day}`))
      out.push({ kind: 'walk-endless', id: 0, text: `the walk of day ${w.day} is still out` });
  }

  /** act-shut: its moment has come and there has not been an hour since when it could be begun. */
  private acts(state: WorldState, live: Set<string>, out: HealthIssue[]): void {
    for (const [id] of state.duets.ready) {
      const act = actById.get(id);
      if (!act || isOpen(state, act)) continue;
      if (this.waited(state, live, `act ${id}`, SHUT_ACT_DAYS * TICKS_PER_DAY) && this.once(`act ${id}`))
        out.push({
          kind: 'act-shut',
          id: 0,
          text: `${id} has waited ${SHUT_ACT_DAYS} days with no hour to begin it in`,
        });
    }
  }

  /** stand-in-gone: somebody lends a hand who does not live here. */
  private standsIn(state: WorldState, live: Set<string>, out: HealthIssue[]): void {
    const at: [string, number | undefined][] = [
      [
        'the hand',
        state.hand.draft?.lent.length || state.hand.draft?.sits.includes(-1) ? state.hand.draft.helper : 0,
      ],
      ['the walk', state.walk.now?.companion],
      ['what takes two', state.duets.now?.hands.includes(-1) ? state.duets.now.helper : 0],
    ];
    for (const [where, id] of at) {
      if (!id || findById(state.residents, id)) continue;
      const key = `stands in ${where} ${id}`;
      if (this.waited(state, live, key, TICKS_PER_HOUR) && this.once(key))
        out.push({ kind: 'stand-in-gone', id, text: `whoever stands in at ${where} has left town` });
    }
  }

  /** turn-cut-off: a building the town could walk to before the valley's night, and cannot after it. */
  private valley(state: WorldState, out: HealthIssue[]): void {
    const day = dayIndex(state.tick);
    const hour = hourOf(state.tick);
    if (hour === 22) {
      const due = state.wilds.moves.find((m) => m.standing === 'foretold' && m.due === day + 1);
      if (due) this.before = { due: day + 1, reached: reached(state) };
    }
    if (!this.before || day !== this.before.due || hour < 6) return;
    const { due, reached: was } = this.before;
    this.before = null;
    const did = state.wilds.moves.filter((m) => m.due === due && m.standing === 'made').map((m) => m.turn);
    const now = reached(state);
    for (const id of was) {
      const b = findById(state.buildings, id);
      if (b && !now.has(id))
        out.push({
          kind: 'turn-cut-off',
          id,
          text: `${b.def} #${id}: nobody can walk to it since the valley took its turn (${did.join(', ') || 'none made'})`,
        });
    }
  }
}

function near(d: { fx: number; fz: number }, tile: number): boolean {
  const x = Math.floor(d.fx / TILE_FP) - (tile % S);
  const z = Math.floor(d.fz / TILE_FP) - Math.floor(tile / S);
  return Math.max(Math.abs(x), Math.abs(z)) <= KEEPSAKES.hold;
}

function reached(state: WorldState): Set<number> {
  return new Set(state.buildings.filter((b) => townReachesDoor(state, b)).map((b) => b.id));
}
