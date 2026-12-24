// A player who does what the card says and nothing else (docs/spec/23-two-at-the-table.md, 1): from a
// valley the autoplayer has set going, each open line is done the plainest way a hand could do it, by
// the seat whose lane it is, twice a day. No advisor plays beside it. So the run answers what the card
// has to answer: can everything it asks for be done, does doing it stamp it, and does a town that is
// looked after by the card alone do well.
import { BRIDGE, content, type Condition, type Target } from '@qoti/content';
import {
  calendar,
  DESIRE_PATH_WEAR,
  doorTile,
  findById,
  frontOf,
  handlerFor,
  MAP_SIZE,
  openGround,
  PENNIES_PER_COIN,
  placeById,
  roll,
  START_HOUR,
  streetTiles,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  TILE_FP,
  worldIndex,
  type Building,
  type Command,
  type Rect,
  type TableLine,
  type WorldState,
} from '@qoti/sim';
import { Water } from '../../../packages/sim/src/map/layers';
import { MAX_BRIDGE_TILES } from '../../../packages/sim/src/rules/road';
import { reachOf } from '../../../packages/sim/src/state/reach';
import { command, findSpot, runTicks, type Hamlet } from './hamlet';
import { handDoes } from './pair/duetHands';
import { pathToRoad, Planner } from './planner';
import { Hands } from './undertakingsHands';
import { frontageFor, planHighStreet, zoneStreetFor } from './village';

const S = MAP_SIZE;
type Seat = 0 | 1;

/** The hours the pair look at the card: after breakfast, and before the evening. */
const LOOKS = [8, 15] as const;

/** How one of the card's lines went. */
export interface CardLine {
  day: number;
  lane: TableLine['lane'];
  key: string;
  weight: number;
  text: string;
  closes: string;
  /** The day it was first dealt. */
  dealt: number;
  value?: number;
  target?: number;
  /** The hour it was stamped (of the day), and the seats. */
  done?: number;
  by?: number[];
  /** What the follower did about it, or could not. */
  tried?: string;
}

export interface CardDay {
  day: number;
  season: number;
  rank: string;
  people: number;
  coins: number;
  mood: number;
  out: number;
  grownups: number;
  lines: CardLine[];
  clear: boolean;
}

const at = (tile: number): [number, number] => [tile % S, Math.floor(tile / S)];
const tileX = (d: { fx: number }): number => Math.floor(d.fx / TILE_FP);
const tileZ = (d: { fz: number }): number => Math.floor(d.fz / TILE_FP);
const mid = (r: Rect): [number, number] => [(r[0] + r[2]) >> 1, (r[1] + r[3]) >> 1];
const gap = (x: number, z: number, r: Rect): number => {
  const dx = Math.max(r[0] - x, 0, x - r[2]);
  const dz = Math.max(r[1] - z, 0, z - r[3]);
  return dx * dx + dz * dz;
};
const inside = (g2: number, n: number): boolean => g2 <= n * n + n;
/** The tiles within `n` steps of one, the short way round, the nearest first. */
const roundOf = (x: number, z: number, n: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let d = 1; d <= n; d++)
    for (let dz = -d; dz <= d; dz++)
      for (const dx of new Set([d - Math.abs(dz), Math.abs(dz) - d])) out.push([x + dx, z + dz]);
  return out;
};

/** The piece a sentence of the card names, by the words it uses. */
const PIECES: readonly (readonly [RegExp, string])[] = [
  [/lantern|lit path|light/i, 'lantern'],
  [/bird table/i, 'bird-table'],
  [/flower|planter|patch/i, 'planter'],
  [/hedge/i, 'hedge'],
  [/fence/i, 'fence'],
  [/low wall|wall/i, 'low-wall'],
  [/bench|seat|sit/i, 'bench'],
  [/tree/i, 'apple-tree'],
];

export class Follower {
  readonly p: Planner;
  private readonly hands: Hands;
  constructor(readonly h: Hamlet) {
    this.p = new Planner(h);
    this.hands = new Hands(h);
  }

  get w(): WorldState {
    return this.h.world;
  }

  /** Why the town would not take each thing tried for the line in hand, and how often. */
  readonly no = new Map<string, number>();

  private ok(cmd: Command, seat: Seat): boolean {
    const v = handlerFor(cmd) as unknown as {
      validate(s: WorldState, seat: Seat, c: Command): string | null;
    };
    let why: string | null;
    try {
      why = v.validate(this.w, this.h.handOf?.(seat) ?? seat, cmd);
    } catch {
      why = 'INVALID';
    }
    if (why !== null) this.no.set(why, (this.no.get(why) ?? 0) + 1);
    return why === null;
  }

  /** What was said no to most for the line in hand: a purse with nothing in it before a tile with no room. */
  get mostly(): string {
    if (this.no.has('CANNOT_AFFORD')) return 'CANNOT_AFFORD';
    return [...this.no].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'nothing tried';
  }

  private do(cmd: Command, seat: Seat): boolean {
    return this.ok(cmd, seat) && this.p.do(`card: ${cmd.t}`, [cmd], seat);
  }

  /** A piece laid as near (x, z) as it will go, within `n` steps of a rect. */
  private lay(def: string, r: Rect, n: number, seat: Seat = 1): boolean {
    // (What a wish names may be a kind of piece and not a piece.)
    if (!content.decorById.has(def)) return false;
    const [x, z] = mid(r);
    const reach = Math.max(r[2] - r[0], r[3] - r[1]) + n + 2;
    // Nobody puts a bench where there is no way to it.
    const walked = content.decorById.get(def)!.seats ? reachOf(this.w) : null;
    const comes = (tx: number, tz: number): boolean => !walked || walked[tz * MAP_SIZE + tx] === 1;
    const spot = this.p.decorSpot(def, x, z, reach, (fx, fz) => {
      const [tx, tz] = [Math.floor(fx / TILE_FP), Math.floor(fz / TILE_FP)];
      return inside(gap(tx, tz, r), n) && comes(tx, tz);
    });
    if (spot && this.do({ t: 'decor.place', def, fx: spot[0], fz: spot[1], rot: 0 }, seat)) return true;
    // The planner keeps pieces off plots; somebody asked for one here puts it where it will go.
    for (let tz = r[1] - n; tz <= r[3] + n; tz++)
      for (let tx = r[0] - n; tx <= r[2] + n; tx++) {
        if (!inside(gap(tx, tz, r), n) || !comes(tx, tz)) continue;
        const fx = tx * TILE_FP + TILE_FP / 2;
        const fz = tz * TILE_FP + TILE_FP / 2;
        if (this.do({ t: 'decor.place', def, fx, fz, rot: 0 }, seat)) return true;
      }
    return false;
  }

  /** A piece on every tile round a rect that will take one. */
  private ring(def: string, r: Rect): boolean {
    let any = false;
    for (let z = r[1] - 1; z <= r[3] + 1; z++)
      for (let x = r[0] - 1; x <= r[2] + 1; x++)
        if (gap(x, z, r) > 0) any = this.lay(def, [x, z, x, z], 0) || any;
    return any;
  }

  /** The first piece of a tag that the town has and that will go there. */
  private layTag(tag: string, r: Rect, n: number): boolean {
    for (const d of content.decor) {
      if (!d.tags.includes(tag) || d.festival) continue;
      if (this.lay(d.id, r, n)) return true;
    }
    return false;
  }

  private raise(def: string, near?: Rect, n = 24): boolean {
    const only =
      near &&
      ((x: number, z: number, w: number, d: number) =>
        inside(gapRects([x, z, x + w - 1, z + d - 1], near), n));
    const spot = findSpot(this.w, def, near ? 60 : 40, only);
    if (spot) return !!this.p.buildAt(`card: ${def}`, def, spot[0], spot[1], spot[2], true);
    // The planner is fussy about a tidy plot; a player asked for it here takes the first that will do.
    const [cx, cz] = near ? mid(near) : [S >> 1, S >> 1];
    for (let r = 1; r <= n + 6; r++)
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          for (const rot of [0, 1, 2, 3] as const) {
            const cmd: Command = { t: 'build.place', def, x: cx + dx, z: cz + dz, rot };
            const size = content.buildingById.get(def)!.size;
            const [w, d] = rot % 2 === 0 ? size : [size[1], size[0]];
            if (only && !only(cx + dx, cz + dz, w, d)) continue;
            if (this.ok(cmd, 0) && this.p.buildAt(`card: ${def}`, def, cx + dx, cz + dz, rot, true))
              return true;
          }
        }
    return false;
  }

  /** A building within three steps of open water, as near the middle of town as one will go. */
  private raiseByRiver(def: string): boolean {
    const near = (x: number, z: number, w: number, d: number): boolean => {
      for (let tz = z - 3; tz < z + d + 3; tz++)
        for (let tx = x - 3; tx < x + w + 3; tx++) if (this.w.map.water[tz * S + tx]) return true;
      return false;
    };
    const spot = findSpot(this.w, def, 60, near);
    if (spot) return !!this.p.buildAt(`card: ${def}`, def, spot[0], spot[1], spot[2], true);
    const [w, d] = content.buildingById.get(def)!.size;
    for (let z = 1; z < S - 1; z++)
      for (let x = 1; x < S - 1; x++)
        if (near(x, z, w, d) && this.ok({ t: 'build.place', def, x, z, rot: 0 }, 0))
          return !!this.p.buildAt(`card: ${def}`, def, x, z, 0, true);
    return false;
  }

  /** Land for a zone: along a street there is, else along a new one. */
  private zone(id: string): boolean {
    const tiles = frontageFor(this.w, id, { tiles: 24 });
    if (tiles) return this.do({ t: 'zone.paint', zone: id, tiles }, 0);
    for (const len of [16, 12, 8, 5]) {
      const street = planHighStreet(this.w, len);
      if (!street || !this.do({ t: 'road.paint', kind: 'lane', tiles: street.tiles }, 0)) continue;
      return zoneStreetFor(this.w, street, [id])
        .map((c) => this.do(c, 0))
        .some(Boolean);
    }
    return false;
  }

  /** Tiles of a zone painted within `n` steps of a rect. */
  private zoneNear(id: string, r: Rect, n: number): boolean {
    const tiles: [number, number][] = [];
    for (let z = r[1] - n; z <= r[3] + n; z++)
      for (let x = r[0] - n; x <= r[2] + n; x++) {
        const i = z * S + x;
        const m = this.w.map;
        if (x < 1 || z < 1 || x >= S - 1 || z >= S - 1) continue;
        if (m.road[i] || m.occupant[i] || m.water[i] || m.zone[i] || m.fieldOwner[i]) continue;
        tiles.push([x, z]);
      }
    return tiles.length > 0 && this.do({ t: 'zone.paint', zone: id, tiles: tiles.slice(0, 60) }, 0);
  }

  /**
   * A bridge where it is the shortest way over the river from a road there is, with the path that leads to
   * it: out from every road over open ground, and straight across from whatever bank is come to first.
   */
  private bridge(): boolean {
    const { map } = this.w;
    const river = (i: number): boolean => map.water[i] === Water.river || map.water[i] === Water.riverDeep;
    const land = (i: number): boolean => !map.water[i] && !map.occupant[i];
    const from = new Map<number, number>();
    const queue: number[] = [];
    for (let i = 0; i < map.road.length; i++)
      if (map.road[i] && !map.water[i]) {
        from.set(i, -1);
        queue.push(i);
      }
    let tried = 0;
    for (let h = 0; h < queue.length && tried < 40; h++) {
      const i = queue[h]!;
      const x = i % MAP_SIZE;
      for (const step of [1, -1, MAP_SIZE, -MAP_SIZE]) {
        const n = i + step;
        if (n < 0 || n >= map.road.length || (Math.abs(step) === 1 && Math.abs((n % MAP_SIZE) - x) > 1))
          continue;
        if (river(n) && map.height[i]! <= 1) {
          const over: number[] = [];
          for (let at = n; river(at) && over.length <= MAX_BRIDGE_TILES; at += step) over.push(at);
          const far = n + step * over.length;
          if (over.length < BRIDGE.long || over.length > MAX_BRIDGE_TILES || !land(far)) continue;
          const way: number[] = [];
          for (let at = i; at >= 0; at = from.get(at)!) way.unshift(at);
          tried++;
          const tiles = [...way, ...over, far].map((t): [number, number] => [
            t % MAP_SIZE,
            Math.floor(t / MAP_SIZE),
          ]);
          if (this.do({ t: 'road.paint', kind: 'path', tiles }, 0)) return true;
        } else if (land(n) && !from.has(n) && Math.abs(map.height[n]! - map.height[i]!) < 2) {
          from.set(n, i);
          queue.push(n);
        }
      }
    }
    return false;
  }

  private rectOf(b: Building): Rect {
    const size = content.buildingById.get(b.def)?.size ?? [1, 1];
    const [w, d] = b.rot % 2 === 0 ? size : [size[1], size[0]];
    return [b.x, b.z, b.x + w - 1, b.z + d - 1];
  }

  /** Does what a condition asks for, round the places it is bound to. */
  private grant(cond: Condition, home: Building | undefined, work: Building | undefined): boolean {
    if ('any' in cond) return cond.any.some((c) => this.grant(c, home, work));
    if ('all' in cond) return cond.all.map((c) => this.grant(c, home, work)).some(Boolean);
    if ('near' in cond && home) {
      const n = cond.near;
      const of = n.of === 'home' ? home : n.of === 'work' ? work : this.market(home);
      if (!of) return false;
      const r = this.rectOf(of);
      if (n.also) {
        const side = n.also.target;
        if ('water' in side) return 'tag' in n && this.layByWater(n.tag, r, n.within);
        const host = this.w.buildings.find(
          (b) => this.answers(b, n) && inside(gapRects(this.rectOf(b), r), n.within),
        );
        return !!host && 'tag' in side && this.layTag(side.tag, this.rectOf(host), n.also.within);
      }
      if ('home' in n) return this.zoneNear('homes-low', r, n.within);
      if ('tree' in n) {
        let any = false;
        for (let k = 0; k < (n.atLeast ?? 1); k++) any = this.plant(r, n.within) || any;
        return any;
      }
      if ('tag' in n) {
        let any = false;
        for (let k = 0; k < (n.atLeast ?? 1); k++) any = this.layTag(n.tag, r, n.within) || any;
        return any;
      }
      const id = 'building' in n ? n.building : 'buildingTag' in n ? n.buildingTag : '';
      // The cheapest that would do, as the card has it: a wish for a stall wants no market square.
      return content.buildings
        .filter((d) => d.id === id || d.tags?.includes(id))
        .sort((a, b) => (a.cost?.coins ?? 0) - (b.cost?.coins ?? 0))
        .some((d) => this.raise(d.id, r, n.within));
    }
    if ('charm' in cond && home) {
      const r = this.rectOf(home);
      if (cond.charm.layer === 'noise') return this.ring('hedge', r);
      return ['planter', 'apple-tree', 'lantern', 'bench', 'flower-bed', 'planter', 'cherry-tree']
        .map((d) => this.lay(d, r, 2))
        .some(Boolean);
    }
    if ('count' in cond) {
      const { what, ref } = cond.count;
      if ((what === 'buildings' || what === 'byWater') && ref) return this.raise(ref);
      if (what === 'businesses' || what === 'businessTrades') return this.zone('crafts');
      return false;
    }
    if ('code' in cond && home) {
      const r = this.rectOf(home);
      const get = (name: string, or: number) => cond.params?.find(([k]) => k === name)?.[1] ?? or;
      if (cond.code === 'waterServed') return this.raise('well', r, 8);
      if (cond.code === 'pondNear') return this.pond(r, get('within', 6), get('size', 1));
      if (cond.code === 'benchByPond') return this.layByWater('bench', r, get('within', 10));
      if (cond.code === 'decorBy' && cond.ref) {
        const [piece, host] = cond.ref.split(':') as [string, string];
        const b = this.w.buildings.find(
          (x) => this.answers(x, { building: host }) || this.answers(x, { buildingTag: host }),
        );
        let any = false;
        for (let k = 0; b && k < get('atLeast', 1); k++) {
          any =
            this.layTag(piece, this.rectOf(b), get('within', 3)) ||
            this.lay(piece, this.rectOf(b), get('within', 3)) ||
            any;
        }
        return any;
      }
      if ((cond.code === 'pathRoute' || cond.code === 'lanternRoute') && work) {
        const from = at(doorTile(work));
        const to = at(doorTile(home));
        return cond.code === 'pathRoute' ? this.path(from, to) : this.lights(from, to);
      }
    }
    return false;
  }

  private answers(b: Building, t: Target): boolean {
    const id = 'building' in t ? t.building : 'buildingTag' in t ? t.buildingTag : '';
    return b.def === id || b.trade === id || !!content.buildingById.get(b.def)?.tags?.includes(id);
  }

  private market(home: Building): Building | undefined {
    let best: Building | undefined;
    let g = Infinity;
    for (const b of this.w.buildings) {
      if (b.stage !== 'built' || !content.buildingById.get(b.def)?.tags?.includes('market')) continue;
      const d = gapRects(this.rectOf(b), this.rectOf(home));
      if (d < g) {
        g = d;
        best = b;
      }
    }
    return best;
  }

  private layByWater(tag: string, r: Rect, n: number): boolean {
    for (const d of content.decor.filter((x) => x.tags.includes(tag) && !x.festival)) {
      const [x, z] = mid(r);
      const spot = this.p.decorSpot(d.id, x, z, n + 2, (fx, fz) => {
        const tx = Math.floor(fx / TILE_FP);
        const tz = Math.floor(fz / TILE_FP);
        if (!inside(gap(tx, tz, r), n)) return false;
        for (let dz = -1; dz <= 1; dz++)
          for (let dx = -1; dx <= 1; dx++) if (this.w.map.water[(tz + dz) * S + tx + dx]) return true;
        return false;
      });
      if (spot && this.do({ t: 'decor.place', def: d.id, fx: spot[0], fz: spot[1], rot: 0 }, 1)) return true;
    }
    return false;
  }

  private plant(r: Rect, n: number): boolean {
    for (let k = 1; k <= n; k++)
      for (let z = r[1] - k; z <= r[3] + k; z++)
        for (let x = r[0] - k; x <= r[2] + k; x++) {
          if (!inside(gap(x, z, r), n)) continue;
          if (this.do({ t: 'tree.plant', species: 'oak', x, z }, 1)) return true;
        }
    return false;
  }

  private pond(r: Rect, n: number, size: number): boolean {
    const w = Math.ceil(Math.sqrt(size));
    for (let z = r[1] - n; z <= r[3] + n; z++)
      for (let x = r[0] - n; x <= r[2] + n; x++) {
        const tiles: [number, number][] = [];
        for (let k = 0; k < Math.max(size, 1); k++) tiles.push([x + (k % w), z + Math.floor(k / w)]);
        if (this.do({ t: 'terrain.pond', tiles }, 1)) return true;
      }
    return false;
  }

  private path(from: [number, number], to: [number, number]): boolean {
    const tiles: [number, number][] = [];
    let [x, z] = from;
    while (x !== to[0]) {
      tiles.push([x, z]);
      x += Math.sign(to[0] - x);
    }
    while (z !== to[1]) {
      tiles.push([x, z]);
      z += Math.sign(to[1] - z);
    }
    tiles.push([x, z]);
    const open = tiles.filter(([tx, tz]) => !this.w.map.road[tz * S + tx]);
    return open.length > 0 && this.do({ t: 'road.paint', kind: 'path', tiles: open }, 1);
  }

  private lights(from: [number, number], to: [number, number]): boolean {
    let any = false;
    const n = Math.max(Math.abs(from[0] - to[0]), Math.abs(from[1] - to[1]));
    for (let k = 0; k <= n; k += 3) {
      const x = Math.round(from[0] + ((to[0] - from[0]) * k) / Math.max(1, n));
      const z = Math.round(from[1] + ((to[1] - from[1]) * k) / Math.max(1, n));
      any = this.lay('lantern', [x, z, x, z], 2) || any;
    }
    return any;
  }

  /** Does what one line asks. What was done, or null when the follower did not know how or could not. */
  follow(line: TableLine): string | null {
    this.no.clear();
    const w = this.w;
    const id = line.key.slice(0, line.key.indexOf(':'));
    const rest = line.key.slice(id.length + 1);
    const ref = line.ref;
    const done = (what: string, is: boolean): string | null => (is ? what : null);
    switch (id) {
      case 'charter':
        if (rest.endsWith('.ready')) return done('signs it', this.do({ t: 'charter.claim' }, 0));
        if (rest.endsWith('.watch') && ref?.kind === 'panel')
          return done('asks for a Watch', this.do({ t: 'watch.setTarget', size: line.target ?? 6 }, 0));
        if (rest.endsWith('.surplus')) return done('trims the wages', this.trim());
        if (ref?.kind === 'tool') return this.tool(ref.tool, ref.variant, line);
        return null;
      case 'commission':
        if (rest.startsWith('offer.'))
          return done('says yes', this.do({ t: 'commission.accept', id: Number(rest.slice(6)) }, 0));
        return ref?.kind === 'tool' ? this.tool(ref.tool, ref.variant, line) : null;
      case 'contract': {
        const no = Number(rest.split('.')[1]);
        if (rest.startsWith('offer.'))
          return done('takes it on', this.do({ t: 'agreement.accept', id: no }, 0));
        const a = w.agreements.list.find((x) => x.id === no);
        return done(
          'puts it first',
          !!a && this.do({ t: 'carrier.setFirst', good: content.goods[a.good]!.id, on: true }, 0),
        );
      }
      case 'danger': {
        const kind = rest.split('.')[0] as 'raid' | 'flood' | 'frost';
        if (kind === 'raid' && ref?.kind === 'building') {
          const b = findById(w.buildings, ref.id);
          if (!b) return null;
          const f = at(frontOf(b));
          const guards = [...w.watch.posture.map(at), f];
          const g = this.do({ t: 'watch.setPosture', guards }, 0);
          const l = this.lay('lantern', [f[0], f[1], f[0], f[1]], 1);
          if (g || l) return 'guards the door and lights it';
        }
        return done('calls a turn-out', this.do({ t: 'turnOut.call', kind }, 0));
      }
      case 'deal':
        return done(
          'shakes on one',
          this.do({ t: 'season.setPlan', plan: { deal: w.carrier.offers[0]?.id ?? null } }, 0),
        );
      case 'evenings': {
        const seat = this.newSeat();
        if (!seat) return null;
        const stall = this.raise('market-stall', seat, 3) || this.zoneNear('shops', seat, 3);
        return done('a seat and a stall by it', stall);
      }
      case 'festival':
        return done('plans it', this.festival());
      case 'gap':
        return this.gap(line);
      case 'hand': {
        if (rest.startsWith('draft')) return done('plays the hand out', this.playHand());
        const u = w.hand.season?.cards.find((c) => c.card === rest);
        if (!u) return null;
        const was = this.hands.done;
        this.hands.help(u, calendar(w.tick).day, hourNow(w) > 12);
        return done('does what the card says', this.hands.done > was);
      }
      case 'keepsakes': {
        // Something happened here with nothing left to sit on: a bench where it was, or as near as will do.
        const [x, z] = at(Number(rest));
        return done(
          'puts a bench where it was',
          roundOf(x, z, 2).some(([a, b]) => this.lay('bench', [a, b, a, b], 0)),
        );
      }
      case 'meeting': {
        // Whoever asked first: what they argue about is for the two of you, and this one has no opinions.
        const seats: Seat[] = this.seats();
        return done(
          'lays a hand on one side',
          seats.map((s) => this.do({ t: 'meeting.hand', side: 0 }, s)).some((x) => x),
        );
      }
      case 'idle': {
        const b = findById(w.buildings, Number(rest.split('.')[1]));
        if (!b) return null;
        const r = this.rectOf(b);
        if (rest.startsWith('road')) {
          this.p.connect(b);
          return 'lays a path';
        }
        if (rest.startsWith('fields')) return done('zones Farmland by it', this.zoneNear('farms', r, 5));
        if (rest.startsWith('full'))
          return done('a store by it', this.raise('granary', r, 20) || this.raise('storehouse', r, 20));
        return ref?.kind === 'panel' ? done('sends the carrier', this.carrier(ref.page!)) : null;
      }
      case 'civic':
      case 'land':
      case 'larder':
      case 'notebook':
      case 'outing':
      case 'work':
      case 'works':
        if (ref?.kind === 'tool') return this.tool(ref.tool, ref.variant, line);
        if (ref?.kind === 'panel') return done('sees the carrier', this.carrier(ref.page!));
        if (ref?.kind === 'building') {
          const b = findById(w.buildings, ref.id);
          return done('a granary by it', !!b && this.raise('granary', this.rectOf(b), 20));
        }
        return null;
      case 'name':
        return done(
          'names it',
          this.do({ t: 'place.rename', id: rest, name: `The Usual ${calendar(w.tick).day}` }, 1),
        );
      case 'pattern': {
        if (ref?.kind !== 'tile') return null;
        const [x, z] = at(ref.tile);
        const laid: string[] = [];
        // Each thing it names, where the ground lights up: from the corner in, then further round.
        for (const part of line.closes.split(', and ')) {
          if (/plot|garden bed/i.test(part) && this.raise('garden-bed', [x, z, x + 1, z + 1], 4))
            laid.push('plot');
          const piece = PIECES.find(([re]) => re.test(part))?.[1];
          const n = /\b(two|three|four|five|six)\b/i.test(part) ? 3 : 1;
          for (let k = 0; piece && k < n; k++) {
            const inner = [0, 1, 2].some((d) => this.lay(piece, [x + d, z + d, x + d, z + d], 0));
            if (inner || this.lay(piece, [x, z, x, z], 3)) laid.push(piece);
          }
        }
        return done(`lays ${laid.join(', ')} there`, laid.length > 0);
      }
      case 'project': {
        if (rest.startsWith('day.')) return done('calls a work day', this.do({ t: 'project.workDay' }, 0));
        if (rest.startsWith('goods.')) return done('sends the carrier', this.carrier('materials'));
        return done('starts one', this.project());
      }
      case 'purse':
        if (rest === 'loan') {
          const loan = w.loans.loans[0];
          const coins = Math.floor(this.p.coins()) - 60;
          return done('pays some back', !!loan && this.do({ t: 'loan.repay', id: loan.id, coins }, 0));
        }
        if (rest === 'wages')
          return done(
            'puts the wages back',
            this.do({ t: 'ledger.setWageLevel', percent: w.levers.wageLevel + 10 }, 0),
          );
        return done('pulls a lever', this.trim());
      case 'riddle': {
        // Whoever goes and looks finds what there is to find; and somebody who has thought it out knows
        // whom to ask, once enough of it is on the board.
        const r = w.riddle.now;
        if (!r) return null;
        const seats = this.seats();
        const [what, half] = rest.split('.');
        const each = (n: number): Seat => seats[n % seats.length]!;
        if (what === 'find') {
          const lying = r.clues.filter((c) => c.half === half && !c.found && c.from <= line.day);
          const got = lying.map((c) => {
            const holds = r.halves.find(([, h]) => h === c.half)?.[0] as Seat | undefined;
            return this.do({ t: 'riddle.find', clue: c.id }, holds ?? each(c.id));
          });
          return done(`finds ${got.filter(Boolean).length} of ${lying.length}`, got.some(Boolean));
        }
        if (what === 'name')
          return done('asks', this.do({ t: 'riddle.name', who: r.culprit }, each(line.day)));
        const answer = r.season % 2 === 0 ? 'tell' : 'keep';
        return done(
          `says to ${answer}`,
          seats.map((seat) => this.do({ t: 'riddle.settle', answer }, seat)).some(Boolean),
        );
      }
      case 'seats': {
        if (rest === 'first') return done('the first seat in town', this.newSeat() !== null);
        const place = placeById(w, rest);
        if (!place) return null;
        // On a tile the place counts as its own: any of a site's, or a few steps from a spot's first seat.
        const [sx, sz] = at(place.tile);
        const own = place.source === 'site' ? place.tiles.map(at) : roundOf(sx, sz, 3);
        let any = false;
        for (let k = line.value ?? 0; k < (line.target ?? 1); k++)
          any = own.some(([x, z]) => this.lay('bench', [x, z, x, z], 0)) || any;
        return done('more seats', any);
      }
      case 'story': {
        const [arc, step] = rest.split('.') as [string, string];
        const s = w.stories.find((x) => x.arc === arc);
        const r = s && findById(w.residents, s.residentId);
        const goal = content.storyById.get(arc)?.steps[Number(step)]?.goal;
        const [home, work] = this.placesOf(r?.id ?? 0);
        if (goal && 'code' in goal && goal.code === 'bridgeBuilt')
          return done('builds a bridge', this.bridge());
        // Some letters come down to a building, or to a plot beside one.
        if (ref?.kind === 'tool' && ref.tool === 'building')
          return /of the river/.test(line.closes)
            ? done('builds it by the river', this.raiseByRiver(ref.variant!))
            : this.tool(ref.tool, ref.variant, line);
        const mill =
          ref?.kind === 'building' && /zoned within reach/.test(line.closes)
            ? findById(w.buildings, ref.id)
            : null;
        if (mill) return done('zones by it', this.zoneNear('crafts', this.rectOf(mill), 8));
        return done('sees to the letter', !!goal && this.grant(goal, home, work));
      }
      case 'surplus': {
        const terms = w.carrier.families[['food', 'fuel', 'materials', 'wares', 'treats'].indexOf(rest)];
        return done(
          'lets it sell',
          !!terms &&
            this.do({ t: 'carrier.setRule', family: rest as 'food', rule: terms.rule, sell: true }, 0),
        );
      }
      case 'water': {
        const b = ref?.kind === 'building' ? findById(w.buildings, ref.id) : undefined;
        return done('digs a well', !!b && this.raise('well', this.rectOf(b), 8));
      }
      case 'street': {
        if (rest.startsWith('dark') && ref?.kind === 'tile') {
          const [x, z] = at(ref.tile);
          return done('hangs a lantern', this.lay('lantern', [x, z, x, z], 2));
        }
        const street = findById(w.streets, Number(rest.split('.')[1]));
        if (!street) return null;
        const tiles = streetTiles(w, street);
        let any = false;
        for (const k of [0.25, 0.5, 0.75]) {
          const [x, z] = at(tiles[Math.floor(tiles.length * k)]!);
          any = this.lay('planter', [x, z, x, z], 2) || any;
        }
        return done('dresses the street', any);
      }
      case 'duets':
        return done('does it with a neighbor', this.together(rest));
      case 'walk':
        return this.putRight(line);
      case 'wilds':
        return this.answer(line);
      case 'wish': {
        const wish = findById(w.wishes, Number(rest.split('.')[0]));
        const t = wish && content.wishById.get(wish.template);
        if (!wish || !t) return null;
        const home = findById(w.buildings, wish.home);
        return done('grants it', this.grant(t.target, home, findById(w.buildings, wish.work)));
      }
      default:
        return null;
    }
  }

  /** Something that takes two, with whoever lends the other hand: begun, and played through to its end. */
  private together(act: string): boolean {
    const seat = this.seats()[0]!;
    if (!this.do({ t: 'duet.begin', act, helper: true }, seat)) return false;
    let last = -9;
    for (let turns = 0; turns < 3000; turns++) {
      const d = this.w.duets.now;
      if (!d) break;
      const n =
        d.count < last + 2
          ? null
          : handDoes(d, {
              hand: 0,
              wrong: false,
              dice: (name, sides, a = 0, b = 0, c = 0) => roll(this.w, `card-${name}`, sides, a, b, c),
            });
      if (n === null) runTicks(this.h, 1);
      else {
        last = d.count;
        const cmd: Command = { t: 'duet.act', n, at: d.count };
        if (this.ok(cmd, seat)) command(this.h, [cmd], seat);
        else runTicks(this.h, 1);
      }
    }
    return this.w.duets.done.some((d) => d.act === act);
  }

  /** What somebody noticed on a walk: done with what the line puts in one's hand, or the way it says. */
  private putRight(line: TableLine): string | null {
    const n = this.w.walk.noticed.find((x) => `walk:${x.id}` === line.key);
    const ref = line.ref;
    if (!n || !ref) return null;
    const done = (what: string, is: boolean): string | null => (is ? what : null);
    const b = findById(
      this.w.buildings,
      ref.kind === 'building' ? ref.id : Number(/^building:(\d+)/.exec(n.subject)?.[1] ?? 0),
    );
    const [x, z] = at(n.tile);
    const here: Rect = [x, z, x, z];
    if (n.kind === 'shortcut') return done('lays a path where they walk', this.pave(n.tile));
    if (n.kind === 'cold') return done('has firewood brought in', this.carrier('fuel'));
    if (n.kind === 'shut') return done('has something sweet brought in', this.carrier('treats', true));
    if (n.kind === 'empty') return done('zones work for somebody', this.landOnce(line.key, 'crafts'));
    if (n.kind === 'idle' && b) {
      const why = n.subject.slice(n.subject.indexOf('.') + 1);
      if (why === 'road') {
        this.p.connect(b);
        return 'lays a path';
      }
      const r = this.rectOf(b);
      if (why === 'fields') return done('zones Farmland by it', this.zoneNear('farms', r, 5));
      if (why === 'full')
        return done('a store by it', this.raise('granary', r, 20) || this.raise('storehouse', r, 20));
      if (why === 'hands') return done('zones homes', this.landOnce(line.key, 'homes-low'));
      return ref.kind === 'panel' ? done('sends the carrier', this.carrier(ref.page!)) : null;
    }
    const take = line.take?.variant;
    if (!take) return null;
    const place = ref.kind === 'place' ? placeById(this.w, ref.id) : undefined;
    const own = place ? place.tiles.map(at) : [];
    // A place's own ground first, then as near the spot as it will go.
    const spots: [number, number][] = [...own, [x, z], ...roundOf(x, z, 3)];
    let any = false;
    for (let k = line.value ?? 0; k < (line.target ?? 1); k++)
      any = spots.some(([a, c]) => this.lay(take, [a, c, a, c], 0)) || this.lay(take, here, 3) || any;
    return done(`lays a ${take} there`, any);
  }

  /** Land zoned about a line once, and then waited for: the houses come in their own time, and lanes cost coins. */
  private landOnce(key: string, zone: string): boolean {
    if (this.zonedFor.has(key)) return true;
    if (!this.zone(zone)) return false;
    this.zonedFor.add(key);
    return true;
  }
  private readonly zonedFor = new Set<string>();

  /** A path along the line the town has trodden by itself, from the tile that is lit on. */
  private pave(tile: number): boolean {
    const { wear, road, occupant, water } = this.w.map;
    const line = [tile];
    for (let q = 0; q < line.length && line.length < 24; q++) {
      const [x, z] = at(line[q]!);
      for (const [a, b] of roundOf(x, z, 1)) {
        const t = b * S + a;
        if (a < 1 || b < 1 || a >= S - 1 || b >= S - 1 || line.includes(t)) continue;
        if (wear[t]! < DESIRE_PATH_WEAR || road[t] || occupant[t] || water[t]) continue;
        line.push(t);
      }
    }
    return (
      this.do({ t: 'road.paint', kind: 'path', tiles: line.map(at) }, 1) ||
      this.do({ t: 'road.paint', kind: 'path', tiles: [at(tile)] }, 1)
    );
  }

  /** What would change the river's mind, or the wood's, or the hill's, laid about where it is marked. */
  private answer(line: TableLine): string | null {
    const m = this.w.wilds.moves.find((x) => `wilds:${x.power}` === line.key);
    const take = line.take;
    if (!m || !take) return null;
    const want = Math.max(1, (line.target ?? 1) - (line.value ?? 0));
    // On the marked ground, then beside it, as anybody would who has the marks to go by.
    const spots = new Set<number>();
    for (let reach = 0; reach <= 4; reach++)
      for (const t of m.tiles) {
        const [x, z] = at(t);
        for (let dz = -reach; dz <= reach; dz++)
          for (let dx = -reach; dx <= reach; dx++) spots.add((z + dz) * S + x + dx);
      }
    let laid = 0;
    if (take.tool === 'path') {
      const hall = this.w.buildings.find((b) => b.def === 'town-hall');
      const from = pathToRoad(this.w, m.tile);
      const tiles = from && from.length > 0 ? from : null;
      return tiles && hall && this.do({ t: 'road.paint', kind: 'path', tiles }, 1) ? 'a path to it' : null;
    }
    for (const t of spots) {
      if (laid >= want || m.answered) break;
      const [x, z] = at(t);
      const cmd: Command =
        take.tool === 'tree'
          ? { t: 'tree.plant', species: take.variant as 'oak', x, z }
          : { t: 'decor.place', def: take.variant!, fx: x * TILE_FP + 128, fz: z * TILE_FP + 128, rot: 0 };
      if (this.do(cmd, 1)) laid++;
    }
    return laid > 0 ? `${laid} of ${take.variant} about it` : null;
  }

  /** Whoever founded it; a valley the bench has made by itself has nobody in it, and is played from the first chair. */
  private seats(): Seat[] {
    const all = this.w.seats.map((s) => s.seat as Seat);
    return all.length > 0 ? all : [0];
  }

  /** The first card of each hand is kept, three times round, and the first of the three is laid. */
  private playHand(): boolean {
    let any = false;
    for (let turn = 0; turn < 4; turn++)
      for (const seat of this.seats()) {
        const d = this.w.hand.draft;
        const side = d?.sits.indexOf(seat) ?? -1;
        if (!d || side < 0) continue;
        const [card, kept] = [d.hands[side as 0 | 1][0], d.kept[side as 0 | 1][0]];
        if (card !== undefined && turn < 3) any = this.do({ t: 'hand.keep', card }, seat as Seat) || any;
        else if (kept !== undefined) any = this.do({ t: 'hand.lay', card: kept }, seat as Seat) || any;
      }
    return any;
  }

  private placesOf(resident: number): [Building | undefined, Building | undefined] {
    const r = findById(this.w.residents, resident);
    const hh = r && findById(this.w.households, r.householdId);
    return [hh && findById(this.w.buildings, hh.homeId), r && findById(this.w.buildings, r.jobId)];
  }

  private tool(tool: string, variant: string | undefined, line: TableLine): string | null {
    const done = (what: string, is: boolean): string | null => (is ? what : null);
    if (tool === 'building') return done(`builds a ${variant}`, this.raise(variant!));
    if (tool === 'zone') return done(`zones ${variant}`, this.zone(variant!));
    if (tool === 'street') {
      const far = this.w.map.zone.findIndex(
        (z, i) => z > 0 && !this.w.map.road[i] && !this.w.map.occupant[i],
      );
      const hall = this.w.buildings.find((b) => b.def === 'town-hall');
      return done('lays a lane to it', far >= 0 && !!hall && this.path(at(far), at(doorTile(hall))));
    }
    if (tool === 'gather') return done('sets it out', this.outing(variant as 'picnic' | 'tea'));
    if (tool === 'decor') return done('somewhere new to sit', this.newSeat() !== null);
    void line;
    return null;
  }

  /** A bench somewhere new, near homes and away from the seats there are. */
  private newSeat(): Rect | null {
    const seats = this.w.decor
      .filter((d) => (content.decorById.get(d.def)?.seats ?? 0) > 0)
      .map((d) => [tileX(d), tileZ(d)] as const);
    const homes = this.w.buildings
      .filter((b) => b.stage === 'built' && content.buildingById.get(b.def)?.housing)
      .map((b) => ({ b, d: Math.min(99, ...seats.map(([x, z]) => Math.abs(x - b.x) + Math.abs(z - b.z))) }))
      .sort((a, b) => b.d - a.d || a.b.id - b.b.id);
    for (const { b } of homes.slice(0, 6)) {
      const before = this.w.decor.length;
      if (!this.lay('bench', this.rectOf(b), 3)) continue;
      const d = this.w.decor[before];
      if (d) return [tileX(d), tileZ(d), tileX(d), tileZ(d)];
    }
    return null;
  }

  private gap(line: TableLine): string | null {
    const g = findById(this.w.gaps.open, Number(line.key.slice(4)));
    if (!g) return null;
    const done = (what: string, is: boolean): string | null => (is ? what : null);
    if (line.ref?.kind === 'panel')
      return done('sends the carrier', this.carrier(line.ref.page!, g.kind === 'shortOfSupplies'));
    const [x, z] = at(g.tile);
    if (g.kind === 'nothingToSell') {
      const r: Rect = [x, z, x, z];
      return done('somewhere to buy', this.raise('market-stall', r, 3) || this.zoneNear('shops', r, 3));
    }
    if (g.kind === 'nobodyPasses') {
      const b = findById(this.w.buildings, Number(g.subject.slice(9)));
      if (!b) return null;
      const [dx, dz] = at(doorTile(b));
      return done('a seat by the door', this.lay('bench', [dx, dz, dx, dz], 1));
    }
    if (g.kind === 'darkDoor') {
      const b = findById(this.w.buildings, Number(g.subject.slice(9)));
      const f = b ? at(frontOf(b)) : null;
      return done('a light by the door', !!f && this.lay('lantern', [f[0], f[1], f[0], f[1]], 1));
    }
    return done('a seat on the street', this.lay('bench', [x, z, x, z], 4));
  }

  private carrier(family: string, places = false): boolean {
    const i = ['food', 'fuel', 'materials', 'wares', 'treats'].indexOf(family);
    const terms = this.w.carrier.families[i];
    if (!terms) return false;
    return this.do(
      {
        t: 'carrier.setRule',
        family: family as 'food',
        rule: 'always',
        sell: terms.sell,
        ...(places && { places: true }),
      },
      0,
    );
  }

  private trim(): boolean {
    const l = this.w.levers;
    if (l.wageLevel > 80) return this.do({ t: 'ledger.setWageLevel', percent: l.wageLevel - 10 }, 0);
    return this.do({ t: 'ledger.setTaxRate', percent: l.taxRate + 5 }, 0);
  }

  private hall(): [number, number] {
    const b = this.w.buildings.find((x) => x.def === 'town-hall');
    return b ? [b.x + 2, b.z + 2] : [S >> 1, S >> 1];
  }

  private festival(): boolean {
    const stock = this.w.buildings.reduce<number[]>(
      (out, b) => {
        b.rt?.store.forEach((n, g) => (out[g]! += n));
        return out;
      },
      content.goods.map(() => 0),
    );
    const menu = content.goods
      .map((g, i) => [g, stock[i]!] as const)
      .filter(([g, n]) => (g.family === 'food' || g.family === 'treats') && n >= 6)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(
        ([g, n]) =>
          [g.id, Math.min(Math.ceil(this.w.residents.length / 3), Math.floor(n / 3))] as [string, number],
      )
      .filter(([, n]) => n > 0);
    for (const s of this.w.hearth.sites)
      if (this.do({ t: 'festival.plan', site: { pattern: s.pattern, anchor: s.anchor }, menu }, 1))
        return true;
    const [cx, cz] = this.hall();
    for (let k = 4; k <= 30; k++)
      for (let dz = -k; dz <= k; dz++)
        for (let dx = -k; dx <= k; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
          const r: Rect = [cx + dx, cz + dz, cx + dx + 5, cz + dz + 5];
          if (r[0] < 1 || r[1] < 1 || r[2] >= S - 1 || r[3] >= S - 1 || openGround(this.w, r) !== null)
            continue;
          if (this.do({ t: 'festival.plan', site: { rect: r }, menu }, 1)) return true;
        }
    return false;
  }

  private outing(kind: 'picnic' | 'tea'): boolean {
    const [cx, cz] = this.hall();
    for (let k = 3; k <= 24; k++)
      for (let dz = -k; dz <= k; dz++)
        for (let dx = -k; dx <= k; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
          if (this.do({ t: 'gathering.host', kind, x: cx + dx, z: cz + dz }, 1)) return true;
        }
    return false;
  }

  private project(): boolean {
    const [cx, cz] = this.hall();
    const order = [...content.projects].sort((a, b) =>
      a.id === 'village-sign' ? -1 : b.id === 'village-sign' ? 1 : 0,
    );
    for (const def of order)
      for (let k = 3; k <= 24; k++)
        for (let dz = -k; dz <= k; dz++)
          for (let dx = -k; dx <= k; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
            for (const rot of [0, 1, 2, 3] as const) {
              // Not across somebody's doorstep, as anybody would see who had the thing in hand.
              if (this.p.coversDoor(def.building, cx + dx, cz + dz, rot)) continue;
              if (this.do({ t: 'project.start', def: def.id, x: cx + dx, z: cz + dz, rot }, 1)) return true;
            }
          }
    return false;
  }
}

function gapRects(a: Rect, b: Rect): number {
  const dx = Math.max(a[0] - b[2], 0, b[0] - a[2]);
  const dz = Math.max(a[1] - b[3], 0, b[1] - a[3]);
  return dx * dx + dz * dz;
}

function hourNow(w: WorldState): number {
  return Math.floor(((w.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR);
}

/** Plays `days` days from where the valley stands by the card alone; with `follow` off nobody lifts a hand. */
export function followCard(
  h: Hamlet,
  days: number,
  { follow = true, onDay }: { follow?: boolean; onDay?: (d: CardDay) => void } = {},
): CardDay[] {
  const f = new Follower(h);
  const out: CardDay[] = [];
  const w = h.world;
  void worldIndex(w);
  let seen = new Map<string, CardLine>();
  let day = -1;
  const keep = (tried?: [string, string | null]): void => {
    for (const l of w.table.lines) {
      const was = seen.get(l.key);
      const row: CardLine = {
        day: w.table.day,
        lane: l.lane,
        key: l.key,
        weight: l.weight,
        text: l.text,
        closes: l.closes,
        dealt: l.day,
        ...(l.value !== undefined && { value: l.value, target: l.target! }),
        ...(l.done !== undefined && {
          done: Math.floor(((l.done + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR),
          by: [...(l.by ?? [])],
        }),
        ...(was?.tried !== undefined && { tried: was.tried }),
      };
      if (tried && tried[0] === l.key) row.tried = tried[1] ?? 'could not';
      seen.set(l.key, row);
    }
  };
  const close = (): void => {
    if (day < 0) return;
    const tally = w.evenings.tonight;
    const one: CardDay = {
      day,
      season: Math.floor(day / 6) % 4,
      rank: w.charter.rank,
      people: w.residents.length,
      coins: Math.round(w.economy.treasury / PENNIES_PER_COIN),
      mood: w.residents.length
        ? Math.round(w.residents.reduce((n, r) => n + r.mood, 0) / w.residents.length)
        : 0,
      out: tally.out,
      grownups: tally.grownups,
      lines: [...seen.values()],
      clear: w.table.cleared === day,
    };
    out.push(one);
    onDay?.(one);
  };
  const end = w.tick + days * TICKS_PER_DAY;
  let next = w.tick;
  while (w.tick < end) {
    runTicks(h, 1);
    if (w.table.day !== day) {
      close();
      seen = new Map();
      day = w.table.day;
    }
    if (w.tick < next) continue;
    next = w.tick + TICKS_PER_HOUR - (w.tick % TICKS_PER_HOUR);
    keep();
    if (!follow || !(LOOKS as readonly number[]).includes(hourNow(w))) continue;
    for (const l of [...w.table.lines]) {
      if (l.done !== undefined) continue;
      const what = f.follow(l);
      keep([l.key, what]);
    }
  }
  close();
  return out;
}
