// `npm run pair -w @qoti/bench -- [seed or save.qoti] [days] [company]`: two people at the table of a bench
// valley, from its founding or from a save of one: how the town did by season, what they met, what was left
// undone, and every flag. The last line is all of it again as JSON (`ROW {...}`), for the tables.
// The company `none` leaves the table bare: the autoplayer alone, as its own tables have it. PAIR_SET turns
// numbers for the run (`numbers.ts`), and PAIR_QUIET=1 prints the last line alone.
import { readFileSync } from 'node:fs';
import {
  DAYS_PER_SEASON,
  deserialize,
  hashState,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import { autoplay } from '../autoplay';
import { Pair, type CompanyId } from './index';
import { setNumbers } from './numbers';
import { townDay, townSeasons, type TownDay } from './townLine';

const [seed = 'oak', days = '12', company = 'both'] = process.argv.slice(2);
const turned = setNumbers(process.env.PAIR_SET ?? '');
const say = process.env.PAIR_QUIET ? () => undefined : console.log;
const pair = company === 'none' ? undefined : new Pair(company as CompanyId);
const from = seed.endsWith('.qoti') ? deserialize(readFileSync(seed)) : undefined;
const town: TownDay[] = [];
const t0 = performance.now();
const r = autoplay(seed, Number(days), {
  village: true,
  together: true,
  ...(pair && { pair }),
  ...(from && { from }),
  onDay: (w, line) => town.push(townDay(w, line.day)),
});
const took = Math.round((performance.now() - t0) / 1000);
const w = r.hamlet.world;
const name = seed.split('/').pop()!.replace('.qoti', '');
say(`${name}, ${days} days, ${company}: ${w.residents.length} people, ${w.charter.rank}, ${took} s`);

for (const t of turned) say(`turned ${t}`);
const seasons = townSeasons(town);
const heads = Object.keys(seasons[0] ?? {});
say(heads.map((h) => h.padStart(8)).join(''));
for (const s of seasons) say(heads.map((h) => String(s[h]).padStart(8)).join(''));

const kinds: Record<string, number[]> = {};
const tallies: Record<string, [string, number][]> = {};
if (pair) {
  const d = pair.table.diary;
  // Season by season from the founding; from the first thing it met in a town that was saved long after it.
  const first = from ? Math.floor((d.entries[0]?.day ?? 0) / DAYS_PER_SEASON) : 0;
  const n = first + Math.ceil(Number(days) / DAYS_PER_SEASON) + (from ? 1 : 0);
  for (const k of [...new Set(d.entries.map((e) => e.kind))].sort()) {
    kinds[k] = d.bySeason(k, n).slice(first);
    tallies[k] = d.tally(k).slice(0, 40);
    const rows = tallies[k]
      .slice(0, 14)
      .map(([what, x]) => (what ? `${what} ${x}` : String(x)))
      .join(', ');
    say(`${k.padEnd(18)} ${kinds[k].join(' ').padEnd(26)} ${rows}`);
  }
  say(`marks: ${[...pair.marks].map(([k, d]) => `${k} ${d}`).join(', ')}`);
  for (const l of pair.card.left()) if (l.tried) say(`left: day ${l.day} ${l.key} (${l.tried})`);
  for (const act of pair.duetting.never()) say(`never: ${act}`);
  for (const f of pair.table.flags) say(`FLAG ${f.kind} day ${f.day}: ${f.detail}`);
}
const health = r.health.map(
  (i) => `${i.kind} day ${Math.floor((i.tick + START_HOUR * TICKS_PER_HOUR) / TICKS_PER_DAY)}: ${i.text}`,
);
for (const i of health) say(`HEALTH ${i}`);
console.log(
  `ROW ${JSON.stringify({
    seed: name,
    days: Number(days),
    company,
    ...(turned.length > 0 && { turned }),
    took,
    hash: hashState(w),
    seasons,
    kinds,
    tallies,
    never: pair?.duetting.never() ?? [],
    marks: Object.fromEntries(pair?.marks ?? []),
    // What the seasons were made of, and the town's customs, and what the valley did: for finding a cause.
    hands: [
      ...w.hand.past.map((p) => [p.season, ...p.cards.map(([c, kept]) => `${c}${kept ? '*' : ''}`)]),
      ...(w.hand.season ? [[w.hand.season.season, ...w.hand.season.cards.map((u) => u.card)]] : []),
    ],
    customs: w.meeting.settled.map((s) => [s.day, s.id]),
    turns: [
      ...w.wilds.past.map((p) => [p.year, p.power, p.turn, p.standing]),
      ...w.wilds.moves.map((m) => [m.due, m.power, m.turn, m.standing]),
    ],
    riddles: w.riddle.past.map((p) => [p.season, p.id, p.answer ?? 'stopped']),
    flags: pair?.table.flags ?? [],
    health,
  })}`,
);
