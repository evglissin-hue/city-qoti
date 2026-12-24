// What everything the two of them play together costs the simulation (docs/spec/23-two-at-the-table.md): the
// eight systems of the table, each timed where it runs in the pipeline.
// - city: an evening, a night and a morning with 2,000 residents: the evening the season's riddle is looked
//   for, the hand of undertakings dealt and the card with it.
// - commands: what a command costs over what it does (the card and the valley look at each one that lands).
// - town, village: a season of a valley as its players saved it, with two at the table who play all of it
//   (pair/), against a day of the same valley with nobody there.
// Held: what an hour costs with all eight together, and the heaviest tick any of them has, which is the
// simulation's own ("Sim tick", docs/spec/22-quality.md). A line is one entry in `TABLE_SCENES`, by id.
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
import { held } from './budget';
import { dress } from './evening.bench';
import { Pair } from './pair';
import { flatTown } from './residents';

export const TABLE_BUDGET = {
  /** All eight together, in ms an in-game hour, while two people play all of it. */
  villageHourMs: 3,
  townHourMs: 6,
  /** With nobody at the table: a look at the clock. */
  asleepHourMs: 1.5,
  /** The heaviest tick any of them has: the simulation's worst with 2,000 residents. */
  tickMs: 12,
  /** What is looked at after every command, on top of what the command does. */
  commandMs: 1,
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

/** One system's ticks: what they came to, and the heaviest of them and its hour. */
interface Clocked {
  id: string;
  ms: number;
  worst: number;
  worstHour: number;
}

/** Times the table's systems while `run` goes on, wherever they run. */
function clocked(run: () => void): Clocked[] {
  const rows: Clocked[] = [];
  const restore: (() => void)[] = [];
  for (const s of pipeline) {
    if (!TABLE_SYSTEMS.has(s.id)) continue;
    const row: Clocked = { id: s.id, ms: 0, worst: 0, worstHour: 0 };
    rows.push(row);
    const tick: System['tick'] = s.tick;
    s.tick = (state, ctx) => {
      const t0 = performance.now();
      tick.call(s, state, ctx);
      const ms = performance.now() - t0;
      row.ms += ms;
      if (ms > row.worst) {
        row.worst = ms;
        row.worstHour = hourOf(state.tick);
      }
    };
    restore.push(() => {
      s.tick = tick;
    });
  }
  try {
    run();
  } finally {
    for (const back of restore) back();
  }
  return rows;
}

const sum = (rows: readonly Clocked[]): number => rows.reduce((n, r) => n + r.ms, 0);
const heaviest = (rows: readonly Clocked[]): Clocked =>
  rows.reduce((a, b) => (b.worst > a.worst ? b : a), rows[0]!);
/** "riddle 0.41, table 0.22": each one's hour, the dearest first. */
const each = (rows: readonly Clocked[], hours: number): string =>
  [...rows]
    .sort((a, b) => b.ms - a.ms)
    .map((r) => `${r.id} ${(r.ms / hours).toFixed(3)}`)
    .join(', ');

const FIXTURES = new URL('../../../apps/client/src/app/fixtures/', import.meta.url);
const saved = (name: string): WorldState => deserialize(readFileSync(new URL(`${name}.qoti`, FIXTURES)));

/** A saved valley: a season with two at the table, and a day of it with nobody there. */
function played(name: string, file: string, hourMs: number): SceneResult {
  const how = { village: true, together: true } as const;
  const hours = DAYS_PER_SEASON * 24;
  let people = 0;
  const awake = clocked(() => {
    const r = autoplay(file, DAYS_PER_SEASON, { ...how, from: saved(file), pair: new Pair('both') });
    people = r.hamlet.world.residents.length;
  });
  const asleep = clocked(() => void autoplay(file, 1, { ...how, from: saved(file) }));
  const hour = held(`table ${name}, an hour`, sum(awake) / hours, hourMs);
  const still = held(`table ${name} asleep, an hour`, sum(asleep) / 24, TABLE_BUDGET.asleepHourMs);
  const top = heaviest(awake);
  const tick = held(`table ${name}, the heaviest tick`, top.worst, TABLE_BUDGET.tickMs);
  return {
    lines: [
      `table ${name.padEnd(9)} ${people} residents, a season with two who play it all: ${hour.readMs.toFixed(2)} ms an hour ` +
        `(budget ${hourMs} ms)  ${hour.verdict}; ${each(awake, hours)}`,
      `                the heaviest tick ${top.worst.toFixed(1)} ms, ${top.id} at ${top.worstHour} (budget ${TABLE_BUDGET.tickMs} ms)  ` +
        `${tick.verdict}; with nobody there ${still.readMs.toFixed(2)} ms an hour (budget ${TABLE_BUDGET.asleepHourMs} ms)  ${still.verdict}`,
    ],
    failures: [hour, still, tick]
      .filter((h) => !h.pass)
      .map((h) => `${h.label} ${h.readMs.toFixed(2)} ms${h.at}`),
    report: { residents: people, awake, asleep, hours },
  };
}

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
  const w = city();
  const ctx = createTickCtx(w);
  // The last evening of a season, when the next one's riddle is looked for, to mid morning of its first day.
  const day = 2 * DAYS_PER_SEASON - 1;
  w.tick = day * TICKS_PER_DAY + dailyOffset(18);
  const until = (day + 1) * TICKS_PER_DAY + dailyOffset(9);
  const hours = (until - w.tick) / TICKS_PER_HOUR;
  const rows = clocked(() => {
    while (w.tick < until) {
      runTick(w, ctx);
      ctx.events.length = 0;
      ctx.dirty.clear();
    }
  });
  const top = heaviest(rows);
  const tick = held('table city, the heaviest tick', top.worst, TABLE_BUDGET.tickMs);
  const worst = [...rows].sort((a, b) => b.worst - a.worst);
  return {
    lines: [
      `table city      ${w.residents.length} residents, an evening to the next season's first morning: the heaviest tick ` +
        `${top.worst.toFixed(1)} ms, ${top.id} at ${top.worstHour} (budget ${TABLE_BUDGET.tickMs} ms)  ${tick.verdict}; ` +
        worst.map((r) => `${r.id} ${r.worst.toFixed(1)}`).join(', ') +
        `; ${(sum(rows) / hours).toFixed(2)} ms an hour together; riddle ${w.riddle.now?.id ?? 'none'}, ` +
        `${w.hand.season ? 'a hand dealt' : 'no hand'}, ${w.table.lines.length} lines on the card`,
    ],
    failures: tick.pass ? [] : [`table city ${top.id} ${top.worst.toFixed(1)} ms${tick.at}`],
    report: { residents: w.residents.length, rows, riddle: w.riddle.now?.id ?? null },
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
      `table commands  ${n} flower beds in a town of ${w.residents.length}: ${h.readMs.toFixed(3)} ms after each, ` +
        `${worst.toFixed(2)} worst, over the ${(own / n).toFixed(3)} it takes itself (budget ${TABLE_BUDGET.commandMs} ms)  ${h.verdict}`,
    ],
    failures: h.pass ? [] : [`table after a command ${h.readMs.toFixed(3)} ms${h.at}`],
    report: { commands: n, afterMs: after / n, worstMs: worst, ownMs: own / n },
  };
}

/** The scenes, in the order they run, sorted by id. */
export const TABLE_SCENES: readonly TableScene[] = [
  { id: 'city', label: 'A night and a morning of 2,000 residents', run: cityScene },
  { id: 'commands', label: 'What is looked at after a command', run: commandsScene },
  { id: 'town', label: 'A season of a town', run: () => played('town', 'town', TABLE_BUDGET.townHourMs) },
  {
    id: 'village',
    label: 'A season of a village',
    run: () => played('village', 'grown', TABLE_BUDGET.villageHourMs),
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
