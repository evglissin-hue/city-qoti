// Benches (docs/spec/22-quality.md, R3's Town rows): what a Town's own systems cost at City scale.
// - districts-night: the night's growth pass with fifteen districts, every policy among them, drawn
//   over its lots, and the morning's restyle pass with it, inside growth's own night (2 ms).
// - patterns: the Pattern Book's pass at Town scale, every detector looking (6 ms an hour).
// The smoke's settling is `steam.bench.ts`'s, the guests' planning `guests.bench.ts`'s, and the contracts and the guests' whole day share the
// hour `townEvening.bench.ts` adds up (`r3 together`). Real systems by id through the pipeline, wall
// time after warm-up, medians. A new line is one entry in `TOWN_SYSTEMS_SCENES`, sorted by id.
import { content } from '@qoti/content';
import {
  insertBuilding,
  MAP_SIZE,
  pipeline,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type Building,
  type SimCtx,
  type WorldState,
} from '@qoti/sim';
import { runPatterns } from '../../../packages/sim/src/systems/hearth/patterns/engine';
import { held } from './budget';
import { dress } from './evening.bench';
import { GROWTH_NIGHT_BUDGET, nightTown, timeNights } from './growth';
import { HEARTH_BUDGET } from './hearth';
import { flatTown } from './residents';
import { growableLots } from './town';

export const TOWN_SYSTEMS_BUDGET = {
  /** Growth's night, the restyle pass and the policies' readers in it. */
  districtsNightMs: GROWTH_NIGHT_BUDGET.msPerNight,
  /** The patterns pass at Town scale, in ms an hour: twice the hamlet's, for ten times its folk and pieces. */
  patternsMs: 2 * HEARTH_BUDGET.patternsHourMs,
};

interface SceneResult {
  lines: string[];
  failures: string[];
  report: object;
}

export interface TownSystemsScene {
  id: string;
  label: string;
  run: () => SceneResult;
}

const S = MAP_SIZE;
const SAMPLES = 30;
const WARMUP = 8;
/** A City's inns: eight rooms each. */
const INNS = 2;

function median(values: readonly number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

function system(id: string): (typeof pipeline)[number] {
  const s = pipeline.find((x) => x.id === id);
  if (!s) throw new Error(`bench: no system ${id}`);
  return s;
}

/** Fills the free rooms of every inn standing with guests staying a good while. */
function fillRooms(world: WorldState): void {
  for (const b of world.buildings) {
    const rooms = content.buildingById.get(b.def)?.host?.rooms ?? 0;
    const taken = world.tourism.guests.filter((g) => g.inn === b.id).length;
    for (let k = taken; k < rooms; k++)
      world.tourism.guests.push({
        id: world.tourism.next++,
        inn: b.id,
        arrived: Math.floor(world.tick / TICKS_PER_DAY),
        nights: 9,
        stops: [],
      });
  }
}

/** Stands a building on the first open ground from row `z` down. */
function stand(world: WorldState, def: string, z0: number): Building {
  const d = content.buildingById.get(def)!;
  const [w, h] = d.size;
  for (let z = z0; z < S - h; z++)
    for (let x = 4; x < S - w; x++) {
      let open = true;
      for (let dz = 0; open && dz < h; dz++)
        for (let dx = 0; open && dx < w; dx++) {
          const i = (z + dz) * S + x + dx;
          open = !world.map.occupant[i] && !world.map.road[i] && !world.map.water[i];
        }
      if (open) return insertBuilding(world, null, d, x, z, 0, 0, { site: false });
    }
  throw new Error(`bench: no ground for ${def}`);
}

/** Two contracts under way, a post office, and the City's inns with every room let. */
export function tradeAndGuests(world: WorldState): void {
  stand(world, 'post-office', 40);
  for (let k = 0; k < INNS; k++) stand(world, 'inn', 60 + 60 * k);
  fillRooms(world);
  const day = Math.floor(world.tick / TICKS_PER_DAY);
  content.neighbors.slice(0, 2).forEach((n, k) => {
    world.agreements.list.push({
      id: world.agreements.next++,
      neighbor: n.id,
      good: content.goodIndex.get(n.buys[0]![0])!,
      amount: 40,
      price: 300,
      fee: 60,
      offeredDay: day,
      deadline: day + 400 + k,
      status: 'accepted',
      delivered: 0,
      acceptedBy: 0,
    });
  });
}

/** Every lot in one of the districts, column by column, each district its policy in turn. */
function drawDistricts(world: WorldState): number {
  const max = content.districts.max;
  const wide = Math.ceil(S / max);
  for (const l of world.lots)
    for (let z = l.z; z < l.z + l.d; z++)
      for (let x = l.x; x < l.x + l.w; x++) world.map.district[z * S + x] = 1 + Math.floor(l.x / wide);
  const steam = content.styles.filter((s) => s.era === 'steam');
  world.districts.list = Array.from({ length: max }, (_, k) => {
    const style = steam.length > 0 ? steam[k % steam.length]!.id : null;
    return {
      id: k + 1,
      name: `Quarter ${k + 1}`,
      drawnBy: 0 as const,
      policy: content.districtPolicies[k % content.districtPolicies.length]!.id,
      style,
      ...(style && k % 3 === 0 && { restyle: { style, startedTick: world.tick } }),
    };
  });
  return max;
}

function districtsNightScene(): SceneResult {
  const town = nightTown();
  const { world } = town;
  const plain = median(timeNights(world));
  world.charter.rank = 'town';
  world.era = { now: 'steam', since: world.tick };
  const n = drawDistricts(world);
  const districts = system('districts');
  const nights = timeNights(world, (ctx) => {
    // The restyle pass is a morning's work: its own tick, timed with the night it shares a budget with.
    const at = world.tick;
    world.tick = at - (at % TICKS_PER_DAY) + (districts.offset ?? 0);
    districts.tick(world, ctx);
    world.tick = at;
  });
  const med = median(nights);
  const h = held('town districts night', med, TOWN_SYSTEMS_BUDGET.districtsNightMs);
  return {
    lines: [
      `town districts night ${n} districts over ${growableLots(world).length} lots, every policy and a restyle in ` +
        `every third: growth and the restyle pass ${med.toFixed(2)} ms median, ${Math.max(...nights).toFixed(2)} worst; ` +
        `${plain.toFixed(2)} with none drawn (budget ${TOWN_SYSTEMS_BUDGET.districtsNightMs} ms)  ${h.verdict}`,
    ],
    failures: h.pass ? [] : [`town districts night ${med.toFixed(2)} ms${h.at}`],
    report: { districts: n, plainMs: plain, medianMs: med, worstMs: Math.max(...nights) },
  };
}

function patternsScene(): SceneResult {
  // A Town: 150 households on six lanes, dressed, and a bandstand on the green.
  const t = flatTown('bench-town-patterns', 6, 80, 90, 5);
  const { world } = t;
  world.charter.rank = 'town';
  dress(t, 2);
  stand(world, 'bandstand', 60);
  const ctx: SimCtx = t.ctx;
  const times: number[] = [];
  for (let i = 0; i < WARMUP + SAMPLES; i++) {
    world.tick += TICKS_PER_HOUR;
    const t0 = performance.now();
    runPatterns(world, ctx);
    if (i >= WARMUP) times.push(performance.now() - t0);
    ctx.events.length = 0;
    ctx.dirty.clear();
  }
  const med = median(times);
  const h = held('town patterns pass', med, TOWN_SYSTEMS_BUDGET.patternsMs);
  return {
    lines: [
      `town patterns   ${t.residents} residents, ${world.decor.length} decor, ${content.patterns.length} patterns: ` +
        `${med.toFixed(2)} ms median, ${Math.max(...times).toFixed(2)} worst (budget ${TOWN_SYSTEMS_BUDGET.patternsMs} ms an hour)  ${h.verdict}`,
    ],
    failures: h.pass ? [] : [`town patterns pass ${med.toFixed(2)} ms${h.at}`],
    report: { residents: t.residents, medianMs: med, worstMs: Math.max(...times) },
  };
}

/** The scenes, in the order they run, sorted by id. */
export const TOWN_SYSTEMS_SCENES: readonly TownSystemsScene[] = [
  { id: 'districts-night', label: "Growth's night with districts and restyles", run: districtsNightScene },
  { id: 'patterns', label: 'The patterns pass at Town scale', run: patternsScene },
];

export function townSystemsBench(): SceneResult {
  const lines: string[] = [];
  const failures: string[] = [];
  const report: Record<string, object> = {};
  for (const scene of TOWN_SYSTEMS_SCENES) {
    const r = scene.run();
    lines.push(...r.lines);
    failures.push(...r.failures);
    report[scene.id] = r.report;
  }
  return { lines, failures, report };
}
