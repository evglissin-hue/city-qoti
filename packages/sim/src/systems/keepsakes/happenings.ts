// What the town does that a place remembers (docs/spec/23-two-at-the-table.md, 2: What counts). Whatever
// happens at an hour of its own is told here by the one system that knows it (a raid's end, a picnic's, a
// wish granted, the river over its banks). What happens to people of an evening is read at half past each
// hour from who is sitting where: a pair on their first evening as one, somebody asking somebody, a family
// that came up the road today, the first friend of somebody who had none.
//
// Ordinary things stay ordinary. A second friend, a fourth evening out and a wish for bread are not here,
// and what comes to everybody sooner or later rests a while in between (`MemoryKindDef.rest`).
import { content, memorableWishes, type GatheringDef, type WildlifeDef } from '@qoti/content';
import { CHUNK_SIZE, MAP_SIZE, RoundFlags } from '../../constants';
import type {
  Building,
  EntityId,
  Gathering,
  LiveRaid,
  PlaceId,
  PlaceMemory,
  Raider,
  Resident,
  RoundStop,
  TickCtx,
  Wish,
  WorldState,
} from '../../contracts';
import { buildingRect, tileGap2 } from '../../conditions/geo';
import { Flags } from '../../map/layers';
import { roll } from '../../rng/roll';
import { findById } from '../../state/entities';
import { hourOf } from '../economy/time';
import { placeIndex } from '../places/index';
import { stopNow } from '../places/occupancy';
import { dayIndex } from '../residents/time';
import { remember } from './api';
import { cameOn } from './regulars';
import { apart, holds, lasts } from './spots';
import { resting } from './write';

const S = MAP_SIZE;

/** Days somebody has lived here friendless before the first friend is worth telling. */
const LONELY_DAYS = 6;
/** A pair not seen out together for this long after becoming one has been, and nobody noticed. */
const NEW_PAIR_DAYS = 12;
/** One evening hour in this many that a pair sits together, once it has had a first evening, somebody asks. */
const ASKS_ONE_IN = 2;
/** Fewer than this many at a picnic is a picnic nobody tells of. */
const PICNIC_CAME = 6;
/** A festival this good. */
const FESTIVAL_STARS = 4;
/** A wish is granted by the nearest new place of its sort within this many tiles of the door. */
const WISH_REACH = 16;

const near = (tile: number, b: Building) => tileGap2(tile % S, Math.floor(tile / S), buildingRect(b));

// --- Told by the system that knows ------------------------------------------------------------------

/**
 * A raid is over and the gang went home the poorer. Where folk sat it out under a lamp, the fullest of
 * those places turned them.
 */
export function rememberRaid(state: WorldState, ctx: TickCtx, raid: LiveRaid, repelled: boolean): void {
  if (!repelled) return;
  const held = (raid.held ?? []).filter((h) => !h.id.startsWith('door:') && h.folk.length >= 2);
  if (held.length === 0) return;
  const most = held.reduce((a, b) => (b.folk.length > a.folk.length ? b : a));
  const [who, other] = [0, 1].map((k) => roll(state, 'held-by', most.folk.length - k, raid.id, k));
  const first = most.folk[who!]!;
  const second = most.folk.filter((id) => id !== first)[other!]!;
  remember(state, ctx, most.id, 'raid-turned', [first, second], { n: most.folk.length });
}

/** The Watch beside a raider when it lost heart: caught, or the last of an empty-handed gang turned round. */
export function rememberWatch(
  state: WorldState,
  ctx: TickCtx,
  raid: LiveRaid,
  raider: Raider,
  beside: readonly EntityId[],
): void {
  if (beside.length === 0) return;
  if (raider.state === 'captured') {
    remember(state, ctx, raider.tile, 'captive-taken', beside.slice(0, 2));
    return;
  }
  const over = raid.raiders.every((r) => r.load.length === 0 && r.state !== 'approach' && r.state !== 'loot');
  if (over) remember(state, ctx, raider.tile, 'gang-stopped', beside.slice(0, 1));
}

/** A picnic or a tea party is over. */
export function rememberGathering(state: WorldState, ctx: TickCtx, g: Gathering, def: GatheringDef): void {
  const came = g.came.length;
  if (came < PICNIC_CAME || came * 3 < g.guests.length * 2) return;
  remember(state, ctx, g.z * S + g.x, def.id, g.came, { n: came });
}

/** A festival is over, and was scored. `where`: the pattern's place, or a tile of its ground. */
export function rememberFestival(
  state: WorldState,
  ctx: TickCtx,
  where: PlaceId | number,
  name: string,
  stars: number,
  came: number,
): void {
  if (stars >= FESTIVAL_STARS) remember(state, ctx, where, 'festival', [], { thing: name, n: came });
}

/** The circus came to the green. */
export function rememberCircus(state: WorldState, ctx: TickCtx, where: PlaceId): void {
  remember(state, ctx, where, 'circus', [], { n: state.residents.length });
}

/** A wish was granted: by the nearest place of its sort that was not there when it was made. */
export function rememberWish(
  state: WorldState,
  ctx: TickCtx,
  w: Pick<Wish, 'template' | 'createdTick'>,
  r: Resident,
  home: Building | undefined,
): void {
  const wished = memorableWishes.find((m) => m.wish === w.template);
  if (!wished || !home || resting(state, 'wish')) return;
  const since = dayIndex(w.createdTick);
  let best: PlaceId | null = null;
  let bestD = WISH_REACH * WISH_REACH + 1;
  for (const p of placeIndex(state).places) {
    if (p.source !== 'seats' && p.source !== 'site' && !p.id.startsWith('fire:')) continue;
    if (wished.water && p.parts.water === 0) continue;
    if (wished.kind && !p.kinds.includes(wished.kind)) continue;
    if (wished.warm && !p.warm) continue;
    const row = state.places.find((x) => x.id === p.id);
    if (row && row.firstDay < since) continue;
    const d = near(p.tile, home);
    if (d < bestD) {
      best = p.id;
      bestD = d;
    }
  }
  if (best) remember(state, ctx, best, 'wish', [r.id], { thing: wished.thing });
}

/**
 * The first of its kind anybody saw, in chunk `c`: somebody has to have been about to see it, and it is
 * told at the nearest place to where they stood.
 */
export function rememberSighting(state: WorldState, ctx: TickCtx, def: WildlifeDef, c: number): void {
  if (resting(state, 'first-sighting')) return;
  const side = S / CHUNK_SIZE;
  const [x, z] = [((c % side) + 0.5) * CHUNK_SIZE, (Math.floor(c / side) + 0.5) * CHUNK_SIZE];
  const thing = def.name.charAt(0).toLowerCase() + def.name.slice(1);
  const about = state.residents
    .filter((r) => !r.inside && r.stage !== 'child')
    .map((r): [number, Resident] => [
      Math.max(Math.abs((r.tile % S) - x), Math.abs(Math.floor(r.tile / S) - z)),
      r,
    ])
    .filter(([d]) => d <= CHUNK_SIZE)
    .sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
  for (const [, r] of about) if (remember(state, ctx, r.tile, 'first-sighting', [r.id], { thing })) return;
}

/** The river is over its banks: the best loved place it reached, and whoever lives nearest it, with a chalk. */
export function rememberFlood(state: WorldState, ctx: TickCtx): void {
  let best: PlaceId | null = null;
  let tile = 0;
  let most = -1;
  for (const p of placeIndex(state).places) {
    if (p.household !== undefined || !lasts(state, p)) continue;
    if (!(state.map.flags[p.tile]! & Flags.floodplain)) continue;
    const row = state.places.find((x) => x.id === p.id);
    const came = row ? row.visitors.reduce((a, b) => a + b, 0) : 0;
    if (came > most) {
      best = p.id;
      tile = p.tile;
      most = came;
    }
  }
  if (!best) return;
  const who = nearestResident(state, tile);
  if (who) remember(state, ctx, best, 'high-water', [who.id]);
}

/** The grown-up whose door is nearest a tile (ties to the lower id). */
function nearestResident(state: WorldState, tile: number): Resident | undefined {
  let best: Resident | undefined;
  let bestD = Infinity;
  for (const r of state.residents) {
    if (r.stage === 'child') continue;
    const home = findById(state.buildings, findById(state.households, r.householdId)?.homeId ?? 0);
    if (!home) continue;
    const d = near(tile, home);
    if (d < bestD) {
      best = r;
      bestD = d;
    }
  }
  return best;
}

// --- Read off the evening ---------------------------------------------------------------------------

/** At half past the hour: what of an evening, a night or a morning is worth a sentence. */
export function rememberTheHour(state: WorldState, ctx: TickCtx): void {
  const hour = hourOf(state.tick);
  const P = content.places;
  if (hour >= P.eveningHour && hour < P.homeHour) {
    const seated = seatedNow(state);
    pairs(state, ctx, seated);
    newcomers(state, ctx, seated);
    firstFriends(state, ctx, seated);
  } else if (hour === WEDDINGS_HOUR) weddings(state, ctx);
  else if (hour === RETIRED_HOUR) retired(state, ctx);
}

/** After a festival's last dance (22:00), so a wedding at one is told of the ground it was held on. */
const WEDDINGS_HOUR = 22;
/** Whoever is an elder this morning stopped work last night. */
const RETIRED_HOUR = 6;

/** Everybody in a seat out of doors or at a host, by who they are. */
function seatedNow(state: WorldState): Map<EntityId, RoundStop> {
  const out = new Map<EntityId, RoundStop>();
  for (const r of state.residents) {
    const stop = stopNow(state, r);
    if (stop && stop.flags & RoundFlags.seated && !stop.place.startsWith('porch:')) out.set(r.id, stop);
  }
  return out;
}

/** The day of the last line of this kind in somebody's history (with `ref`, if one is asked for), or -1. */
function dayOf(r: Resident, kind: string, ref?: EntityId): number {
  for (let i = r.history.length - 1; i >= 0; i--) {
    const h = r.history[i]!;
    if (h.kind === kind && (ref === undefined || h.ref === ref)) return h.day;
  }
  return -1;
}

/** True when this is told of these two somewhere already, or waiting for somewhere to be told. */
function toldOf(state: WorldState, kind: string, a: EntityId, b: EntityId): boolean {
  const ofThem = (m: PlaceMemory) => m.kind === kind && m.who.includes(a) && m.who.includes(b);
  return (
    state.places.some((p) => p.memories?.some(ofThem)) ||
    state.keepsakes.orphans.some((o) => o.memories.some(ofThem))
  );
}

/**
 * Looked at every hour, so the first time the two of them are seen in one place since the morning they
 * became a pair is the first there was. A pair is never told it has had one for want of a line about it.
 */
function pairs(state: WorldState, ctx: TickCtx, seated: ReadonlyMap<EntityId, RoundStop>): void {
  const today = dayIndex(state.tick);
  for (const r of state.residents) {
    if (!r.partner || r.marriedDay || r.id > r.partner) continue;
    const here = seated.get(r.id);
    if (!here || here.place !== seated.get(r.partner)?.place) continue;
    const pair = [r.id, r.partner];
    const since = dayOf(r, 'couple');
    if (since >= 0 && today - since <= NEW_PAIR_DAYS && !toldOf(state, 'first-evening', r.id, r.partner)) {
      remember(state, ctx, here.place, 'first-evening', pair, {}, here);
      continue;
    }
    if (today === since || roll(state, 'asks', ASKS_ONE_IN, r.id, state.tick) !== 0) continue;
    if (toldOf(state, 'proposal', r.id, r.partner)) continue;
    if (roll(state, 'who-asks', 2, r.id, r.partner) === 1) pair.reverse();
    remember(state, ctx, here.place, 'proposal', pair, {}, here);
  }
}

/** Nobody of the family has had an evening out before: they came today, or yesterday and stayed in. */
function newcomers(state: WorldState, ctx: TickCtx, seated: ReadonlyMap<EntityId, RoundStop>): void {
  if (resting(state, 'newcomers')) return;
  const today = dayIndex(state.tick);
  const stayedIn = content.places.stayInScore;
  for (const h of state.households) {
    if (h.arrivedDay < today - 1 || !h.homeId) continue;
    const family = h.members.map((id) => findById(state.residents, id)).filter((r) => r !== undefined);
    // A pair who set up home together today are a new household and nobody's newcomers.
    if (family.some((r) => cameOn(state, r) < today - 1)) continue;
    if (family.some((r) => r.evening && r.evening.day < today && r.evening.score > stayedIn)) continue;
    const out = family.find((r) => r.stage !== 'child' && seated.has(r.id));
    if (!out) continue;
    const stop = seated.get(out.id)!;
    const words = { thing: h.family };
    if (remember(state, ctx, stop.place, 'newcomers', [out.id], words, stop)) return;
  }
}

function firstFriends(state: WorldState, ctx: TickCtx, seated: ReadonlyMap<EntityId, RoundStop>): void {
  if (resting(state, 'first-friend')) return;
  const today = dayIndex(state.tick);
  for (const r of state.residents) {
    const stop = seated.get(r.id);
    if (!stop || r.stage === 'child') continue;
    const friends = r.friends.filter((f) => f.level >= 1);
    if (friends.length !== 1) continue;
    const o = friends[0]!.id;
    if (seated.get(o)?.place !== stop.place || dayOf(r, 'friend', o) !== today) continue;
    if (r.history.some((h) => h.kind === 'friend' && h.ref !== o)) continue;
    const n = today - cameOn(state, r);
    if (n < LONELY_DAYS) continue;
    if (remember(state, ctx, stop.place, 'first-friend', [r.id, o], { n }, stop)) return;
  }
}

/** Where today's weddings had their tables: where they had met, or where the two of them were tonight. */
function weddings(state: WorldState, ctx: TickCtx): void {
  if (resting(state, 'wedding')) return;
  const today = dayIndex(state.tick);
  for (const r of state.residents) {
    if (!r.partner || r.id > r.partner || dayOf(r, 'married', r.partner) !== today) continue;
    const o = findById(state.residents, r.partner);
    const at = o && tablesOf(state, r, o);
    if (at && remember(state, ctx, at.place, 'wedding', [r.id, o.id], {}, at)) return;
  }
}

function tablesOf(state: WorldState, a: Resident, b: Resident): { place: PlaceId; tile: number } | null {
  // At a festival, its ground: the wedding was at 18:00, with everybody there already.
  const stopsOf = (r: Resident) =>
    r.roundDay === dayIndex(state.tick)
      ? (r.round ?? []).filter((s) => s.arrived >= 0 && !(s.flags & RoundFlags.turnedAway))
      : [];
  for (const s of stopsOf(a))
    if (s.place.startsWith('festival:')) return { place: festivalSite(state, s), tile: s.tile };
  for (const row of state.places) {
    const m = row.memories?.find((x) => x.who.includes(a.id) && x.who.includes(b.id));
    if (m && placeIndex(state).byId.has(row.id)) return { place: row.id, tile: m.tile };
  }
  const theirs = stopsOf(b);
  for (const s of stopsOf(a)) {
    if (s.kind === 'shop' || s.kind === 'visit' || s.place.startsWith('porch:')) continue;
    if (theirs.some((t) => t.place === s.place)) return s;
  }
  return null;
}

/** The place a festival's own ground is again when it is over: its pattern's, or whatever stands nearest. */
function festivalSite(state: WorldState, s: RoundStop): PlaceId {
  const anchor = Number(s.place.slice(s.place.indexOf(':') + 1));
  const here = placeIndex(state).places.filter((p) => p.household === undefined && lasts(state, p));
  const site = here.find((p) => p.source === 'site' && p.tile === anchor);
  if (site) return site.id;
  let best = s.place;
  let bestD = 8;
  for (const p of here) {
    if (apart(p.tile, anchor) > 24) continue;
    const d = holds(state, p, anchor).tiles;
    if (d < bestD) {
      best = p.id;
      bestD = d;
    }
  }
  return best;
}

/** Whoever stopped work this morning: where they sat last night, and of last night. */
function retired(state: WorldState, ctx: TickCtx): void {
  if (resting(state, 'last-day-of-work')) return;
  const today = dayIndex(state.tick);
  for (const r of state.residents) {
    if (dayOf(r, 'retired') !== today || r.roundDay !== today - 1) continue;
    const work = findById(state.buildings, r.history.find((h) => h.kind === 'retired')?.ref ?? 0);
    const sat = (r.round ?? []).filter((s) => s.arrived >= 0 && s.flags & RoundFlags.seated);
    const stop = sat[sat.length - 1];
    if (!work || !stop) continue;
    const spot = { tile: stop.tile, day: today - 1 };
    if (remember(state, ctx, stop.place, 'last-day-of-work', [r.id], { thing: workWords(work) }, spot))
      return;
  }
}

/** "the sawmill", "the orchard", "the baker's": a workplace as people say it. */
function workWords(b: Building): string {
  const trade = b.trade ? content.tradeById.get(b.trade)?.name : undefined;
  const name = (trade ?? content.buildingById.get(b.def)?.name ?? b.def).toLowerCase();
  // A workshop goes by whoever is in it, a farm by what it is.
  return `the ${name}${trade && b.def === 'workshop' ? "'s" : ''}`;
}
