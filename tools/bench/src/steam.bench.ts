// Bench (docs/spec/22-quality.md; docs/build/cycle-i4b-steam-works.md): the steam mills' morning
// settling at City scale, held to 1 ms a day, with the charm it leaves to be worked out again and
// what the plumes add to a full charm recompute reported beside it. The City is flatTown's, with an
// engine house beside each of its first windmills (a City's handful) and, as a stress, beside every
// one it can find room for (the plumes charm reads are bounded at MAX_WORKS). Each burned its coal the
// day before. Timing is wall time after warm-up, median and worst over many days.
import { content } from '@qoti/content';
import { insertBuilding, MAP_SIZE, TICKS_PER_DAY, type Building, type WorldState } from '@qoti/sim';
import { dailyOffset } from '../../../packages/sim/src/systems/economy/time';
import { recomputeDirty } from '../../../packages/sim/src/systems/hearth/charm';
import { markChunks } from '../../../packages/sim/src/systems/hearth/charm/dirty';
import { settleSmoke } from '../../../packages/sim/src/systems/steam';
import { smokeAt } from '../../../packages/sim/src/systems/steam/api';
import { held } from './budget';
import { flatTown } from './residents';

export const STEAM_BUDGET = {
  /** The morning's smoke settling at City scale, in ms a day. */
  settleMs: 1,
};

export interface SteamBenchResult {
  lines: string[];
  failures: string[];
  report: object;
}

const S = MAP_SIZE;
const SAMPLES = 40;
const WARMUP = 10;
/** Engine houses in the City mix. */
const CITY_ENGINES = 6;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** True when the 2 by 3 footprint at (x, z) is open ground. */
function open(world: WorldState, x: number, z: number): boolean {
  for (let tz = z; tz < z + 3; tz++) {
    for (let tx = x; tx < x + 2; tx++) {
      if (tx < 0 || tz < 0 || tx >= S || tz >= S) return false;
      const i = tz * S + tx;
      if (world.map.occupant[i] || world.map.road[i] || world.map.water[i]) return false;
    }
  }
  return true;
}

/** An engine house on open ground within a few tiles of each of the first `n` windmills. */
function addEngines(world: WorldState, n: number): Building[] {
  const def = content.buildingById.get('steam-mill')!;
  const out: Building[] = [];
  const mills = world.buildings.filter((b) => b.def === 'windmill');
  for (const m of mills) {
    if (out.length >= n) break;
    let placed = false;
    for (let d = 2; d <= 5 && !placed; d++) {
      for (const [x, z] of [
        [m.x + d + 1, m.z],
        [m.x - d - 2, m.z],
        [m.x, m.z + d + 1],
        [m.x, m.z - d - 3],
      ] as const) {
        if (!open(world, x, z)) continue;
        out.push(insertBuilding(world, null, def, x, z, 0, 0, { site: false }));
        placed = true;
        break;
      }
    }
  }
  world.networkVersion += 1;
  return out;
}

interface Timed {
  settleMed: number;
  settleWorst: number;
  charmMed: number;
  engines: number;
}

/** The settling over `SAMPLES` days, each engine having burned its coal, then the charm it marked. */
function timeSettle(world: WorldState, engines: Building[]): Timed {
  const settle: number[] = [];
  const charm: number[] = [];
  recomputeDirty(world, null);
  for (let i = 0; i < WARMUP + SAMPLES; i++) {
    // Most days every engine burned; every fourth a third of them rested, so smoke goes as well as comes.
    engines.forEach((e, k) => {
      if (i % 4 !== 3 || k % 3 !== 0) e.rt!.burned = 1;
    });
    world.tick = (4 + i) * TICKS_PER_DAY + dailyOffset(0, 5);
    const t0 = performance.now();
    settleSmoke(world, null);
    const t1 = performance.now();
    recomputeDirty(world, null);
    const t2 = performance.now();
    if (i >= WARMUP) {
      settle.push(t1 - t0);
      charm.push(t2 - t1);
    }
  }
  return {
    settleMed: median(settle),
    settleWorst: Math.max(...settle),
    charmMed: median(charm),
    engines: engines.length,
  };
}

/** A full charm recompute of the map, in ms (the median of a few). */
function fullCharm(world: WorldState): number {
  const samples: number[] = [];
  for (let i = 0; i < 5; i++) {
    markChunks(world, [0, 0, S - 1, S - 1]);
    const t0 = performance.now();
    recomputeDirty(world, null);
    samples.push(performance.now() - t0);
  }
  return median(samples);
}

/** `smokeAt` over every tile of the map, as a lens or a desirability pass would ask, in ms (the median of a few). */
function smokeEverywhere(world: WorldState): number {
  const samples: number[] = [];
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    const t0 = performance.now();
    for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) sum += smokeAt(world, x, z);
    samples.push(performance.now() - t0);
  }
  if (sum < 0) throw new Error('bench: smoke below nothing');
  return median(samples);
}

export function steamBench(): SteamBenchResult {
  const town = flatTown('bench-steam', 24, 400, 500, 5);
  const world = town.world;
  world.charter.rank = 'town';
  world.era = { now: 'steam', since: 0 };
  const before = fullCharm(world);
  const city = timeSettle(world, addEngines(world, CITY_ENGINES));
  const withCity = fullCharm(world);
  const asked = smokeEverywhere(world);
  const stress = timeSettle(world, [
    ...world.buildings.filter((b) => b.def === 'steam-mill'),
    ...addEngines(world, Infinity),
  ]);
  const withStress = fullCharm(world);
  const settleHeld = held('steam settle city, a day', city.settleMed, STEAM_BUDGET.settleMs);
  return {
    lines: [
      `steam settle    ${city.engines} engines at City scale ${city.settleMed.toFixed(3)} ms/day median, ` +
        `${city.settleWorst.toFixed(3)} worst (budget ${STEAM_BUDGET.settleMs} ms)  ${settleHeld.verdict}; ` +
        `charm it marks ${city.charmMed.toFixed(1)} ms/day; smokeAt on all ${S * S} tiles ${asked.toFixed(1)} ms`,
      `steam stress    ${stress.engines} engines ${stress.settleMed.toFixed(3)} ms/day median; ` +
        `charm it marks ${stress.charmMed.toFixed(1)} ms/day; full charm ${before.toFixed(1)} ms without smoke, ` +
        `${withCity.toFixed(1)} with ${city.engines} plumes, ${withStress.toFixed(1)} with ${stress.engines}`,
    ],
    failures: settleHeld.pass ? [] : [`steam settle ${city.settleMed.toFixed(3)} ms${settleHeld.at}`],
    report: {
      city,
      stress,
      smokeAtMapMs: asked,
      fullCharmMs: { none: before, city: withCity, stress: withStress },
      budget: STEAM_BUDGET,
    },
  };
}
