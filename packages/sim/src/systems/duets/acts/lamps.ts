// Light the walk from either end (docs/spec/23-two-at-the-table.md, 8): the lamps along one straight road of
// a Lantern Walk are left dark for an evening. Each of two people starts at an end of it with a taper, goes
// from lamp to lamp by themselves, and holds the flame to each until it takes. Now and then a gust comes down
// the street, the same gust for both: a flame nobody has a hand round goes out, and has to be lit again from
// the lamp behind. The one in the middle has two wicks and takes both flames at once.
//
// What a hand does is stamped with the count of its own screen, so a flame held to a wick on a screen a
// quarter of a second away takes when that screen saw it take, and a hand closed in time was closed in time.
import { content, DUETS, LAMPS } from '@qoti/content';
import { MAP_SIZE, TILE_FP } from '../../../constants';
import type { Decor, Duet, EntityId, WorldState } from '../../../contracts';
import { roll } from '../../../rng/roll';
import { LAMP_DOES, LAMP_WORD, lampFrom, LAMPS_AT, lampWalk, ownLamps } from '../../../rules/duets';
import {
  abreast,
  alongOf,
  asideOf,
  isLantern,
  type LampRow,
  lampRow,
  lampsApart,
} from '../../../rules/lampRow';
import { findById } from '../../../state/entities';
import { suppliesView } from '../../../view/supplies';
import { seasonTerm } from '../../hand/api';
import { streetTiles } from '../../places/streets';
import type { DuetAct } from '../act';
import { type HandIndex, HANDS } from '../hands';
import { lamplighterOf } from '../people';

// --- The walk -----------------------------------------------------------------------------------------------

/** The straight stretches of a sorted set of tiles, along one axis. */
function straights(tiles: readonly number[], axis: 0 | 1): { row: number; from: number; to: number }[] {
  const has = new Set(tiles);
  const step = axis === 0 ? 1 : MAP_SIZE;
  const out: { row: number; from: number; to: number }[] = [];
  for (const t of tiles) {
    const x = t % MAP_SIZE;
    const z = (t - x) / MAP_SIZE;
    const from = axis === 0 ? x : z;
    if (from > 0 && has.has(t - step)) continue;
    let to = from;
    while (to + 1 < MAP_SIZE && has.has(t + (to + 1 - from) * step)) to++;
    out.push({ row: axis === 0 ? z : x, from, to });
  }
  return out;
}

/** Tiles with a planted tree on them, whose crown is as much in the way as a wild one's. */
function planted(state: WorldState): ReadonlySet<number> {
  const out = new Set<number>();
  for (const d of state.decor)
    if (content.decorById.get(d.def)?.tags.includes('tree'))
      out.add(Math.floor(d.fz / TILE_FP) * MAP_SIZE + Math.floor(d.fx / TILE_FP));
  return out;
}

/** Tiles of open ground past a lamp, going `way` along its road, up to three: room to start from. */
function roomPast(
  state: WorldState,
  trees: ReadonlySet<number>,
  d: Decor,
  axis: 0 | 1,
  row: number,
  way: 1 | -1,
): number {
  const { occupant, tree, water } = state.map;
  const from = Math.floor(alongOf(d, axis));
  for (let n = 1; n <= 3; n++) {
    const u = from + n * way;
    if (u < 0 || u >= MAP_SIZE) return n - 1;
    const t = axis === 0 ? row * MAP_SIZE + u : u * MAP_SIZE + row;
    if (occupant[t] !== 0 || tree[t] !== 0 || water[t] !== 0 || trees.has(t)) return n - 1;
  }
  return 3;
}

/**
 * The best odd run of lamps, each a fair walk from the last: as many as there are, but rather two fewer than
 * have somebody begin with their back against a house. `score` tells one road's from another's.
 */
function pick(
  state: WorldState,
  trees: ReadonlySet<number>,
  lamps: readonly Decor[],
  axis: 0 | 1,
  row: number,
): { lamps: Decor[]; score: number } {
  const one = lampsApart(lamps, axis, row);
  let best: Decor[] = [];
  let most = 0;
  const before = one.map((d) => roomPast(state, trees, d, axis, row, -1));
  const after = one.map((d) => roomPast(state, trees, d, axis, row, 1));
  for (let i = 0; i < one.length; i++) {
    let j = i;
    for (let n = 1; n <= LAMPS.most && j < one.length; n++, j++) {
      if (n > 1 && alongOf(one[j]!, axis) - alongOf(one[j - 1]!, axis) > LAMPS.farthest) break;
      if (n < LAMPS.least || n % 2 === 0) continue;
      const score = n * 10 + (before[i]! + after[j]!) * 11;
      if (score <= most) continue;
      most = score;
      best = one.slice(i, j + 1);
    }
  }
  return { lamps: best, score: most };
}

/** The road of a Lantern Walk with the most lamps in a row, or null while none has enough. */
export function rowOf(state: WorldState): LampRow<Decor> | null {
  let best: LampRow<Decor> | null = null;
  let most = 0;
  const trees = planted(state);
  for (const site of state.hearth.sites) {
    if (site.pattern !== 'lantern-walk') continue;
    const lamps = site.members
      .map((id) => findById(state.decor, id))
      .filter((d): d is Decor => d !== undefined && isLantern(d));
    if (lamps.length < LAMPS.least) continue;
    for (const axis of [0, 1] as const)
      for (const { row, from, to } of straights(site.tiles, axis)) {
        if (to - from < LAMPS.least) continue;
        const beside = lamps
          .filter((d) => {
            const u = alongOf(d, axis);
            return Math.abs(asideOf(d, axis, row)) <= LAMPS.beside && u >= from - 0.6 && u <= to + 1.6;
          })
          .sort((a, b) => alongOf(a, axis) - alongOf(b, axis) || a.id - b.id);
        const run = pick(state, trees, beside, axis, row);
        if (run.score <= most) continue;
        most = run.score;
        best = { lamps: run.lamps, axis, row };
      }
  }
  return best;
}

/** The name of the street a road tile is on, or what the walk is called without one. */
function streetName(state: WorldState, tile: number): string {
  for (const s of state.streets) if (streetTiles(state, s).includes(tile)) return s.custom ?? s.name;
  return 'the lantern walk';
}

// --- The lighting of it ----------------------------------------------------------------------------------------

/** Counts from its last lamp to its k-th for a hand; to the first of them it has the settling to walk in. */
function walkTo(state: WorldState, d: Duet, hand: HandIndex, k: number): number {
  if (k === 0) return LAMPS.walk[0];
  const a = findById(state.decor, lampFrom(d, hand, k - 1));
  const b = findById(state.decor, lampFrom(d, hand, k));
  if (!a || !b) return LAMPS.walk[0];
  return lampWalk(Math.max(Math.abs(a.fx - b.fx), Math.abs(a.fz - b.fz)) / TILE_FP);
}

function set(d: Duet, hand: HandIndex, does: number, at: number): void {
  d.data[LAMPS_AT.does + hand] = does;
  d.data[LAMPS_AT.since + hand] = at;
}

/** Puts a hand round a flame. */
function shelter(d: Duet, hand: HandIndex, at: number): void {
  set(d, hand, LAMP_DOES.shelter, at);
}

/**
 * Takes it away again: if it was there as the gust came and stayed while it blew, that one is past. Nobody
 * walks with both hands round a flame, so however long it was is that much later to the next lamp.
 */
function open(d: Duet, hand: HandIndex, at: number): void {
  const gust = d.data[LAMPS_AT.gust]!;
  const closed = d.data[LAMPS_AT.since + hand]!;
  if (d.data[LAMPS_AT.there + hand]! > closed) d.data[LAMPS_AT.there + hand]! += Math.max(0, at - closed);
  if (gust >= 0 && closed <= gust + DUETS.window && at >= gust + LAMPS.gust.lasts - LAMPS.gust.early)
    d.data[LAMPS_AT.past + hand] = gust;
  set(d, hand, LAMP_DOES.nothing, at);
}

/** Whether there is a hand round a flame that got there in time for a gust. */
const sheltered = (d: Duet, hand: HandIndex, gust: number): boolean =>
  d.data[LAMPS_AT.does + hand] === LAMP_DOES.shelter && d.data[LAMPS_AT.since + hand]! <= gust + DUETS.window;

/** The wind has had a flame. */
function blowOut(d: Duet, hand: HandIndex): void {
  const gust = d.data[LAMPS_AT.gust]!;
  const both = d.struck?.why === 'late' && d.struck.count >= gust && d.struck.hand !== hand;
  d.data[LAMPS_AT.flame + hand] = 0;
  d.data[LAMPS_AT.past + hand] = gust;
  set(d, hand, LAMP_DOES.nothing, d.count);
  d.missed++;
  d.struck = { count: d.count, why: 'late', hand: both ? 2 : hand, off: [null, null] };
}

/**
 * The gust, once it has come: a flame nobody spoke for goes out as soon as the longest wire has had its say
 * (most have said so themselves by then: `LAMP_WORD.out`), and when it has all gone by the next is due.
 */
function judgeGust(state: WorldState, d: Duet): boolean {
  const { data } = d;
  const gust = data[LAMPS_AT.gust]!;
  if (gust < 0) return false;
  let news = false;
  if (d.count > gust + DUETS.window + DUETS.lag)
    for (const i of HANDS) {
      if (data[LAMPS_AT.past + i] === gust || data[LAMPS_AT.flame + i] === 0 || sheltered(d, i, gust))
        continue;
      blowOut(d, i);
      news = true;
    }
  if (d.count <= gust + Math.max(DUETS.window, LAMPS.gust.lasts) + DUETS.lag) return news;
  if (d.struck === null || d.struck.count < gust)
    d.struck = { count: d.count, why: 'true', off: [null, null] };
  data[LAMPS_AT.gusts]!++;
  data[LAMPS_AT.says] = roll(state, 'duet-lamps-says', 97, data[LAMPS_AT.gusts]!, d.tile);
  // The air is still for the last lamp: once either of them is there no more of it comes.
  const own = ownLamps(d.beats);
  const near = HANDS.some((i) => data[LAMPS_AT.lit + i]! >= own);
  const [least, most] = LAMPS.gust.every;
  data[LAMPS_AT.gust] = near
    ? -1
    : d.count + least + roll(state, 'duet-gust', most - least, data[LAMPS_AT.gusts]!, d.tile);
  return true;
}

/** A lamp has taken: it is lit, and whoever lit it goes on to the next. */
function lit(state: WorldState, d: Duet, hand: HandIndex): void {
  const { data } = d;
  const k = ++data[LAMPS_AT.lit + hand]!;
  d.beat++;
  data[LAMPS_AT.last] = d.count;
  set(d, hand, LAMP_DOES.nothing, d.count);
  data[LAMPS_AT.there + hand] = d.count + walkTo(state, d, hand, k);
  // Nobody has been in the wind yet when the first of them is already at the last: let them be.
  if (k >= ownLamps(d.beats) && data[LAMPS_AT.gust]! > d.count + LAMPS.gust.warned) data[LAMPS_AT.gust] = -1;
}

/** What a resident's hand does on this count: careful, unhurried, and once in a while slow about the wind. */
function lendHand(state: WorldState, d: Duet, hand: HandIndex): boolean {
  const { data } = d;
  const does = data[LAMPS_AT.does + hand]!;
  const since = data[LAMPS_AT.since + hand]!;
  const gust = data[LAMPS_AT.gust]!;
  const n = data[LAMPS_AT.gusts]!;
  if (data[LAMPS_AT.flame + hand] === 0) {
    if (does !== LAMP_DOES.nothing || d.count < since + 9) return false;
    set(d, hand, LAMP_DOES.back, d.count);
    return true;
  }
  // Never twice running, whoever's flame it was that went out.
  const slow = d.struck?.why !== 'late' && roll(state, 'duet-lamps-slow', DUETS.late, n, d.helper) === 0;
  const blows = gust >= 0 && data[LAMPS_AT.past + hand] !== gust;
  if (blows && !slow && does !== LAMP_DOES.shelter) {
    if (d.count >= gust - 5 + roll(state, 'duet-lamps-hand', 6, n, d.helper)) {
      shelter(d, hand, d.count);
      return true;
    }
  }
  if (blows && slow && d.count === gust + DUETS.window + 1) {
    blowOut(d, hand);
    return true;
  }
  if (does === LAMP_DOES.shelter) {
    if (d.count < Math.max(gust, since) + LAMPS.gust.lasts + 2) return false;
    open(d, hand, d.count);
    return true;
  }
  const k = data[LAMPS_AT.lit + hand]!;
  const there = data[LAMPS_AT.there + hand]!;
  // Not with the wind just about to come round the corner.
  const calm = !blows || slow || gust - d.count > LAMPS.takes + 2;
  if (
    does === LAMP_DOES.nothing &&
    calm &&
    d.count >= there + 3 + roll(state, 'duet-lamps-wick', 5, k, d.helper)
  ) {
    set(d, hand, LAMP_DOES.wick, d.count);
    return true;
  }
  return false;
}

export const lamps: DuetAct = {
  id: 'lamps',

  moment(state) {
    const w = rowOf(state);
    // One end of it, and the lamp at the other: between them a screen knows the whole of it.
    return w && { tile: abreast(w.lamps[0]!, w.axis, w.row), subject: w.lamps[w.lamps.length - 1]!.id };
  },

  open: (state) => !seasonTerm(state, 'no-lamps'),

  thing: (state, m) => streetName(state, m.tile),

  begin(state, d) {
    // What the screens have been showing dark, from the one end to the other; it is odd, or it is made so.
    const w = lampRow(state.decor, d.tile, d.subject) ?? rowOf(state)!;
    if (w.lamps.length % 2 === 0) w.lamps.pop();
    d.beats = w.lamps.length;
    d.things = [lamplighterOf(state, d)?.id ?? 0, ...w.lamps.map((l) => l.id)];
    const s = d.count + DUETS.settle;
    d.data = [0, 0, 0, 0, 0, 0, 1, 1, s, s, d.count + LAMPS.gust.first, 0, -1, -1, d.count, 0];
    d.data[LAMPS_AT.says] = roll(state, 'duet-lamps-says', 97, d.tile);
  },

  may(_state, d, hand, n) {
    const does = d.data[LAMPS_AT.does + hand];
    const burns = d.data[LAMPS_AT.flame + hand] === 1;
    switch (n) {
      case LAMP_WORD.toWick:
        return burns && does === LAMP_DOES.nothing && d.count >= d.data[LAMPS_AT.there + hand]!;
      case LAMP_WORD.away:
        return does === LAMP_DOES.wick;
      case LAMP_WORD.shelter:
        return burns && does !== LAMP_DOES.shelter;
      case LAMP_WORD.open:
        return does === LAMP_DOES.shelter;
      case LAMP_WORD.back:
        return !burns && does === LAMP_DOES.nothing;
      case LAMP_WORD.out: {
        // Its own screen saw the wind have it: nobody would say so for the pleasure of it.
        const gust = d.data[LAMPS_AT.gust]!;
        return burns && gust >= 0 && d.count > gust && !sheltered(d, hand, gust);
      }
      default:
        return false;
    }
  },

  does(_state, _ctx, d, hand, n, at) {
    const { data } = d;
    if (n === LAMP_WORD.toWick) set(d, hand, LAMP_DOES.wick, Math.max(at, data[LAMPS_AT.there + hand]!));
    else if (n === LAMP_WORD.back) set(d, hand, LAMP_DOES.back, at);
    else if (n === LAMP_WORD.shelter) shelter(d, hand, at);
    else if (n === LAMP_WORD.open) open(d, hand, at);
    else if (n === LAMP_WORD.out) blowOut(d, hand);
    else set(d, hand, LAMP_DOES.nothing, at);
  },

  tick(state, _ctx, d) {
    const { data } = d;
    let news = false;
    for (const i of HANDS) if (d.hands[i] === -1 && lendHand(state, d, i)) news = true;
    if (judgeGust(state, d)) news = true;
    const own = ownLamps(d.beats);
    const held = (i: HandIndex): number =>
      data[LAMPS_AT.does + i] === LAMP_DOES.wick ? d.count - data[LAMPS_AT.since + i]! : -1;
    for (const i of HANDS) {
      if (data[LAMPS_AT.lit + i]! < own && held(i) >= LAMPS.takes) {
        lit(state, d, i);
        news = true;
      } else if (data[LAMPS_AT.does + i] === LAMP_DOES.back) {
        if (d.count - data[LAMPS_AT.since + i]! < LAMPS.again) continue;
        data[LAMPS_AT.flame + i] = 1;
        set(d, i, LAMP_DOES.nothing, d.count);
        // From the lamp behind, and all the way from there again.
        data[LAMPS_AT.there + i] = d.count + walkTo(state, d, i, data[LAMPS_AT.lit + i]!);
        news = true;
      }
    }
    // The one in the middle: two wicks, two flames, and both of them at once.
    if (HANDS.every((i) => data[LAMPS_AT.lit + i]! >= own && held(i) >= LAMPS.together)) {
      d.beat++;
      data[LAMPS_AT.last] = d.count;
      news = true;
    }
    if (d.count - data[LAMPS_AT.last]! > LAMPS.idle) d.idle = DUETS.idle;
    return news;
  },

  stands: (state, d) => d.things.every((id, i) => i === 0 || findById(state.decor, id) !== undefined),

  finish(state, ctx, d) {
    const middle = findById(state.decor, lampFrom(d, 0, ownLamps(d.beats)))!;
    const ends = [lampFrom(d, 0, 0), lampFrom(d, 1, 0)].map((id) => findById(state.decor, id)!);
    const axis = Math.abs(ends[0]!.fx - ends[1]!.fx) >= Math.abs(ends[0]!.fz - ends[1]!.fz) ? 0 : 1;
    const row = d.tile === undefined ? 0 : axis === 0 ? Math.floor(d.tile / MAP_SIZE) : d.tile % MAP_SIZE;
    burnTonight(state, ctx, d.things.slice(1));
    const x = middle.fx / TILE_FP;
    const z = middle.fz / TILE_FP;
    // Beside the lamp they met at, on its side of the road and facing across it.
    const side = asideOf(middle, axis, row) < 0 ? -1 : 1;
    return {
      thing: streetName(state, d.tile),
      plaque:
        axis === 0
          ? { x: x + 0.55, z: z + side * 0.2, rot: side < 0 ? 0 : 32 }
          : { x: x + side * 0.2, z: z + 0.55, rot: side < 0 ? 48 : 16 },
      picture: { focus: [x, z], radius: 6 },
      words: [['n', String(d.beats)]],
      refs: d.things[0] ? [d.things[0]] : [],
      at: abreast(middle, axis, row),
    };
  },
};

/** The lamps they lit burn till morning, candle or no candle: the town stood the candles. */
function burnTonight(
  state: WorldState,
  ctx: Parameters<DuetAct['finish']>[1],
  ids: readonly EntityId[],
): void {
  const { lamps: tonight } = state.supplies;
  const has = new Set(tonight.map((l) => l.id));
  const dark = ids.filter((id) => !has.has(id));
  if (dark.length === 0) return;
  for (const id of dark) tonight.push({ id, reach: state.tick });
  tonight.sort((a, b) => a.id - b.id);
  ctx.events.push({ e: 'supplies.updated', s: suppliesView(state) });
}
