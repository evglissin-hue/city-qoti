// `npm run pair -w @qoti/bench -- [seed] [days] [company]`: two people at the table of a bench valley, from
// its founding, and what they met: a table by season and every flag.
import { DAYS_PER_SEASON } from '@qoti/sim';
import { autoplay } from '../autoplay';
import { Pair, type CompanyId } from './index';

const [seed = 'oak', days = '12', company = 'both'] = process.argv.slice(2);
const pair = new Pair(company as CompanyId);
const t0 = performance.now();
const r = autoplay(seed, Number(days), { village: true, together: true, pair });
const took = Math.round((performance.now() - t0) / 1000);
const w = r.hamlet.world;
const d = pair.table.diary;
const seasons = Math.ceil(Number(days) / DAYS_PER_SEASON);
console.log(`${seed}, ${days} days, ${company}: ${w.residents.length} people, ${w.charter.rank}, ${took} s`);
const kinds = [...new Set(d.entries.map((e) => e.kind))].sort();
for (const k of kinds) {
  const rows = d
    .tally(k)
    .slice(0, 14)
    .map(([what, n]) => (what ? `${what} ${n}` : String(n)))
    .join(', ');
  console.log(`${k.padEnd(18)} ${d.bySeason(k, seasons).join(' ').padEnd(14)} ${rows}`);
}
for (const l of pair.card.left()) console.log(`left: day ${l.day} ${l.key}${l.tried ? ` (${l.tried})` : ''}`);
for (const f of pair.table.flags) console.log(`FLAG ${f.kind} day ${f.day}: ${f.detail}`);
