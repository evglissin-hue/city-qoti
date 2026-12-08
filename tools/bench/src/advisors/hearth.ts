// The hearth advisor (I1, C3X; ported in C5.0): the Hearth player's turn. It answers up to three
// wishes (benches, trees, flowers, a path or lanterns on the walk to work, a closer well), then
// dresses one lane with lanterns and flowers, follows the Pattern Book's hints to a Tree Place and a
// Well Gathering Place, so charm grows and patterns can be found.
import { content } from '@qoti/content';
import {
  calendar,
  canPaintRoad,
  canPlaceBuilding,
  decorBlocked,
  canPlaceDecor,
  rankAtLeast,
  doorTile,
  findById,
  findRoute,
  TICKS_PER_HOUR,
  TILE_FP,
  townReachesDoor,
  placeableNow,
  pondBlocked,
  townStock,
  treeStage,
  Water,
  worldIndex,
  type Building,
  type WorldState,
} from '@qoti/sim';
import { costOf, type Planner } from '../planner';
import { walledIn } from '../rows';
import { count, G, idx, S, sites } from '../town';
import { candlesAllow } from './lamps';
import { wellFor } from './siting';
import type { Advisor, AdvisorDef } from './types';

/** A tree on the map, grown to at least `stage`, within `r` tiles of a building. */
function treeNear(w: WorldState, b: Building, r: number, stage: number): boolean {
  const def = content.buildingById.get(b.def)!;
  const [bw, bd] = b.rot % 2 === 0 ? def.size : [def.size[1], def.size[0]];
  for (let z = Math.max(0, b.z - r); z < Math.min(S, b.z + bd + r); z++)
    for (let x = Math.max(0, b.x - r); x < Math.min(S, b.x + bw + r); x++) {
      // Measured as the Pattern Book does: straight-line distance from the footprint.
      const gx = Math.max(0, b.x - x, x - (b.x + bw - 1));
      const gz = Math.max(0, b.z - z, z - (b.z + bd - 1));
      const v = w.map.tree[z * S + x]!;
      if (v && treeStage(v) >= stage && gx * gx + gz * gz <= r * r + r) return true;
    }
  return false;
}

/** The wishes the Hearth answered before P7G, whatever the treasury. */
const STAPLES: readonly string[] = [
  'a-garden-plot',
  'a-proper-path',
  'a-second-well',
  'a-well-closer',
  'flowers-on-the-lane',
  'lantern-on-my-way-home',
  'river-bench',
  'somewhere-to-sit',
  'tree-by-my-window',
];

/** Hours a Hearth site may sit stocked and unworked before the Hearth raises it (see nudgeSites). */
const NUDGE_AFTER_HOURS = 4;

class Hearth implements Advisor {
  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  /** The walk from work to home, door to door, as the wishes check it (null when unreachable). */
  private commute(home: number, work: number): number[] | null {
    const w = this.w;
    const h = findById(w.buildings, home);
    const b = findById(w.buildings, work);
    if (!h || !b) return null;
    return findRoute(w, doorTile(b), doorTile(h), false);
  }

  /** C4X: "a proper path" wishes: path on every grass tile of the walk to work. */
  /** A garden bed (2x2) within two tiles of the home, as the wish asks; true when placed. */
  private gardenBed(home: Building): boolean {
    const def = content.buildingById.get('garden-bed');
    if (!def) return false;
    // R2E: at most two beds going up at once, and only where folk can walk to the door. Hazel queued
    // four at once and one stood 48 hours with its timber in; yew's was cut off (build.place does not
    // check reach for a 'connect' path that may not come). One at a time granted fewer A Garden Plot
    // wishes and left oak's Charter 18 days later; beds that wait behind the homes are nudged.
    const reader = worldIndex(this.w).reader;
    for (let r = 1; r <= 2; r++)
      for (let dz = -r - 1; dz <= r + 1; dz++)
        for (let dx = -r - 1; dx <= r + 1; dx++) {
          const x = home.x + dx;
          const z = home.z + dz;
          if (!canPlaceBuilding(reader, def, x, z, 0).ok) continue;
          // R2E: not in a closed block's hollow (its gardens), and no path laid into it.
          if (walledIn(this.w, x, z)) continue;
          if (!townReachesDoor(this.w, { def: def.id, x, z, rot: 0 })) continue;
          // P3A: nor a door the Hearth's own flower beds and trees have walled off (townReachesDoor
          // ignores decor): oak's newcomer bed stood three days with every material in and no way in.
          if (!this.p.doorWalkable(def.id, x, z, 0)) continue;
          return !!this.p.buildAt('a garden bed for a wish', 'garden-bed', x, z, 0, true);
        }
    return false;
  }

  private commutePath(home: number, work: number): boolean {
    const route = this.commute(home, work);
    if (!route) return false;
    const reader = worldIndex(this.w).reader;
    const tiles: [number, number][] = [];
    for (const i of route) {
      if (this.w.map.road[i]) continue;
      const t: [number, number] = [i % S, Math.floor(i / S)];
      if (canPaintRoad(reader, 'path', [t]).ok) tiles.push(t);
    }
    if (tiles.length === 0 || tiles.length > 120 || this.p.coins() < 40) return false;
    return this.p.do('path to work for a wish', [{ t: 'road.paint', kind: 'path', tiles }]);
  }

  /** C4X: "lanterns on my way home" wishes: a lantern every third step of the walk. */
  private commuteLanterns(home: number, work: number): boolean {
    const route = this.commute(home, work);
    if (!route || route.length > 90 || this.p.coins() < 60) return false;
    let ok = false;
    for (let k = 1; k < route.length; k += 3) {
      // R3E: from Village rank a lantern burns a candle: only where the town's candles cover it.
      if (!candlesAllow(this.w)) break;
      const i = route[k]!;
      ok =
        this.place('lantern', this.p.decorSpot('lantern', i % S, Math.floor(i / S), 1), 'on the way home') ||
        ok;
    }
    return ok;
  }

  /** A building's door tile as [x, z], or null when it is gone. */
  private doorOf(id: number): [number, number] | null {
    const b = findById(this.w.buildings, id);
    if (!b) return null;
    const door = doorTile(b);
    return [door % S, Math.floor(door / S)];
  }

  /**
   * P7G: a building a wish asked for, within `r` tiles of the door, as a want the planner weighs
   * like any other: only when the town can place it, holds its materials (a site that waits on
   * brick nobody makes is a dead end) and no other of its kind is going up.
   */
  private buildNear(def: string, hx: number, hz: number, r: number): boolean {
    const w = this.w;
    const d = content.buildingById.get(def);
    if (!d || !placeableNow(w, d) || sites(w) >= 2) return false;
    if (w.buildings.some((b) => b.def === def && b.stage !== 'built')) return false;
    const cost = costOf(def, 60);
    const stock = townStock(w);
    for (const [g, q] of cost.goods) if (stock[G(g)]! < q) return false;
    return !!this.p.propose({
      def,
      priority: 2,
      cost,
      pressing: false,
      essential: false,
      only: (x, z) => Math.abs(x - hx) <= r && Math.abs(z - hz) <= r,
    });
  }

  private place(def: string, at: [number, number] | null, why: string): boolean {
    if (!at) return false;
    // R3X: a player does not keep asking for a priced piece the town cannot pay for; it waits until
    // the coins or goods are there.
    const d = content.decorById.get(def);
    if (d && decorBlocked(this.w, d)) return false;
    return this.p.do(`${def} ${why}`, [
      { t: 'decor.place', def, fx: at[0], fz: at[1], rot: (at[0] * 31 + at[1]) % 64 },
    ]);
  }

  /**
   * P8H: a pond of `w` by `h` tiles, every tile within `r` tiles of the door (hx, hz), that the sim
   * would let the Hearth dig, for a wish for water. False when there is no such ground or no coins.
   */
  private dig(hx: number, hz: number, w: number, h: number, r: number): boolean {
    const state = this.w;
    for (let k = 1; k <= r; k++) {
      for (let dz = -k; dz <= k; dz++) {
        for (let dx = -k; dx <= k; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
          const tiles: [number, number][] = [];
          for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) tiles.push([hx + dx + a, hz + dz + b]);
          if (tiles.some(([x, z]) => x < 2 || z < 2 || x >= S - 2 || z >= S - 2)) continue;
          if (tiles.some(([x, z]) => (x - hx) * (x - hx) + (z - hz) * (z - hz) > r * r)) continue;
          if (pondBlocked(state, tiles) === null)
            return this.p.do('dig a pond for a wish', [{ t: 'terrain.pond', tiles }]);
        }
      }
    }
    return false;
  }

  /** P8H: a bench within a tile or two of pond water, within `r` tiles of the door, for a wish. */
  private benchByPond(hx: number, hz: number, r: number): boolean {
    const near = (fx: number, fz: number) => {
      const x = Math.floor(fx / TILE_FP);
      const z = Math.floor(fz / TILE_FP);
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++)
          if (dx * dx + dz * dz <= 6 && this.w.map.water[idx(x + dx, z + dz)] === Water.pond) return true;
      return false;
    };
    return this.place('bench', this.p.decorSpot('bench', hx, hz, r, near), 'by the pond');
  }

  /** Hearth sites by id: the work done when last seen, and the tick it last moved (or waited on materials). */
  private readonly siteSeen = new Map<number, [work: number, since: number]>();

  /**
   * R2E: a site of the Hearth's own (a garden bed, a well, the tavern) with every material in and no
   * work for a few hours goes to the front of the builders' queue, once. Hazel's bed waited 48 hours behind
   * the homes; a player who asked for it would nudge it. P3A: four hours, not twelve: a site first seen
   * at the morning visit was only raised the next day, and willow's bed (stocked at 17:00, raised
   * after 15:00 next day) waited a whole working day, which the audit's HearthSites counts.
   */
  private nudgeSites(): void {
    const w = this.w;
    const live = new Set<number>();
    for (const b of w.buildings) {
      const c = b.rt?.construction;
      const def = content.buildingById.get(b.def);
      // Homes are the Ledger's to place, whatever their def's lane.
      if (b.stage !== 'construction' || !c || def?.lane !== 'hearth' || def.housing) continue;
      live.add(b.id);
      const allIn = c.needs.every((n) => n <= 0);
      const last = this.siteSeen.get(b.id);
      if (!last || last[0] !== c.workDone || !allIn) {
        this.siteSeen.set(b.id, [c.workDone, w.tick]);
        continue;
      }
      if (!c.priority && w.tick - last[1] >= NUDGE_AFTER_HOURS * TICKS_PER_HOUR)
        this.p.do(`raise the ${b.def}`, [{ t: 'build.setPriority', id: b.id, priority: true }]);
    }
    for (const id of [...this.siteSeen.keys()]) if (!live.has(id)) this.siteSeen.delete(id);
  }

  /** Answer up to three wishes, then dress one lane. */
  visit(): void {
    const p = this.p;
    const w = this.w;
    // From Village rank: in a Hamlet the first homes go first (nudging beds there cost hazel a lean day).
    if (rankAtLeast(w, 'village')) this.nudgeSites();
    let answered = 0;
    for (const wish of [...w.wishes]) {
      if (answered >= 3) break;
      const home = findById(w.buildings, wish.home);
      if (!home) continue;
      const door = doorTile(home);
      const hx = door % S;
      const hz = Math.floor(door / S);
      const nearWater = (fx: number, fz: number) => {
        const x = Math.floor(fx / TILE_FP);
        const z = Math.floor(fz / TILE_FP);
        for (let dz = -2; dz <= 2; dz++)
          for (let dx = -2; dx <= 2; dx++) if (w.map.water[idx(x + dx, z + dz)]) return true;
        return false;
      };
      let ok = false;
      // P7G: the seasonal extras wait while the town is in the red (a player in debt buys no swing);
      // the staples, as before, do not.
      const extra = !STAPLES.includes(wish.template);
      if (extra && p.coins() < 0) continue;
      switch (wish.template) {
        case 'somewhere-to-sit':
          ok = this.place('bench', p.decorSpot('bench', hx, hz, 2), 'for a wish');
          break;
        case 'tree-by-my-window':
          ok = this.place('cherry-tree', p.decorSpot('cherry-tree', hx, hz, 2), 'for a wish');
          break;
        case 'flowers-on-the-lane':
          for (let k = 0; k < 3; k++)
            ok = this.place('flower-bed', p.decorSpot('flower-bed', hx, hz, 3), 'for a wish') || ok;
          break;
        case 'river-bench':
          ok = this.place('bench', p.decorSpot('bench', hx, hz, 8, nearWater), 'by the river');
          break;
        case 'a-garden-plot':
          // R1X: a garden bed by the door (R1D's answer to the plot), or a herb planter once open;
          // the run offered this wish 42 times in a year and granted none.
          ok = w.hearth.unlocked.includes('herb-planter')
            ? this.place('herb-planter', p.decorSpot('herb-planter', hx, hz, 2), 'for a wish')
            : this.gardenBed(home);
          break;
        case 'a-proper-path':
          ok = this.commutePath(wish.home, wish.work);
          break;
        case 'lantern-on-my-way-home':
          ok = this.commuteLanterns(wish.home, wish.work);
          break;
        // P1: A Second Well (home inside a full well's radius) is answered with another well too.
        case 'a-well-closer':
        case 'a-second-well':
          // C4C: one well per ten residents is plenty (a Village run built forty).
          if (
            p.coins() > 60 &&
            townStock(w)[G('stone')]! >= 12 &&
            sites(w) < 3 &&
            count(w, 'well') <= w.residents.length / 10
          )
            ok = !!wellFor(p, hx, hz);
          break;
        // P7G: the seasonal repertoire. Decor by the door, the market or the well, as each asks.
        case 'a-bird-table':
          ok = this.place('bird-table', p.decorSpot('bird-table', hx, hz, 2), 'for a wish');
          break;
        case 'a-swing':
          ok = this.place('swing', p.decorSpot('swing', hx, hz, 3), 'for a wish');
          break;
        case 'blossom-by-the-door':
          ok = this.place('cherry-tree', p.decorSpot('cherry-tree', hx, hz, 3), 'for a wish');
          break;
        case 'shade-at-the-market': {
          const at = this.doorOf(wish.market);
          if (at)
            for (let k = 0; k < 2; k++)
              ok =
                this.place('cherry-tree', p.decorSpot('cherry-tree', at[0], at[1], 2), 'at the market') || ok;
          break;
        }
        case 'a-lamp-at-the-well': {
          const well = w.buildings.find(
            (b) =>
              b.stage === 'built' &&
              b.def === 'well' &&
              Math.abs(b.x - home.x) <= 10 &&
              Math.abs(b.z - home.z) <= 10,
          );
          const at = well ? this.doorOf(well.id) : null;
          if (at) ok = this.place('lantern', p.decorSpot('lantern', at[0], at[1], 1), 'at the well');
          break;
        }
        case 'skating-lantern':
          ok = this.place('lantern', p.decorSpot('lantern', hx, hz, 10, nearWater), 'by the river');
          break;
        case 'a-dovecote':
          if (w.hearth.unlocked.includes('dovecote'))
            ok = this.place('dovecote', p.decorSpot('dovecote', hx, hz, 5), 'for a wish');
          break;
        case 'a-hedge':
          for (let k = 0; k < 2; k++)
            ok = this.place('hedge', p.decorSpot('hedge', hx, hz, 2), 'for a wish') || ok;
          break;
        case 'a-rain-barrel':
          ok = this.place('rain-barrel', p.decorSpot('rain-barrel', hx, hz, 2), 'for a wish');
          break;
        case 'a-winter-fire':
          if (w.hearth.unlocked.includes('brazier'))
            ok = this.place('brazier', p.decorSpot('brazier', hx, hz, 4), 'for a wish');
          break;
        case 'apples-by-the-door':
          ok = this.place('apple-tree', p.decorSpot('apple-tree', hx, hz, 3), 'for a wish');
          break;
        // P8H: water. A small pond near home, a bench beside one, a bigger pond for the ducks.
        case 'a-pond-in-sight':
          ok = this.dig(hx, hz, 2, 2, 6);
          break;
        case 'a-bench-by-the-pond':
          ok = this.benchByPond(hx, hz, 8);
          break;
        case 'somewhere-for-the-ducks':
          ok = this.dig(hx, hz, 3, 2, 9);
          break;
        case 'a-seat-at-the-tavern': {
          const tavern = w.buildings.find(
            (b) =>
              b.stage === 'built' &&
              b.def === 'tavern' &&
              Math.abs(b.x - home.x) <= 20 &&
              Math.abs(b.z - home.z) <= 20,
          );
          const at = tavern ? this.doorOf(tavern.id) : null;
          if (at) ok = this.place('bench', p.decorSpot('bench', at[0], at[1], 1), 'outside the tavern');
          break;
        }
        // A Village building within a walk of the home that asked, when the town can afford one.
        case 'a-hot-bath':
          ok = this.buildNear('bath-house', hx, hz, 12);
          break;
        case 'bees-for-the-garden':
          ok = this.buildNear('apiary', hx, hz, 12);
          break;
        case 'market-nearer-home':
          ok = this.buildNear('market-stall', hx, hz, 10);
          break;
        case 'something-for-the-cough':
          ok = this.buildNear('herbalist', hx, hz, 12);
          break;
        case 'the-fiddle':
          ok = this.buildNear('tavern', hx, hz, 12);
          break;
        case 'the-school-bell':
          ok = this.buildNear('school', hx, hz, 14);
          break;
        default:
          break;
      }
      if (ok) answered++;
    }
    // Then a lane: lanterns every few tiles along roads near homes, a bench and flowers by the
    // well, and the odd fruit tree, so charm grows and patterns can be found.
    const homes = w.buildings.filter((b) => b.def === 'cottage');
    const pick = homes[(calendar(w.tick).day + w.residents.length) % Math.max(1, homes.length)];
    if (pick) {
      const door = doorTile(pick);
      const [x, z] = [door % S, Math.floor(door / S)];
      if (candlesAllow(w)) this.place('lantern', p.decorSpot('lantern', x, z, 2), 'on the lane');
      // R3X: the spot is found for the piece placed (a planter's spot, on the road, was asked of a
      // flower bed: hazel's Village audit had "flower-bed by a door" refused on 5 days).
      const bed = w.decor.length % 2 ? 'flower-bed' : 'planter';
      this.place(bed, p.decorSpot(bed, x, z, 2), 'by a door');
    }
    this.treePlace();
    this.wellGathering();
  }

  /**
   * Seats and shade by the well with the most homes around it (the Well Gathering Place wants
   * three within eight tiles), counted at that well, not across town (C4X: the tree place's
   * benches used to stop it, and the first well was often off on its own).
   */
  private wellGathering(): void {
    const p = this.p;
    const w = this.w;
    const homesNear = (b: Building) =>
      w.buildings.filter(
        (h) =>
          h.stage === 'built' &&
          content.buildingById.get(h.def)?.housing &&
          Math.abs(h.x - b.x) <= 9 &&
          Math.abs(h.z - b.z) <= 9,
      ).length;
    // C4X: the first such well (most homes first) where two seats and a tree can still go; the
    // busiest one was sometimes boxed in by homes and fields, and the pattern never came.
    const wells = w.buildings
      .filter((b) => b.def === 'well' && b.stage === 'built' && homesNear(b) >= 3)
      .sort((a, b) => homesNear(b) - homesNear(a) || a.id - b.id);
    // Once the Pattern Book hints at it and the hamlet has a few streets (seats placed on day one
    // took the plots the first cottages wanted).
    const gather = w.hearth.hints.includes('well-gathering-place') && w.residents.length >= 20;
    for (const well of gather ? wells : []) {
      // Distances as the Pattern Book measures them: from the well's footprint, in a straight line.
      const d = content.buildingById.get(well.def)!;
      const [ww, wd] = well.rot % 2 === 0 ? d.size : [d.size[1], d.size[0]];
      const reach = (r: number) => (fx: number, fz: number) => {
        const tx = Math.floor(fx / TILE_FP);
        const tz = Math.floor(fz / TILE_FP);
        const gx = Math.max(0, well.x - tx, tx - (well.x + ww - 1));
        const gz = Math.max(0, well.z - tz, tz - (well.z + wd - 1));
        return gx * gx + gz * gz <= r * r + r;
      };
      const near = (def: string, r: number) =>
        w.decor.filter((x) => x.def === def && reach(r)(x.fx, x.fz)).length;
      const shade = reach(3);
      const benches = near('bench', 2) >= 2 ? null : p.decorSpot('bench', well.x, well.z, 4, reach(2));
      if (near('bench', 2) < 2 && !benches) continue;
      const shaded = near('apple-tree', 3) + near('cherry-tree', 3) > 0 || treeNear(w, well, 3, 2);
      const tree = shaded
        ? null
        : (['apple-tree', 'cherry-tree'] as const)
            .map((t) => [t, p.decorSpot(t, well.x, well.z, 5, shade)] as const)
            .find(([, at]) => at);
      if (!shaded && !tree) continue;
      if (benches) this.place('bench', benches, 'by the well');
      if (tree) this.place(tree[0], tree[1], 'by the well');
      break;
    }
  }

  /**
   * C4X: the Pattern Book's Tree Place, as a human reads its hint once it shows ("a grown tree where
   * paths meet, with a couple of seats in its shade"): a garden tree just off a straight lane near
   * the town hall, a bench on either side of it. Without it the harness found only two patterns on
   * some valleys and never met the Village Charter.
   */
  private treePlace(): void {
    const w = this.w;
    if (!w.hearth.hints.includes('tree-place') || this.p.coins() < 60) return;
    if (w.hearth.discovered.some((p) => p.pattern === 'tree-place')) return;
    const reader = worldIndex(w).reader;
    const tree = content.decorById.get('cherry-tree')!;
    const bench = content.decorById.get('bench')!;
    const hall = w.buildings.find((b) => b.def === 'town-hall');
    const cx = hall?.x ?? S >> 1;
    const cz = hall?.z ?? S >> 1;
    const road = (x: number, z: number) =>
      x > 0 && z > 0 && x < S - 1 && z < S - 1 && !!w.map.road[idx(x, z)];
    const free = (x: number, z: number) =>
      !road(x, z) && !w.map.zone[idx(x, z)] && !w.map.occupant[idx(x, z)];
    const at = (x: number, z: number): [number, number] => [
      x * TILE_FP + TILE_FP / 2,
      z * TILE_FP + TILE_FP / 2,
    ];
    for (let r = 2; r <= 30; r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const x = cx + dx;
          const z = cz + dz;
          if (!road(x, z)) continue;
          // Along an east-west run the tree stands north or south of it, and the other way round.
          const runs: [ax: number, az: number][] = [];
          if (road(x - 1, z) && road(x + 1, z)) runs.push([1, 0]);
          if (road(x, z - 1) && road(x, z + 1)) runs.push([0, 1]);
          for (const [ax, az] of runs) {
            for (const side of [1, -1]) {
              const tx = x + az * side;
              const tz = z + ax * side;
              const b1: [number, number] = [tx - ax, tz - az];
              const b2: [number, number] = [tx + ax, tz + az];
              if (!free(tx, tz) || !free(...b1) || !free(...b2)) continue;
              const t = at(tx, tz);
              const p1 = at(...b1);
              const p2 = at(...b2);
              const rot = ax ? 0 : 16;
              if (!canPlaceDecor(reader, tree, t[0], t[1], 0).ok) continue;
              if (!canPlaceDecor(reader, bench, p1[0], p1[1], rot).ok) continue;
              if (!canPlaceDecor(reader, bench, p2[0], p2[1], rot).ok) continue;
              this.p.do('a tree place by the lane', [
                { t: 'decor.place', def: 'cherry-tree', fx: t[0], fz: t[1], rot: 0 },
                { t: 'decor.place', def: 'bench', fx: p1[0], fz: p1[1], rot },
                { t: 'decor.place', def: 'bench', fx: p2[0], fz: p2[1], rot },
              ]);
              return;
            }
          }
        }
      }
    }
  }
}

export const hearth: AdvisorDef = {
  id: 'hearth',
  lane: 'hearth',
  slot: 60,
  plays: (opts) => opts.hearth !== false,
  create: (p) => new Hearth(p),
};
