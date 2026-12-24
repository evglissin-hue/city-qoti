// A building idle for want of something a player can fix (docs/spec/23-two-at-the-table.md, 1). The
// Ledger's. It reads the same status bits the building's card does; short of hands is not here, since what
// mends that is a home, and the land has its own source.
import { content, TABLE } from '@qoti/content';
import { BuildingStatus, GOOD_FAMILIES, MAP_SIZE } from '../../../constants';
import type { Ask, AskRef, AskTool, Building, WorldState } from '../../../contracts';
import { buildingRect } from '../../../conditions/geo';
import { canPaintRoad } from '../../../rules/road';
import { findById } from '../../../state/entities';
import { worldIndex } from '../../../state/worldIndex';
import { hasTag, isFood, methodOf } from '../../../state/zones';
import { outletName } from '../../../view/gaps';
import { carrierCovers, makerFamily, rawInputs } from '../../carrier/api';
import { storeInRange, storehouseReach, type Reach } from '../../logistics/range';
import { doorTile } from '../../movement/api';
import { fullOutput } from '../../production/status';
import { frontOf } from '../../threats/api';
import { ask } from '../ask';
import { raisedSince } from '../credit';
import { lineOf } from '../lines';
import { canBuild, canSpend, zonedNear } from '../means';
import { type AskSource, subjectOf } from '../source';
import type { Fills } from '../words';

const W = TABLE.weight;

export interface Trouble {
  kind: 'road' | 'fields' | 'full' | 'input';
  words: string;
  fills: Fills;
  ref: AskRef;
  take?: AskTool;
  about: string;
  base?: number;
}

/** A path would go on the tile before a door: nobody is asked to lay one over a rock or a bench. */
function pathFits(state: WorldState, front: number): boolean {
  const x = front % MAP_SIZE;
  return canPaintRoad(worldIndex(state).reader, 'path', [[x, (front - x) / MAP_SIZE]]).ok;
}

/** What a building waits for that the two of you could see to, or null. */
export function trouble(state: WorldState, b: Building, reaches: () => Reach[]): Trouble | null {
  const rt = b.rt;
  const def = content.buildingById.get(b.def);
  if (!rt || !def || b.stage !== 'built' || rt.paused || def.housing) return null;
  const shop: Fills = [['shop', outletName(state, b)]];
  const here: AskRef = { kind: 'building', id: b.id };
  if (rt.status & BuildingStatus.noRoad && canSpend(state, 4) && pathFits(state, frontOf(b))) {
    return {
      kind: 'road',
      words: 'idle-road',
      fills: shop,
      ref: here,
      take: { tool: 'lane' },
      about: 'roads',
    };
  }
  if (rt.status & BuildingStatus.noFields) {
    return {
      kind: 'fields',
      words: 'idle-fields',
      fills: shop,
      ref: here,
      take: { tool: 'zone', variant: 'farms' },
      about: 'land',
      base: zonedNear(state, 'farms', buildingRect(b, def), 6),
    };
  }
  if (rt.workers.length === 0) return null;
  const method = methodOf(b);
  if (rt.status & BuildingStatus.outputFull && method) {
    const good = fullOutput(def, rt, method);
    if (good < 0 || storeInRange(reaches(), doorTile(b), good)) return null;
    const food = isFood(good);
    const store = food ? 'granary' : 'storehouse';
    if (!canBuild(state, store)) return null;
    return {
      kind: 'full',
      words: 'idle-full',
      fills: [...shop, ['good', content.goods[good]!.label], ['store', store], ['a', 'a']],
      ref: here,
      take: { tool: 'building', variant: store },
      about: food ? 'food' : 'stores',
    };
  }
  if (rt.status & BuildingStatus.missingInput) {
    for (const g of rawInputs(b)) {
      if ((rt.input[g] ?? 0) > 0 || (state.economy.yesterday.produced[g] ?? 0) > 0) continue;
      const family = makerFamily(b);
      if (family === null || carrierCovers(state, b, g)) continue;
      return {
        kind: 'input',
        words: 'idle-input',
        fills: [...shop, ['good', content.goods[g]!.label], ['family', GOOD_FAMILIES[family]!]],
        // The rule that counts is the one for what it makes (a baker's grain comes under Food).
        ref: { kind: 'panel', panel: 'balances', page: GOOD_FAMILIES[family]! },
        about: `goods.${g}`,
      };
    }
  }
  return null;
}

export const idleAsks: AskSource = {
  id: 'idle',
  asks(state) {
    let known: Reach[] | null = null;
    const reaches = (): Reach[] => (known ??= storehouseReach(state));
    let best: { b: Building; t: Trouble; hands: number } | null = null;
    for (const b of state.buildings) {
      const t = trouble(state, b, reaches);
      if (!t) continue;
      const hands = b.rt!.workers.length;
      if (!best || hands > best.hands) best = { b, t, hands };
    }
    if (!best) return [];
    const { b, t, hands } = best;
    const one: Ask = ask(state, {
      source: 'idle',
      subject: `${t.kind}.${b.id}`,
      lane: 'ledger',
      weight: W.idle + Math.min(W.idleMost, hands * 2),
      words: t.words,
      fills: t.fills,
      ref: t.ref,
      ...(t.take && { take: t.take }),
      about: t.about,
      ...(t.base !== undefined && { base: t.base }),
    });
    return [one];
  },
  look(state, key) {
    const [kind, id] = subjectOf(key).split('.') as [Trouble['kind'], string];
    const b = findById(state.buildings, Number(id));
    const rt = b?.rt;
    const def = b && content.buildingById.get(b.def);
    if (!b || !rt || !def || rt.paused) return { standing: 'gone' };
    const line = lineOf(state, key);
    const from = line?.from ?? state.nextId;
    switch (kind) {
      case 'road':
        return { standing: state.map.road[frontOf(b)] ? 'done' : 'open' };
      case 'fields': {
        if (!(rt.status & BuildingStatus.noFields)) return { standing: 'done' };
        const zoned = zonedNear(state, 'farms', buildingRect(b, def), 6);
        return { standing: line?.base !== undefined && zoned > line.base ? 'done' : 'open' };
      }
      case 'full': {
        const raised = raisedSince(state, from, (x) => hasTag(x, 'storehouse'));
        if (raised.n > 0) return { standing: 'done', by: raised.by };
        return { standing: rt.status & BuildingStatus.outputFull ? 'open' : 'done' };
      }
      case 'input': {
        const g = Number((line?.about ?? '').slice('goods.'.length));
        if (carrierCovers(state, b, g)) return { standing: 'done' };
        return { standing: rt.status & BuildingStatus.missingInput ? 'open' : 'done' };
      }
    }
  },
};
