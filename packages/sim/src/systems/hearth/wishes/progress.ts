// Playtest round six: for each wish voiced, what it still wants in plain words ("2 of 3 flowers
// within three steps of the home"; "the walk to work crosses 5 tiles of grass"), for the Wishes
// book. It reads the same conditions the wish is granted by.
import { content, type Condition, type Target } from '@qoti/content';
import { MAP_SIZE } from '../../../constants';
import type { Rect, WishProgressView, WorldState } from '../../../contracts';
import { charmAt, countNear, placeRect, placeBuildingId, type Binding } from '../../../conditions';
import {
  buildingRect,
  decorInRect,
  decorTileX,
  decorTileZ,
  expandRect,
  rectGap2,
} from '../../../conditions/geo';
import { rankAtLeast } from '../../../state/village';
import { findRoute } from '../../../conditions/route';
import { doorTileOf } from '../../movement/api';
import { achievable } from './achievable';
import { liveBinding } from './index';
import { benchByPond, pantryHolds, pondNear, shelfInReach } from './predicates';
import { waterServedCode, wellInReach } from '../../residents/needs';

const S = MAP_SIZE;

/** A decor tag as the Wishes book says it: [tag, one, many]. P7G added the seasonal repertoire's. */
const TAG_WORDS: readonly (readonly [string, string, string])[] = [
  ['bench', 'bench', 'benches'],
  ['birds', 'bird table', 'bird tables'],
  ['blossom', 'blossom tree', 'blossom trees'],
  ['dovecote', 'dovecote', 'dovecotes'],
  ['fire', 'brazier', 'braziers'],
  ['flower', 'flower', 'flowers'],
  ['fruit', 'fruit tree', 'fruit trees'],
  ['hedge', 'hedge', 'hedges'],
  ['herb', 'herb planter', 'herb planter'],
  ['light', 'lantern', 'lanterns'],
  ['play', 'swing', 'swings'],
  ['rain', 'rain barrel', 'rain barrels'],
  ['seat', 'seat', 'seats'],
];

function word(t: Target, n: number): string {
  const plural = n !== 1;
  if ('tag' in t) {
    for (const [tag, one, many] of TAG_WORDS) if (tag === t.tag) return plural ? many : one;
    return t.tag;
  }
  if ('decor' in t) return (content.decorById.get(t.decor)?.name ?? t.decor).toLowerCase();
  if ('building' in t) return (content.buildingById.get(t.building)?.name ?? t.building).toLowerCase();
  if ('buildingTag' in t) {
    // R1: a trade by its name ("a market garden", not "a market-garden").
    if (t.buildingTag === 'market') return plural ? 'market stalls' : 'market stall';
    return content.tradeById.get(t.buildingTag)?.name.toLowerCase() ?? t.buildingTag;
  }
  if ('buildingCategory' in t) return t.buildingCategory;
  if ('tree' in t) return plural ? 'trees' : 'tree';
  if ('water' in t) return 'water';
  if ('road' in t) return 'road';
  return plural ? 'neighbors' : 'neighbor';
}

/** "1 of 3 flowers within 3 steps of the home". */
function nearText(
  state: WorldState,
  cond: Extract<Condition, { near: unknown }>,
  bind: Binding,
): string | null {
  const n = cond.near;
  const place = placeRect(state, n.of, bind);
  if (!place) return null;
  const need = n.atLeast ?? 1;
  const have = countNear(
    state,
    n,
    place,
    n.within,
    need,
    n.excludeSelf ? placeBuildingId(n.of, bind) : 0,
    n.also,
  );
  if (have >= need) return null;
  const where =
    n.of === 'home'
      ? 'the home'
      : n.of === 'work'
        ? 'work'
        : n.of === 'nearestMarket'
          ? 'the market'
          : 'there';
  // P7G: "a well ... (with a lantern within 2 steps of it)"; water reads as it did.
  const also = !n.also
    ? ''
    : 'water' in n.also.target
      ? ` (each within ${n.also.within} steps of water)`
      : ` (with a ${word(n.also.target, 1)} within ${n.also.within} steps of it)`;
  return need === 1
    ? `a ${word(n, 1)} within ${n.within} steps of ${where}${also}`
    : `${have} of ${need} ${word(n, need)} within ${n.within} steps of ${where}${also}`;
}

/** P1 (playtest): what a water wish still wants, by why the household goes without. */
function waterText(state: WorldState, bind: Binding): string | null {
  if (waterServedCode(state, bind)) return null;
  if (wellInReach(state, bind))
    return 'room at a well: the one whose radius reaches the home serves all it can';
  const radius = content.buildingById.get('well')?.coverage?.find((c) => c.kind === 'water')?.radius ?? 8;
  return `a well within ${radius} steps of the door at home`;
}

function routeText(
  state: WorldState,
  code: string,
  bind: Binding,
  params: readonly [string, number][],
): string | null {
  if (!bind.home || !bind.work) return null;
  const from = doorTileOf(state, bind.work);
  const to = doorTileOf(state, bind.home);
  const walk = from >= 0 && to >= 0 ? findRoute(state, from, to, false) : null;
  if (!walk) return 'a way to walk from the door at work to the door at home';
  if (code === 'pathRoute') {
    const grass = walk.filter((i) => !state.map.road[i]).length;
    return grass > 0
      ? `a path all the way from the door at work to the door at home (the walk crosses ${grass} ${grass === 1 ? 'tile' : 'tiles'} of grass)`
      : null;
  }
  // lanternRoute: lanterns light a share of the walk home.
  let x0 = S;
  let z0 = S;
  let x1 = -1;
  let z1 = -1;
  for (const i of walk) {
    const x = i % S;
    const z = (i - x) / S;
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  }
  const lit = new Set<number>();
  for (const d of decorInRect(state, expandRect([x0, z0, x1, z1], 1))) {
    if (!content.decorById.get(d.def)?.tags.includes('lantern')) continue;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) lit.add((decorTileZ(d) + dz) * S + decorTileX(d) + dx);
  }
  const share = Math.round((walk.filter((i) => lit.has(i)).length * 100) / walk.length);
  const want = params.find(([k]) => k === 'share')?.[1] ?? 50;
  return share < want ? `lanterns along ${want}% of the walk home from work (${share}% lit now)` : null;
}

/**
 * The noisiest building near a place, and the remedies the town has: a hedge, a wall or trees beside
 * the home (P1), moving it, or quiet hours.
 */
function noiseAdvice(state: WorldState, place: Rect): string {
  let loud = '';
  let loudV = 0;
  for (const b of state.buildings) {
    const def = content.buildingById.get(b.def);
    if (!def) continue;
    let v = 0;
    if (b.stage === 'construction') v = 3 * 100;
    else
      for (const c of def.charm ?? []) {
        if (c.category !== 'noise') continue;
        const reach = c.radius + 1;
        const d2 = rectGap2(buildingRect(b, def), place);
        if (d2 >= reach * reach) continue;
        v += Math.abs(c.value) * 100 - Math.trunc((Math.abs(c.value) * 100 * d2) / (reach * reach));
      }
    if (v > loudV) {
      loudV = v;
      loud = def.name.toLowerCase();
    }
  }
  const quiet = rankAtLeast(state, 'village') ? ', or set Quiet Hours in the Policies book' : '';
  const soften = 'a hedge, a low wall or a few trees beside the home soften it';
  return loud
    ? ` (loudest near the home: the ${loud}; ${soften}, or move it${quiet})`
    : ` (${soften}, or move the noisy neighbor${quiet})`;
}

function explain(state: WorldState, cond: Condition, bind: Binding): string | null {
  if ('near' in cond) return nearText(state, cond, bind);
  if ('any' in cond) {
    const parts = cond.any.map((c) => explain(state, c, bind));
    if (parts.some((p) => p === null)) return null;
    // Only name the ways the town can actually do now (a locked herb planter is not one of them).
    const open = cond.any.flatMap((c, i) => (achievable(state, c) ? [parts[i]!] : []));
    return (open.length ? open : parts.filter(Boolean)).join(', or ');
  }
  if ('all' in cond) {
    const parts = cond.all.map((c) => explain(state, c, bind)).filter((p): p is string => !!p);
    return parts.length ? parts.join('; and ') : null;
  }
  if ('code' in cond && (cond.code === 'pathRoute' || cond.code === 'lanternRoute'))
    return routeText(state, cond.code, bind, cond.params ?? []);
  if ('code' in cond && cond.code === 'waterServed') return waterText(state, bind);
  // R1 (R1D): Fresh Fish wants it on a shelf in reach.
  if ('code' in cond && cond.code === 'shelfInReach' && cond.ref) {
    if (shelfInReach(state, bind, cond.params ?? [], cond.ref)) return null;
    const good = (content.goodById.get(cond.ref)?.name ?? cond.ref).toLowerCase();
    return `${good} in stock at a market stall whose reach covers the home`;
  }
  // P7G: A Full Woodpile reads the household's own pantry.
  if ('code' in cond && cond.code === 'pantryHolds' && cond.ref) {
    if (pantryHolds(state, bind, cond.params ?? [], cond.ref)) return null;
    const good = (content.goodById.get(cond.ref)?.name ?? cond.ref).toLowerCase();
    const want = cond.params?.find(([k]) => k === 'atLeast')?.[1] ?? 1;
    return `${want} ${good} put by at the home (households stock up each morning while the town has some to take)`;
  }
  // P8H: the water wishes. The Hearth's Pond tool (Nature) digs, Erase fills in, and a bench is Decor.
  if ('code' in cond && cond.code === 'pondNear') {
    if (pondNear(state, bind, cond.params ?? [])) return null;
    const get = (name: string, fallback: number) => cond.params?.find(([k]) => k === name)?.[1] ?? fallback;
    const size = get('size', 1);
    return `a pond of ${size} ${size === 1 ? 'tile' : 'tiles'} or more within ${get('within', 6)} tiles of the home (the Pond tool in the Nature group digs one on low, green ground)`;
  }
  if ('code' in cond && cond.code === 'benchByPond') {
    if (benchByPond(state, bind, cond.params ?? [])) return null;
    return 'a bench set within two tiles of a pond, not far from the home';
  }
  if ('charm' in cond && cond.charm.atMost !== undefined) {
    const place = placeRect(state, cond.charm.of, bind);
    if (!place) return null;
    const v = charmAt(state, place, cond.charm.layer, cond.charm.radius ?? 0);
    if (v <= cond.charm.atMost) return null;
    const base = `less ${cond.charm.layer} at the home (${v} now, ${cond.charm.atMost} or less)`;
    return cond.charm.layer === 'noise' ? `${base}${noiseAdvice(state, place)}` : base;
  }
  return null;
}

/** What each voiced wish still wants, where the conditions can say it. */
export function wishProgress(state: WorldState): WishProgressView[] {
  const out: WishProgressView[] = [];
  for (const w of state.wishes) {
    const t = content.wishById.get(w.template);
    if (!t) continue;
    const wants = explain(state, t.target, liveBinding(state, w, t));
    if (wants) out.push({ id: w.id, wants });
  }
  return out;
}
