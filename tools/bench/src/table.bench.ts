// What everything the two of them play together costs the simulation (docs/spec/23-two-at-the-table.md): the
// eight systems of the table, timed where they run in the pipeline.
// - city: an evening, a night and a morning with 2,000 residents: the evening the season's riddle is looked
//   for, and the morning the undertakings, the petition and the card are all dealt.
// - commands: what a command costs over what it does (the card and the valley look at each one that lands).
// - town, village: a season of a valley as its players saved it, with two at the table who play all of it
//   (pair/), against a day of the same valley with nobody there.
// Held: what an hour costs with all eight together, and the heaviest tick of all eight, which is the
// simulation's own ("Sim tick", docs/spec/22-quality.md). Six in the morning has a budget to itself: that is
// one tick a day when everything is dealt, and on the first of a season every undertaking there is asks the
// town its question. Every valley is played through twice, and a tick counts at the lesser of its two
// readings (`clocked`). A line is one entry in `TABLE_SCENES`, by id.
import {
  createTickCtx,
  DAYS_PER_SEASON,
  deserialize,
  executeCommand,
  MAP_SIZE,
  pipeline,
  runTick,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Command,
  type System,
  type WorldState,
} from '@qoti/sim';
import { readFileSync } from 'node:fs';
import { dailyOffset, hourOf } from '../../../packages/sim/src/systems/economy/time';
import { tableAfter } from '../../../packages/sim/src/systems/table';
import { answersAfter } from '../../../packages/sim/src/systems/wilds/night';
import { autoplay } from './autoplay';
import { held, type Held } from './budget';
import { dress } from './evening.bench';
import { Pair } from './pair';
import { flatTown } from './residents';

export const TABLE_BUDGET = {
  /** All eight together, in ms an in-game hour, while two people play all of it. */
  villageHourMs: 3,
  townHourMs: 6,
  /** With nobody at the table: the card is dealt all the same, and the town's own things are looked at. */
  villageAsleepMs: 1.5,
  townAsleepMs: 4,
  /** The heaviest tick of all eight at any hour but the deal's: the simulation's own worst. */
  tickMs: 12,
  /** In a city, the first look for the season's riddle, once a season; every other tick is inside `tickMs`. */
  cityTickMs: 25,
  /** The tick at six in the morning, when everything is dealt: a village's, a town's, a city's. */
  villageDealMs: 25,
  townDealMs: 40,
  cityDealMs: 200,
  /** What is looked at after every command, on top of what the command does. */
  commandMs: 0.1,
};

/** In the order the pipeline has them. */
const TABLE_SYSTEMS: ReadonlySet<string> = new Set([
  'duets',
  'hand',
  'keepsakes',
  'meeting',
  'riddle',
  'table',
  'walk',
  'wilds',
]);

interface SceneResult {
  lines: string[];
  failures: string[];
  report: object;
}

export interface TableScene {
  id: string;
  label: string;
  run: () => SceneResult;
}

/** What each system's ticks came to, and the two heaviest ticks of all of them together. */
interface Clocked {
  ms: Map<string, number>;
  /** The deal at six in the morning, and any other tick: its ms, its hour and the dearest system in it. */
  deal: Heavy;
  other: Heavy;
}

interface Heavy {
  ms: number;
  hour: number;
  who: string;
}

const DEAL_HOUR = 6;

/** Times through for a heaviest tick. The same valley does the same work each time: what differs is the machine. */
const PASSES = 2;
/** A tick lighter than this is nobody's heaviest, in ms. */
const LIGHT = 1;

/**
 * Times the table's systems while `run` goes on, wherever they run; `run` may start the count afresh. `run`
 * begins from the beginning every time it is called, and is called `passes` times: a tick counts at the least
 * it took, so a stall of the machine's is not taken for the game's, and the hours are the lighter pass's.
 */
function clocked(run: (afresh: () => void) => void, passes = 1): Clocked {
  let ms = new Map<string, number>();
  let heavy = new Map<number, Heavy>();
  for (let pass = 0; pass < passes; pass++) {
    const one = timed(run);
    if (pass === 0 || total(one.ms) < total(ms)) ms = one.ms;
    if (pass === 0) heavy = one.heavy;
    else
      for (const [at, t] of heavy) {
        const again = one.heavy.get(at);
        if (!again) heavy.delete(at);
        else if (again.ms < t.ms) heavy.set(at, again);
      }
  }
  const out: Clocked = { ms, deal: { ms: 0, hour: 0, who: '' }, other: { ms: 0, hour: 0, who: '' } };
  for (const [at, t] of heavy) {
    const kind = t.hour === DEAL_HOUR && at % TICKS_PER_HOUR < 10 ? 'deal' : 'other';
    if (t.ms > out[kind].ms) out[kind] = t;
  }
  return out;
}

/** One time through: what each system came to, and every tick of all eight that is not a light one. */
function timed(run: (afresh: () => void) => void): { ms: Map<string, number>; heavy: Map<number, Heavy> } {
  const ms = new Map<string, number>();
  const heavy = new Map<number, Heavy>();
  let tick = { at: -1, ms: 0, most: 0, who: '' };
  const restore: (() => void)[] = [];
  for (const s of pipeline) {
    if (!TABLE_SYSTEMS.has(s.id)) continue;
    const own: System['tick'] = s.tick;
    s.tick = (state, ctx) => {
      const t0 = performance.now();
      own.call(s, state, ctx);
      const took = performance.now() - t0;
      ms.set(s.id, (ms.get(s.id) ?? 0) + took);
      if (state.tick !== tick.at) tick = { at: state.tick, ms: 0, most: 0, who: '' };
      tick.ms += took;
      if (took > tick.most) [tick.most, tick.who] = [took, s.id];
      if (tick.ms >= LIGHT) heavy.set(tick.at, { ms: tick.ms, hour: hourOf(tick.at), who: tick.who });
    };
    restore.push(() => {
      s.tick = own;
    });
  }
  try {
    run(() => {
      ms.clear();
      heavy.clear();
      tick = { at: -1, ms: 0, most: 0, who: '' };
    });
  } finally {
    for (const back of restore) back();
  }
  return { ms, heavy };
}

const total = (ms: ReadonlyMap<string, number>): number => [...ms.values()].reduce((a, b) => a + b, 0);
const sum = (c: Clocked): number => total(c.ms);
/** "riddle 0.41, table 0.22": each one's hour, the dearest first. */
const each = (c: Clocked, hours: number): string =>
  [...c.ms]
    .sort((a, b) => b[1] - a[1])
    .map(([id, ms]) => `${id} ${(ms / hours).toFixed(3)}`)
    .join(', ');

const FIXTURES = new URL('../../../apps/client/src/app/fixtures/', import.meta.url);
const saved = (name: string): WorldState => deserialize(readFileSync(new URL(`${name}.qoti`, FIXTURES)));

const failed = (list: readonly Held[]): string[] =>
  list.filter((h) => !h.pass).map((h) => `${h.label} ${h.readMs.toFixed(2)} ms${h.at}`);

/** A saved valley: a season with two at the table, and a day of it with nobody there. */
function played(name: string, file: string, hourMs: number, dealMs: number, asleepMs: number): SceneResult {
  const how = { village: true, together: true } as const;
  const hours = DAYS_PER_SEASON * 24;
  let people = 0;
  const awake = clocked(() => {
    const r = autoplay(file, DAYS_PER_SEASON, { ...how, from: saved(file), pair: new Pair('both') });
    people = r.hamlet.world.residents.length;
  }, PASSES);
  // The first day after a load works out what the town already knew: the second is a day like any other.
  const asleep = clocked((afresh) => {
    let days = 0;
    autoplay(file, 2, { ...how, from: saved(file), onDay: () => void (days++ === 0 && afresh()) });
  });
  const hour = held(`table ${name}, an hour`, sum(awake) / hours, hourMs);
  const still = held(`table ${name} asleep, an hour`, sum(asleep) / 24, asleepMs);
  const tick = held(`table ${name}, the heaviest tick`, awake.other.ms, TABLE_BUDGET.tickMs);
  const deal = held(`table ${name}, the deal`, awake.deal.ms, dealMs);
  return {
    lines: [
      `table ${name.padEnd(9)} ${people} residents, a season with two who play it all: ${hour.readMs.toFixed(2)} ms an hour ` +
        `(budget ${hourMs} ms)  ${hour.verdict}; ${each(awake, hours)}; with nobody there ${still.readMs.toFixed(2)} ` +
        `(budget ${asleepMs} ms)  ${still.verdict}`,
      `                the heaviest tick ${tick.readMs.toFixed(1)} ms, ${awake.other.who} at ${awake.other.hour} ` +
        `(budget ${TABLE_BUDGET.tickMs} ms)  ${tick.verdict}; the heaviest morning ${deal.readMs.toFixed(1)} ms, ` +
        `${awake.deal.who} the most of it (budget ${dealMs} ms)  ${deal.verdict}`,
    ],
    failures: failed([hour, still, tick, deal]),
    report: { residents: people, hours, awake: rowsOf(awake), asleep: rowsOf(asleep) },
  };
}

const rowsOf = ({ ms, deal, other }: Clocked): object => ({ ms: Object.fromEntries(ms), deal, other });

/** Two at the table of a city that has everything open. */
function city(): WorldState {
  const town = flatTown('bench-table-city', 24, 400, 500, 5);
  dress(town, 4);
  const w = town.world;
  w.charter.rank = 'town';
  w.guide.over = true;
  w.table.opened = [
    ['hand', 0],
    ['meeting', 2],
    ['riddle', DAYS_PER_SEASON],
  ];
  w.seats = ([0, 1] as const).map((seat) => ({
    seat,
    name: seat === 0 ? 'Ada' : 'Bo',
    color: 0xd9822b,
    lens: seat === 0 ? ('ledger' as const) : ('hearth' as const),
    lastSeenTick: 0,
  }));
  w.time.connected = [0, 1];
  return w;
}

function cityScene(): SceneResult {
  // The last evening of a season, when the next one's riddle is looked for, to mid morning of its first day.
  const day = 2 * DAYS_PER_SEASON - 1;
  const start = day * TICKS_PER_DAY + dailyOffset(18);
  const until = (day + 1) * TICKS_PER_DAY + dailyOffset(9);
  // The first two hours work out what a city already standing would know.
  const from = start + 2 * TICKS_PER_HOUR;
  const hours = (until - from) / TICKS_PER_HOUR;
  let w!: WorldState;
  const night = clocked((afresh) => {
    w = city();
    w.tick = start;
    const ctx = createTickCtx(w);
    while (w.tick < until) {
      if (w.tick === from) afresh();
      runTick(w, ctx);
      ctx.events.length = 0;
      ctx.dirty.clear();
    }
  }, PASSES);
  const tick = held('table city, the heaviest tick', night.other.ms, TABLE_BUDGET.cityTickMs);
  const deal = held('table city, the deal', night.deal.ms, TABLE_BUDGET.cityDealMs);
  return {
    lines: [
      `table city      ${w.residents.length} residents, a season's last evening to the next one's first morning: the heaviest ` +
        `tick ${tick.readMs.toFixed(1)} ms, ${night.other.who} at ${night.other.hour} (budget ${TABLE_BUDGET.cityTickMs} ms)  ` +
        `${tick.verdict}; the morning everything is dealt ${deal.readMs.toFixed(1)} ms, ${night.deal.who} the most of it ` +
        `(budget ${TABLE_BUDGET.cityDealMs} ms)  ${deal.verdict}; ${(sum(night) / hours).toFixed(2)} ms an hour; riddle ` +
        `${w.riddle.now?.id ?? 'none'}, ${w.hand.draft ? 'a hand dealt' : 'no hand'}, ${w.table.lines.length} lines on the card`,
    ],
    failures: failed([tick, deal]),
    report: { residents: w.residents.length, night: rowsOf(night), riddle: w.riddle.now?.id ?? null },
  };
}

const COMMANDS = 200;

function commandsScene(): SceneResult {
  // A town in the middle of a season, its card dealt: two hundred flower beds, one after the other.
  const w = autoplay('town', 1, {
    village: true,
    together: true,
    from: saved('town'),
    pair: new Pair('both'),
  }).hamlet.world;
  const ctx = createTickCtx(w);
  const lines = w.table.lines.length;
  let after = 0;
  let own = 0;
  let worst = 0;
  let n = 0;
  for (let i = 0; i < MAP_SIZE * MAP_SIZE && n < COMMANDS; i += 7) {
    const cmd: Command = {
      t: 'decor.place',
      def: 'flower-bed',
      fx: (i % MAP_SIZE) * 256 + 128,
      fz: Math.floor(i / MAP_SIZE) * 256 + 128,
      rot: 0,
    };
    w.economy.treasury = Math.max(w.economy.treasury, 100_000);
    const sc = { seat: 0 as const, seq: 1_000_000 + i, cmd };
    const t0 = performance.now();
    const ok = executeCommand(w, sc, ctx);
    const t1 = performance.now();
    if (!ok) continue;
    answersAfter(w, ctx);
    tableAfter(w, ctx, sc);
    const ms = performance.now() - t1;
    ctx.events.length = 0;
    ctx.dirty.clear();
    n++;
    own += t1 - t0;
    after += ms;
    worst = Math.max(worst, ms);
  }
  const h = held('table after a command', after / n, TABLE_BUDGET.commandMs);
  return {
    lines: [
      `table commands  ${n} flower beds in a town of ${w.residents.length}, ${lines} lines on the card: ${h.readMs.toFixed(3)} ms after each, ` +
        `${worst.toFixed(2)} worst, over the ${(own / n).toFixed(3)} it takes itself (budget ${TABLE_BUDGET.commandMs} ms)  ${h.verdict}`,
    ],
    failures: failed([h]),
    report: { commands: n, afterMs: after / n, worstMs: worst, ownMs: own / n },
  };
}

/** The scenes, in the order they run, sorted by id. */
export const TABLE_SCENES: readonly TableScene[] = [
  { id: 'city', label: 'A night and a morning of 2,000 residents', run: cityScene },
  { id: 'commands', label: 'What is looked at after a command', run: commandsScene },
  {
    id: 'town',
    label: 'A season of a town',
    run: () =>
      played('town', 'town', TABLE_BUDGET.townHourMs, TABLE_BUDGET.townDealMs, TABLE_BUDGET.townAsleepMs),
  },
  {
    id: 'village',
    label: 'A season of a village',
    run: () =>
      played(
        'village',
        'grown',
        TABLE_BUDGET.villageHourMs,
        TABLE_BUDGET.villageDealMs,
        TABLE_BUDGET.villageAsleepMs,
      ),
  },
];

export function tableBench(): SceneResult {
  const lines: string[] = [];
  const failures: string[] = [];
  const report: Record<string, object> = {};
  for (const scene of TABLE_SCENES) {
    const r = scene.run();
    lines.push(...r.lines);
    failures.push(...r.failures);
    report[scene.id] = r.report;
  }
  return { lines, failures, report };
}
