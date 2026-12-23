// The yield hook: one registry of output modifiers that production applies to farm, gather
// and craft work, so no I3 track edits production itself. Each source returns permille (1000 = no
// change); they multiply. C5A registers weather, drought, early frost, the frozen river and the
// Seed Drill; C5C pollinators and pests (systems/nature/effects). Playtest round six: the soil under 'soil' buildings.
// Felling and planting are never modified. R1 took out P1's `calling` and playtest round seven's
// `decor` lines: an unlock is never "+5%".
import type { BuildingDef, ProductionMethod } from '@qoti/content';
import type { Building, WorldState } from '../../contracts';
import { quietYield } from '../festivals/levers';
import { broadWater } from './catch';
import { cropPace, workshopPace } from './crops';
import { pests, pollinators } from '../nature/effects';
import { seasonalGrowth } from '../seasons/growing';
import { frozenRiver } from '../seasons/river';
import { farmWeather } from '../weather/effects';
import { soilYield } from './soil';
import { scaredAnimals } from '../raids/wolves';
import { glut } from '../hand/glut';

export type YieldModifier = (
  state: WorldState,
  b: Building,
  def: BuildingDef,
  method: ProductionMethod,
) => number;

// Registry: one line per source, alphabetical by id.
// prettier-ignore
export const yieldModifiers: readonly [id: string, modifier: YieldModifier][] = [
  ['broad-water', broadWater],
  ['crops', cropPace],
  ['frozen-river', frozenRiver],
  ['glut', glut],
  ['making', workshopPace],
  ['pests', pests],
  ['pollinators', pollinators],
  ['quiet-hours', quietYield],
  ['seasonal', seasonalGrowth],
  ['soil', soilYield],
  ['weather', farmWeather],
  ['wolves', scaredAnimals],
];

let extra: readonly [string, YieldModifier][] = [];

/** Tests only: runs `fn` with extra modifiers registered after the real ones. */
export function withYieldModifiers<T>(list: readonly [string, YieldModifier][], fn: () => T): T {
  const before = extra;
  extra = [...before, ...list];
  try {
    return fn();
  } finally {
    extra = before;
  }
}

/** The product of every registered modifier for this building and method, permille. */
export function yieldPermille(
  state: WorldState,
  b: Building,
  def: BuildingDef,
  method: ProductionMethod,
): number {
  if (method.kind === 'fell' || method.kind === 'plant') return 1000;
  let p = 1000;
  for (const [, f] of yieldModifiers) p = Math.floor((p * f(state, b, def, method)) / 1000);
  for (const [, f] of extra) p = Math.floor((p * f(state, b, def, method)) / 1000);
  return Math.max(0, p);
}
