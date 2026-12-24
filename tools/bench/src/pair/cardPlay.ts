// The card on the table as the two of them play it (docs/spec/23-two-at-the-table.md, 1): after breakfast
// and again in the afternoon each looks at the lines of their own lane, and whoever is free at the one for
// both, and does the plainest thing that would do it (`cardFollower.ts`). What is not to do with building
// (the draft, the meeting, the riddle, what takes two) is done at the table by its own player.
import { TABLE } from '@qoti/content';
import { MAP_SIZE, PENNIES_PER_COIN, pondBlocked, type TableLine } from '@qoti/sim';
import { Water } from '../../../../packages/sim/src/map/layers';
import { doorFront } from '../../../../packages/sim/src/rules/reach';
import { homes, manhattan } from '../../../../packages/sim/src/systems/hand/measure';
import { soloValley } from '../../../../packages/sim/src/systems/guide/tasks';
import { askSources } from '../../../../packages/sim/src/systems/table/asks';
import type { Seat } from './company';
import type { Table } from './table';

/** The hours they look at it. */
const LOOKS = [8, 15] as const;
/** Coins two people keep in the purse before they buy anything to look at: the town has to eat and build. */
const PURSE = 20;
/** Lines that are played at the table and not built in the town. */
const AT_THE_TABLE: ReadonlySet<string> = new Set(['duets', 'hand', 'meeting', 'riddle']);

/** What a line may not say: a gap nobody filled, a raised voice, and two people where only one lives. */
const WRONG = /[{}\u2013\u2014!]|undefined|NaN/;
const TWO = /both of you|two of you|one of you|between you/;

const source = (key: string): string => key.slice(0, key.indexOf(':'));

export class CardPlay {
  private readonly met = new Map<string, { day: number; done: boolean; tried: string | null }>();
  private dealt = -1;

  constructor(private readonly t: Table) {}

  hour(): void {
    this.read();
    const { hour } = this.t.now;
    if ((LOOKS as readonly number[]).includes(hour)) this.play();
  }

  /** What lies there now, for the diary: what was dealt, what was stamped and by whom. */
  private read(): void {
    const t = this.t;
    const table = t.w.table;
    if (table.day !== this.dealt) {
      this.dealt = table.day;
      t.note('card.lines', String(table.lines.length));
      const walked = table.lines.some((l) => source(l.key) === 'walk');
      t.note('card.morning', walked ? 'what was noticed' : 'the town’s own');
      t.note('card.for-both', table.lines.some((l) => l.lane === 'both') ? 'a line' : 'nothing');
      if (walked) this.hidden();
      else
        for (const lane of ['hearth', 'ledger', 'both'] as const)
          if (!table.lines.some((l) => l.lane === lane)) t.note('card.empty-lane', lane);
    }
    for (const l of table.lines) {
      const key = `${l.day} ${l.key}`;
      let m = this.met.get(key);
      if (!m) {
        m = { day: l.day, done: false, tried: null };
        this.met.set(key, m);
        t.note('card.dealt', source(l.key));
        this.reads(l);
        t.note(`card.lane.${l.lane}`, source(l.key));
      }
      if (l.done !== undefined && !m.done) {
        m.done = true;
        t.note('card.stamped', source(l.key));
        t.note('card.by', l.by?.length ? 'a seat' : 'the town');
      }
      if (l.done === undefined && l.weight < TABLE.urgent && t.w.table.day - l.day >= 7)
        t.flag('card-lies', `${l.key} has lain since day ${l.day}`);
    }
  }

  /** Whether a line says what it should, with the names this town has, to whoever lives here. */
  private reads(l: TableLine): void {
    const solo = soloValley(this.t.w);
    for (const [said, most] of [
      [l.text, TABLE.most],
      [l.closes, TABLE.mostCloses],
    ] as const)
      if (said.length > most || WRONG.test(said) || (solo && TWO.test(said)))
        this.t.flag('card-words', `${l.key}, ${said.length} letters: ${said}`);
  }

  /** What the town would have asked of both of them on a morning that is the walk's: nobody sees it. */
  private hidden(): void {
    const t = this.t;
    if (t.w.table.lines.some((l) => l.lane === 'both')) return;
    const most = askSources
      .flatMap((s) => s.asks(t.w))
      .filter((a) => a.lane === 'both' && !t.w.table.aside.some(([k]) => k === a.key))
      .sort((a, b) => b.weight - a.weight)[0];
    if (most) t.note('card.hidden', `${source(most.key)} (${Math.floor(most.weight / 20) * 20} and up)`);
  }

  private play(): void {
    const t = this.t;
    const who = t.players();
    if (who.length === 0) return;
    if (!t.w.guide.over) this.pond(who[0]!);
    for (const l of [...t.w.table.lines]) {
      if (l.done !== undefined || AT_THE_TABLE.has(source(l.key))) continue;
      const seat = this.whose(l, who);
      if (seat === null) continue;
      // Neither of them buys a flower bed with the last of the housekeeping: that can wait a day.
      if (l.take && l.weight < TABLE.urgent && t.w.economy.treasury < PURSE * PENNIES_PER_COIN) {
        t.note('card.purse', this.kindOf(l));
        continue;
      }
      const did = t.follower.follow(l);
      const m = this.met.get(`${l.day} ${l.key}`);
      if (m && did) m.tried = did;
      const what = this.kindOf(l);
      t.note(did ? 'card.did' : 'card.could-not', `${what}: ${did ?? t.follower.mostly}`);
    }
  }

  /**
   * While the first days guide is open its list is their card, and the builder under them (the autoplayer)
   * does all of that list by itself but the pond: four tiles, on the nearest good ground to somebody's door.
   */
  private pond(seat: Seat): void {
    const t = this.t;
    const { w } = t;
    const doors = homes(w).map((h) => h.door);
    if (t.now.day < 2 || doors.length === 0 || w.map.water.includes(Water.pond)) return;
    const steps = w.buildings.map(doorFront);
    let best: [number, number][] | null = null;
    let least = Infinity;
    for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) {
      const by = Math.min(...doors.map((d) => manhattan(d, i)));
      if (by >= least || by < 3 || steps.some((d) => manhattan(d, i) < 3)) continue;
      const [x, z] = [i % MAP_SIZE, Math.floor(i / MAP_SIZE)];
      const tiles = [0, 1].flatMap((a) => [0, 1].map((b): [number, number] => [x + a, z + b]));
      if (pondBlocked(w, tiles) !== null) continue;
      least = by;
      best = tiles;
    }
    if (best && t.send(seat, { t: 'terrain.pond', tiles: best })) t.note('guide.pond', `${least} steps off`);
  }

  /** The source of a line, and for what was noticed on a walk, the sight. */
  private kindOf(l: TableLine): string {
    const id = source(l.key);
    if (id !== 'walk') return id;
    return `walk ${this.t.w.walk.noticed.find((n) => `walk:${n.id}` === l.key)?.kind ?? ''}`;
  }

  /** Whose a line is: the seat of its lane, and the other's when there is only one of them to do it. */
  private whose(l: TableLine, who: readonly Seat[]): Seat | null {
    if (l.lane === 'both') return who[0]!;
    const mine = who.find((s) => this.t.company.lens(s) === l.lane);
    if (mine !== undefined) return mine;
    // Somebody who does what lies on the table does the other's share only when the other is not here.
    return this.t.here().length > who.length ? null : who[0]!;
  }

  /** Lines dealt that were never stamped, by source, with what was tried. */
  left(): { key: string; day: number; tried: string | null }[] {
    return [...this.met]
      .filter(([, m]) => !m.done)
      .map(([k, m]) => ({ key: k.slice(k.indexOf(' ') + 1), day: m.day, tried: m.tried }));
  }
}
