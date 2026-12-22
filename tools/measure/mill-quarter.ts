// `npx tsx tools/measure/mill-quarter.ts [seed ...]`: what a mill quarter costs the evenings. Plays
// each bench seed twice with the tuned autoplayer (MILL_DAYS days, default 70): as it is, and with
// every works the content tags a workshop painted into one mill quarter from day MILL_FROM (default
// 20) on, straight into the district layer, so nothing else about the town differs. Prints, per seed
// and run, the evening goal (the worst and the mean fair evening from MILL_FROM on), the hands who
// keep the late shift at the end, the town's size and the goods the works made over the run.
import { content } from '@qoti/content';
import type { WorldState } from '@qoti/sim';
import { MAP_SIZE } from '../../packages/sim/src/constants';
import { footprintSize } from '../../packages/sim/src/rules/footprint';
import { isWorkshop, worksLate } from '../../packages/sim/src/systems/districts/api';
import { autoplay } from '../bench/src/autoplay';
import { DEFAULT_SEEDS } from '../bench/src/audit';
import { measureOut, sampleEvening, type EveningSample } from '../bench/src/outcomes';

const DAYS = Number(process.env.MILL_DAYS ?? 70);
const FROM = Number(process.env.MILL_FROM ?? 20);
const seeds = process.argv.slice(2).length > 0 ? process.argv.slice(2) : DEFAULT_SEEDS;

/** Paints every workshop's footprint into district 1, a mill quarter (the row is made once). */
function drawMillQuarter(w: WorldState): void {
  if (!w.districts.list.some((d) => d.id === 1))
    w.districts.list.push({ id: 1, name: 'Mill Quarter', drawnBy: 0, policy: 'mill', style: null });
  for (const b of w.buildings) {
    if (!isWorkshop(b)) continue;
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    const [fw, fd] = footprintSize(def, b.rot);
    for (let z = b.z; z < b.z + fd; z++)
      for (let x = b.x; x < b.x + fw; x++) w.map.district[z * MAP_SIZE + x] = 1;
  }
}

function play(seed: string, mill: boolean): string {
  const evenings: EveningSample[] = [];
  let made = 0;
  let last: WorldState | null = null;
  autoplay(seed, DAYS, {
    village: true,
    onDay: (w, line) => {
      last = w;
      if (line.day >= FROM) {
        evenings.push(sampleEvening(w));
        for (const b of w.buildings) {
          if (!isWorkshop(b) || !b.rt) continue;
          for (const n of b.rt.producedToday) made += n;
        }
      }
      // Drawn again each morning, so workshops grown since join the quarter.
      if (mill && line.day >= FROM - 1) drawMillQuarter(w);
    },
  });
  const w = last as WorldState | null;
  const out = measureOut(evenings);
  const late = w ? w.residents.filter((r) => worksLate(w, r)).length : 0;
  return (
    `${seed.padEnd(7)} ${mill ? 'mill quarter' : 'as it is   '}  worst fair ${(out.worst * 100).toFixed(0)}% (day ${out.worstDay})` +
    `  mean ${(out.mean * 100).toFixed(0)}%  late hands ${late}  residents ${w?.residents.length ?? 0}` +
    `  households ${w?.households.length ?? 0}  made by the works ${made}`
  );
}

for (const seed of seeds) {
  console.log(play(seed, false));
  console.log(play(seed, true));
}
