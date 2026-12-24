// Temporary: what shuts a door. Plays a run and, every hour, looks at which doors the town could walk to an hour ago and cannot now.
/* eslint-disable */
// @ts-nocheck
import { MAP_SIZE, pipeline, TICKS_PER_DAY } from '@qoti/sim';
import { autoplay } from '../autoplay';
import { Pair } from './index';
import { setNumbers } from './numbers';
import { doorFront } from '../../../../packages/sim/src/rules/reach';
import { townReachesDoor } from '../../../../packages/sim/src/state/reach';

const [seed, days, company] = process.argv.slice(2);
setNumbers(process.env.PAIR_SET ?? '');
const S = MAP_SIZE;
let before = null;
const seen = new Set();
const table = pipeline.find((s) => s.id === 'table');
const tick = table.tick;
const record = [];
table.tick = (w, ctx) => {
  const now = {
    open: new Map(w.buildings.map((b) => [b.id, townReachesDoor(w, b)])),
    decor: new Map(w.decor.map((d) => [d.id, d.def])),
    water: w.map.water.slice(),
    road: w.map.road.slice(),
    turns: record.length,
  };
  if (before)
    for (const b of w.buildings) {
      if (before.open.get(b.id) !== true || now.open.get(b.id) !== false || seen.has(b.id)) continue;
      seen.add(b.id);
      const f = doorFront(b);
      const [fx, fz] = [f % S, Math.floor(f / S)];
      const day = Math.floor((w.tick + 1200) / TICKS_PER_DAY);
      const hour = ((w.tick + 1200) % TICKS_PER_DAY) / 200;
      const near = (x, z, r = 9) => Math.abs(x - fx) <= r && Math.abs(z - fz) <= r;
      const news = [];
      for (const d of w.decor)
        if (!before.decor.has(d.id) && near(Math.floor(d.fx / 256), Math.floor(d.fz / 256)))
          news.push(`${d.def}@${Math.floor(d.fx / 256)},${Math.floor(d.fz / 256)} by ${d.builtBy}`);
      for (const x of w.buildings)
        if (!before.open.has(x.id) && near(x.x, x.z))
          news.push(`building ${x.def} ${x.trade ?? ''}@${x.x},${x.z} by ${x.builtBy} zone ${x.zone}`);
      for (let i = 0; i < S * S; i++) {
        if (!near(i % S, Math.floor(i / S))) continue;
        if (w.map.water[i] !== before.water[i])
          news.push(`water ${before.water[i]}>${w.map.water[i]}@${i % S},${Math.floor(i / S)}`);
        if (w.map.road[i] !== before.road[i])
          news.push(`road ${before.road[i]}>${w.map.road[i]}@${i % S},${Math.floor(i / S)}`);
      }
      const cmds = record
        .slice(before.turns)
        .flatMap((t) => t.cmds.map((c) => `${c.seat}:${JSON.stringify(c.cmd).slice(0, 90)}`));
      console.log(
        `DOOR ${seed} ${company} day ${day} hour ${hour.toFixed(1)} ${b.def} #${b.id} ${b.stage} front ${fx},${fz}: ${news.slice(0, 12).join('; ') || 'nothing new near'} | ${cmds.slice(-6).join(' ')}`,
      );
    }
  before = now;
  tick.call(table, w, ctx);
};
const r = autoplay(seed, Number(days), {
  village: true,
  together: true,
  record,
  ...(company !== 'none' && { pair: new Pair(company) }),
});
for (const i of r.health.filter((x) => /cut-off/.test(x.kind))) console.log('FLAG', seed, i.kind, i.text);
console.log('DOOR done', seed, r.hamlet.world.residents.length);
