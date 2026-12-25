// Food that will not last, firewood that will not see out the winter, and the store the season's plan
// asked for (docs/spec/23-two-at-the-table.md, 1). The Ledger's. The number is the Balances' own: days of
// cover. What would do it is the thing that is really wrong: food standing at a door with no store near,
// a carrier told not to buy, or simply not enough of anybody making it.
import { TABLE } from '@qoti/content';
import { SEASONS_PER_YEAR } from '../../../constants';
import type { Ask, AskRef, AskTool, SeatId, WorldState } from '../../../contracts';
import { findById } from '../../../state/entities';
import { hasTag, isFood, methodOf } from '../../../state/zones';
import { content } from '@qoti/content';
import { foodAtDoors } from '../../../view/fullDoors';
import { outletName } from '../../../view/gaps';
import { marksStand, passClosed, winterMark } from '../../carrier/api';
import { familyCover } from '../../market/balances';
import { seasonNow, warmthReport, winterDaysAhead, woodpileShort } from '../../seasons/api';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, canRaise, zonedTiles, zoneOpen } from '../means';
import type { AskLook, AskSource } from '../source';
import { countWord, daysWord, type Fills } from '../words';

const FOOD = 0;
const FUEL = 1;
const W = TABLE.weight;
/** Tiles of Farmland that make a field worth the walk. */
const FIELD_TILES = 6;

interface Lever {
  id: string;
  ref: AskRef;
  take?: AskTool;
  fills?: Fills;
}

/** What would put more food on the table, the first that is really the trouble. */
function foodLever(state: WorldState): Lever | null {
  const stuck = foodAtDoors(state)?.noStore[0];
  if (stuck !== undefined && canBuild(state, 'granary')) {
    const b = findById(state.buildings, stuck)!;
    return {
      id: 'food-want-granary',
      ref: { kind: 'building', id: stuck },
      take: { tool: 'building', variant: 'granary' },
      fills: [['shop', outletName(state, b)]],
    };
  }
  if (state.carrier.families[FOOD]!.rule === 'never') {
    return { id: 'food-want-carrier', ref: { kind: 'panel', panel: 'balances', page: 'food' } };
  }
  if (canRaise(state, 'fishery')) {
    return { id: 'food-want-river', ref: { kind: 'tool', tool: 'building', variant: 'fishery' } };
  }
  if (zoneOpen(state, 'farms')) {
    return { id: 'food-want-land', ref: { kind: 'tool', tool: 'zone', variant: 'farms' } };
  }
  return null;
}

/** What was done about food since the line was dealt: a maker or a store marked out, land for one, a rule. */
function foodDeed(state: WorldState, key: string): AskLook | null {
  const line = lineOf(state, key);
  if (!line) return null;
  const raised = raisedSince(state, line.from, (b, def) => {
    if (hasTag(b, 'granary')) return true;
    return (
      (methodOf(b) ?? def.methods?.[0])?.outputs.some(([g]) => isFood(content.goodIndex.get(g) ?? -1)) ??
      false
    );
  });
  if (raised.n > 0) return { standing: 'done', by: raised.by };
  if (zonedTiles(state, 'farms') >= (line.base ?? 0) + FIELD_TILES) return { standing: 'done' };
  if (line.ref?.kind === 'panel' && state.carrier.families[FOOD]!.rule !== 'never')
    return { standing: 'done' };
  return null;
}

function foodAsk(state: WorldState, pressing: boolean): Ask | null {
  const cover = familyCover(state, FOOD);
  const [gone, low, thin] = TABLE.foodDays;
  if (state.residents.length === 0 || cover >= (pressing ? low! : thin!)) return null;
  const lever = foodLever(state);
  if (!lever) return null;
  const worst = cover < gone!;
  return ask(state, {
    source: 'larder',
    subject: worst ? 'hunger' : 'food',
    lane: 'ledger',
    weight: worst ? W.food[0] : cover < low! ? W.food[1] : W.food[2],
    words: worst ? 'food-gone' : 'food-low',
    lever: lever.id,
    fills: [['days', daysWord(cover)], ['mouths', state.residents.length], ...(lever.fills ?? [])],
    ref: lever.ref,
    ...(lever.take && { take: lever.take }),
    about: 'food',
    base: zonedTiles(state, 'farms'),
  });
}

/** Homes that woke up cold, or a woodpile that will not last to the thaw. */
function fuelAsk(state: WorldState, pressing: boolean): Ask | null {
  const { season, day } = seasonNow(state);
  if (season !== 2 && season !== 3) return null;
  const cold = season === 3 ? warmthReport(state).cold : 0;
  if (pressing && cold === 0) return null;
  const cover = familyCover(state, FUEL);
  const short = woodpileShort(state);
  if (cold === 0 && !short) return null;
  const { rule } = state.carrier.families[FUEL]!;
  // A lodge raised in winter fells its first tree too late: what is short then comes on the cart.
  const cart = season === 3 && rule === 'essentials' && !passClosed(state);
  const carrier = rule === 'never' || cart;
  const lodge = canRaise(state, 'foresters-lodge');
  if (!carrier && !lodge) return null;
  const low = season === 3 && cover < TABLE.fuelDays;
  // In winter with days of it left, and none cold, the woodpile is only a number.
  if (season === 3 && cold === 0 && !low) return null;
  const weight = cold > 0 ? W.fuel[0] : low ? W.fuel[1] : day >= 4 ? W.fuel[3] : W.fuel[2];
  return ask(state, {
    source: 'larder',
    subject: cold > 0 ? 'cold' : 'fuel',
    lane: 'ledger',
    weight,
    words: cold > 0 ? 'fuel-cold' : 'fuel-short',
    lever: cart ? 'fuel-want-cart' : carrier ? 'fuel-want-carrier' : 'fuel-want-lodge',
    fills: [
      ['days', daysWord(cover)],
      ['left', `${countWord(Math.max(1, winterDaysAhead(state)))} days`],
      ['n', cold],
      ['s', cold === 1 ? '' : 's'],
      ['them', cold === 1 ? 'it' : 'them'],
    ],
    ref: carrier
      ? { kind: 'panel', panel: 'balances', page: 'fuel' }
      : { kind: 'tool', tool: 'building', variant: 'foresters-lodge' },
    about: 'fuel',
  });
}

function fuelLook(state: WorldState, key: string): AskLook {
  const line = lineOf(state, key);
  const raised = raisedSince(
    state,
    line?.from ?? state.nextId,
    (_b, def) => !!def.tags?.includes('forestry'),
  );
  if (raised.n > 0) return { standing: 'done', by: raised.by };
  const { season } = seasonNow(state);
  const { rule } = state.carrier.families[FUEL]!;
  if (line?.ref?.kind === 'panel' && (season === 3 ? rule === 'always' : rule !== 'never'))
    return { standing: 'done' };
  if (season !== 2 && season !== 3) return { standing: 'gone' };
  if (key === 'larder:cold') return { standing: warmthReport(state).cold > 0 ? 'open' : 'done' };
  return { standing: woodpileShort(state) ? 'open' : 'done' };
}

/** The winter's store under the mark of the season's plan, from midsummer to the first snow. */
function reserveAsk(state: WorldState): Ask | null {
  const { season, day } = seasonNow(state);
  if (season % SEASONS_PER_YEAR === 3 || !marksStand(state)) return null;
  const mark = winterMark(state, FOOD);
  if (mark === null || mark <= 0) return null;
  const cover = familyCover(state, FOOD);
  if (cover >= mark * 100) return null;
  const lever = foodLever(state);
  if (!lever) return null;
  return ask(state, {
    source: 'larder',
    subject: 'reserve',
    lane: 'ledger',
    weight: season === 1 ? W.reserve[0] : day >= 4 ? W.reserve[2] : W.reserve[1],
    words: 'reserve',
    lever: lever.id,
    fills: [['days', daysWord(cover)], ['mark', `${countWord(mark)} days`], ...(lever.fills ?? [])],
    ref: lever.ref,
    ...(lever.take && { take: lever.take }),
    about: 'food',
    value: Math.floor(cover / 100),
    target: mark,
    base: zonedTiles(state, 'farms'),
  });
}

/** Nobody in particular filled the larder: the town did, or the season. */
const NOBODY: SeatId[] = [];

export const larderAsks: AskSource = {
  id: 'larder',
  urgent: true,
  asks(state, pressing = false) {
    const all = [foodAsk(state, pressing), fuelAsk(state, pressing), pressing ? null : reserveAsk(state)];
    return all.filter((a): a is Ask => a !== null);
  },
  look(state, key) {
    if (key === 'larder:cold' || key === 'larder:fuel') return fuelLook(state, key);
    const cover = familyCover(state, FOOD);
    if (key === 'larder:reserve') {
      const mark = winterMark(state, FOOD);
      const count = { value: Math.floor(cover / 100), target: mark ?? 0 };
      const deed = foodDeed(state, key);
      if (deed) return { ...deed, ...(mark ? count : {}) };
      if (mark === null || seasonNow(state).season === 3) return { standing: 'gone' };
      return cover >= mark * 100
        ? { standing: 'done', ...count, by: NOBODY }
        : { standing: 'open', ...count };
    }
    const deed = foodDeed(state, key);
    if (deed) return deed;
    return cover >= TABLE.foodDays[2] ? { standing: 'done', by: NOBODY } : { standing: 'open' };
  },
};
