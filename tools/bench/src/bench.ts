// npm run bench: headless simulation benchmarks. Exits non-zero when a sim or worldgen budget
// (docs/spec/22-quality.md) is exceeded, and writes bench-report.json for CI. A time budget is held
// at an ordinary host's speed: every one goes through budget.ts.
import {
  advanceTo,
  applyTurn,
  applyTurns,
  createTickCtx,
  createWorld,
  defaultSettings,
  deserialize,
  generateValley,
  hashState,
  serialize,
  SIM_VERSION,
  type Turn,
  type ValleySettings,
  type WorldState,
} from '@qoti/sim';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { residentsBench } from './residents';
import { hearthBench } from './hearth';
import { benchEconomy } from './economy';
import { growthBench, growthNightBench } from './growth';
import { guestsBench } from './guests.bench';
import { benchMarket } from './market';
import { carrierBench } from './carrier.bench';
import { syntheticValley } from './synthetic';
import { festivalsBench } from './festivals.bench';
import { lotsBench } from './lots.bench';
import { natureBench } from './nature.bench';
import { zonedGrowthBench } from './zonedGrowth.bench';
import { eveningPlacesBench } from './eveningPlaces.bench';
import { suppliesBench } from './supplies.bench';
import { tableBench } from './table.bench';
import { eveningBench } from './evening.bench';
import { townEveningBench } from './townEvening.bench';
import { townSystemsBench } from './townSystems.bench';
import { threadBench } from './thread.bench';
import { levelsBench } from './levels.bench';
import { raidsBench } from './raids.bench';
import { seasonsBench } from './seasons.bench';
import { steamBench } from './steam.bench';
import { villageBench } from './village.bench';
import { benchHost, calibrationLine, held, heldBudgets } from './budget';
import { measureHostSpeed } from '../../measure/hostSpeed';

const BUDGET = {
  worldgenMs: 300,
  tickMs: 1,
  // Reported against the spec, not enforced here (City scale budgets).
  serializeMs: 150,
  hashMs: 30,
  catchUpMs: 1500,
  snapshotBytes: 2 * 1024 * 1024,
};
const TICKS = 10_000;

interface GoldenScript {
  seed: string;
  settings: ValleySettings;
  lastTurn: number;
  turns: Turn[];
}

function time<T>(fn: () => T): [T, number] {
  const start = performance.now();
  const result = fn();
  return [result, performance.now() - start];
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

/** Empty turns at the world's current speed until `ticks` more ticks have run. Returns ticks run. */
function tickFor(world: WorldState, ticks: number): number {
  const ctx = createTickCtx(world);
  const start = world.tick;
  let guard = 0;
  while (world.tick - start < ticks && guard++ < ticks * 4) {
    applyTurn(world, { t: world.lastTurn + 1, cmds: [] }, ctx);
    ctx.events.length = 0;
    ctx.dirty.clear();
  }
  return world.tick - start;
}

const root = fileURLToPath(new URL('../../..', import.meta.url));
const golden = JSON.parse(
  readFileSync(`${root}packages/sim/test/golden/i0-basic.json`, 'utf8'),
) as GoldenScript;
const failures: string[] = [];
const lines: string[] = [];

// 0. The calibration, before the first reading: how this host compares with an ordinary one, which
// every time budget below is held against (budget.ts).
const host = benchHost();
lines.push(calibrationLine(host));

// 1. Worldgen: two warm-up runs, then ten seeds.
for (const seed of ['warm-a', 'warm-b']) generateValley(seed, defaultSettings());
const worldgenRuns = Array.from(
  { length: 10 },
  (_, i) => time(() => generateValley(`bench-${i}`, defaultSettings()))[1],
);
const worldgen = { medianMs: median(worldgenRuns), maxMs: Math.max(...worldgenRuns) };
const worldgenHeld = held('worldgen, max', worldgen.maxMs, BUDGET.worldgenMs);
if (!worldgenHeld.pass) failures.push(`worldgen max ${worldgen.maxMs.toFixed(1)} ms${worldgenHeld.at}`);
lines.push(
  `worldgen        median ${worldgen.medianMs.toFixed(1)} ms, max ${worldgen.maxMs.toFixed(1)} ms ` +
    `(budget ${BUDGET.worldgenMs} ms)  ${worldgenHeld.verdict}`,
);

// 2. The golden script: replay its turns, then keep going at 3x until 10,000 ticks have run.
const [goldenRun, goldenMs] = time(() => {
  const world = createWorld(golden.seed, golden.settings);
  const ctx = createTickCtx(world);
  applyTurns(world, golden.turns, ctx);
  advanceTo(world, golden.lastTurn, ctx);
  world.time.desired = [3, 3, 3, 3];
  if (world.time.connected.length === 0) world.time.connected = [0];
  const ticks = world.tick + tickFor(world, Math.max(0, TICKS - world.tick));
  return { world, ticks };
});
const goldenTick = goldenMs / goldenRun.ticks;
const goldenHeld = held('golden script, a tick', goldenTick, BUDGET.tickMs);
if (!goldenHeld.pass) failures.push(`golden tick ${goldenTick.toFixed(4)} ms${goldenHeld.at}`);
lines.push(
  `golden script   ${goldenRun.ticks} ticks in ${goldenMs.toFixed(0)} ms: ${goldenTick.toFixed(4)} ms/tick ` +
    `(budget ${BUDGET.tickMs} ms)  ${goldenHeld.verdict}`,
);

// 3. The synthetic I0 valley: 1,000 buildings and 6,000 decor, ticking at 3x.
const [synthetic, setupMs] = time(() => syntheticValley('bench-valley'));
synthetic.world.time.desired = [3, 3, 3, 3];
const [syntheticTicks, syntheticMs] = time(() => tickFor(synthetic.world, TICKS));
const syntheticTick = syntheticMs / syntheticTicks;
const syntheticHeld = held('synthetic valley, a tick', syntheticTick, BUDGET.tickMs);
if (!syntheticHeld.pass) failures.push(`synthetic tick ${syntheticTick.toFixed(4)} ms${syntheticHeld.at}`);
lines.push(
  `synthetic       ${synthetic.buildings} buildings, ${synthetic.decor} decor (built in ${setupMs.toFixed(0)} ms): ` +
    `${syntheticTick.toFixed(4)} ms/tick (budget ${BUDGET.tickMs} ms)  ${syntheticHeld.verdict}`,
);

// 4. Snapshot size, serialize, deserialize and hash on the synthetic valley.
serialize(synthetic.world);
const [bytes, serializeMs] = time(() => serialize(synthetic.world));
const [, deserializeMs] = time(() => deserialize(bytes));
hashState(synthetic.world);
const [, hashMs] = time(() => hashState(synthetic.world));
lines.push(
  `snapshot        ${(bytes.length / 1024).toFixed(0)} KB gzipped, serialize ${serializeMs.toFixed(1)} ms, ` +
    `deserialize ${deserializeMs.toFixed(1)} ms, hash ${hashMs.toFixed(1)} ms ` +
    `(budgets ${BUDGET.snapshotBytes / 1024 / 1024} MB, ${BUDGET.serializeMs} ms, ${BUDGET.hashMs} ms at City scale)`,
);

// 5. Catch-up: 300 stored-gap turns at 3x from a snapshot, as a joining seat would replay them.
const joining = deserialize(bytes);
joining.time.desired = [3, 3, 3, 3];
const [, catchUpMs] = time(() => advanceTo(joining, joining.lastTurn + 300, createTickCtx(joining)));
lines.push(`catch-up        300 turns at 3x in ${catchUpMs.toFixed(1)} ms (budget ${BUDGET.catchUpMs} ms)`);

// 6. Residents: the 40-resident hamlet and the synthetic 2,000-resident town.
const residents = residentsBench(lines, failures);
// 6. Hearth: charm per dirty chunk and the Pattern Book pass.
const hearth = hearthBench();
lines.push(...hearth.lines);
failures.push(...hearth.failures);
// 6. The I1 economy: the 40-resident hamlet against its budget, the standard start's first days.
const economy = benchEconomy();
lines.push(...economy.lines);
failures.push(...economy.failures);
// 7. Growth and traffic: zoning, the nightly growth pass and carts, at 150 and 2,000 residents.
const growth = growthBench(lines, failures);
// The 01:00 growth pass at City scale, under 2 ms a night.
growthNightBench(lines, failures);
// 8. Market and money: the daily passes of a 150-resident village.
const market = benchMarket();
lines.push(...market.lines);
failures.push(...market.failures);
// 8b. The carrier at City scale: the heaviest visit, under 0.5 ms a day.
const carrierResult = carrierBench();
lines.push(...carrierResult.lines);
failures.push(...carrierResult.failures);
// 9. Village chains: the village fixture with every chain, services, tiers and a cart.
const village = villageBench();
lines.push(...village.lines);
failures.push(...village.failures);
// 10. Seasons: a day of the seasons, weather, warmth and trials passes at 150 residents.
const seasons = seasonsBench();
lines.push(...seasons.lines);
failures.push(...seasons.failures);
// 11. Festivals: a festival's outcome, and a day of renown, commissions and the dock, at 150 residents.
const festivals = festivalsBench();
lines.push(...festivals.lines);
failures.push(...festivals.failures);
// 12. Nature: the habitats pass on the synthetic map, the wildlife pass at 150 residents.
const nature = natureBench();
lines.push(...nature.lines);
failures.push(...nature.failures);
// 13. Raids: a Large raid at 150 residents, and the daily threat pass.
const raidsResult = raidsBench();
lines.push(...raidsResult.lines);
failures.push(...raidsResult.failures);
// 14. The night's trade choice and growth, and the carrier's day, at City scale (2,000 residents).
const lots = lotsBench();
lines.push(...lots.lines);
failures.push(...lots.failures);
const zonedGrowth = zonedGrowthBench();
lines.push(...zonedGrowth.lines);
failures.push(...zonedGrowth.failures);
// 15. The place pass at Village and City scale, and planning the evening round (2,000 residents).
const eveningPlaces = eveningPlacesBench();
lines.push(...eveningPlaces.lines);
failures.push(...eveningPlaces.failures);
// 15b. The settling, the lamplighter's walk and the supplies' hourly cost at City scale.
const supplies = suppliesBench();
lines.push(...supplies.lines);
failures.push(...supplies.failures);
// 16. The place pass, planning the round, a whole evening and the gaps pass, at Village and City scale.
const evening = eveningBench();
lines.push(...evening.lines);
failures.push(...evening.failures);
// 17. The settling and the walk, the masters' day, the Town Book's close, the thread counts, the
// specialized buildings' day, and gaps, supplies, masters and the Book together, per hour.
const townEvening = townEveningBench();
lines.push(...townEvening.lines);
failures.push(...townEvening.failures);
// 18. Follow the thread's counts at City scale, the midnight halving and the Thread itself.
const thread = threadBench();
lines.push(...thread.lines);
failures.push(...thread.failures);
// 18. The levels pass at its day end (specialized buildings climbing and sliding), at City scale.
const levels = levelsBench();
lines.push(...levels.lines);
failures.push(...levels.failures);
// 19. The inn's guests planning their evening at 18:00, a full inn at City scale.
const guests = guestsBench();
lines.push(...guests.lines);
failures.push(...guests.failures);
// The steam mills' morning settling at City scale (I4B), and the charm its plumes cost.
const steam = steamBench();
lines.push(...steam.lines);
failures.push(...steam.failures);
// The Town's systems: the guests' planning, the Pattern Book's pass with a Town's pages, and the
// night's growth with districts drawn over it.
const townSystems = townSystemsBench();
lines.push(...townSystems.lines);
failures.push(...townSystems.failures);

// Everything two people play together: a season of a village and a town, and a city's first morning.
const table = tableBench();
lines.push(...table.lines);
failures.push(...table.failures);

const heapMb = process.memoryUsage().heapUsed / 1024 / 1024;
lines.push(`memory          ${heapMb.toFixed(0)} MB heap in use`);
// The calibration once more, for the record only: the budgets above were held against the first.
const hostAtEnd = measureHostSpeed();
lines.push(
  `calibration     ${hostAtEnd.ms.toFixed(2)} ms at the end of the run (${host.ms.toFixed(2)} at the start, which the budgets were held against)`,
);

console.log(`City Qoti bench (simVersion ${SIM_VERSION}, node ${process.version})`);
for (const line of lines) console.log(`  ${line}`);

const report = {
  simVersion: SIM_VERSION,
  node: process.version,
  budgets: BUDGET,
  // The host against an ordinary one, and every enforced time budget's reading as read and as held.
  calibration: { ...host, endMs: hostAtEnd.ms },
  held: heldBudgets(),
  worldgen,
  golden: { ticks: goldenRun.ticks, totalMs: goldenMs, msPerTick: goldenTick },
  synthetic: {
    buildings: synthetic.buildings,
    decor: synthetic.decor,
    setupMs,
    ticks: syntheticTicks,
    msPerTick: syntheticTick,
  },
  snapshot: { bytes: bytes.length, serializeMs, deserializeMs, hashMs },
  catchUpMs,
  residents,
  hearth: hearth.report,
  economy: economy.report,
  growth,
  market: market.report,
  carrier: carrierResult.report,
  village: village.report,
  seasons: seasons.report,
  festivals: festivals.report,
  nature: nature.report,
  raids: raidsResult.report,
  lots: lots.report,
  zonedGrowth: zonedGrowth.report,
  eveningPlaces: eveningPlaces.report,
  supplies: supplies.report,
  evening: evening.report,
  townEvening: townEvening.report,
  thread: thread.report,
  levels: levels.report,
  guests: guests.report,
  steam: steam.report,
  townSystems: townSystems.report,
  table: table.report,
  heapMb,
  failures,
};
writeFileSync(`${root}bench-report.json`, JSON.stringify(report, null, 2) + '\n');

if (failures.length > 0) {
  console.error(`Over budget: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('All sim and worldgen budgets met.');
