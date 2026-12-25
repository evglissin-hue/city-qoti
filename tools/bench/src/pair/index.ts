// Two people at the table (docs/spec/23-two-at-the-table.md), on top of the town the autoplayer builds: they
// follow the card, go out of an evening, draft, argue, puzzle, and take the other end of what takes two, by
// commands alone, and each knows what their own screen would show them. `company.ts` says who they are and when they are in; `diary.ts` keeps what they met.
import { townEffect } from '../../../../packages/sim/src/systems/effects/api';
import { coldHomes } from '../../../../packages/sim/src/systems/hand/rules/pass-closed';
import type { Pair as PairHooks } from '../advisors';
import type { Hamlet } from '../hamlet';
import { Arguing } from './arguing';
import { CardPlay } from './cardPlay';
import { companies, type CompanyId, type Seat } from './company';
import { Drafting } from './drafting';
import { Duetting } from './duetting';
import { Riddling } from './riddling';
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
  drafting!: Drafting;
  arguing!: Arguing;
  riddling!: Riddling;
  duetting!: Duetting;
  /** The day index each thing first came: the end of the first days guide, a rank, a feature. */
  readonly marks = new Map<string, number>();
  private hour = -1;

  constructor(readonly id: CompanyId) {}

  sitDown(h: Hamlet): void {
    const company = companies[this.id];
    this.table = new Table(h, company);
    this.card = new CardPlay(this.table);
    this.walking = new Walking(this.table);
    this.drafting = new Drafting(this.table);
    this.arguing = new Arguing(this.table);
    this.riddling = new Riddling(this.table);
    this.duetting = new Duetting(this.table);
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
    const h = this.table.h;
    // What they hold the town back from they may still do themselves.
    h.holds = undefined;
    const { hour } = this.table.now;
    if (hour !== this.hour) {
      this.hour = hour;
      if (hour === COMES) this.comeAndGo();
      this.mark();
      if (hour === 23) this.cold();
      this.card.hour();
      this.drafting.hour();
      this.arguing.hour();
      this.riddling.hour();
      this.duetting.hour();
      this.walking.hour();
    }
    this.walking.turn();
    this.duetting.turn();
    h.holds = this.drafting.holding();
  }

  /** An evening with homes gone cold: what the season's cards and the town's customs had to do with it. */
  private cold(): void {
    const t = this.table;
    const n = coldHomes(t.w);
    if (n < 3) return;
    const wood = townEffect(t.w, 'firewood');
    const cards = (t.w.hand.season?.cards ?? []).map((u) => u.card).join(' + ') || 'no cards';
    t.note('town.cold', `${n > 9 ? 'ten homes and more' : 'a few homes'}, firewood ${wood}%, ${cards}`);
  }

  private mark(): void {
    const w = this.table.w;
    const { day } = this.table.now;
    const first = (what: string, is: boolean, on = day): void => {
      if (is && !this.marks.has(what)) this.marks.set(what, on);
    };
    first('guide over', w.guide.over);
    first('first card', w.table.day >= 0);
    first('walk letter', w.walk.told >= 0);
    first('village', w.charter.rank !== 'hamlet');
    first('town', w.charter.rank === 'town');
    for (const [f, on] of w.table.opened) first(f, true, on);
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
