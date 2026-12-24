// Temporary: does the plain Village run keep out of lean times.
/* eslint-disable */
// @ts-nocheck
import { autoplay } from '../autoplay';
for (const seed of process.argv.slice(2)) {
  const run = autoplay(seed, 70, { village: true });
  const d = run.days;
  const v = d.findIndex((x) => x.rank === 'village');
  console.log(
    'OAK',
    process.env.ZZ_SEATS ? 'any seats' : 'seats walked',
    process.env.ZZ_POND ? 'any pond' : 'pond walked',
    seed,
    'village on',
    v + 1,
    'with',
    d[v]?.residents,
    'last',
    d[69].residents,
    'left',
    d[69].departures,
    'lean days',
    d
      .filter((x) => x.leanTimes)
      .map((x) => x.day)
      .join(' ') || 'none',
    'stalls',
    d
      .filter((x, i) => i >= v + 10 && (i - v) % 10 === 0 && x.residents <= d[i - 10].residents)
      .map((x) => x.day)
      .join(' ') || 'none',
  );
}
