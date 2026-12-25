// A wish that could be granted today (docs/spec/23-two-at-the-table.md, 1; 12-hearth.md, Wishes). In the
// wish's own lane, and in its own words where they fit the card: what this adds is the plainest way to do
// it. A wish whose answer is weeks of growing is left to the Wishes book.
import { content, pieceWords, TABLE, type Condition, type Target, type WishTemplate } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_DAY } from '../../../constants';
import type { Ask, AskTool, Building, Rect, Wish, WorldState } from '../../../contracts';
import { countNear, evaluate, placeRect, type Binding } from '../../../conditions';
import {
  buildingRect,
  decorInRect,
  decorTileX,
  decorTileZ,
  expandRect,
  rectGap2,
  within,
} from '../../../conditions/geo';
import { findRoute } from '../../../conditions/route';
import { Water } from '../../../map/layers';
import { findById } from '../../../state/entities';
import { hasTag } from '../../../state/zones';
import { wishView } from '../../../view/hamlet';
import { achievable } from '../../hearth/wishes/achievable';
import { liveBinding } from '../../hearth/wishes';
import { doorTileOf } from '../../movement/api';
import { ask } from '../ask';
import { buildingNear, raisedSince, roomFor, tilesRect, pieceToTake, tilesFor } from '../credit';
import { charterCounts, lineOf } from '../lines';
import { canBuild, canSpend, fitsNear, PIECE_COINS, zonedNear, zoneOpen } from '../means';
import { type AskLook, type AskSource, subjectOf } from '../source';
import { article, countWord, type Fills } from '../words';

const S = MAP_SIZE;

/** What would grant a wish, as the card says it. */
interface Way {
  lever: string;
  fills: Fills;
  /** What to have in hand for it. */
  take?: AskTool | null;
  /** It wants something raised, which is done when the site is marked out and granted when it stands. */
  raises?: { id: string; fits: (b: Building) => boolean; near: Rect; within: number };
  /** A count to watch, when it wants several. */
  value?: number;
  target?: number;
  base?: number;
}

function word(t: Target, n: number): string | null {
  if ('tag' in t) {
    const row = pieceWords.find(([tag]) => tag === t.tag);
    return row ? (n === 1 ? row[1] : row[2]) : null;
  }
  if ('decor' in t) return (content.decorById.get(t.decor)?.name ?? t.decor).toLowerCase();
  if ('tree' in t) return n === 1 ? 'tree' : 'trees';
  return null;
}

/** The cheapest building that answers to a target and may be put down today: a wish for a stall wants no square. */
function buildingFor(state: WorldState, t: Target): string | null {
  if (!('building' in t || 'buildingTag' in t)) return null;
  const id = 'building' in t ? t.building : t.buildingTag;
  let best: string | null = null;
  let least = Infinity;
  for (const def of content.buildings) {
    if (def.id !== id && !def.tags?.includes(id)) continue;
    const coins = def.cost?.coins ?? 0;
    if (coins >= least || !canBuild(state, def.id)) continue;
    best = def.id;
    least = coins;
  }
  return best;
}

/** The nearest standing building that answers to a target, within reach of a rect. */
function standing(state: WorldState, t: Target, near: Rect, n: number): Building | null {
  if (!('building' in t || 'buildingTag' in t)) return null;
  const id = 'building' in t ? t.building : t.buildingTag;
  let best: Building | null = null;
  let gap = Infinity;
  for (const b of state.buildings) {
    if (b.stage !== 'built' || !hasTag(b, id)) continue;
    const g = rectGap2(buildingRect(b), near);
    if (within(g, n) && g < gap) {
      gap = g;
      best = b;
    }
  }
  return best;
}

/** A tile with open water (or only a pond) within `n` steps of it. */
function byWater(state: WorldState, n: number, only = 0): (x: number, z: number) => boolean {
  return (x, z) => {
    for (let dz = -n; dz <= n; dz++)
      for (let dx = -n; dx <= n; dx++) {
        const tx = x + dx;
        const tz = z + dz;
        if (tx < 0 || tz < 0 || tx >= S || tz >= S || !within(dx * dx + dz * dz, n)) continue;
        const w = state.map.water[tz * S + tx]!;
        if (w && (only === 0 || w === only)) return true;
      }
    return false;
  };
}

/** Steps of a walk with a lantern's light on them, whether or not it is lit at this hour. */
function litSteps(state: WorldState, walk: readonly number[]): number {
  const lit = new Set<number>();
  const box = tilesRect(walk);
  for (const d of decorInRect(state, expandRect(box, 1))) {
    if (!content.decorById.get(d.def)?.tags.includes('lantern')) continue;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) lit.add((decorTileZ(d) + dz) * S + decorTileX(d) + dx);
  }
  return walk.filter((i) => lit.has(i)).length;
}

function nearWay(
  state: WorldState,
  cond: Extract<Condition, { near: unknown }>,
  bind: Binding,
  home: string,
): Way | null {
  const n = cond.near;
  const place = placeRect(state, n.of, bind);
  if (!place) return null;
  const where = n.of === 'nearestMarket' ? 'the market stall' : n.of === 'home' ? home : null;
  if (where === null) return null;
  const steps: Fills = [
    ['home', where],
    ['steps', n.within],
  ];
  if ('home' in n) {
    if (!zoneOpen(state, 'homes-low')) return null;
    return {
      lever: 'wish-neighbor',
      fills: steps,
      take: { tool: 'zone', variant: 'homes-low' },
      base: zonedNear(state, 'homes-low', place, n.within),
    };
  }
  if (n.also) {
    // Something beside something: a lamp at the well, a bench by the river.
    const side = n.also.target;
    if ('water' in side) {
      const piece = word(n, 1);
      if (!piece || !('tag' in n) || !roomFor(state, n.tag, place, n.within, byWater(state, n.also.within)))
        return null;
      return {
        lever: 'wish-water',
        fills: [...steps, ['a', article(piece)], ['piece', piece]],
        take: pieceToTake(state, n.tag),
      };
    }
    const host = standing(state, n, place, n.within);
    const piece = word(side, 1);
    if (!host || !piece || !('tag' in side) || !roomFor(state, side.tag, buildingRect(host), n.also.within))
      return null;
    const name = (content.buildingById.get(host.def)?.name ?? 'it').toLowerCase();
    return {
      lever: 'wish-by',
      fills: [
        ['a', article(piece)],
        ['piece', piece],
        ['steps', n.also.within],
        ['thing', `the ${name}`],
      ],
      take: pieceToTake(state, side.tag),
    };
  }
  const need = n.atLeast ?? 1;
  const piece = word(n, 1);
  if (piece) {
    const have = countNear(state, n, place, n.within, need);
    const left = Math.max(1, need - have);
    if ('tag' in n && tilesFor(state, n.tag, place, n.within, left) < left) return null;
    const fills: Fills = [
      ...steps,
      ['a', article(piece)],
      ['piece', piece],
      ['n', left],
      ['pieces', word(n, left) ?? piece],
    ];
    const take: AskTool | null =
      'tag' in n
        ? pieceToTake(state, n.tag)
        : 'decor' in n
          ? { tool: 'decor', variant: n.decor }
          : { tool: 'tree' };
    if (need === 1) return { lever: 'wish-near', fills, take };
    return { lever: have > 0 ? 'wish-near-more' : 'wish-near-some', fills, take, value: have, target: need };
  }
  const id = buildingFor(state, n);
  if (id === null) return null;
  const name = content.buildingById.get(id)!.name.toLowerCase();
  const key = 'building' in n ? n.building : 'buildingTag' in n ? n.buildingTag : id;
  return {
    lever: 'wish-near',
    fills: [...steps, ['a', article(name)], ['piece', name]],
    take: { tool: 'building', variant: id },
    raises: { id, fits: (b) => hasTag(b, key), near: place, within: n.within },
  };
}

function codeWay(
  state: WorldState,
  cond: Extract<Condition, { code: string }>,
  bind: Binding,
  home: string,
): Way | null {
  const get = (name: string, or: number): number => cond.params?.find(([k]) => k === name)?.[1] ?? or;
  const place = placeRect(state, 'home', bind);
  if (!place) return null;
  switch (cond.code) {
    case 'pondNear':
      return {
        lever: 'wish-pond',
        fills: [
          ['tiles', get('size', 1)],
          ['steps', get('within', 6)],
          ['home', home],
        ],
        take: { tool: 'pond' },
      };
    case 'benchByPond': {
      const by = get('by', 2);
      if (!roomFor(state, 'bench', place, get('within', 10), byWater(state, by, Water.pond))) return null;
      return { lever: 'wish-bench-pond', fills: [['steps', by]], take: pieceToTake(state, 'bench') };
    }
    case 'waterServed': {
      if (!canBuild(state, 'well')) return null;
      const radius = content.buildingById.get('well')?.coverage?.find((c) => c.kind === 'water')?.radius ?? 8;
      return {
        lever: 'wish-well',
        fills: [
          ['steps', radius],
          ['home', home],
        ],
        take: { tool: 'building', variant: 'well' },
        raises: { id: 'well', fits: (b) => hasTag(b, 'well'), near: place, within: radius },
      };
    }
    case 'pathRoute':
    case 'lanternRoute': {
      if (!bind.home || !bind.work) return null;
      const from = doorTileOf(state, bind.work);
      const to = doorTileOf(state, bind.home);
      const walk = from >= 0 && to >= 0 ? findRoute(state, from, to, false) : null;
      const work = findById(state.buildings, bind.work);
      if (!walk || !work) return null;
      const job = `the ${(content.buildingById.get(work.def)?.name ?? 'work').toLowerCase()}`;
      if (cond.code === 'pathRoute') {
        const grass = walk.filter((i) => !state.map.road[i]).length;
        return {
          lever: 'wish-path',
          fills: [
            ['work', job],
            ['home', home],
            ['tiles', `${countWord(grass)} ${grass === 1 ? 'step' : 'steps'}`],
          ],
          take: { tool: 'path' },
          value: walk.length - grass,
          target: walk.length,
        };
      }
      const share = get('share', 50);
      return {
        lever: 'wish-lanterns',
        fills: [
          ['work', job],
          ['home', home],
        ],
        take: pieceToTake(state, 'lantern'),
        value: litSteps(state, walk),
        target: Math.ceil((walk.length * share) / 100),
      };
    }
    default:
      return null;
  }
}

/**
 * The plainest way to grant a wish, or null when it is not a day's work or cannot be done now. A wish for
 * quiet is one of those: what a hedge takes off a workshop's noise nobody can promise.
 */
function wayOf(state: WorldState, cond: Condition, bind: Binding, home: string): Way | null {
  if (!achievable(state, cond)) return null;
  if ('any' in cond) {
    for (const c of cond.any) {
      const way = wayOf(state, c, bind, home);
      if (way) return way;
    }
    return null;
  }
  if ('near' in cond) return nearWay(state, cond, bind, home);
  if ('code' in cond) return codeWay(state, cond, bind, home);
  return null;
}

/**
 * The wish in its own words: as it was voiced when that fits the card, else in another of the ways it
 * might have been, else the first sentence of it when that much says it.
 */
function ownWords(state: WorldState, w: Wish, t: WishTemplate, given: string): string | null {
  const whole: string[] = [];
  let first: string | null = null;
  for (let k = 0; k < t.text.length; k++) {
    const said = wishView(state, { ...w, variant: w.variant + k }).text;
    if (said.length <= TABLE.most) {
      whole.push(said);
      break;
    }
    const one = said.slice(0, said.search(/[.?]\s/) + 1);
    if (first === null && one.length > 0 && one.length <= TABLE.most && one.includes(given)) first = one;
  }
  return whole[0] ?? first;
}

function read(state: WorldState, id: number): { w: Wish; t: WishTemplate; bind: Binding } | null {
  const w = findById(state.wishes, id);
  const t = w && content.wishById.get(w.template);
  return w && t ? { w, t, bind: liveBinding(state, w, t) } : null;
}

export const wishAsks: AskSource = {
  id: 'wish',
  asks(state) {
    const W = TABLE.weight;
    const out: Ask[] = [];
    if (!canSpend(state, PIECE_COINS)) return out;
    const counted = charterCounts(state, 'wishesGranted');
    for (const w of state.wishes) {
      const one = read(state, w.id);
      const r = findById(state.residents, w.residentId);
      if (!one || !r) continue;
      const way = wayOf(state, one.t.target, one.bind, `${r.given}'s door`);
      if (!way) continue;
      if (way.raises && !fitsNear(state, way.raises.id, way.raises.near, way.raises.within)) continue;
      // One that will be let go before tomorrow is no evening's work: it would be gone from under the hand.
      const left = w.expiresTick - state.tick;
      if (left < TICKS_PER_DAY) continue;
      const last = left < 2 * TICKS_PER_DAY;
      const asked = ask(state, {
        source: 'wish',
        subject: `${w.id}.${w.residentId}.${w.template}`,
        lane: one.t.lane,
        weight:
          W.wish +
          (last ? W.wishLast : 0) +
          (way.raises ? W.wishBuilding : 0) +
          (counted ? W.wishCharter : 0) +
          Math.min(4, r.bond),
        words: 'wish',
        lever: way.lever,
        fills: [['name', r.given], ...way.fills],
        ref: { kind: 'wish', id: w.id },
        ...(way.take && { take: way.take }),
        ...(way.value !== undefined && { value: way.value }),
        ...(way.target !== undefined && { target: way.target }),
        ...(way.base !== undefined && { base: way.base }),
      });
      const own = ownWords(state, w, one.t, r.given);
      out.push(own ? { ...asked, text: own } : asked);
    }
    return out;
  },
  look(state, key): AskLook {
    const [id, who, template] = subjectOf(key).split('.');
    const one = read(state, Number(id));
    const line = lineOf(state, key);
    if (!one) {
      // Granted in the very hour it came true, or let go: the week's digest knows which.
      const granted = state.stats.digest.some(([r, t]) => r === Number(who) && t === template);
      return { standing: granted ? 'done' : 'gone' };
    }
    const r = findById(state.residents, one.w.residentId);
    if (evaluate(state, one.t.target, one.bind)) return { standing: 'done', ...count(line) };
    const way = wayOf(state, one.t.target, one.bind, `${r?.given ?? ''}'s door`);
    // The room for it has been built on, or the ground has frozen: the wish waits in its book.
    if (!way) return { standing: 'gone' };
    if (way.raises && line) {
      const { fits, near, within: n } = way.raises;
      const raised = raisedSince(state, line.from, (b, def) => fits(b) && buildingNear(b, def, near, n));
      if (raised.n > 0) return { standing: 'done', by: raised.by };
    }
    if (way.lever === 'wish-neighbor' && line?.base !== undefined && (way.base ?? 0) > line.base)
      return { standing: 'done' };
    return way.target !== undefined
      ? { standing: 'open', value: way.value ?? 0, target: way.target }
      : { standing: 'open' };
  },
};

function count(line: ReturnType<typeof lineOf>): { value?: number; target?: number } {
  return line?.target === undefined ? {} : { value: line.target, target: line.target };
}
