// R1 (R1.0): the carrier's levers (docs/spec/13-ledger.md, The carrier and trade). They only set
// numbers; the carrier system (systems/carrier, R1A) reads them at 10:00. P12I adds the goods put first.
import { content } from '@qoti/content';
import { CARRIER_BUDGET_MAX, CARRIER_RESERVE_MAX, GOOD_FAMILIES, PENNIES_PER_COIN } from '../constants';
import type { CarrierRule } from '../contracts';
import { isInt } from '../rules/geometry';
import { isStandard } from '../state/hamlet';
import { firstRefusal } from '../systems/carrier/first';
import { balancesView } from '../view/balances';
import type { HandlerFor } from './util';

const RULES: readonly CarrierRule[] = ['always', 'essentials', 'never'];

/** The family's index, or -1 when it is not one of the five. */
function family(value: unknown): number {
  return typeof value === 'string' ? (GOOD_FAMILIES as readonly string[]).indexOf(value) : -1;
}

export const setRule: HandlerFor<'carrier.setRule'> = {
  type: 'carrier.setRule',
  validate(state, _seat, cmd) {
    if (!isStandard(state)) return 'NOT_ALLOWED';
    if (family(cmd.family) < 0 || !RULES.includes(cmd.rule) || typeof cmd.sell !== 'boolean')
      return 'INVALID';
    // R3.0: the switch to buy for places is optional; when sent it is a boolean.
    if (cmd.places !== undefined && typeof cmd.places !== 'boolean') return 'INVALID';
    return null;
  },
  apply(state, seat, cmd, ctx) {
    const f = state.carrier.families[family(cmd.family)]!;
    f.rule = cmd.rule;
    f.sell = cmd.sell;
    f.set = true;
    // R3.0: whether it buys for places too (R3A's carrier reads it), and who set it, for the fourth
    // gap's credit. Absent in the command leaves it as it was.
    if (cmd.places !== undefined) {
      if (cmd.places) f.places = true;
      else delete f.places;
      f.placesSet = { seat, tick: state.tick };
    }
    ctx.events.push({ e: 'balances.updated', b: balancesView(state) });
  },
};

export const setReserve: HandlerFor<'carrier.setReserve'> = {
  type: 'carrier.setReserve',
  validate(state, _seat, cmd) {
    if (!isStandard(state)) return 'NOT_ALLOWED';
    const f = family(cmd.family);
    if (f < 0 || !isInt(cmd.reserve)) return 'INVALID';
    return cmd.reserve >= 0 && cmd.reserve <= CARRIER_RESERVE_MAX[f]! ? null : 'INVALID';
  },
  apply(state, _seat, cmd, ctx) {
    state.carrier.families[family(cmd.family)]!.reserve = cmd.reserve;
    ctx.events.push({ e: 'balances.updated', b: balancesView(state) });
  },
};

export const setBudget: HandlerFor<'carrier.setBudget'> = {
  type: 'carrier.setBudget',
  validate(state, _seat, cmd) {
    if (!isStandard(state)) return 'NOT_ALLOWED';
    return isInt(cmd.coins) && cmd.coins >= 0 && cmd.coins <= CARRIER_BUDGET_MAX ? null : 'INVALID';
  },
  apply(state, _seat, cmd, ctx) {
    state.carrier.budget = cmd.coins * PENNIES_PER_COIN;
    ctx.events.push({ e: 'balances.updated', b: balancesView(state) });
  },
};

/**
 * P12I: puts a good first, or takes it off the list (docs/build/cycle-p12-one-valley.md, The trade
 * page). Goods put first leave before the rest when the room out runs short; the list holds
 * `firstLimit` goods (two at Village rank, three from Town, none in a Hamlet). Refused for a good the
 * town does not sell: its family's selling is off or its rule Never, no neighbor buys it, or it is only
 * ever a maker's raw good. Taking a good off always works. Either seat.
 */
export const setFirst: HandlerFor<'carrier.setFirst'> = {
  type: 'carrier.setFirst',
  validate(state, _seat, cmd) {
    if (!isStandard(state)) return 'NOT_ALLOWED';
    if (typeof cmd.good !== 'string' || typeof cmd.on !== 'boolean') return 'INVALID';
    const g = content.goodIndex.get(cmd.good);
    if (g === undefined) return 'INVALID';
    const first = state.carrier.first;
    if (!cmd.on || first.includes(g)) return null;
    const refusal = firstRefusal(state, g);
    if (refusal === 'full') return 'TOO_MANY';
    return refusal ? 'NOT_ALLOWED' : null;
  },
  apply(state, _seat, cmd, ctx) {
    const g = content.goodIndex.get(cmd.good)!;
    const first = state.carrier.first;
    const at = first.indexOf(g);
    if (cmd.on && at < 0) first.push(g);
    else if (!cmd.on && at >= 0) first.splice(at, 1);
    ctx.events.push({ e: 'balances.updated', b: balancesView(state) });
  },
};
