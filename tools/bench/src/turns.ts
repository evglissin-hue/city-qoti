// The valley's turn, made on many grown valleys (docs/spec/23-two-at-the-table.md, 7): every move the river,
// the wood and the hill have, each on the best ground a valley has for it, with everything a town must still
// have on the morning after asked before and after (packages/sim/test/wilds/safety.ts). Then, with --play, all
// of them in one night and the town played on for a season beside its twin that was left alone, so that what a
// night of it costs is a number and not a hope.
//
// `npm run turns -w @qoti/bench [-- --play] [seed ...]`: the valleys are the autoplayer's at `DAYS` days, or
// the saves in TURNS_SAVES (a directory of .qoti files), which is a good deal quicker the second time.
// With `--winters 10` each valley is let run by itself for ten years instead, nobody at the table, and each
// winter gets a line: how the three stood, what they meant, what became of it and what it is called.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { wildTurns } from '@qoti/content';
import {
  createTickCtx,
  DAYS_PER_YEAR,
  deserialize,
  runTick,
  serialize,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type WildMove,
  tickOfTurn,
  type WorldState,
} from '@qoti/sim';
import { hungryHouseholds } from '../../../packages/sim/src/view/health';
import { groundFor, moveOf, yearOf } from '../../../packages/sim/src/systems/wilds/foretell';
import { readLand } from '../../../packages/sim/src/systems/wilds/land';
import { makeMove } from '../../../packages/sim/src/systems/wilds/night';
import { IDLE, idlePath } from '../../../packages/sim/test/wilds/path';
import { hurts, hurtsNow, standing } from '../../../packages/sim/test/wilds/safety';
import { autoplay } from './autoplay';

/** The bench's valleys: its own four first, then the ones the leans are looked at on. */
export const TURN_SEEDS = [
  'willow',
  'hazel',
  'oak',
  'birch',
  'ember',
  'maple',
  'rowan',
  'alder',
  'ash',
  'fern:river',
  'moss:garden',
  'heather:works',
  'bramble:shrine',
  'thistle:plain',
  'juniper',
  'linden',
  'sorrel',
  'yarrow',
  'clover',
  'elm:river',
] as const;
/** The last day of the second summer: a Village, and an autumn away from its midwinter. */
export const DAYS = 36;

const dayOf = (s: WorldState): number => Math.floor((s.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY);

/** One move on one valley. */
export interface TurnRow {
  valley: string;
  turn: string;
  /** Null where the valley has no ground for it. */
  tiles: number | null;
  name?: string;
  faults: string[];
}

/** Makes every move on a fresh copy of a valley, one at a time. */
export function everyMove(valley: string, save: Uint8Array): TurnRow[] {
  const year = Math.floor(dayOf(deserialize(save)) / DAYS_PER_YEAR);
  return wildTurns.map((def) => {
    const s = deserialize(save);
    // (Two of them are about a walk nobody takes, and the autoplayer never lays one.)
    if (IDLE[def.id]) idlePath(s, createTickCtx(s), IDLE[def.id]!);
    const g = groundFor(readLand(s), def, year, []);
    if (!g) return { valley, turn: def.id, tiles: null, faults: [] };
    const move = moveOf(s, def, g, dayOf(s), dayOf(s) + 8);
    s.wilds.moves = [move];
    const before = standing(s);
    makeMove(s, createTickCtx(s), move);
    const faults = hurts(before, s, [move], `${valley} ${def.id}`);
    if (move.standing !== 'made') faults.push(`${valley} ${def.id}: was not made`);
    return { valley, turn: def.id, tiles: move.tiles.length, name: move.name, faults };
  });
}

/** How a town did over some days. */
export interface Days {
  people: number;
  left: number;
  /** Mornings on which a third of the homes or more went without breakfast. */
  thin: number;
  mood: number;
}

export function playOn(s: WorldState, days: number): Days {
  const ctx = createTickCtx(s);
  const to = s.tick + days * TICKS_PER_DAY;
  const left = s.stats.departures;
  let thin = 0;
  while (s.tick < to) {
    runTick(s, ctx);
    ctx.events.length = 0;
    if ((s.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY !== 9 * TICKS_PER_HOUR) continue;
    if (hungryHouseholds(s).size * 3 >= s.households.length) thin++;
  }
  return {
    people: s.residents.length,
    left: s.stats.departures - left,
    thin,
    mood: Math.round(s.residents.reduce((t, r) => t + r.mood, 0) / Math.max(1, s.residents.length)),
  };
}

/** As many of the moves as one valley has room for, all in one night. */
export function allAtOnce(valley: string, s: WorldState): { moves: WildMove[]; faults: string[] } {
  const year = Math.floor(dayOf(s) / DAYS_PER_YEAR);
  const ctx = createTickCtx(s);
  for (const where of ['wood', 'slope'] as const) idlePath(s, ctx, where);
  const before = standing(s);
  const moves: WildMove[] = [];
  for (const def of wildTurns) {
    const g = groundFor(readLand(s), def, year, moves);
    if (!g) continue;
    const move = moveOf(s, def, g, dayOf(s), dayOf(s) + 8);
    moves.push(move);
    s.wilds.moves = moves;
    makeMove(s, ctx, move);
  }
  return { moves, faults: hurts(before, s, moves, `${valley} all`) };
}

/** One winter of a valley left to itself. */
export interface Winter {
  year: number;
  /** How the river, the wood and the hill stood on the morning they made up their minds. */
  regard: readonly number[];
  moves: string[];
  folk: number;
  left: number;
}

/** Lets a valley run for so many winters, and asks every rule at the very tick each move is made. */
export function winters(valley: string, s: WorldState, years: number, each: (w: Winter) => void): string[] {
  const ctx = createTickCtx(s);
  const faults: string[] = [];
  let left = s.stats.departures;
  let regard: number[] = [];
  let told: WildMove[] = [];
  for (let done = 0; done < years;) {
    const { moves } = s.wilds;
    // Asked at the very tick each move is due, of the town as it stands by then.
    const next = moves.findIndex((m, k) => m.standing === 'foretold' && s.tick === tickOfTurn(moves, k));
    if (next >= 0) faults.push(...hurtsNow(s, next, `${valley} year ${yearOf(dayOf(s)) + 1}`));
    runTick(s, ctx);
    ctx.events.length = 0;
    if (s.wilds.moves.length > 0 && told.length === 0) regard = [...s.wilds.regard];
    if (s.wilds.moves.length === 0 && told.length > 0) {
      done++;
      const year = yearOf(told[0]!.told);
      each({
        year,
        regard,
        moves: s.wilds.past
          .filter((p) => p.year === year)
          .map((p) => `${p.turn}${p.standing === 'made' ? ` (${p.name})` : ', stayed home'}`),
        folk: s.residents.length,
        left: s.stats.departures - left,
      });
      left = s.stats.departures;
    }
    told = s.wilds.moves;
  }
  return faults;
}

/** A grown valley's save, from the directory given or grown now (and kept there for the next time). */
export function valleySave(arg: string, dir = process.env.TURNS_SAVES): Uint8Array {
  const [seed, lean] = arg.split(':');
  const file = dir && join(dir, `${seed}${lean ? `-${lean}` : ''}-day${DAYS}.qoti`);
  if (file && existsSync(file)) return readFileSync(file);
  const { hamlet } = autoplay(seed!, DAYS, {
    village: true,
    threat: 'standard',
    ...(lean && { lean: lean as never }),
  });
  const save = serialize(hamlet.world);
  if (file) {
    mkdirSync(dir!, { recursive: true });
    writeFileSync(file, save);
  }
  return save;
}

function main(): void {
  const args = process.argv.slice(2);
  const play = args.includes('--play');
  const at = args.indexOf('--winters');
  const years = at >= 0 ? Number(args.splice(at, 2)[1] ?? 10) : 0;
  const seeds = args.filter((a) => !a.startsWith('--'));
  if (years > 0) {
    let bad = 0;
    for (const valley of seeds.length > 0 ? seeds : TURN_SEEDS.slice(0, 3)) {
      console.log(`\n${valley}\nyear   river wood hill   folk left   what they did`);
      const faults = winters(valley, deserialize(valleySave(valley)), years, (w) =>
        console.log(
          `${String(w.year + 1).padStart(4)}   ${w.regard.map((r) => String(r).padStart(4)).join(' ')}   ` +
            `${String(w.folk).padStart(4)} ${String(w.left).padStart(4)}   ${w.moves.join('; ')}`,
        ),
      );
      console.log(faults.length > 0 ? faults.join('\n') : 'nobody the worse for it');
      bad += faults.length;
    }
    process.exitCode = bad > 0 ? 1 : 0;
    return;
  }
  const rows: TurnRow[] = [];
  const faults: string[] = [];
  const lines: string[] = [];
  for (const valley of seeds.length > 0 ? seeds : TURN_SEEDS) {
    const save = valleySave(valley);
    const here = everyMove(valley, save);
    rows.push(...here);
    for (const r of here) faults.push(...r.faults);
    if (!play) continue;
    const s = deserialize(save);
    const { moves, faults: bad } = allAtOnce(valley, s);
    faults.push(...bad);
    const then = playOn(s, 6);
    const alone = playOn(deserialize(save), 6);
    lines.push(
      `${valley.padEnd(16)} ${String(moves.length).padStart(2)} moves  folk ${then.people} (${alone.people})  ` +
        `left ${then.left} (${alone.left})  thin mornings ${then.thin} (${alone.thin})  mood ${then.mood} (${alone.mood})`,
    );
    console.log(lines[lines.length - 1]);
  }
  const valleys = new Set(rows.map((r) => r.valley)).size;
  console.log(`\nEvery move, on ${valleys} valleys:`);
  for (const def of wildTurns) {
    const mine = rows.filter((r) => r.turn === def.id);
    const done = mine.filter((r) => r.tiles !== null);
    const bad = mine.reduce((n, r) => n + r.faults.length, 0);
    console.log(
      `${def.id.padEnd(18)} made on ${String(done.length).padStart(2)} of ${mine.length}, ` +
        `${Math.min(...done.map((r) => r.tiles!))} to ${Math.max(...done.map((r) => r.tiles!))} tiles, faults ${bad}` +
        `   e.g. ${done
          .slice(0, 3)
          .map((r) => r.name)
          .join(', ')}`,
    );
  }
  console.log(faults.length > 0 ? `\n${faults.join('\n')}` : '\nNobody was the worse for any of it.');
  process.exitCode = faults.length > 0 ? 1 : 0;
}

if (process.argv[1]?.endsWith('turns.ts')) main();
