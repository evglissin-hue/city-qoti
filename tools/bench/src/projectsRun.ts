// P7I: the projects in the audit's Village run (hazel, 44 days): when each starts and finishes, its
// work days, the volunteers on each, and the town's Food in hand on work days against the day before.
// `npx tsx src/projectsRun.ts [seed] [days]`.
import { calendar, TICKS_PER_DAY, TICKS_PER_HOUR, type WorldState } from '@qoti/sim';

const dayIndex = (t: number): number => Math.floor((t + 6 * TICKS_PER_HOUR) / TICKS_PER_DAY);
import { autoplay } from './autoplay';

const seed = process.argv[2] ?? 'hazel';
const days = Number(process.argv[3] ?? 44);
const log: string[] = [];
let last = '';
const foodByDay = new Map<number, number>();
autoplay(seed, days, {
  onHour: (w: WorldState) => {
    const d = dayIndex(w.tick);
    const p = w.projects.active;
    const key = p
      ? `${p.def} stage ${p.stage} workDay ${p.workDay} volunteers ${p.volunteers.length}`
      : `none, done ${w.projects.done.map((x) => x.def).join(' ')}`;
    if (key !== last) {
      log.push(`day ${d} ${String(calendar(w.tick).hour).padStart(2)}:00 rank ${w.charter.rank}: ${key}`);
      last = key;
    }
  },
  onDay: (w, line) => {
    foodByDay.set(dayIndex(w.tick), line.food);
  },
});
for (const l of log) console.log(l);
console.log('food by day', [...foodByDay].map(([d, f]) => `${d}:${f}`).join(' '));
