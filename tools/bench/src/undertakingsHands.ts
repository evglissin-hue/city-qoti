// Two pairs of hands for `npm run undertakings` (undertakings.ts, UNDERTAKINGS_HELP=1): what somebody who
// had read the card would do about it, through the same commands a player sends, twice a day at seven and
// at three. They are plain hands: a few benches where the card says seats, a lamp where it says light, a
// reserve moved on the trade page. What they bring off a player can; what they miss is worth a look.
import { content, undertakingById } from '@qoti/content';
import {
  CHUNK_SIZE,
  CHUNKS_PER_SIDE,
  executeCommand,
  GOOD_FAMILIES,
  HABITAT_IDS,
  MAP_SIZE,
  PENNIES_PER_COIN,
  type Command,
  type Place,
  type Undertaken,
  type WorldState,
} from '@qoti/sim';
import {
  homeDoor,
  homes,
  lastCrowd,
  manhattan,
  openGround,
  openPlaces,
  piecesNear,
  pieceTile,
  placeOf,
  roomFor,
  tagged,
  withSeats,
} from '../../../packages/sim/src/systems/hand/measure';
import { warmPlaces, wetPlaces } from '../../../packages/sim/src/systems/hand/rules/crowd';
import { longestRow } from '../../../packages/sim/src/systems/hand/rules/wet-paint';
import { scoreAt } from '../../../packages/sim/src/systems/nature/habitats';
import { watchedChunks } from '../../../packages/sim/src/systems/nature/wildlife';
import { goodPossible } from '../../../packages/sim/src/systems/townbook/achievable';
import { findById } from '../../../packages/sim/src/state/entities';
import { reachOf } from '../../../packages/sim/src/state/reach';
import { advisors, type Advisor } from './advisors';
import type { Hamlet } from './hamlet';
import { Planner } from './planner';

const HALF = 128;
const FP = 256;
const at = (x: number, z: number): number => z * MAP_SIZE + x;

/** Somebody who has read the card, and what they can send. */
export class Hands {
  private readonly planner: Planner;
  private readonly team = new Map<string, Advisor>();
  /** Commands the town took from them, for the row. */
  done = 0;

  /** `sender`: who sends it instead, and whether the town took it (the pair at the table, `pair/`). */
  constructor(
    readonly h: Hamlet,
    private readonly sender?: (cmd: Command) => boolean,
  ) {
    this.planner = new Planner(h);
  }

  get w(): WorldState {
    return this.h.world;
  }

  /** One command, there and then: a visit takes no time. */
  send(cmd: Command): boolean {
    const was = this.setting(cmd);
    const ok = this.sent(cmd);
    if (ok && was) {
      const [name, back] = was;
      const left = JSON.stringify(this.setting(cmd)![1]);
      this.moved.set(name, { back: this.moved.get(name)?.back ?? back, left });
    }
    return ok;
  }

  /** Whether a command would undo something the season's cards have had them set. */
  keeps(cmd: Command): boolean {
    const was = this.setting(cmd);
    return was !== null && this.moved.has(was[0]);
  }

  private sent(cmd: Command): boolean {
    const ok = this.sender
      ? this.sender(cmd)
      : executeCommand(this.w, { seat: 0, seq: this.done + 1, cmd }, this.h.ctx);
    if (ok) this.done++;
    return ok;
  }

  /** Lays up to `n` of a piece within `reach` steps of a tile, nearest first. Returns how many went down. */
  lay(def: string, tile: number, n: number, reach = 2): number {
    const [cx, cz] = [tile % MAP_SIZE, Math.floor(tile / MAP_SIZE)];
    // Nobody puts a bench where there is no way to it.
    const walked = content.decorById.get(def)?.seats ? reachOf(this.w) : null;
    let laid = 0;
    for (let r = 0; r <= reach && laid < n; r++)
      for (let dz = -r; dz <= r && laid < n; dz++)
        for (let dx = -r; dx <= r && laid < n; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          if (walked && walked[at(cx + dx, cz + dz)] !== 1) continue;
          const [fx, fz] = [(cx + dx) * FP + HALF, (cz + dz) * FP + HALF];
          if (this.send({ t: 'decor.place', def, fx, fz, rot: 0 })) laid++;
        }
    return laid;
  }

  /** One piece on one of these tiles, the first with room for it. */
  private one(def: string, tiles: readonly number[]): boolean {
    return tiles.some((t) =>
      this.send({
        t: 'decor.place',
        def,
        fx: (t % MAP_SIZE) * FP + HALF,
        fz: Math.floor(t / MAP_SIZE) * FP + HALF,
        rot: 0,
      }),
    );
  }

  /**
   * Makes somewhere of a place, as anybody would who has read what draws folk to one: a light and three
   * different things to look at on its own ground, seats for so many more, and flowers round it.
   */
  dress(place: Place | undefined, seats = 8): void {
    if (!place) return;
    const [x, z] = [place.tile % MAP_SIZE, Math.floor(place.tile / MAP_SIZE)];
    const near = [...place.tiles].sort(
      (a, b) => manhattan(a, place.tile) - manhattan(b, place.tile) || a - b,
    );
    const own = new Set(place.tiles);
    const standing = new Set(
      piecesNear(this.w, at(x, z), 12)
        .filter((d) => own.has(pieceTile(d)))
        .map((d) => d.def),
    );
    for (const def of ['lantern', 'birdbath', 'flower-bed', 'planter'])
      if (!standing.has(def)) this.one(def, near);
    this.lay('bench', place.tile, Math.ceil(Math.max(0, seats - this.seatsBy(place)) / 2), 2);
    this.lay('flower-bed', place.tile, 2, 2);
  }

  /**
   * Another good place within a step or two of going on from this one: the one there is that needs it most,
   * else a few seats and a light on the nearest open ground that is nobody's yet.
   */
  another(place: Place, folk: number): void {
    const step = content.places.nextStopRadius;
    const open = openPlaces(this.w);
    const next = open.filter((p) => p.id !== place.id && manhattan(p.tile, place.tile) <= step);
    if (next.some((p) => lastCrowd(this.w, p.id) >= folk)) return;
    if (next.length > 0) return this.dress(busiest(this.w, next)[0], folk);
    const taken = new Set(open.flatMap((p) => p.tiles));
    const free = (t: number): boolean => openGround(this.w, t) && !taken.has(t);
    const [x, z] = [place.tile % MAP_SIZE, Math.floor(place.tile / MAP_SIZE)];
    for (let r = 5; r <= step; r++)
      for (let dx = -r; dx <= r; dx++)
        for (const dz of [r - Math.abs(dx), Math.abs(dx) - r]) {
          const t = at(x + dx, z + dz);
          if (!none(t, 1, (i) => !free(i))) continue;
          this.lay('lantern', t, 1, 0);
          this.lay('bench', t, Math.ceil(folk / 2), 1);
          return;
        }
  }

  /** A market stall by each of these with no counter in reach, up to `n` of them. */
  stalls(places: readonly Place[], n: number): void {
    const reach = content.places.serveRadius;
    const far = (x: number, z: number, p: Place): number =>
      Math.max(Math.abs(x - (p.tile % MAP_SIZE)), Math.abs(z - Math.floor(p.tile / MAP_SIZE)));
    let left = n;
    for (const p of places) {
      if (left === 0 || this.w.economy.treasury < 1500) return;
      if (this.w.buildings.some((b) => b.def === 'market-stall' && far(b.x, b.z, p) <= reach + 1)) continue;
      if (this.planner.build('market-stall', (x, z) => far(x, z, p) <= reach - 1)) left--;
    }
  }

  /** The seats at a place and round it, as they stand. */
  seatsBy(place: Place): number {
    return withSeats(this.w, place).reduce((n, p) => n + p.seats - p.childSeats, 0);
  }

  /** One of the bench's own advisors, on a visit. */
  ask(id: string, afternoon: boolean): void {
    let advisor = this.team.get(id);
    if (!advisor) {
      const def = advisors.find((a) => a.id === id)!;
      advisor = def.create(this.planner, { village: true });
      advisor.resume?.();
      this.team.set(id, advisor);
    }
    advisor.visit({ afternoon });
  }

  /** What they do about a card on a visit. */
  help(u: Undertaken, day: number, afternoon: boolean): void {
    HELP[u.card]?.(this, u, day, afternoon);
  }

  /**
   * What a card had them move on the trade page, in the tax or in the wages: the command that puts it back,
   * and how they left it.
   */
  private readonly moved = new Map<string, { back: Command; left: string }>();

  /** The setting a command moves, by name, and the command that would set it as it stands now. */
  private setting(cmd: Command): [name: string, asItIs: Command] | null {
    const { carrier, levers } = this.w;
    switch (cmd.t) {
      case 'carrier.setReserve': {
        const { reserve } = carrier.families[GOOD_FAMILIES.indexOf(cmd.family)]!;
        return [`reserve of ${cmd.family}`, { ...cmd, reserve }];
      }
      case 'carrier.setRule': {
        const { rule, sell, places } = carrier.families[GOOD_FAMILIES.indexOf(cmd.family)]!;
        return [`rule for ${cmd.family}`, { t: cmd.t, family: cmd.family, rule, sell, places: !!places }];
      }
      case 'carrier.setBudget':
        return ['budget', { ...cmd, coins: Math.floor(carrier.budget / PENNIES_PER_COIN) }];
      case 'carrier.setFirst':
        return [
          `${cmd.good} first`,
          { ...cmd, on: carrier.first.includes(content.goodIndex.get(cmd.good)!) },
        ];
      case 'ledger.setTaxRate':
        return ['tax', { ...cmd, percent: levers.taxRate }];
      case 'ledger.setWageLevel':
        return ['wages', { ...cmd, percent: levers.wageLevel }];
      default:
        return null;
    }
  }

  /** The season is over: what its cards had them move goes back, but for what somebody has moved since. */
  putBack(): void {
    const moved = [...this.moved.values()];
    this.moved.clear();
    for (const { back, left } of moved) if (JSON.stringify(this.setting(back)![1]) === left) this.sent(back);
  }
}

const busiest = (w: WorldState, list: readonly Place[]): Place[] =>
  [...list].sort((a, b) => lastCrowd(w, b.id) - lastCrowd(w, a.id) || (a.id < b.id ? -1 : 1));

const door = (w: WorldState, id: number): number => {
  const r = findById(w.residents, id);
  return r ? homeDoor(w, r) : -1;
};

/** Lays benches and a lamp wherever the card has gone today. */
const follow = (h: Hands, u: Undertaken): void => h.dress(placeOf(h.w, u.place), 14);

/** What is done about each card, at seven and at three. */
type Help = (h: Hands, u: Undertaken, day: number, afternoon: boolean) => void;

const feast: Help = (h, _u, _day, afternoon) => h.ask('festivals', afternoon);

/** Everything the family has over what is named goes down the road, or none of it does. */
function keep(h: Hands, days: Partial<Record<(typeof GOOD_FAMILIES)[number], number>>, sell: boolean): void {
  for (const family of GOOD_FAMILIES) {
    const reserve = days[family];
    if (reserve === undefined) continue;
    h.send({ t: 'carrier.setReserve', family, reserve });
    h.send({ t: 'carrier.setRule', family, rule: sell ? 'always' : 'essentials', sell });
  }
}

/** Open ground that will do, with the most front doors within `reach` steps of it. */
function handiest(w: WorldState, reach: number, will: (tile: number) => boolean): number {
  const doors = homes(w).map((x) => x.door);
  let best = -1;
  let most = 0;
  for (let i = 0; i < MAP_SIZE * MAP_SIZE; i++) {
    if (!openGround(w, i) || !will(i)) continue;
    let n = 0;
    for (const d of doors) {
      const by = manhattan(d, i);
      if (by <= reach) n += 2 * reach - by;
    }
    if (n > most) {
      most = n;
      best = i;
    }
  }
  return best;
}

/** Whether every tile within `clear` steps, every way, has something true of none of them. */
function none(tile: number, clear: number, of: (tile: number) => boolean): boolean {
  const [x, z] = [tile % MAP_SIZE, Math.floor(tile / MAP_SIZE)];
  for (let dz = -clear; dz <= clear; dz++)
    for (let dx = -clear; dx <= clear; dx++) {
      const [tx, tz] = [x + dx, z + dz];
      if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE || of(at(tx, tz))) return false;
    }
  return true;
}

/** A straight run of road in the open, the longest there is, as its tiles. */
function straight(w: WorldState): number[] {
  let best: number[] = [];
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
  ] as const)
    for (let a = 2; a < MAP_SIZE - 2; a++) {
      let run: number[] = [];
      for (let b = 2; b < MAP_SIZE - 2; b++) {
        const [x, z] = dx ? [b, a] : [a, b];
        const side = (n: number): boolean => {
          const i = at(x + dz * n, z + dx * n);
          return !w.map.occupant[i] && !w.map.water[i] && !w.map.road[i];
        };
        if (w.map.road[at(x, z)] && (side(1) || side(2)) && (side(-1) || side(-2))) run.push(at(x, z));
        else run = [];
        if (run.length > best.length) best = [...run];
      }
    }
  return best;
}

/** The piece that gives each habitat, and how much of it. */
const HABITAT_PIECE: ReadonlyMap<string, [def: string, points: number]> = new Map([
  ['garden', ['birdbath', 15]],
  ['hedgerow', ['hedge', 14]],
  ['meadow', ['wildflower-verge', 12]],
  ['pollinator', ['flower-bed', 10]],
  ['wetland', ['reed-bed', 25]],
  ['woodland', ['apple-tree', 6]],
]);
const POND = 84;

/** What a chunk lacks of what an animal wants, habitat by habitat. */
function lacks(w: WorldState, species: number, chunk: number): [string, number][] {
  return content.wildlife[species]!.habitats.map(([h, min]): [string, number] => [
    h,
    Math.max(0, min - scoreAt(w, (HABITAT_IDS as readonly string[]).indexOf(h), chunk)),
  ]);
}

/** The chunk by the houses it would take least to make a home in, and how many pieces that is. */
function homeFor(w: WorldState, species: number): { chunk: number; cost: number } {
  const watched = watchedChunks(w);
  let best = { chunk: -1, cost: Infinity };
  if (content.wildlife[species]?.needs) return best;
  for (let c = 0; c < watched.length; c++) {
    if (!watched[c]) continue;
    const cost = lacks(w, species, c).reduce((n, [h, x]) => n + Math.ceil(x / HABITAT_PIECE.get(h)![1]), 0);
    if (cost < best.cost) best = { chunk: c, cost };
  }
  return best;
}

/** Lays what is wanting: a pond first where it is water, then piece by piece wherever there is room. */
function settle(h: Hands, species: number, chunk: number): void {
  const x0 = (chunk % CHUNKS_PER_SIDE) * CHUNK_SIZE;
  const z0 = Math.floor(chunk / CHUNKS_PER_SIDE) * CHUNK_SIZE;
  for (const [habitat, short] of lacks(h.w, species, chunk)) {
    let left = short;
    if (habitat === 'wetland' && left > 0)
      for (let i = 0; i < CHUNK_SIZE * CHUNK_SIZE && left === short; i += 3) {
        const [x, z] = [x0 + (i % (CHUNK_SIZE - 3)), z0 + Math.floor(i / CHUNK_SIZE)];
        const tiles = [0, 1, 2].flatMap((a) => [0, 1].map((b): [number, number] => [x + a, z + b]));
        if (h.send({ t: 'terrain.pond', tiles })) left -= POND;
      }
    const [def, points] = HABITAT_PIECE.get(habitat)!;
    for (let i = 0; i < CHUNK_SIZE * CHUNK_SIZE && left > 0; i++) {
      const [fx, fz] = [(x0 + (i % CHUNK_SIZE)) * FP + HALF, (z0 + Math.floor(i / CHUNK_SIZE)) * FP + HALF];
      if (h.send({ t: 'decor.place', def, fx, fz, rot: 0 })) left -= points;
    }
  }
}

const HELP: Readonly<Record<string, Help>> = {
  'ask-nicely': (h, _u, _day, afternoon) => h.ask('hearth', afternoon),
  'big-plant': (h, u, day) => {
    if (day > 2) return;
    const run = straight(h.w).slice(0, u.target + 6);
    const along = run.length > 1 && run[1]! - run[0]! === 1 ? [0, 1] : [1, 0];
    for (const tile of run)
      for (const n of [1, -1])
        for (const step of [n, 2 * n]) {
          const x = (tile % MAP_SIZE) + along[0]! * step;
          const z = Math.floor(tile / MAP_SIZE) + along[1]! * step;
          if (h.w.map.tree[at(x, z)] || h.send({ t: 'tree.plant', species: 'birch', x, z })) break;
        }
  },
  'day-off': (h, u, day, afternoon) => {
    const on = (u.data[0] ?? 0) % 6;
    if (!afternoon || day !== on) return;
    // The seats first: a bench on the ground the tea is to be laid on, and there is no tea.
    for (const p of busiest(h.w, openPlaces(h.w)).slice(0, 5)) h.dress(p, 8);
    for (const kind of ['picnic', 'tea'] as const)
      for (const p of busiest(h.w, openPlaces(h.w))) {
        const [x, z] = [p.tile % MAP_SIZE, Math.floor(p.tile / MAP_SIZE)];
        let set = false;
        for (let dz = -5; dz <= 5 && !set; dz++)
          for (let dx = -5; dx <= 5 && !set; dx++)
            set = h.send({ t: 'gathering.host', kind, x: x + dx, z: z + dz });
        if (set) break;
      }
  },
  'dry-summer': (h, _u, day) => {
    if (day > 4) return;
    const wells = openPlaces(h.w).filter((p) => p.hosts?.includes('well'));
    for (const p of busiest(h.w, wells).slice(0, 3)) h.dress(p, 10);
  },
  'early-ice': (h) => {
    for (const p of busiest(
      h.w,
      openPlaces(h.w).filter((x) => x.id.startsWith('ice:')),
    ).slice(0, 3))
      h.dress(p, 6);
  },
  ghost: follow,
  goose: follow,
  hedges: (h, u, day) => {
    if (day > 2) return;
    const list = u.data.map((i) => ({ i, at: homeFor(h.w, i) })).filter((x) => x.at.cost < Infinity);
    list.sort((a, b) => a.at.cost - b.at.cost || a.i - b.i);
    for (const x of list.slice(0, 4)) settle(h, x.i, x.at.chunk);
  },
  'hill-fair': (h) => {
    keep(h, { food: 1, fuel: 1, materials: 0, wares: 0, treats: 0 }, true);
    // Two at a time may be put first: whatever has a stock and has not gone yet.
    const sold = h.w.carrier.sold;
    const fresh = content.goods.filter((_, i) => goodPossible(h.w, i) && !sold.some((r) => (r[i] ?? 0) > 0));
    for (const g of content.goods) h.send({ t: 'carrier.setFirst', good: g.id, on: false });
    for (const g of fresh.slice(0, 6)) h.send({ t: 'carrier.setFirst', good: g.id, on: true });
  },
  'home-at-ten': (h, u) => {
    const folk = u.data[0]!;
    const all = busiest(h.w, openPlaces(h.w));
    for (const p of all.filter((x) => lastCrowd(h.w, x.id) >= folk).slice(0, 4)) h.another(p, folk);
    for (const p of all.filter((x) => lastCrowd(h.w, x.id) < folk).slice(0, 3)) h.dress(p, 8);
  },
  'honest-pound': (h, _u, day) => {
    if (day > 1) return;
    h.send({ t: 'ledger.setTaxRate', percent: 0 });
    h.send({ t: 'ledger.setWageLevel', percent: 120 });
  },
  'lamplighters-holiday': (h, u) => {
    const folk = u.data[0]!;
    const doors = homes(h.w).map((x) => x.door);
    // As many as are asked for and one over: seats everywhere only spread the same folk thinner.
    let left = u.target + 1;
    for (const p of busiest(h.w, openPlaces(h.w)).slice(0, 16)) {
      if (left === 0) return;
      let lit = p.parts.lit > 0;
      // A lamp by the place that is by somebody's door as well: one that nobody lives by stays dark.
      if (!lit) {
        const [px, pz] = [p.tile % MAP_SIZE, Math.floor(p.tile / MAP_SIZE)];
        const spots: number[] = [];
        for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) spots.push(at(px + dx, pz + dz));
        const by = spots.filter((t) => doors.some((d) => manhattan(d, t) <= 3) && openGround(h.w, t));
        by.sort((a, b) => manhattan(a, p.tile) - manhattan(b, p.tile) || a - b);
        lit = by.length > 0 && h.lay('lantern', by[0]!, 1, 0) > 0;
      }
      if (!lit) continue;
      left--;
      if (lastCrowd(h.w, p.id) < folk) h.dress(p, 6);
    }
  },
  'lanterns-out': (h, _u, day) => {
    if (day > 4) return;
    // The handiest meadow with nothing built within as many steps of it as the card says and one over, for the
    // seats, and room for a few rows of those.
    const clear = undertakingById.get('lanterns-out')!.n.clear! + 1;
    const built = (i: number): boolean => h.w.map.occupant[i] !== 0;
    const spot = handiest(h.w, 24, (t) => none(t, clear, built) && none(t, 1, (i) => !openGround(h.w, i)));
    if (spot < 0) return;
    const there = (p: Place): boolean => p.source === 'seats' && manhattan(p.tile, spot) <= 4;
    if (!openPlaces(h.w).some(there)) h.lay('bench', spot, 10, 2);
    for (const p of openPlaces(h.w).filter(there)) h.dress(p, 8);
  },
  'last-apples': (h) => {
    h.send({ t: 'carrier.setFirst', good: 'fruit', on: true });
    keep(h, { food: 2 }, true);
  },
  'long-story': (h, u, day) => {
    const room = placeOf(h.w, u.place) ?? busiest(h.w, warmPlaces(h.w))[0];
    if (day < 5) h.dress(room, 12);
  },
  marrow: (h, u) => {
    const d = door(h.w, u.who?.[0] ?? 0);
    if (d < 0) return;
    const near = openPlaces(h.w).filter((p) => manhattan(p.tile, d) <= 6);
    if (near.length === 0) h.lay('bench', d, 4, 3);
    for (const p of near.slice(0, 2)) h.dress(p, 8);
  },
  'night-market': (h, _u, day) => {
    // More to sell, and a counter by the crowds that have none.
    h.send({ t: 'carrier.setReserve', family: 'treats', reserve: 4 });
    h.send({ t: 'carrier.setRule', family: 'treats', rule: 'always', sell: false, places: true });
    h.send({ t: 'carrier.setBudget', coins: 60 });
    const crowds = busiest(h.w, openPlaces(h.w)).slice(0, 8);
    if (day <= 3) h.stalls(crowds, 2);
    if (day <= 2) for (const p of crowds) h.dress(p, 6);
  },
  'no-wheels': (h) => {
    h.send({ t: 'carrier.setReserve', family: 'treats', reserve: 4 });
    h.send({ t: 'carrier.setRule', family: 'treats', rule: 'always', sell: false, places: true });
  },
  'nobody-stands': (h) => {
    for (const p of busiest(h.w, openPlaces(h.w)).slice(0, 14)) h.lay('bench', p.tile, 3, 3);
  },
  'nothing-bought-in': (h) => keep(h, { food: 8, fuel: 8, materials: 60, wares: 6, treats: 8 }, false),
  'old-debt': (h, u) => {
    const spare = Math.floor((h.w.economy.treasury / 100 - 10) / 10) * 10;
    const n = Math.min(spare, u.target - u.value);
    if (n >= 10) h.send({ t: 'hand.give', card: u.card, n });
  },
  'one-pudding': follow,
  'one-roof': (h, _u, day) => {
    if (day > 4) return;
    // A fire where folk go anyway makes the warm come to them; then more seats in it.
    const cold = busiest(h.w, openPlaces(h.w)).filter(
      (p) => !p.sheltered && !p.warm && !p.id.startsWith('ice:'),
    );
    if (day <= 2 && h.w.hearth.unlocked.includes('brazier'))
      for (const p of cold.slice(0, 3)) h.lay('brazier', p.tile, 1, 2);
    for (const p of busiest(h.w, warmPlaces(h.w)).slice(0, 8)) h.lay('bench', p.tile, 4, 3);
  },
  'open-doors': (h, u) => {
    while (h.send({ t: 'hand.give', card: u.card, n: 5 }));
  },
  parliament: (h, _u, day) => {
    if (day > 3) return;
    // Each swing where most of the children who still want one can get to it.
    for (let k = 0; k < 6; k++) {
      const play = h.w.decor.filter((d) => tagged(d.def, 'play')).map(pieceTile);
      const wanting = h.w.residents
        .filter((r) => r.stage === 'child')
        .map((r) => homeDoor(h.w, r))
        .filter((d) => d >= 0 && !play.some((t) => manhattan(t, d) <= 8));
      const spots = new Map<number, number>();
      for (const d of wanting)
        for (let dz = -8; dz <= 8; dz++)
          for (let dx = -8; dx <= 8; dx++) {
            const t = d + dz * MAP_SIZE + dx;
            if (manhattan(t, d) <= 8 && openGround(h.w, t)) spots.set(t, (spots.get(t) ?? 0) + 1);
          }
      const best = [...spots].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
      if (!best.some(([t]) => roomFor(h.w, 'swing', t) && h.lay('swing', t, 1, 0) > 0)) return;
    }
  },
  'pass-closed': feast,
  players: (h, u, day, afternoon) => {
    if (day > 5) return;
    const at = placeOf(h.w, u.place) ?? busiest(h.w, openPlaces(h.w))[0];
    if (!at) return;
    // Seats for four more than there were, a second row where the first has filled the ground in front.
    const want = h.seatsBy(at) + 4;
    if (afternoon) return;
    h.dress(at, want);
    h.lay('bench', at.tile, Math.ceil(Math.max(0, want - h.seatsBy(at)) / 2), 4);
  },
  'raise-the-roof': (h, _u, _day, afternoon) => h.ask('projects', afternoon),
  'rivers-turn': (h, _u, day) => {
    if (day > 4) return;
    // Somewhere new by the water, near the most front doors, and then the best of what there is.
    const seats = openPlaces(h.w).map((p) => p.tile);
    const spot = handiest(
      h.w,
      12,
      (t) => !none(t, 2, (i) => h.w.map.water[i] !== 0) && !seats.some((x) => manhattan(x, t) <= 6),
    );
    if (spot >= 0) h.lay('bench', spot, 4, 1);
    for (const p of busiest(h.w, wetPlaces(h.w)).slice(0, 5)) h.dress(p, 8);
  },
  'sledge-road': (h) => keep(h, { food: 5, fuel: 4, materials: 0, wares: 0, treats: 0 }, true),
  soup: (h, u) => {
    for (const n of [20, 10]) if (h.send({ t: 'hand.give', card: u.card, n })) break;
  },
  'strong-wind': (h, u, day) => {
    if (day > 4) return;
    for (const p of busiest(h.w, openPlaces(h.w)).slice(0, 7)) {
      h.lay('hedge', p.tile, 5, 2);
      if (lastCrowd(h.w, p.id) < u.data[0]!) h.dress(p, 6);
    }
  },
  swarm: (h, u) => {
    // Flowers a stride ahead of them on the way home, and none behind.
    const [from, to] = [u.data[0]!, u.data[1]!];
    const [fx, fz, tx, tz] = [
      from % MAP_SIZE,
      Math.floor(from / MAP_SIZE),
      to % MAP_SIZE,
      Math.floor(to / MAP_SIZE),
    ];
    const far = Math.max(1, Math.abs(tx - fx) + Math.abs(tz - fz));
    const step = Math.min(8, far);
    const x = Math.round(fx + ((tx - fx) * step) / far);
    const z = Math.round(fz + ((tz - fz) * step) / far);
    h.lay('flower-bed', at(x, z), 12, 2);
    const behind = piecesNear(h.w, from, 9).filter(
      (d) => tagged(d.def, 'flower') && manhattan(pieceTile(d), to) > manhattan(at(x, z), to) + 3,
    );
    if (behind.length > 0) h.send({ t: 'decor.remove', ids: behind.slice(0, 60).map((d) => d.id) });
  },
  'tools-down': (h, _u, day) => {
    if (day > 1) return;
    h.send({ t: 'ledger.setTaxRate', percent: 20 });
    // Everything over a small reserve goes up the road, and nothing is sent for that can be done without.
    for (const [family, reserve] of [
      ['food', 2],
      ['fuel', 2],
      ['materials', 0],
      ['wares', 1],
      ['treats', 1],
    ] as const) {
      h.send({ t: 'carrier.setReserve', family, reserve });
      h.send({ t: 'carrier.setRule', family, rule: 'essentials', sell: true });
    }
  },
  'two-ends': (h, u, _day, afternoon) => {
    if (!afternoon) return;
    const [axis, line, top, bottom] = u.data as [number, number, number, number];
    const isTop = (p: Place): boolean =>
      (axis === 0 ? p.tile % MAP_SIZE : Math.floor(p.tile / MAP_SIZE)) < line;
    const behind = openPlaces(h.w).filter((p) => isTop(p) === top < bottom);
    for (const p of busiest(h.w, behind).slice(0, 4)) h.dress(p, 6);
  },
  wager: feast,
  wedding: feast,
  'wet-paint': (h, _u, day) => {
    if (day > 1) return;
    const walls = ['rose', 'sky', 'butter', 'sage'];
    longestRow(h.w, 3).forEach((b, i) =>
      h.send({ t: 'build.customize', id: b.id, custom: { ...b.custom, wall: walls[i % walls.length]! } }),
    );
  },
  writer: (h, u) => {
    // Candles, for the light; and something in the hand, where a counter is near enough.
    h.send({ t: 'carrier.setRule', family: 'wares', rule: 'always', sell: false });
    h.send({ t: 'carrier.setRule', family: 'treats', rule: 'always', sell: false, places: true });
    h.dress(placeOf(h.w, u.place), 12);
  },
};
