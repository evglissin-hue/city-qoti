// The things that take two, as the two of them come by them (docs/spec/23-two-at-the-table.md, 8): they see
// the invitation, and in a day or two, in its hours, one takes hold of it and the other the other end. With
// the other one away they would rather wait for them, and a founder alone asks whoever is offered. A wire
// lies between the two: what a hand does is judged a few counts after it did it.
import { duets as acts } from '@qoti/content';
import { DAYS_PER_SEASON, type Duet } from '@qoti/sim';
import { actById } from '../../../../packages/sim/src/systems/duets/acts';
import type { Seat } from './company';
import { handDoes, type HandIndex } from './duetHands';
import type { Table } from './table';

/** Counts a hand's word is on the wire. */
const WIRE = 2;
/** Counts after which two people have had enough of a thing that does not come off: three minutes. */
const ENOUGH = 1800;
/** Days a founder waits for the other to come to it before a neighbor is asked. */
const PATIENCE = 5;

export class Duetting {
  private readonly came = new Set<string>();
  private readonly put = new Map<string, number>();
  private done = 0;
  private wire: { at: number; seat: Seat; n: number; count: number }[] = [];
  /** The count a hand last did something on: nobody does two things in one tenth of a second. */
  private last: [number, number] = [-9, -9];

  constructor(private readonly t: Table) {}

  hour(): void {
    const t = this.t;
    const { day } = t.now;
    const s = t.w.duets;
    for (const [act, on] of s.ready)
      if (!this.came.has(act)) {
        this.came.add(act);
        t.note('duet.came', act);
        t.note('duet.came-in', `${act} in season ${Math.floor(on / DAYS_PER_SEASON) + 1}`);
      }
    while (this.done < s.done.length) {
      const d = s.done[this.done++]!;
      t.note('duet.done', d.act);
      t.note('duet.hands', d.helper ? `${t.whose(d.seats)} and a neighbor` : t.whose(d.seats));
      t.note('duet.took', `${d.act} ${Math.round(d.took / 10)} s, ${d.missed} missed`);
      if (!d.plaque) t.flag('duet-no-plate', `${d.act} left no plate`);
    }
    if (s.now) return this.takeUp(s.now);
    for (const [act, on] of s.ready) if (this.tryOne(act, on, day)) return;
  }

  /** Whoever left it hanging: the other end is taken up, or it is let go. */
  private takeUp(d: Duet): void {
    const t = this.t;
    if (d.count >= 0) return;
    for (const seat of t.players())
      if (!d.hands.includes(seat) && t.refused(seat, { t: 'duet.join' }) === null)
        t.send(seat, { t: 'duet.join' });
  }

  private tryOne(act: string, on: number, day: number): boolean {
    const t = this.t;
    const who = t.players();
    if (who.length === 0 || day <= on || t.roll('duet-tonight', 2, day, act.length) === 0) return false;
    const since = this.put.get(act);
    if (since !== undefined && day < since + 2) return false;
    const [first, second] = who;
    const two = second !== undefined;
    const both = t.company.seats.length > 1;
    // A pair with one away waits for them a while, unless the moment will not (the frame goes up without them);
    // one whose partner never comes to it asks a neighbor in the end.
    const waits = actById.get(act)?.passing ? 0 : PATIENCE;
    const helper = !two && (!both || day > on + waits);
    if (!two && !helper) return false;
    const cmd = { t: 'duet.begin', act, ...(helper && { helper: true }) } as const;
    const no = t.refused(first!, cmd);
    if (no !== null) {
      if (no !== 'NOT_YET') t.note('duet.refused', `${act} ${no}`);
      return false;
    }
    if (!t.send(first!, cmd)) return false;
    if (two) {
      const not = t.refused(second, { t: 'duet.join' });
      if (not !== null) t.flag('duet-shut-out', `${act}: the other end was refused: ${not}`);
      else t.send(second, { t: 'duet.join' });
    }
    this.wire = [];
    this.last = [-9, -9];
    t.note('duet.begun', `${act}${helper ? ' with a neighbor' : ''}`);
    return true;
  }

  /** After every turn, while one is on. */
  turn(): void {
    const t = this.t;
    const d = t.w.duets.now;
    if (!d || d.count < 0) return;
    if (d.count > ENOUGH) {
      const seat = d.hands.find((h): h is Seat => h === 0 || h === 1);
      if (seat !== undefined && t.send(seat, { t: 'duet.stop' })) {
        this.put.set(d.act, t.now.day);
        t.note('duet.given-up', d.act);
        if (t.players().every((s) => t.manner(s) === 'plays'))
          t.flag('duet-endless', `${d.act}: ${d.missed} missed in three minutes, ${d.beat} of ${d.beats}`);
      }
      return;
    }
    for (const hand of [0, 1] as HandIndex[]) {
      const seat = d.hands[hand];
      if (seat !== 0 && seat !== 1) continue;
      if (d.count < this.last[hand] + 2) continue;
      const n = handDoes(d, {
        hand,
        wrong: t.manner(seat) === 'wrong',
        dice: (name, sides, a = 0, b = 0, c = 0) => t.roll(`duet-${d.act}-${name}`, sides, a, b, c),
      });
      if (n === null || this.wire.some((x) => x.seat === seat)) continue;
      this.last[hand] = d.count;
      this.wire.push({ at: t.w.lastTurn + (hand === 0 ? 0 : WIRE), seat, n, count: d.count });
    }
    const due = this.wire.filter((x) => x.at <= t.w.lastTurn);
    if (due.length === 0) return;
    this.wire = this.wire.filter((x) => x.at > t.w.lastTurn);
    for (const x of due) {
      const cmd = { t: 'duet.act', n: x.n, at: x.count } as const;
      if (t.refused(x.seat, cmd) === null) t.send(x.seat, cmd);
    }
  }

  /** The acts whose moment never came. */
  never(): string[] {
    const s = this.t.w.duets;
    return acts
      .map((a) => a.id)
      .filter(
        (id) => !s.done.some((d) => d.act === id) && !s.ready.some(([r]) => r === id) && !this.came.has(id),
      );
  }
}
