// Two people at the table (docs/spec/23-two-at-the-table.md), on top of the town the autoplayer builds: they
// follow the card and go out of an evening, by commands alone, and each knows what their own screen would
// show them. `company.ts` says who they are and when they are in; `diary.ts` keeps what they met.
import type { Pair as PairHooks } from '../advisors';
import type { Hamlet } from '../hamlet';
import { CardPlay } from './cardPlay';
import { companies, type CompanyId, type Seat } from './company';
import { Table } from './table';
import { Walking } from './walking';

export { COMPANIES, companies, type CompanyId } from './company';
export type { Flag } from './table';

/** The hour somebody comes in or goes, before the card is dealt. */
const COMES = 5;
const NAMES = ['Ada', 'Bo'] as const;
const COLORS = [0xd9822b, 0x2b8fd9] as const;

export class Pair implements PairHooks {
  table!: Table;
  card!: CardPlay;
  walking!: Walking;
  private hour = -1;

  constructor(readonly id: CompanyId) {}

  sitDown(h: Hamlet): void {
    const company = companies[this.id];
    this.table = new Table(h, company);
    this.card = new CardPlay(this.table);
    this.walking = new Walking(this.table);
    // The seat that sends a command is one that is here: with one of them away the other does both shares.
    h.handOf = (seat) => {
      const here = this.table.here();
      return here.length === 0 || here.includes(seat) ? seat : here[0]!;
    };
    this.comeAndGo();
    for (const seat of company.seats)
      this.table.send(seat, {
        t: 'seat.setProfile',
        name: NAMES[seat],
        color: COLORS[seat],
        lens: company.lens(seat),
      });
  }

  turn(): void {
    const { hour } = this.table.now;
    if (hour !== this.hour) {
      this.hour = hour;
      if (hour === COMES) this.comeAndGo();
      this.card.hour();
      this.walking.hour();
    }
    this.walking.turn();
  }

  /** Whoever is due in this morning comes in, and whoever is not goes. */
  private comeAndGo(): void {
    const t = this.table;
    const day = t.now.day;
    const here = t.company.here(day);
    for (const seat of t.company.seats) {
      const is = t.w.time.connected.includes(seat);
      if (here.includes(seat) && !is) t.send(here[0] as Seat, { t: 'sys.seatJoined', seat });
      if (!here.includes(seat) && is) t.send(here[0] as Seat, { t: 'sys.seatLeft', seat });
    }
  }
}
