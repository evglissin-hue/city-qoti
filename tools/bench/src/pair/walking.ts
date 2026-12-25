// The evening walk as the two of them take it (docs/spec/23-two-at-the-table.md, 3). At four, most days,
// one lays a way: past two or three places they like and on to a seat, or the usual one. At five or later
// one sets off and the other finds a coat, or comes after, or stays in. On the way each points at what
// their own screen shows them, which is what lies within a few steps of where they are, and no more than
// their three. They sit a while and go home, and now and then one of them goes home half way.
import { WALK } from '@qoti/content';
import { MAP_SIZE, walkStep, type Walk } from '@qoti/sim';
import { placeIndex } from '../../../../packages/sim/src/systems/places';
import type { Seat } from './company';
import type { Table } from './table';

const S = MAP_SIZE;
const steps = (a: number, b: number): number =>
  Math.abs((a % S) - (b % S)) + Math.abs(Math.floor(a / S) - Math.floor(b / S));

const ago = (days: number): string =>
  days <= 4 ? 'within four days' : days <= 12 ? 'within two seasons' : 'longer ago';

/** How far apart the stops of a way are, more or less. */
const STOP = [10, 34] as const;

export class Walking {
  /** The day a walk was last thought about, and what was decided of it. */
  private plan = { day: -1, going: false, at: 0, late: -1, home: -1 };
  /** Sights this seat has looked at and let be, on this walk. */
  private readonly passed = new Set<string>();
  /** What was noticed and still waits, by its id: the kind of it. */
  private readonly waits = new Map<number, string>();
  /** The day each thing was last noticed on, by what it is and about what. */
  private readonly before = new Map<string, number>();
  /** The walk under way as the pair last saw it. */
  private out: { day: number; steps: number; shown: Set<string>; sat: boolean } | null = null;

  constructor(private readonly t: Table) {}

  hour(): void {
    const { day, hour } = this.t.now;
    this.became();
    if (hour === WALK.layHour) this.lay(day);
    if (hour >= WALK.fromHour && this.plan.day === day && this.plan.going) this.setOff(hour);
  }

  /** What has become of what they noticed: put right, by whom, or let go, or over by itself. */
  private became(): void {
    const t = this.t;
    const now = new Map(t.w.walk.noticed.map((n) => [n.id, n]));
    for (const n of now.values()) {
      if (!n.done && !this.waits.has(n.id)) this.waits.set(n.id, n.kind);
      if (!n.done || !this.waits.delete(n.id)) continue;
      t.note(n.done.by.length > 0 ? 'walk.right' : 'walk.right-by-itself', n.kind);
      if (n.done.by.length > 0) t.note('walk.right-by', t.whose(n.done.by));
    }
    for (const [id, kind] of [...this.waits])
      if (!now.has(id)) {
        this.waits.delete(id);
        t.note('walk.let-go', kind);
      }
  }

  /** After every turn: what there is to see, who comes after, and what became of it. */
  turn(): void {
    const w = this.t.w.walk.now;
    if (!w || w.stage === 'way') {
      if (this.out) this.over();
      return;
    }
    this.out ??= { day: w.day, steps: w.way.length - 1, shown: new Set(), sat: false };
    if (w.stage === 'sat' && !this.out.sat) {
      this.out.sat = true;
      this.checkEnd(w);
    }
    this.look(w);
    this.comeAfter(w);
    this.goHome(w);
  }

  // --- Laying it -------------------------------------------------------------------------------------

  private lay(day: number): void {
    const t = this.t;
    // Nobody goes out with a lantern before anybody has said that one does.
    if (t.w.walk.told < 0) return;
    const who = t.players();
    // Four evenings in five they go, and never on a night to stay in (which nobody can see coming at four).
    const going = who.length > 0 && t.roll('walk', 5) > 0;
    this.plan = {
      day,
      going,
      at: WALK.fromHour + t.roll('walk-at', 3),
      // The other comes at once, or half way, or not at all.
      late: [0, 0, 0, 0, 0, 0, 1, 1, 2][t.roll('walk-late', 9)]!,
      home: t.roll('walk-home', 8) === 0 ? 20 + t.roll('walk-home-at', 40) : -1,
    };
    if (!going) return;
    if (t.roll('walk-usual', 3) === 0) {
      const no = t.refused(who[0]!, { t: 'walk.usual' });
      if (no === null && t.send(who[0]!, { t: 'walk.usual' })) return;
      t.note('walk.no-usual', String(no));
    }
    this.byPoints(who, day);
  }

  /** Two or three stops they like the look of, in turns, and then a seat. */
  private byPoints(who: readonly Seat[], day: number): void {
    const t = this.t;
    const w = t.w;
    const places = placeIndex(w)
      .places.filter((p) => p.source !== 'porch')
      .map((p) => p.tile);
    const doors = w.buildings.filter((b) => b.stage === 'built').map((b) => b.z * S + b.x);
    const spots = [...places, ...places, ...doors];
    if (spots.length === 0) return;
    let at = spots[t.roll('walk-from', spots.length)]!;
    let laid = 0;
    const want = 3 + t.roll('walk-stops', 3);
    for (let k = 0, tries = 0; k < want && tries < 24; tries++) {
      const last = k === want - 1;
      const from = last && places.length > 0 ? places : spots;
      const near = k === 0 ? [at] : from.filter((s) => steps(s, at) >= STOP[0] && steps(s, at) <= STOP[1]);
      const next = near.length > 0 ? near[t.roll('walk-stop', near.length, day, k, tries)]! : -1;
      if (next < 0) break;
      const seat = who[k % who.length]!;
      const cmd = { t: 'walk.point', x: next % S, z: Math.floor(next / S) } as const;
      const no = t.refused(seat, cmd);
      if (no !== null) {
        t.note('walk.refused', no);
        if (no === 'TOO_FAR' || no === 'TOO_MANY') break;
        continue;
      }
      if (!t.send(seat, cmd)) continue;
      at = next;
      laid++;
      k++;
    }
    if (laid < 2) t.note('walk.no-way');
  }

  // --- Out ---------------------------------------------------------------------------------------------

  private setOff(hour: number): void {
    const t = this.t;
    if (t.w.walk.now && t.w.walk.now.stage !== 'way') return;
    if (hour < this.plan.at) return;
    this.plan.going = false;
    const who = t.players();
    if (who.length === 0) return;
    const first = who[t.roll('walk-first', who.length)]!;
    const no = t.refused(first, { t: 'walk.setOff' });
    if (no !== null) return t.note('walk.stayed', no);
    this.passed.clear();
    if (!t.send(first, { t: 'walk.setOff' })) return;
    t.note('walk.off', t.w.walk.now?.companion !== undefined ? 'with company' : '');
    if (this.plan.late !== 0) return;
    for (const s of who) if (s !== first) t.send(s, { t: 'walk.join' });
  }

  private comeAfter(w: Walk): void {
    const t = this.t;
    if (this.plan.late !== 1 || w.day !== this.plan.day) return;
    if (walkStep(w, t.w.tick) < (w.way.length - 1) / 2) return;
    this.plan.late = 2;
    for (const s of t.players()) {
      if (w.walkers.some((x) => x.seat === s)) continue;
      const no = t.refused(s, { t: 'walk.join' });
      if (no !== null) t.flag('walk-shut-out', `seat ${s} could not come after: ${no}`);
      else t.send(s, { t: 'walk.join' });
    }
  }

  /** What a seat's own screen shows of what there is to notice: near enough, and nobody's yet. */
  private look(w: Walk): void {
    const t = this.t;
    const step = walkStep(w, t.w.tick);
    for (const s of w.sights) {
      if (Math.abs(s.at - step) > WALK.notice) continue;
      const key = `${s.kind}:${s.subject}`;
      if (this.out && !this.out.shown.has(key)) {
        this.out.shown.add(key);
        t.note('walk.sight', s.kind);
      }
      for (const { seat } of w.walkers) {
        if (seat > 1 || t.manner(seat as Seat) === 'ignores') continue;
        if (this.passed.has(`${seat} ${key}`)) continue;
        // One in four is let go by, as one does; and the two do not reach for the same one at once.
        if (t.roll('walk-eye', 4, w.day, s.tile, seat) === 0) {
          this.passed.add(`${seat} ${key}`);
          continue;
        }
        const cmd = { t: 'walk.notice', kind: s.kind, tile: s.tile } as const;
        const no = t.refused(seat as Seat, cmd);
        if (no === 'HAD_YOURS' || no === 'NOT_FOUND') this.passed.add(`${seat} ${key}`);
        if (no !== null || !t.send(seat as Seat, cmd)) continue;
        t.note('walk.noticed', s.kind);
        t.note('walk.noticed-by', t.whose([seat]));
        const last = this.before.get(key);
        if (last !== undefined) t.note('walk.seen-before', `${s.kind} ${ago(w.day - last)}`);
        this.before.set(key, w.day);
      }
    }
  }

  private goHome(w: Walk): void {
    const t = this.t;
    const step = walkStep(w, t.w.tick);
    const early = this.plan.home >= 0 && w.day === this.plan.day && step >= this.plan.home;
    // They sit for a while at the end of it: an hour or so, by the clock of the town.
    const sat = w.stage === 'sat' && t.w.tick - w.sat > 60 + t.roll('walk-sits', 200, w.day);
    if (!early && !sat) return;
    for (const { seat } of [...w.walkers]) {
      const no = t.refused(seat as Seat, { t: 'walk.leave' });
      if (no !== null) t.flag('walk-kept', `seat ${seat} could not go home: ${no}`);
      else t.send(seat as Seat, { t: 'walk.leave' });
    }
    if (t.w.walk.now && t.w.walk.now.stage !== 'way') t.flag('walk-kept', 'both went home and it goes on');
  }

  /** The end of a way is somewhere two people can stand, and the seat they were promised is there. */
  private checkEnd(w: Walk): void {
    const t = this.t;
    const end = w.way[w.way.length - 1]!;
    const m = t.w.map;
    if (m.occupant[end] || (m.water[end] && !m.road[end]))
      t.flag('walk-into-wall', `it ended on ${end % S},${Math.floor(end / S)}`);
    if (w.seat !== undefined && !t.w.decor.some((d) => d.id === w.seat))
      t.flag('walk-no-seat', `the seat at the end of it is gone`);
    t.note('walk.end', w.end === undefined ? 'standing' : 'a seat');
  }

  private over(): void {
    const t = this.t;
    const o = this.out!;
    this.out = null;
    const last = t.w.walk.last;
    if (!last || last.day !== o.day) return t.note('walk.over', 'no walk at all');
    t.note('walk.over', last.why);
    t.note('walk.shown', String(o.shown.size));
    t.note('walk.length', String(last.way.length - 1));
    if (last.lap) t.note('walk.lap');
    if (o.shown.size === 0) t.note('walk.nothing');
  }
}
