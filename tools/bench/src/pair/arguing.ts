// The town meeting as the two of them sit down to it (docs/spec/23-two-at-the-table.md, 5): each lays a hand
// on the side they were dealt to argue, and by the evening, or the next one, somebody has given in. One who
// gets everything wrong never agrees; one who ignores it all never comes.
import { DAYS_PER_SEASON, type Meeting } from '@qoti/sim';
import type { Seat } from './company';
import type { Table } from './table';

export class Arguing {
  private posted = '';
  private settled = 0;

  constructor(private readonly t: Table) {}

  hour(): void {
    const t = this.t;
    const m = t.w.meeting.now;
    if (t.w.meeting.settled.length > this.settled) {
      this.settled = t.w.meeting.settled.length;
      const row = t.w.meeting.settled[this.settled - 1]!;
      t.note('meeting.settled', row.id);
      t.note('meeting.settled-on', `day ${(row.day % DAYS_PER_SEASON) + 1}`);
      t.note('meeting.hands', row.lent ? `${t.whose(row.seats)} and a neighbor` : t.whose(row.seats));
    }
    if (!m) return;
    const key = `${m.season} ${m.petition}`;
    if (key !== this.posted) {
      this.posted = key;
      this.goesUp(m);
    }
    const { hour } = t.now;
    if (hour < 14 || hour > 21) return;
    for (const seat of t.players()) this.hand(m, seat, hour);
  }

  /** A petition is two people's, each with something to say for it. */
  private goesUp(m: Meeting): void {
    const t = this.t;
    t.note('meeting.posted', m.petition);
    if (m.again) t.note('meeting.again', `${m.petition} for the ${m.again.times + 1}. time`);
    for (const s of m.sides) {
      if (!t.w.residents.some((r) => r.id === s.by)) t.flag('meeting-nobody', `${m.petition}: ${s.name}`);
      if (s.facts.length < 3)
        t.flag('meeting-thin', `${m.petition}: ${s.facts.length} facts for ${s.custom}`);
    }
    if (m.sides[0].by === m.sides[1].by) t.flag('meeting-nobody', `${m.petition}: one person asks for both`);
    if (m.closes < m.opens) t.flag('meeting-shut', `${m.petition} closes before it opens`);
  }

  private hand(m: Meeting, seat: Seat, hour: number): void {
    const t = this.t;
    if (t.w.meeting.now !== m) return;
    // What they come round to, the two of them, by whoever argues better this season.
    const wins = t.roll('meeting-wins', 2, m.season) as 0 | 1;
    const mine = m.dealt.find(([s]) => s === seat)?.[1];
    const yields = hour >= 16 || t.now.day > m.opens;
    let side: 0 | 1 = mine === undefined || yields ? wins : mine;
    if (t.manner(seat) === 'wrong') {
      const theirs = m.hands.find(([s]) => s !== seat)?.[1];
      side = theirs === undefined ? 0 : theirs === 0 ? 1 : 0;
    }
    if (m.hands.find(([s]) => s === seat)?.[1] === side) return;
    const no = t.refused(seat, { t: 'meeting.hand', side });
    if (no !== null) return t.note('meeting.refused', no);
    t.send(seat, { t: 'meeting.hand', side });
  }
}
