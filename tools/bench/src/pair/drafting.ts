// A hand of undertakings as the two of them play it (docs/spec/23-two-at-the-table.md, 6): each keeps what
// is to their own taste and passes the rest, lays one down, and through the season does what the two cards
// say (`undertakingsHands.ts`), twice a day. Neither sees the other's cards; neither says what they laid.
import { content, undertakingById } from '@qoti/content';
import { DAYS_PER_SEASON, type Command, type Draft } from '@qoti/sim';
import { Hands } from '../undertakingsHands';
import type { Seat } from './company';
import type { Table } from './table';

/** The hours they see to it. */
const VISITS = [7, 15] as const;
/** The cards that are about holding back: nothing is built that can wait until the season is out. */
const THRIFTY: ReadonlySet<string> = new Set(['honest-pound', 'nothing-bought-in', 'tools-down']);

/** Whether somebody holding back would leave it: a project, more land, any building that feeds and warms nobody. */
function canWait(cmd: Command): boolean {
  if (cmd.t === 'project.start' || cmd.t === 'zone.paint') return true;
  return (
    cmd.t === 'build.place' &&
    content.buildingById.get(cmd.def)?.category !== 'production' &&
    cmd.def !== 'well'
  );
}

export class Drafting {
  private readonly hands: Hands;
  private dealt = -1;
  private laid = -1;
  private judged = -1;

  constructor(private readonly t: Table) {
    this.hands = new Hands(t.h, (cmd: Command) => {
      const seat = t.players()[0];
      return seat !== undefined && t.refused(seat, cmd) === null && t.send(seat, cmd);
    });
  }

  hour(): void {
    const t = this.t;
    const { day, hour } = t.now;
    const d = t.w.hand.draft;
    if (d) {
      if (d.season !== this.dealt) {
        this.dealt = d.season;
        t.note('hand.dealt');
      }
      if (hour >= 7 && hour < 23) this.play(d, hour);
    }
    const s = t.w.hand.season;
    // The morning after a season is judged, whatever its cards had them move on the trade page goes back.
    if (hour === VISITS[0] && this.judged === this.laid && t.players().length > 0) this.hands.putBack();
    if (!s) return;
    if (s.season !== this.laid) {
      this.laid = s.season;
      t.note('hand.laid', s.pairing ? `a pairing, ${s.pairing}` : 'two of their own');
      t.note('hand.laid-on', `day ${(s.laid % DAYS_PER_SEASON) + 1}`);
      for (const u of s.cards) t.note('hand.card', u.card);
    }
    if (s.cards.every((u) => u.kept !== undefined)) {
      if (this.judged === s.season) return;
      this.judged = s.season;
      for (const u of s.cards)
        t.note(
          u.kept ? 'hand.kept' : 'hand.missed',
          `${u.card} ${u.value}/${u.target}${u.broken ? ' broken' : ''}`,
        );
      return;
    }
    const doers = t.players().filter((seat) => t.manner(seat) === 'plays');
    if (doers.length === 0 || !(VISITS as readonly number[]).includes(hour)) return;
    for (const u of s.cards) this.hands.help(u, (day % DAYS_PER_SEASON) + 1, hour > 12);
  }

  /**
   * What they would not have the town do meanwhile, or nothing: the trade page stays as the cards have had them
   * set it, and a season of holding back is one. (The autoplayer runs the town beside them and has read no card.)
   */
  holding(): ((cmd: Command) => boolean) | undefined {
    const t = this.t;
    if (!t.players().some((seat) => t.manner(seat) === 'plays')) return undefined;
    const on = (t.w.hand.season?.cards ?? []).filter((u) => u.kept === undefined && !u.broken);
    if (on.length === 0) return undefined;
    const thrifty = on.some((u) => THRIFTY.has(u.card));
    return (cmd) => this.hands.keeps(cmd) || (thrifty && canWait(cmd));
  }

  /** As much of the hand as can be played now: the whole of it when both are at the table. */
  private play(d: Draft, hour: number): void {
    const t = this.t;
    for (let round = 0; round < 8 && t.w.hand.draft === d; round++) {
      let any = false;
      for (const seat of t.players()) any = this.turn(d, seat) || any;
      if (!any) break;
    }
    // With the other one away, whoever is here asks somebody to the empty chair by the afternoon, or waits.
    if (t.w.hand.draft !== d || hour < 14 || t.roll('hand-asks', 2, d.season) === 0) return;
    const seat = t.players()[0];
    if (seat !== undefined && t.refused(seat, { t: 'hand.sit' }) === null) {
      t.send(seat, { t: 'hand.sit' });
      t.note('hand.sat-in');
    }
  }

  /** One choice of one seat, if there is one to make. */
  private turn(d: Draft, seat: Seat): boolean {
    const t = this.t;
    if (!d.sits.includes(seat)) return false;
    const side = d.sits.indexOf(seat) as 0 | 1;
    if (d.picked[side] !== null) return false;
    const cards = d.round === 4 ? d.kept[side] : d.hands[side];
    const card = this.likes(seat, cards, d.season);
    if (card === undefined) return false;
    const cmd: Command = d.round === 4 ? { t: 'hand.lay', card } : { t: 'hand.keep', card };
    const no = t.refused(seat, cmd);
    if (no !== null) {
      t.flag('hand-stuck', `seat ${seat} cannot play ${card} in round ${d.round}: ${no}`);
      return false;
    }
    return t.send(seat, cmd);
  }

  /** Whose taste is whose: their own lane's first, then as the seed has it; and one who plays badly takes the last. */
  private likes(seat: Seat, cards: readonly string[], season: number): string | undefined {
    const t = this.t;
    const lane = t.company.lens(seat);
    const order = cards
      .map((c, i) => ({
        c,
        w: t.roll('hand-likes', 100, season, seat, i) + (undertakingById.get(c)?.lane === lane ? 25 : 0),
      }))
      .sort((a, b) => b.w - a.w || (a.c < b.c ? -1 : 1));
    return (t.manner(seat) === 'wrong' ? order[order.length - 1] : order[0])?.c;
  }
}
