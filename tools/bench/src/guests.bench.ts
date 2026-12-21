// Bench (docs/spec/22-quality.md): the inn's guests planning their evening at 18:00, after every
// resident has planned (budget 0.2 ms with a full inn, at City scale). The guests plan in one pass of
// the tourism system at the planning hour; it is timed alone, on a town whose residents planned over
// the hour before, so the residents' planning lines (r2a planning, r2 round planning) hold no guests
// and are not moved by them. Wall time after warm-up, median and worst.
import { content } from '@qoti/content';
import {
  createTickCtx,
  insertBuilding,
  MAP_SIZE,
  placeIndex,
  planGuests,
  roomsStanding,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Building,
  type WorldState,
} from '@qoti/sim';
import { held } from './budget';
import { advance, median, scatterPlaces, worst } from './eveningPlaces.bench';
import { flatTown } from './residents';

export const GUESTS_BUDGET = { planningMs: 0.2 };

const S = MAP_SIZE;
const RUNS = 60;
const WARMUP = 40;

/** An inn on the first free ground beside a lane near the middle of the town. */
function buildInn(world: WorldState): Building | null {
  const def = content.buildingById.get('inn')!;
  const [w, d] = def.size;
  const { occupant, road, water } = world.map;
  const free = (x: number, z: number): boolean => {
    for (let dz = 0; dz < d; dz++)
      for (let dx = 0; dx < w; dx++) {
        const i = (z + dz) * S + x + dx;
        if (occupant[i] || road[i] || water[i]) return false;
      }
    return true;
  };
  const homes = world.buildings.filter((b) => b.def === 'house' || b.def === 'cottage');
  const mid = homes[Math.floor(homes.length / 2)];
  if (!mid) return null;
  for (let r = 2; r < 40; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = mid.x + dx;
        const z = mid.z + dz;
        if (x < 2 || z < 2 || x + w >= S - 2 || z + d >= S - 2 || !free(x, z)) continue;
        return insertBuilding(world, null, def, x, z, 0, 0, { site: false });
      }
  return null;
}

export function guestsBench(): { lines: string[]; failures: string[]; report: object } {
  const failures: string[] = [];
  const lines: string[] = [];
  const town = flatTown('bench-guests', 24, 400, 700, 5);
  const { world } = town;
  const ctx = createTickCtx(world);
  world.charter.rank = 'city';
  world.renown.level = 5;
  const scatter = scatterPlaces(world);
  const inn = buildInn(world);
  if (!inn) return { lines, failures: ['guests bench: no ground for an inn (measures nothing)'], report: {} };
  // The morning lived (the charm and the places settle), then the clock jumps on to 16:30 and the town
  // plans its evening over the 17:00 hour, so by 18:00 every resident who goes out has a round.
  world.tick = Math.ceil(world.tick / TICKS_PER_DAY) * TICKS_PER_DAY;
  advance(world, ctx, 3 * TICKS_PER_HOUR);
  world.tick += 7 * TICKS_PER_HOUR + TICKS_PER_HOUR / 2;
  advance(world, ctx, TICKS_PER_HOUR + TICKS_PER_HOUR / 2);
  // The busiest evening the count can meet: every grown-up who found nowhere worth the walk is given
  // two stops at the town's sitting spots, so the residents' plans the guests read are a whole City's.
  const spots = placeIndex(world).places.filter((p) => p.source === 'seats');
  const today = Math.floor((world.tick + 6 * TICKS_PER_HOUR) / TICKS_PER_DAY);
  let k = 0;
  if (spots.length > 0)
    for (const r of world.residents) {
      if (r.stage === 'child' || (r.roundDay === today && r.round && r.round.length > 0)) continue;
      r.roundDay = today;
      r.roundEvening = 0;
      r.round = [18, 19].map((hour) => {
        const p = spots[k++ % spots.length]!;
        return {
          place: p.id,
          kind: 'sit' as const,
          tile: p.tile,
          draw: 0,
          flags: 0,
          arrived: -1,
          at: hour * TICKS_PER_HOUR,
        };
      });
    }
  // A full inn, whoever came by themselves.
  const rooms = roomsStanding(world);
  const t = world.tourism;
  const day = Math.floor((world.tick + 6 * TICKS_PER_HOUR) / TICKS_PER_DAY);
  while (t.guests.length < rooms)
    t.guests.push({ id: t.next++, inn: inn.id, arrived: day, nights: 3, stops: [] });
  const ms: number[] = [];
  let stops = 0;
  for (let k = 0; k < RUNS + WARMUP; k++) {
    // A new turn: the count of the residents' plans is taken afresh inside the timed pass, as on the
    // tick guests plan; the places' draws are refreshed before it, as earlier systems of that tick do.
    world.lastTurn += 1;
    placeIndex(world);
    const t0 = performance.now();
    planGuests(world);
    const took = performance.now() - t0;
    if (k >= WARMUP) ms.push(took);
    stops = t.guests.reduce((n, g) => n + g.stops.length, 0);
  }
  const med = median(ms);
  const planned = world.residents.filter((r) => r.round && r.round.length > 0).length;
  if (stops === 0) failures.push('guests planning planned no stops (measures nothing)');
  if (planned === 0) failures.push('guests planning ran with no resident planned (measures nothing)');
  const plan = held('guests planning', med, GUESTS_BUDGET.planningMs);
  if (!plan.pass) failures.push(`guests planning ${med.toFixed(3)} ms${plan.at}`);
  lines.push(
    `guests planning ${t.guests.length} guests in a full inn, ${town.residents} residents (${planned} with a round), ${scatter.benches} benches: ` +
      `${med.toFixed(3)} ms median at 18:00, ${worst(ms).toFixed(3)} worst, ${stops} stops planned, over ${ms.length} passes ` +
      `(budget ${GUESTS_BUDGET.planningMs} ms)  ${stops > 0 && planned > 0 ? plan.verdict : 'MEASURES NOTHING'}`,
  );
  return {
    lines,
    failures,
    report: {
      guests: t.guests.length,
      residents: town.residents,
      stops,
      planningMs: med,
      planningWorstMs: worst(ms),
    },
  };
}
