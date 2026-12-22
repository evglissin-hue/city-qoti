// The Town's health checks (docs/build/i4-wave-notes.md): what could leave a Town stuck that a
// Village never met. A Charter goal nothing can meet, a trade contract whose goods will never come or
// that the cart leaves in the shops, an engine house cold for want of coal it could have, a district
// policy with nothing to act on, a restyle waiting on a material nobody brings, a guest with no room or
// nowhere to go, a pattern hinted at that content cannot produce. `HealthWatch` (health.ts) calls `check` with the rest and says what each kind
// means. Read-only, like the watch: what it has seen is kept here, never in state.
import { content, type CharterDef } from '@qoti/content';
import { MAP_SIZE, TICKS_PER_DAY, TICKS_PER_HOUR, Zone } from '../constants';
import type { Building, WorldState } from '../contracts';
import { WATCH_MAX } from '../commands/watch';
import { footprintSize } from '../rules/footprint';
import { findById } from '../state/entities';
import { rankAtLeast } from '../state/village';
import { familyIndex, methodOf } from '../state/zones';
import { passClosed } from '../systems/carrier/api';
import { buildingEra } from '../systems/era/api';
import { dayIndex, hourOf } from '../systems/economy/time';
import { detectors } from '../systems/hearth/patterns/detectors';
import { placeIndex } from '../systems/places/index';
import { signsOut } from '../systems/residents/evening';
import { eveningWeather } from '../systems/residents/round';
import { STEAM_MILL } from '../systems/steam/api';
import { doorTile } from '../systems/movement/api';
import { agreementViews } from './agreements';
import { goodObtainable, unproducibleContentPages } from './healthContent';
import type { HealthIssue } from './health';
import { townStock } from './hamlet';
import { steamDetail } from './steam';

/** A cold engine, a contract nobody can fill, an idle policy: a day before it counts. */
export const TOWN_WAIT_TICKS = TICKS_PER_DAY;
/** Goods promised and in hand may wait this long for the cart: an older contract can fill it a day or two. */
export const UNSENT_WAIT_TICKS = 3 * TICKS_PER_DAY;
/** A restyle's material may take this long to come before it counts as never coming. */
export const RESTYLE_WAIT_TICKS = 3 * TICKS_PER_DAY;
/** The hour the guests' evening is read: an hour after they plan it. */
const GUEST_LOOK_HOUR = content.tourism.planHour + 1;
/** Evenings running a guest may spend with nowhere to go. */
const GUEST_EVENINGS = 2;

type Goal = CharterDef['goals'][number];

/** Goods of a family some maker or neighbor can bring to a town. */
function flavorsPossible(family: string): number {
  return content.goods.filter((g) => g.family === family && goodObtainable(g.id)).length;
}

/** Patterns a town of this rank can find: hinted from its rank on, with a detector to find them. */
function patternsPossible(state: WorldState): number {
  const found = new Set(state.hearth.discovered.map((d) => d.pattern));
  return content.patterns.filter(
    (p) => found.has(p.id) || (rankAtLeast(state, p.rank) && patternUnproducible(p.id) === null),
  ).length;
}

/** Why no town at this rank can ever meet a Charter goal, or null when it can (or the check does not know the measure). */
export function goalUnmeetable(state: WorldState, goal: Goal): string | null {
  const { what, ref } = goal.measure;
  const short = (have: number, of: string) =>
    have < goal.target ? `it asks for ${goal.target} ${of} and a town can only have ${have}` : null;
  switch (what) {
    case 'foodFlavors':
      return short(flavorsPossible(ref ?? 'food'), `flavors of ${ref ?? 'food'}`);
    case 'patternsDiscovered':
      return short(patternsPossible(state), 'patterns');
    case 'townBookPages':
      return short(
        content.specialties.length + content.customs.length - unproducibleContentPages().length,
        'Town Book pages',
      );
    case 'masters':
      return short(
        content.masters.filter((m) => content.tradeById.has(m.of) || content.buildingById.has(m.of)).length,
        'masters',
      );
    case 'festivalStars':
      return short(5, 'stars');
    case 'watchMembers': {
      const house = content.buildingById.get('watch-house');
      if (!house || (house.requires?.rank && !rankAtLeast(state, house.requires.rank)))
        return 'no Watch House can be built';
      return short(WATCH_MAX, 'in the Watch');
    }
    case 'tierResidents':
      return ref && ref !== 'settler' && !state.hearth.unlocked.includes(ref)
        ? `no household can become ${ref} yet`
        : null;
    default:
      return null;
  }
}

/** Why a pattern can never be found or give what it promises, or null. */
export function patternUnproducible(id: string): string | null {
  const p = content.patternById.get(id);
  if (!p) return `${id} is no pattern content has`;
  if (!detectors.has(p.detector)) return `nothing in the Pattern Book can find ${id}`;
  const lost = p.unlocks.find((u) => !content.decorById.has(u) && !content.buildingById.has(u));
  return lost ? `${id} unlocks ${lost}, which content does not have` : null;
}

/** True when some built building makes the good. */
function made(state: WorldState, good: string): boolean {
  return state.buildings.some(
    (b) => b.stage === 'built' && !b.rt?.paused && !!methodOf(b)?.outputs.some(([g]) => g === good),
  );
}

/** True when the carrier's rules let it bring the good and a neighbor sells it. */
function brought(state: WorldState, good: string): boolean {
  const family = content.goodById.get(good)?.family;
  const rule = family && state.carrier.families[familyIndex(family)]?.rule;
  return !!rule && rule !== 'never' && content.neighbors.some((n) => n.sells.some(([x]) => x === good));
}

/** The tile a building answers for in its district: the middle of its footprint. */
function middle(b: Building): number {
  const def = content.buildingById.get(b.def);
  const [w, d] = def ? footprintSize(def, b.rot) : [1, 1];
  return (b.z + ((d - 1) >> 1)) * MAP_SIZE + b.x + ((w - 1) >> 1);
}

/** Why a district's policy has nothing to act on where it is drawn, or null when it does something. */
export function policyIdle(state: WorldState, id: number): string | null {
  const row = state.districts.list.find((d) => d.id === id);
  if (!row?.policy) return null;
  const layer = state.map.district;
  const zoned = new Set<number>();
  let road = false;
  for (let i = 0; i < layer.length; i++) {
    if (layer[i] !== id) continue;
    zoned.add(state.map.zone[i]!);
    if (state.map.road[i]) road = true;
  }
  const inside = state.buildings.filter((b) => layer[middle(b)] === id);
  const homes = zoned.has(Zone.homesLow) || zoned.has(Zone.homesMedium);
  switch (row.policy) {
    case 'market':
      return zoned.has(Zone.shops) || road ? null : 'it holds no street and no ground for shops';
    case 'garden':
      return homes || zoned.has(Zone.crafts) ? null : 'it holds no ground for homes or workshops';
    case 'mill':
      return zoned.has(Zone.crafts) ||
        inside.some((b) => content.buildingById.get(b.def)?.tags?.includes('workshop'))
        ? null
        : 'it holds no workshop and no ground for one';
    case 'old-town':
      // Before an age has passed it only waits, as it says it will.
      if (state.era.now === 'old') return null;
      return zoned.size > (zoned.has(0) ? 1 : 0) || inside.some((b) => buildingEra(b) === 'old')
        ? null
        : 'it holds nothing of the old age and no ground to grow on';
    default:
      return null;
  }
}

/** The good a district's restyle still needs that nothing in the valley brings, or null. */
export function restyleStarved(state: WorldState, id: number): string | null {
  const style = state.districts.list.find((d) => d.id === id)?.restyle?.style;
  const era = style === undefined ? undefined : (content.styleById.get(style)?.era ?? 'old');
  if (era === undefined) return null;
  const goods = content.districts.restyleGoods.find((r) => r.era === era)?.goods ?? [];
  const stock = townStock(state);
  for (const [good, per] of goods) {
    if ((stock[content.goodIndex.get(good)!] ?? 0) >= per || made(state, good) || brought(state, good))
      continue;
    return good;
  }
  return null;
}

/** What the watch remembers of a Town between looks. */
export class TownWatch {
  /** The hour last looked at: each of these holds for hours, so once an hour is often enough. */
  private hour = -1;
  /** Ticks each waiting thing (keyed) was first seen waiting. */
  private readonly since = new Map<string, number>();
  /** Reported once: a goal, a pattern. */
  private readonly reported = new Set<string>();
  /** The day the guests' evening was last read, and evenings running each guest had nowhere to go. */
  private guestDay = -1;
  private readonly idleGuests = new Map<number, number>();

  check(state: WorldState, out: HealthIssue[]): void {
    const hour = Math.floor(state.tick / TICKS_PER_HOUR);
    if (hour === this.hour) return;
    this.hour = hour;
    this.goals(state, out);
    if (!rankAtLeast(state, 'town')) return;
    const live = new Set<string>();
    this.patterns(state, out);
    this.contracts(state, live, out);
    this.unsent(state, live, out);
    this.engines(state, live, out);
    this.districts(state, live, out);
    this.guests(state, out);
    for (const k of [...this.since.keys()]) if (!live.has(k)) this.since.delete(k);
  }

  /** True once `key` has been waiting (seen by every look) for `ticks`. */
  private waited(state: WorldState, live: Set<string>, key: string, ticks: number): boolean {
    live.add(key);
    const from = this.since.get(key) ?? state.tick;
    this.since.set(key, from);
    return state.tick - from >= ticks;
  }

  private once(key: string): boolean {
    if (this.reported.has(key)) return false;
    this.reported.add(key);
    return true;
  }

  private goals(state: WorldState, out: HealthIssue[]): void {
    const def = content.charterById.get(state.charter.charter);
    def?.goals.forEach((g, i) => {
      if ((state.charter.progress[i] ?? 0) >= g.target) return;
      const why = goalUnmeetable(state, g);
      if (why && this.once(`goal:${def.id}:${g.id}`))
        out.push({ kind: 'goal-unmeetable', id: 0, text: `the ${def.id} Charter's ${g.id} goal: ${why}` });
    });
  }

  private patterns(state: WorldState, out: HealthIssue[]): void {
    for (const id of state.hearth.hints) {
      if (content.patternById.get(id)?.rank !== 'town') continue;
      const why = patternUnproducible(id);
      if (why && this.once(`pattern:${id}`)) out.push({ kind: 'pattern-unproducible', id: 0, text: why });
    }
  }

  private contracts(state: WorldState, live: Set<string>, out: HealthIssue[]): void {
    let stock: number[] | undefined;
    for (const a of state.agreements.list) {
      if (a.status !== 'offered' && a.status !== 'accepted') continue;
      const good = content.goods[a.good]?.id ?? '';
      const owed = a.amount - a.delivered;
      stock ??= townStock(state);
      if ((stock[a.good] ?? 0) >= owed || made(state, good)) continue;
      if (this.waited(state, live, `contract:${a.id}`, TOWN_WAIT_TICKS))
        out.push({
          kind: 'contract-unmeetable',
          id: a.id,
          text: `the ${a.status} contract #${a.id} wants ${owed} ${good}: ${stock[a.good] ?? 0} in town and nobody makes it`,
        });
    }
  }

  /** The town holds goods to load, by the count the player reads, and the cart leaves them day after day. */
  private unsent(state: WorldState, live: Set<string>, out: HealthIssue[]): void {
    if (passClosed(state) || !state.agreements.list.some((a) => a.status === 'accepted')) return;
    for (const a of agreementViews(state)) {
      if (a.status !== 'accepted' || a.delivered >= a.amount || a.holds <= 0) continue;
      if (this.waited(state, live, `unsent:${a.id}:${a.delivered}`, UNSENT_WAIT_TICKS))
        out.push({
          kind: 'contract-unsent',
          id: a.id,
          text: `contract #${a.id} has ${a.amount - a.delivered} ${a.good} to send, ${a.holds} to spare, and the cart has taken none for three days`,
        });
    }
  }

  private engines(state: WorldState, live: Set<string>, out: HealthIssue[]): void {
    for (const b of state.buildings) {
      if (b.def !== STEAM_MILL || b.stage !== 'built' || !b.rt) continue;
      const s = steamDetail(state, b).steam;
      // An engine with an empty bunker hires last, so a cold one often reads as short of hands.
      const cold =
        s?.resting === 'no-coal' || (s?.resting === 'no-hands' && s.coal < s.perDay && s.burnedToday === 0);
      // A closed pass or an empty purse is a wait with an end, not a dead one.
      const price = state.market.prices[content.goodIndex.get('coal')!] ?? 0;
      if (!cold || passClosed(state) || !brought(state, 'coal') || state.economy.treasury < 2 * price)
        continue;
      if (this.waited(state, live, `engine:${b.id}`, TOWN_WAIT_TICKS))
        out.push({
          kind: 'engine-cold',
          id: b.id,
          text: `${b.def} #${b.id} has rested a whole day for want of coal the carrier may buy`,
        });
    }
  }

  private districts(state: WorldState, live: Set<string>, out: HealthIssue[]): void {
    for (const d of state.districts.list) {
      const idle = policyIdle(state, d.id);
      if (idle && this.waited(state, live, `policy:${d.id}:${d.policy}`, TOWN_WAIT_TICKS))
        out.push({
          kind: 'policy-idle',
          id: d.id,
          text: `the ${d.policy} policy of ${d.name} changes nothing: ${idle}`,
        });
      const good = d.restyle && restyleStarved(state, d.id);
      if (good && this.waited(state, live, `restyle:${d.id}:${good}`, RESTYLE_WAIT_TICKS))
        out.push({
          kind: 'restyle-starved',
          id: d.id,
          text: `the restyle of ${d.name} has waited days for ${good}: none in town, no maker, and the carrier may not bring it`,
        });
    }
  }

  private guests(state: WorldState, out: HealthIssue[]): void {
    const full = new Map<number, number>();
    for (const g of state.tourism.guests) {
      const inn = findById(state.buildings, g.inn);
      const rooms = inn?.stage === 'built' ? (content.buildingById.get(inn.def)?.host?.rooms ?? 0) : 0;
      const taken = (full.get(g.inn) ?? 0) + 1;
      full.set(g.inn, taken);
      if (taken > rooms && this.once(`room:${g.id}`))
        out.push({
          kind: 'guest-stranded',
          id: g.id,
          text: `guest #${g.id} is staying with no room at inn #${g.inn}`,
        });
    }
    const day = dayIndex(state.tick);
    if (day === this.guestDay || hourOf(state.tick) !== GUEST_LOOK_HOUR) return;
    this.guestDay = day;
    const staying = new Set<number>();
    const kept = eveningWeather(state) === 'storm' || signsOut(state) || state.raid !== null;
    for (const g of state.tourism.guests) {
      staying.add(g.id);
      if (kept) continue;
      const run = g.stops.length > 0 ? 0 : (this.idleGuests.get(g.id) ?? 0) + 1;
      this.idleGuests.set(g.id, run);
      if (run < GUEST_EVENINGS || nearPlace(state, g.inn)) continue;
      out.push({
        kind: 'guest-stranded',
        id: g.id,
        text: `guest #${g.id} has had nowhere to go for ${run} evenings: no place in reach of inn #${g.inn}`,
      });
    }
    for (const id of [...this.idleGuests.keys()]) if (!staying.has(id)) this.idleGuests.delete(id);
  }
}

/** True when some place that takes grown-ups lies within an evening's walk of the building's door. */
function nearPlace(state: WorldState, id: number): boolean {
  const b = findById(state.buildings, id);
  if (!b) return false;
  const door = doorTile(b);
  const far = (t: number) =>
    Math.abs((t % MAP_SIZE) - (door % MAP_SIZE)) +
    Math.abs(Math.floor(t / MAP_SIZE) - Math.floor(door / MAP_SIZE));
  return placeIndex(state).places.some(
    (p) =>
      p.household === undefined &&
      p.seats - p.childSeats + p.standing > 0 &&
      far(p.tile) <= content.places.radius,
  );
}
