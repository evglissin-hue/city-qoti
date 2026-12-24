// `npm run pair -w @qoti/bench -- [seed or save.qoti] [days] [company]`: two people at the table of a bench
// valley, from its founding or from a save of one: how the town did by season, what they met, what was left
// undone, and every flag. The last line is all of it again as JSON (`ROW {...}`), for the tables.
// The company `none` leaves the table bare: the autoplayer alone, as its own tables have it.
import { readFileSync } from 'node:fs';
import { DAYS_PER_SEASON, deserialize, hashState } from '@qoti/sim';
import { autoplay } from '../autoplay';
import { Pair, type CompanyId } from './index';
import { townDay, townSeasons, type TownDay } from './townLine';

const [seed = 'oak', days = '12', company = 'both'] = process.argv.slice(2);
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
console.log(`${name}, ${days} days, ${company}: ${w.residents.length} people, ${w.charter.rank}, ${took} s`);

const seasons = townSeasons(town);
const heads = Object.keys(seasons[0] ?? {});
console.log(heads.map((h) => h.padStart(8)).join(''));
for (const s of seasons) console.log(heads.map((h) => String(s[h]).padStart(8)).join(''));

const kinds: Record<string, number[]> = {};
const tallies: Record<string, [string, number][]> = {};
if (pair) {
  const d = pair.table.diary;
  const first = Math.floor((d.entries[0]?.day ?? 0) / DAYS_PER_SEASON);
  const n = first + Math.ceil(Number(days) / DAYS_PER_SEASON) + (from ? 1 : 0);
  for (const k of [...new Set(d.entries.map((e) => e.kind))].sort()) {
    kinds[k] = d.bySeason(k, n).slice(first);
    tallies[k] = d.tally(k).slice(0, 40);
    const rows = tallies[k]
      .slice(0, 14)
      .map(([what, x]) => (what ? `${what} ${x}` : String(x)))
      .join(', ');
    console.log(`${k.padEnd(18)} ${kinds[k].join(' ').padEnd(26)} ${rows}`);
  }
  for (const l of pair.card.left()) if (l.tried) console.log(`left: day ${l.day} ${l.key} (${l.tried})`);
  for (const act of pair.duetting.never()) console.log(`never: ${act}`);
  for (const f of pair.table.flags) console.log(`FLAG ${f.kind} day ${f.day}: ${f.detail}`);
}
for (const i of r.health) console.log(`HEALTH ${i.kind} ${i.id}: ${i.text}`);
console.log(
  `ROW ${JSON.stringify({
    seed: name,
    days: Number(days),
    company,
    took,
    hash: hashState(w),
    seasons,
    kinds,
    tallies,
    never: pair?.duetting.never() ?? [],
    flags: pair?.table.flags ?? [],
    health: r.health.map((i) => `${i.kind} ${i.text}`),
  })}`,
);
