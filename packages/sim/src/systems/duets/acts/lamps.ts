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
import { findById } from '../../../state/entities';
import { suppliesView } from '../../../view/supplies';
import { seasonTerm } from '../../hand/api';
import { streetTiles } from '../../places/streets';
import type { DuetAct } from '../act';
import { type HandIndex, HANDS } from '../hands';
import { lamplighterOf } from '../people';

/** What `data` holds; a pair of entries is the first hand's and the other's. */
export const LAMPS_AT = {
  /** Lamps each has lit of their own. */
  lit: 0,
  /** What each is doing (`DOES`), and since which count. */
  does: 2,
  since: 4,
  /** 1 while each flame burns. */
  flame: 6,
  /** The count each gets to the lamp they are walking to. */
  there: 8,
  /** The count the next gust comes (-1: no more of them), and how many have. */
  gust: 10,
  gusts: 11,
  /** The gust each last saw out with a hand round the flame, by the count it came. */
  safe: 12,
  /** The count something was last lit, for a street nobody is lighting. */
  last: 14,
  /** Which of its lines the lamplighter says next. */
  says: 15,
} as const;

/** What a hand is doing. */
export const DOES = { nothing: 0, wick: 1, shelter: 2, back: 3 } as const;

/** What a hand can say (`duet.act`'s number). */
export const LAMP_WORD = { toWick: 1, away: 2, shelter: 3, open: 4, back: 5 } as const;

// --- The walk -----------------------------------------------------------------------------------------------

export interface LampRow {
  /** The lamps, in order along the road. */
  lamps: Decor[];
  /** The road runs along x, or along z. */
  axis: 0 | 1;
  /** The row of tiles it runs in: the z of a road along x, the x of one along z. */
  row: number;
}

/** How far along its road a piece stands, and how far to the side of it, in tiles. */
export const alongOf = (d: Pick<Decor, 'fx' | 'fz'>, axis: 0 | 1): number =>
  (axis === 0 ? d.fx : d.fz) / TILE_FP;
export const asideOf = (d: Pick<Decor, 'fx' | 'fz'>, axis: 0 | 1, row: number): number =>
  (axis === 0 ? d.fz : d.fx) / TILE_FP - row - 0.5;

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

/** The longest odd run of lamps, each a fair walk from the last, taken from the middle of what there is. */
function pick(lamps: readonly Decor[], axis: 0 | 1, row: number): Decor[] {
  // Two that stand together are one lamp to somebody walking by: of the two, the one across the road.
  const one: Decor[] = [];
  for (const d of lamps) {
    const last = one[one.length - 1];
    if (!last || alongOf(d, axis) - alongOf(last, axis) >= LAMPS.nearest) one.push(d);
    else {
      const before = one[one.length - 2];
      const across = before && asideOf(before, axis, row) < 0 === asideOf(last, axis, row) < 0;
      if (across && asideOf(d, axis, row) < 0 !== asideOf(last, axis, row) < 0 && before)
        if (alongOf(d, axis) - alongOf(before, axis) <= LAMPS.farthest) one[one.length - 1] = d;
    }
  }
  let best: Decor[] = [];
  for (let i = 0; i < one.length;) {
    let j = i;
    while (j + 1 < one.length && alongOf(one[j + 1]!, axis) - alongOf(one[j]!, axis) <= LAMPS.farthest) j++;
    const n = Math.min(LAMPS.most, j - i + 1);
    const odd = n % 2 === 0 ? n - 1 : n;
    if (odd > best.length) {
      const from = i + Math.floor((j - i + 1 - odd) / 2);
      best = one.slice(from, from + odd);
    }
    i = j + 1;
  }
  return best;
}

const isLantern = (d: Decor): boolean => content.decorById.get(d.def)?.tags.includes('lantern') === true;

/** The road of a Lantern Walk with the most lamps in a row, or null while none has enough. */
export function rowOf(state: WorldState): LampRow | null {
  let best: LampRow | null = null;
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
        const row2 = pick(beside, axis, row);
        if (row2.length >= LAMPS.least && row2.length > (best?.lamps.length ?? 0))
          best = { lamps: row2, axis, row };
      }
  }
  return best;
}

/** The road tile abreast of a lamp. */
export function abreast(d: Pick<Decor, 'fx' | 'fz'>, axis: 0 | 1, row: number): number {
  const u = Math.floor(alongOf(d, axis));
  return axis === 0 ? row * MAP_SIZE + u : u * MAP_SIZE + row;
}

/** The name of the street a road tile is on, or what the walk is called without one. */
function streetName(state: WorldState, tile: number): string {
  for (const s of state.streets) if (streetTiles(state, s).includes(tile)) return s.custom ?? s.name;
  return 'the lantern walk';
}

// --- The lighting of it ----------------------------------------------------------------------------------------

/** Lamps that are one hand's own: half of them, less the last, which is both's. */
export const ownOf = (lamps: number): number => (lamps - 1) / 2;

/** The k-th lamp from a hand's own end, as it stands in `things` (whose first is the lamplighter). */
export const lampOf = (d: Pick<Duet, 'things'>, hand: HandIndex, k: number): EntityId =>
  d.things[hand === 0 ? 1 + k : d.things.length - 1 - k]!;

/** Counts from one lamp to the next for a hand that has lit `k`. */
function walkTo(state: WorldState, d: Duet, hand: HandIndex, k: number): number {
  const a = findById(state.decor, lampOf(d, hand, k - 1));
  const b = findById(state.decor, lampOf(d, hand, k));
  if (!a || !b) return LAMPS.walk[0];
  const far = Math.max(Math.abs(a.fx - b.fx), Math.abs(a.fz - b.fz)) / TILE_FP;
  return Math.max(LAMPS.walk[0], Math.min(LAMPS.walk[1], Math.round(far * LAMPS.pace)));
}

function set(d: Duet, hand: HandIndex, does: number, at: number): void {
  d.data[LAMPS_AT.does + hand] = does;
  d.data[LAMPS_AT.since + hand] = at;
}

/** Puts a hand round a flame. */
function shelter(d: Duet, hand: HandIndex, at: number): void {
  set(d, hand, DOES.shelter, at);
}

/** Takes it away again: if it was there as the gust came and stayed while it blew, that one is seen out. */
function open(d: Duet, hand: HandIndex, at: number): void {
  const gust = d.data[LAMPS_AT.gust]!;
  const closed = d.data[LAMPS_AT.since + hand]!;
  if (gust >= 0 && closed <= gust + DUETS.window && at >= gust + LAMPS.gust.lasts - DUETS.window)
    d.data[LAMPS_AT.safe + hand] = gust;
  set(d, hand, DOES.nothing, at);
}

/** Whether a flame lived through a gust: seen out already, or behind a hand that was there in time. */
function sheltered(d: Duet, hand: HandIndex, gust: number): boolean {
  if (d.data[LAMPS_AT.safe + hand] === gust) return true;
  return (
    d.data[LAMPS_AT.does + hand] === DOES.shelter && d.data[LAMPS_AT.since + hand]! <= gust + DUETS.window
  );
}

/** The gust that has gone by, judged once the longest wire has had its say. */
function judgeGust(state: WorldState, d: Duet): boolean {
  const { data } = d;
  const gust = data[LAMPS_AT.gust]!;
  if (gust < 0 || d.count <= gust + Math.max(DUETS.window, LAMPS.gust.lasts) + DUETS.lag) return false;
  const out: HandIndex[] = [];
  for (const i of HANDS) {
    if (data[LAMPS_AT.flame + i] === 0 || sheltered(d, i, gust)) continue;
    data[LAMPS_AT.flame + i] = 0;
    set(d, i, DOES.nothing, d.count);
    out.push(i);
  }
  d.struck = {
    count: d.count,
    why: out.length ? 'late' : 'true',
    ...(out.length && { hand: out.length > 1 ? 2 : out[0]! }),
    off: [null, null],
  };
  d.missed += out.length;
  data[LAMPS_AT.gusts]!++;
  data[LAMPS_AT.says] = roll(state, 'duet-lamps-says', 97, data[LAMPS_AT.gusts]!, d.tile);
  // The air is still for the last lamp: once either of them is there no more of it comes.
  const own = ownOf(d.beats);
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
  set(d, hand, DOES.nothing, d.count);
  data[LAMPS_AT.there + hand] = d.count + walkTo(state, d, hand, k);
  // Nobody has been in the wind yet when the first of them is already at the last: let them be.
  if (k >= ownOf(d.beats) && data[LAMPS_AT.gust]! > d.count + LAMPS.gust.warned) data[LAMPS_AT.gust] = -1;
}

/** What a resident's hand does on this count: careful, unhurried, and once in a while slow about the wind. */
function lendHand(state: WorldState, d: Duet, hand: HandIndex): boolean {
  const { data } = d;
  const does = data[LAMPS_AT.does + hand]!;
  const since = data[LAMPS_AT.since + hand]!;
  const gust = data[LAMPS_AT.gust]!;
  const n = data[LAMPS_AT.gusts]!;
  if (data[LAMPS_AT.flame + hand] === 0) {
    if (does !== DOES.nothing || d.count < since + 9) return false;
    set(d, hand, DOES.back, d.count);
    return true;
  }
  // Never twice running, whoever's flame it was that went out.
  const slow = d.struck?.why !== 'late' && roll(state, 'duet-lamps-slow', DUETS.late, n, d.helper) === 0;
  const blows = gust >= 0 && data[LAMPS_AT.safe + hand] !== gust;
  if (blows && !slow && does !== DOES.shelter) {
    if (d.count >= gust - 5 + roll(state, 'duet-lamps-hand', 6, n, d.helper)) {
      shelter(d, hand, d.count);
      return true;
    }
  }
  if (does === DOES.shelter) {
    if (d.count < Math.max(gust, since) + LAMPS.gust.lasts + 2) return false;
    open(d, hand, d.count);
    return true;
  }
  const k = data[LAMPS_AT.lit + hand]!;
  const there = data[LAMPS_AT.there + hand]!;
  // Not with the wind just about to come round the corner.
  const calm = !blows || slow || gust - d.count > LAMPS.takes + 2;
  if (
    does === DOES.nothing &&
    calm &&
    d.count >= there + 3 + roll(state, 'duet-lamps-wick', 5, k, d.helper)
  ) {
    set(d, hand, DOES.wick, d.count);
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
    const w = rowOf(state)!;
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
        return burns && does === DOES.nothing && d.count >= d.data[LAMPS_AT.there + hand]!;
      case LAMP_WORD.away:
        return does === DOES.wick;
      case LAMP_WORD.shelter:
        return burns && does !== DOES.shelter;
      case LAMP_WORD.open:
        return does === DOES.shelter;
      case LAMP_WORD.back:
        return !burns && does === DOES.nothing;
      default:
        return false;
    }
  },

  does(_state, _ctx, d, hand, n, at) {
    const { data } = d;
    if (n === LAMP_WORD.toWick) set(d, hand, DOES.wick, Math.max(at, data[LAMPS_AT.there + hand]!));
    else if (n === LAMP_WORD.back) set(d, hand, DOES.back, at);
    else if (n === LAMP_WORD.shelter) shelter(d, hand, at);
    else if (n === LAMP_WORD.open) open(d, hand, at);
    else set(d, hand, DOES.nothing, at);
  },

  tick(state, _ctx, d) {
    const { data } = d;
    let news = false;
    for (const i of HANDS) if (d.hands[i] === -1 && lendHand(state, d, i)) news = true;
    if (judgeGust(state, d)) news = true;
    const own = ownOf(d.beats);
    const held = (i: HandIndex): number =>
      data[LAMPS_AT.does + i] === DOES.wick ? d.count - data[LAMPS_AT.since + i]! : -1;
    for (const i of HANDS) {
      if (data[LAMPS_AT.lit + i]! < own && held(i) >= LAMPS.takes) {
        lit(state, d, i);
        news = true;
      } else if (data[LAMPS_AT.does + i] === DOES.back) {
        if (d.count - data[LAMPS_AT.since + i]! < LAMPS.again) continue;
        data[LAMPS_AT.flame + i] = 1;
        set(d, i, DOES.nothing, d.count);
        data[LAMPS_AT.there + i] = d.count + LAMPS.walk[0];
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
    const middle = findById(state.decor, lampOf(d, 0, ownOf(d.beats)))!;
    const ends = [lampOf(d, 0, 0), lampOf(d, 1, 0)].map((id) => findById(state.decor, id)!);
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
