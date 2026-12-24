// The season's riddle as the two of them puzzle at it (docs/spec/23-two-at-the-table.md, 4). Each goes and
// looks for what is new in their own half, where their own screen shows it: a slip in a book, a scrap of
// paper on the ground. Some they never find. What they have found they tell each other of an evening, and
// that is all they share. When it leaves one person they ask; when it leaves two and the season is getting
// on they guess. Then they lay their hands on telling it or keeping it, and do not always agree at once.
import { DAYS_PER_SEASON, type Riddle, type RiddleClue } from '@qoti/sim';
import type { Seat } from './company';
import type { Table } from './table';

/** The hours they go looking, and the hour they talk it over. */
const LOOKS = [8, 12, 18] as const;
const TALK = 19;

const dealt = (c: RiddleClue, day: number): boolean => c.from <= day && c.text !== '' && c.ref !== undefined;

export class Riddling {
  /** The one that is on, by its season, its kind and its first night: one that came to nothing makes way for another. */
  private on = '';
  private seen = false;
  /** The clues each of them has told the other of, by id, and who each has learned of by the other's telling. */
  private readonly told = new Set<number>();
  private ended = -1;
  /** Nights of the present riddle read so far, and the season of one that was picked and has not opened. */
  private nights = 0;
  private waiting = -1;

  constructor(private readonly t: Table) {}

  hour(): void {
    const t = this.t;
    const now = t.w.riddle.now;
    const { day, hour } = t.now;
    const on = now ? `${now.season} ${now.id} ${now.nights[0]}` : this.on;
    if (now && on !== this.on) {
      this.on = on;
      this.seen = false;
      this.nights = 0;
      this.told.clear();
      t.note('riddle.picked', now.id);
    }
    // One that goes away unopened came to nothing, and nobody will ever hear of it.
    if (this.waiting >= 0 && now?.season !== this.waiting) t.note('riddle.never-heard-of');
    this.waiting = now && now.opened < 0 ? now.season : -1;
    for (; now && this.nights < now.been.length; this.nights++) {
      const n = now.been[this.nights]!;
      if (n.skipped) t.note('riddle.night-missed', `${n.skipped} (${now.id})`);
    }
    if (!now || now.opened < 0) return;
    if (!this.seen) {
      this.seen = true;
      this.opens(now);
    }
    if (now.stage === 'settled' || now.stage === 'stopped') return this.over(now);
    if (now.stage === 'named') return this.choose(now, hour);
    if ((LOOKS as readonly number[]).includes(hour)) this.find(now, day, hour);
    if (hour === 7) this.askWrong(now, day);
    if (hour === TALK) {
      this.talk(now);
      this.ask(now, day);
    }
  }

  // --- Fair play --------------------------------------------------------------------------------------

  /** The morning its question goes up: can it be found out at all, and with any one clue missing? */
  private opens(r: Riddle): void {
    const t = this.t;
    t.note('riddle.opened', r.id);
    const last = (r.season + 1) * DAYS_PER_SEASON - 1;
    const coming = r.clues.filter((c) => c.from <= last);
    if (coming.length < r.clues.length) t.flag('riddle-late-clue', `${r.id}: a clue comes after its season`);
    const left = (clues: readonly RiddleClue[]): number[] =>
      r.suspects.filter((id) => clues.every((c) => c.leaves.includes(id)));
    if (!coming.every((c) => c.leaves.includes(r.culprit)))
      t.flag('riddle-lies', `${r.id}: a clue rules out whoever it is`);
    if (left(coming).length !== 1)
      t.flag('riddle-unfair', `${r.id}: all of it leaves ${left(coming).length}`);
    for (const c of coming)
      if (left(coming.filter((x) => x !== c)).length !== 1)
        t.flag('riddle-unfair', `${r.id}: without clue ${c.kind} it leaves more than one`);
    t.note('riddle.clues', String(r.clues.length));
  }

  // --- Looking, and telling ----------------------------------------------------------------------------

  /** What a seat's own screen has for it to find today. */
  private mine(r: Riddle, seat: Seat, day: number): RiddleClue[] {
    const halves = r.halves.filter(([s]) => s === seat).map(([, h]) => h);
    return r.clues.filter((c) => !c.found && dealt(c, day) && halves.includes(c.half));
  }

  private find(r: Riddle, day: number, hour: number): void {
    const t = this.t;
    for (const seat of t.players()) {
      if (t.manner(seat) === 'wrong') continue;
      for (const c of this.mine(r, seat, day)) {
        // One in nine is never found by anybody; of the rest two looks in three find it.
        if (t.roll('riddle-never', 9, r.season, c.id) === 0) continue;
        if (t.roll('riddle-finds', 3, day, c.id, hour) === 0) continue;
        const no = t.refused(seat, { t: 'riddle.find', clue: c.id });
        if (no !== null) t.flag('riddle-shut', `a clue that lies there cannot be picked up: ${no}`);
        else if (t.send(seat, { t: 'riddle.find', clue: c.id })) t.note('riddle.found', c.half);
      }
    }
  }

  /** What each knows by now: their own finds, what the other has told them, and what everybody asked said. */
  private knows(r: Riddle): RiddleClue[] {
    const t = this.t;
    const who = t.players();
    const found = r.clues.filter((c) => c.found);
    // One who is alone reads the other's half too, once it is brought in; two who play tell each other.
    const alone = t.here().length < 2;
    return found.filter((c) => {
      const holds = r.halves.find(([, h]) => h === c.half)?.[0];
      return alone || this.told.has(c.id) || (holds !== undefined && who.includes(holds as Seat));
    });
  }

  private talk(r: Riddle): void {
    if (this.t.players().length < 2) return;
    for (const c of r.clues) if (c.found) this.told.add(c.id);
  }

  private standing(r: Riddle): number[] {
    const known = this.knows(r);
    return r.suspects.filter(
      (id) => known.every((c) => c.leaves.includes(id)) && r.asked.every((a) => a.leaves.includes(id)),
    );
  }

  // --- Asking -----------------------------------------------------------------------------------------

  private ask(r: Riddle, day: number): void {
    const t = this.t;
    const who = t.players().filter((s) => t.manner(s) === 'plays');
    if (who.length === 0) return;
    const left = this.standing(r);
    const seat = who[day % who.length]!;
    for (const id of r.suspects)
      if (!left.includes(id) && !r.crossed.some(([s, x]) => s === seat && x === id))
        t.send(seat, { t: 'riddle.cross', who: id, on: true });
    const into = (day % DAYS_PER_SEASON) + 1;
    const sure = left.length === 1;
    // Two left and the season half gone, or any number left on its last two evenings: a guess costs nothing.
    if (!sure && !(left.length === 2 && into >= 4) && into < 5) return;
    const name = left[t.roll('riddle-guess', left.length, day)];
    if (name === undefined) return t.flag('riddle-nobody', `${r.id}: what is known leaves nobody at all`);
    this.name(r, seat, name, sure);
  }

  /** Somebody who gets everything wrong asks first thing, and whoever it cannot have been. */
  private askWrong(r: Riddle, day: number): void {
    const t = this.t;
    const seat = t.players().find((s) => t.manner(s) === 'wrong');
    if (seat === undefined || (day - r.opened) % 2 === 0) return;
    const not = r.suspects.filter((id) => id !== r.culprit && !r.asked.some((a) => a.who === id));
    if (not.length > 0) this.name(r, seat, not[t.roll('riddle-wrong', not.length, day)]!, false);
  }

  private name(r: Riddle, seat: Seat, who: number, sure: boolean): void {
    const t = this.t;
    const no = t.refused(seat, { t: 'riddle.name', who });
    if (no !== null) return t.note('riddle.not-asked', no);
    if (!t.send(seat, { t: 'riddle.name', who })) return;
    const right = t.w.riddle.now?.stage === 'named';
    t.note(right ? 'riddle.named' : 'riddle.wrong', sure ? 'sure' : 'a guess');
    if (sure && !right) t.flag('riddle-misled', `${r.id}: everything known pointed at the wrong person`);
    if (right) {
      t.note('riddle.named-on', `day ${(t.now.day % DAYS_PER_SEASON) + 1}`);
      t.note('riddle.named-by', t.whose([seat]));
    }
  }

  // --- The choice --------------------------------------------------------------------------------------

  private choose(r: Riddle, hour: number): void {
    const t = this.t;
    if (hour < 7) return;
    const who = t.players();
    const first = t.roll('riddle-choice', 2, r.season) === 0 ? 'tell' : 'keep';
    const argue = t.roll('riddle-argue', 3, r.season) === 0 && r.hands.length === 0;
    who.forEach((seat, i) => {
      if (t.w.riddle.now?.stage !== 'named') return;
      const answer = i === 1 && argue ? (first === 'tell' ? 'keep' : 'tell') : first;
      const had = t.w.riddle.now.hands.find(([s]) => s === seat)?.[1];
      if (had !== answer) t.send(seat, { t: 'riddle.settle', answer });
    });
  }

  private over(r: Riddle): void {
    if (this.ended === r.season) return;
    this.ended = r.season;
    const t = this.t;
    t.note(`riddle.${r.stage}`, r.stage === 'settled' ? (r.answer ?? '') : r.id);
    if (r.stage === 'stopped')
      t.note(
        'riddle.unsolved',
        `${r.id}: ${r.clues.filter((c) => c.found).length} of ${r.clues.length} found, ${r.asked.length} asked`,
      );
  }
}
