// Temporary: how near a village comes, evening by evening, to what the evening cards count, alone and helped.
import { undertakingById } from '@qoti/content';
import { DAYS_PER_SEASON, serialize, type WorldState } from '@qoti/sim';
import { autoplay } from '../autoplay';
import { firstMorning, playSeason } from '../undertakings';
import { setNumbers } from './numbers';
import { companies, goers } from '../../../../packages/sim/src/systems/hand/measure';
import { roomIn, visitsTo, warmPlaces } from '../../../../packages/sim/src/systems/hand/rules/crowd';
import { openPlaces } from '../../../../packages/sim/src/systems/hand/measure';

const [seed = 'oak', at = '7', ...cards] = process.argv.slice(2);
setNumbers(process.env.PAIR_SET ?? '');
const season = Number(at);
const grown = autoplay(seed, season * DAYS_PER_SEASON - 1, { village: true, together: true }).hamlet.world;
const start = firstMorning(serialize(grown));
const morning = serialize(start);
const ice = (s: WorldState) => openPlaces(s).filter((p) => p.id.startsWith('ice:'));
for (const card of cards)
  for (const helped of [false, true]) {
    if (!undertakingById.get(card)!.seasons.includes((season % 4) as 0)) continue;
    const rows: object[] = [];
    let folk = 0;
    const r = playSeason(seed, morning, [card], helped, (s) => {
      const u = s.hand.season?.cards[0];
      folk = u?.data[0] ?? 0;
      const all = companies(s);
      const by = all.map((c) => visitsTo(s, c.all)).sort((a, b) => b - a);
      const lit = all
        .filter((c) => c.all.some((p) => p.parts.lit > 0))
        .map((c) => visitsTo(s, c.all))
        .sort((a, b) => b - a);
      const warm = warmPlaces(s);
      const singles = warm.map((p) => visitsTo(s, [p])).sort((a, b) => b - a);
      rows.push({
        out: s.evenings.tonight.out,
        goers: goers(s).length,
        warm: visitsTo(s, warm),
        room: roomIn(warm),
        warms: warm.length,
        best: singles.slice(0, 3),
        by: by.slice(0, 9),
        lit: lit.slice(0, 9),
        ice: visitsTo(s, ice(s)),
        takes: Math.round(s.evenings.tonight.takings / 100),
      });
    });
    if (!r) {
      console.log(`REACH ${seed} ${season} ${card} not asked`);
      break;
    }
    console.log(
      `REACH ${seed} ${season} ${card} ${helped ? 'helped' : 'alone'} ${r.kept ? 'kept' : 'missed'} ${r.value} folk ${folk} people ${start.residents.length}`,
    );
    for (const x of rows) console.log(`  ${JSON.stringify(x)}`);
  }
