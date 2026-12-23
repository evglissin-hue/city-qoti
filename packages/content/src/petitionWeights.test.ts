import { describe, expect, it } from 'vitest';
import { effectIsGift, effectLine } from './effectWords';
import type { TownEffectKey } from './effects';
import { petitions } from './petitions';
import type { PetitionSide } from './petitionTypes';

/**
 * What one unit of each effect is worth to a grown town, against the others: a point is about what one
 * percent more from every workshop is, week in and week out. Weighed by playing each custom alone for
 * twelve days in a village of a hundred and ninety (the brief's As built has the table) and by how many
 * people it touches:
 *
 * - `mood` is everybody's, every hour of the day, and moves work and arrivals with it: three.
 * - `making` is the measure: one. `festival` stars and the `noise` of a lane by somebody's window are a point
 *   for a point as well, the one because it comes four times a year, the other because it never stops.
 * - `friendship` is slow, and is what the town is for: a bit over a half. `crops` feed everybody but only
 *   some are farms: the same.
 * - `draw`, `carting` and `upkeep` move people, loads and coins about rather than make them: a half.
 * - `building`, `arrivals`, `guests`, `threat` and `wildlife` are felt now and then: a third or so.
 * - `treats` and the everyday price of things (`prices`, `candles`) are small change, and `snow` lies for
 *   a few days in the year.
 */
const WORTH: Readonly<Partial<Record<TownEffectKey, number>>> = {
  arrivals: 0.4,
  building: 0.4,
  candles: 0.12,
  carting: 0.5,
  crops: 0.7,
  draw: 0.5,
  festival: 1,
  friendship: 0.6,
  guests: 0.35,
  making: 1,
  mood: 3,
  noise: 1,
  prices: 0.12,
  snow: 0.1,
  threat: 0.35,
  treats: 0.25,
  upkeep: 0.5,
  wildlife: 0.3,
};

/** What a side gives and what it costs, in points: a thing of the sixth day for a sixth, of a season for a quarter. */
function weigh(side: PetitionSide): { gives: number; costs: number; net: number } {
  let gives = 0;
  let costs = 0;
  for (const e of side.effects) {
    const share = (e.day === undefined ? 1 : 1 / 6) * (e.season === undefined ? 1 : 1 / 4);
    const points = Math.abs(e.n) * WORTH[e.key]! * share;
    if (effectIsGift(e)) gives += points;
    else costs += points;
  }
  return { gives, costs, net: gives - costs };
}

describe("a petition's two sides are of a weight", () => {
  it('and every effect they use has been weighed', () => {
    for (const p of petitions)
      for (const s of p.sides)
        for (const e of s.effects) expect(WORTH[e.key], effectLine(e)).toBeGreaterThan(0);
  });

  it.each(petitions.map((p) => [p.id, p] as const))(
    '%s: each gives something a town will feel, and asks for something it will feel',
    (_, p) => {
      for (const s of p.sides) {
        const w = weigh(s);
        expect(w.gives, `${s.custom} gives`).toBeGreaterThanOrEqual(4.5);
        expect(w.costs, `${s.custom} costs`).toBeGreaterThanOrEqual(2.8);
        // Worth doing, and never a present: whoever argues against it has something to point at.
        expect(w.net, `${s.custom} in all`).toBeGreaterThan(0);
        expect(w.net, `${s.custom} in all`).toBeLessThan(5);
      }
    },
  );

  it.each(petitions.map((p) => [p.id, p] as const))(
    '%s: neither is the better bargain, so what you want the town to be is what decides it',
    (_, p) => {
      const [a, b] = p.sides.map(weigh) as [ReturnType<typeof weigh>, ReturnType<typeof weigh>];
      expect(Math.abs(a.net - b.net), `${a.net.toFixed(1)} against ${b.net.toFixed(1)}`).toBeLessThan(2.5);
    },
  );

  it.each(petitions.map((p) => [p.id, p] as const))(
    '%s: the two pull at least one same thing opposite ways, so there is no having both',
    (_, p) => {
      const [a, b] = p.sides;
      const torn = a.effects.some((e) =>
        b.effects.some((f) => f.key === e.key && effectIsGift(e) !== effectIsGift(f)),
      );
      expect(torn).toBe(true);
    },
  );
});
