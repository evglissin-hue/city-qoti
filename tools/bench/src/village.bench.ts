// Bench scenario for the Village systems: the shared village fixture (60 residents) dressed
// with the Village's specialized buildings, a business of each trade (in place of the I2
// chains), the services and a cart shed, run for a day at 1x against the hamlet's 0.5 ms tick
// budget, plus the services, tiers and patterns passes on their own.
import { held } from './budget';
import { content } from '@qoti/content';
import {
  applyTurn,
  createTickCtx,
  insertBuilding,
  TICKS_PER_DAY,
  type Building,
  type WorldState,
} from '@qoti/sim';
import { villageFixture } from '../../../packages/sim/test/fixtures/village';
import { updateServices } from '../../../packages/sim/src/systems/services';
import { updateTiers } from '../../../packages/sim/src/systems/tiers';
import { runPatterns } from '../../../packages/sim/src/systems/hearth/patterns/engine';
import { townFixture } from '../../../packages/sim/test/hearth/townScenes';

export const VILLAGE_TICK_BUDGET_MS = 0.5;
/** Hourly and daily passes (tune). */
export const VILLAGE_PASS_BUDGET_MS = 3;

/**
 * The Village's specialized buildings, a business of each workshop trade and of the farm trades
 * that feed them (as [def, x, z, trade], built directly as growth would on a lot), and the services.
 */
export const CHAIN: readonly (readonly [def: string, x: number, z: number, trade?: string])[] = [
  ['brickworks', 40, 38],
  ['workshop', 44, 38, 'baker'],
  ['workshop', 48, 38, 'weaver'],
  ['farmstead', 52, 37, 'sheep-run'],
  ['workshop', 56, 38, 'chandler'],
  ['farmstead', 60, 37, 'dairy'],
  ['farmstead', 64, 37, 'orchard'],
  ['workshop', 68, 38, 'cider-maker'],
  ['farmstead', 72, 37, 'hives'],
  ['workshop', 76, 38, 'carpenter'],
  ['sawmill', 80, 38],
  ['market-square', 84, 38],
  ['tavern', 40, 58],
  ['herbalist', 45, 58],
  ['school', 49, 57],
  ['trading-post', 70, 30],
  ['cart-shed', 88, 47],
];

function time(fn: () => void): number {
  const t0 = performance.now();
  fn();
  return performance.now() - t0;
}

export function villageBench(): { lines: string[]; failures: string[]; report: Record<string, unknown> } {
  const lines: string[] = [];
  const failures: string[] = [];
  const { state } = villageFixture();
  const placed: Building[] = [];
  for (const [def, x, z, trade] of CHAIN) {
    const b = insertBuilding(state, null, content.buildingById.get(def)!, x, z, 0, 0, { site: false, trade });
    placed.push(b);
  }
  // Unemployed grown-ups take the new jobs over the day (the residents system hires hourly).
  const ctx = createTickCtx(state);
  const run = (w: WorldState, n: number) => {
    for (let i = 0; i < n; i++) {
      applyTurn(w, { t: w.lastTurn + 1, cmds: [] }, ctx);
      ctx.events.length = 0;
      ctx.dirty.clear();
    }
  };
  run(state, 400);
  const ms = time(() => run(state, TICKS_PER_DAY));
  const perTick = ms / TICKS_PER_DAY;
  const tickHeld = held('village, a tick', perTick, VILLAGE_TICK_BUDGET_MS);
  if (!tickHeld.pass) failures.push(`village tick ${perTick.toFixed(4)} ms${tickHeld.at}`);
  // Each pass warmed once, then the best of five against its budget: a single timing swung from
  // 1.1 to 3.2 ms on one machine between runs (a collection mid-pass), and a host 1.6 to 1.9 times
  // slower swings further; a real regression still fails, since even the best run is then slow.
  const best = (f: () => void): number => {
    f();
    let b = Infinity;
    for (let i = 0; i < 5; i++) b = Math.min(b, time(f));
    return b;
  };
  const services = best(() => updateServices(state));
  const tiers = best(() => updateTiers(state, ctx));
  const patterns = best(() => runPatterns(state, ctx));
  // The same village made a Town with the Town's seven pages laid out beside it: the pass with every
  // Town detector looking, and finding.
  const town = townFixture();
  const townCtx = createTickCtx(town);
  const townPatterns = best(() => runPatterns(town, townCtx));
  const passes = (
    [
      ['services', services],
      ['tiers', tiers],
      ['patterns', patterns],
      ['patterns as a Town', townPatterns],
    ] as const
  ).map(([name, v]) => ({ name, v, held: held(`village ${name} pass`, v, VILLAGE_PASS_BUDGET_MS) }));
  for (const p of passes)
    if (!p.held.pass) failures.push(`village ${p.name} pass ${p.v.toFixed(2)} ms${p.held.at}`);
  lines.push(
    `village         ${state.residents.length} residents, ${state.buildings.length} buildings, ${state.carts.length} cart: ` +
      `${perTick.toFixed(4)} ms/tick (budget ${VILLAGE_TICK_BUDGET_MS} ms)  ${tickHeld.verdict}`,
    `village passes  ${passes.map((p) => `${p.name} ${p.v.toFixed(2)} ms${p.held.at}`).join(', ')} ` +
      `(best of five, budget ${VILLAGE_PASS_BUDGET_MS} ms each)`,
  );
  return {
    lines,
    failures,
    report: {
      residents: state.residents.length,
      buildings: state.buildings.length,
      msPerTick: perTick,
      services,
      tiers,
      patterns,
      townPatterns,
      placed: placed.length,
    },
  };
}
