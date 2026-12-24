// `npx tsx tools/bench/src/pair/turns.ts <seed> <year> [company]`: what the valley's turn does to a town. The town
// is grown to the evening of the day it was told what the river, the wood and the hill mean to do (the
// second of that year's autumn, 1 is the first year), and the year from there to the end of the next summer
// is played over with all three, with each of them alone, and with none, everything else the same. A line
// of JSON a play (`TURN {...}`): the town against its twin whose valley kept still, and the flags the twin
// has not.
import { WILD_POWERS, WILDS } from '@qoti/content';
import {
  DAYS_PER_SEASON,
  deserialize,
  serialize,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import { autoplay } from '../autoplay';
import { Pair, type CompanyId } from './index';
import { setNumbers } from './numbers';
import { townDay, type TownDay } from './townLine';

const [seed = 'oak', year = '2', company = 'none'] = process.argv.slice(2);
for (const t of setNumbers(process.env.PAIR_SET ?? '')) console.log(`turned ${t}`);
const YEAR = 4 * DAYS_PER_SEASON;
const START = (Number(year) - 1) * YEAR;
const TOLD = START + 2 * DAYS_PER_SEASON + WILDS.toldDay;
const DUE = START + 3 * DAYS_PER_SEASON + WILDS.madeDay;
const END = START + YEAR + 2 * DAYS_PER_SEASON;

const seats = (): { pair?: Pair } => (company === 'none' ? {} : { pair: new Pair(company as CompanyId) });
const how = { village: true, together: true } as const;

const grown = autoplay(seed, TOLD, { ...how, ...seats() }).hamlet.world;
const told = serialize(grown);
const moves = grown.wilds.moves;
console.log(`${seed}, year ${year}, ${company}: ${grown.residents.length} people, ${grown.charter.rank}`);

interface Play {
  town: TownDay[];
  flags: string[];
  moves: { turn: string; standing: string }[];
}

function play(powers: readonly string[]): Play {
  const from = deserialize(told);
  from.wilds.moves = from.wilds.moves.filter((m) => powers.includes(m.power));
  const town: TownDay[] = [];
  const r = autoplay(seed, END - TOLD, {
    ...how,
    ...seats(),
    from,
    onDay: (w, line) => town.push(townDay(w, line.day)),
  });
  const flags = r.health.map(
    (i) => `${i.kind} ${Math.floor((i.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY)}: ${i.text}`,
  );
  const w = r.hamlet.world;
  const past = w.wilds.past.filter((p) => p.year === Number(year) - 1);
  return { town, flags, moves: past.map((p) => ({ turn: p.turn, standing: p.standing })) };
}

const mean = (list: readonly number[]): number =>
  Math.round((10 * list.reduce((a, b) => a + b, 0)) / Math.max(1, list.length)) / 10;
const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0);

function brief(p: Play): Record<string, number> {
  const after = p.town.filter((d) => d.day >= DUE);
  const at = (day: number): TownDay => p.town.find((d) => d.day === day) ?? p.town[p.town.length - 1]!;
  return {
    winter: at(START + YEAR).people,
    spring: at(START + YEAR + DAYS_PER_SEASON).people,
    summer: at(END).people,
    coins: at(END).coins,
    mood: mean(after.map((d) => d.mood)),
    score: mean(after.map((d) => d.score)),
    out: mean(after.map((d) => d.out)),
    hearts: at(END).hearts,
    hungry: sum(after.map((d) => d.hungry)),
    cold: sum(after.map((d) => d.cold)),
    gone: at(END).gone - at(DUE - 1).gone,
  };
}

if (moves.length > 0) {
  const still = play([]);
  const base = brief(still);
  const kinds = new Set(still.flags.map((f) => f.split(':')[0]!.split(' ')[0]!));
  const plays: [string, readonly string[]][] = [
    ['all', WILD_POWERS],
    ...moves.map((m): [string, readonly string[]] => [m.power, [m.power]]),
  ];
  for (const [name, powers] of plays) {
    const p = play(powers);
    const b = brief(p);
    console.log(
      `TURN ${JSON.stringify({
        seed,
        year: Number(year),
        company,
        people: grown.residents.length,
        which: name,
        moves: p.moves,
        still: base,
        moved: b,
        flags: p.flags.filter((f) => !kinds.has(f.split(' ')[0]!)),
      })}`,
    );
  }
}
