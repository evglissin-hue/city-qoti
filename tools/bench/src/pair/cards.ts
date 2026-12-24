// `npx tsx tools/bench/src/pair/cards.ts <seed> <season> [cards...]`: every undertaking a bench village can be
// asked for in one season (its absolute index, 5 is the second summer), each played three ways from the same
// first morning: let alone, with a plain pair of hands that does what the card says (undertakingsHands.ts)
// out of whatever is in the treasury, and with the same hands and PURSE coins in it (default 600). A line of
// JSON a card (`CARD {...}`), so that many villages make one table. PAIR_TOWN=<company> has the two at the
// table in the village until that morning, and so everything they have done to it; PAIR_THEN=<numbers> plays
// the third way with those numbers turned (`numbers.ts`) and not with the purse.
import { undertakings } from '@qoti/content';
import { DAYS_PER_SEASON, PENNIES_PER_COIN, serialize, deserialize } from '@qoti/sim';
import { autoplay } from '../autoplay';
import { firstMorning, playSeason, type SeasonRow } from '../undertakings';
import { Pair, type CompanyId } from './index';
import { setNumbers } from './numbers';

const [seed = 'oak', at = '5', ...only] = process.argv.slice(2);
const season = Number(at);
const purse = Number(process.env.PURSE ?? 600);
const company = process.env.PAIR_TOWN as CompanyId | undefined;
const then = process.env.PAIR_THEN;
for (const t of setNumbers(process.env.PAIR_SET ?? '')) console.log(`turned ${t}`);

const grown = autoplay(seed, season * DAYS_PER_SEASON - 1, {
  village: true,
  together: true,
  ...(company && { pair: new Pair(company) }),
}).hamlet.world;
const start = firstMorning(serialize(grown));
const morning = serialize(start);
const rich = deserialize(morning);
rich.economy.treasury = Math.max(rich.economy.treasury, purse * PENNIES_PER_COIN);
const richMorning = serialize(rich);
console.log(
  `${seed}, season ${season}: ${start.residents.length} people, ${Math.round(start.economy.treasury / PENNIES_PER_COIN)} coins in hand, ${start.charter.rank}`,
);
const brief = (r: SeasonRow | null) => r && { kept: r.kept, value: r.value };
const none = playSeason(seed, morning, [])!;
for (const def of undertakings) {
  if (only.length > 0 && !only.includes(def.id)) continue;
  if (!def.seasons.includes((season % 4) as 0 | 1 | 2 | 3)) continue;
  const alone = playSeason(seed, morning, [def.id]);
  if (!alone) continue;
  const helped = playSeason(seed, morning, [def.id], true);
  const was = structuredClone(def.n);
  if (then !== undefined) setNumbers(then);
  const paid = playSeason(seed, then === undefined ? richMorning : morning, [def.id], true);
  Object.assign(def.n, was);
  console.log(
    `CARD ${JSON.stringify({
      seed,
      season,
      people: start.residents.length,
      card: def.id,
      ...(company && { town: company }),
      alone: brief(alone),
      helped: brief(helped),
      paid: brief(paid),
      // What it does to a town that lets it be: against the same season with no card.
      cold: alone.cold - none.cold,
      hungry: alone.hungry - none.hungry,
      coins: alone.coins - none.coins,
      mood: Math.round((alone.mood - none.mood) * 10) / 10,
      gone: alone.gone - none.gone,
    })}`,
  );
}
