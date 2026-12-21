// The Town pages advisor: the Hearth composes the Pattern Book's Town pages, hinted ones first. The
// book shows three hints at a time and the older ranks' come first, so a town still missing a Village
// page would never see a Town's; past the hints it goes on to the Town pages in the book's own order.
// One page every few days, each laid out as its hint says and only where the sim takes every piece.
import { content } from '@qoti/content';
import {
  canPaintRoad,
  canPlaceBuilding,
  canPlaceDecor,
  currentPlan,
  handlerFor,
  loansOwed,
  rankAtLeast,
  TILE_FP,
  worldIndex,
  type Building,
  type WorldState,
} from '@qoti/sim';
import { TREE_MATURE, treeStage } from '../../../../packages/sim/src/map/layers';
import { reachesTile } from '../../../../packages/sim/src/rules/reach';
import { reachOf } from '../../../../packages/sim/src/state/reach';
import { doorTile } from '../../../../packages/sim/src/systems/movement/api';
import type { Planner } from '../planner';
import { idx, S } from '../town';
import { candlesAllow } from './lamps';
import type { Advisor, AdvisorDef } from './types';

type Pt = readonly [x: number, z: number];
type Piece = readonly [def: string, x: number, z: number];

/** Run days between two pages, and before a page that found no room is tried again. */
const EVERY_DAYS = 2;
const RETRY_DAYS = 8;
/** Coins in hand before a page is begun: a page costs under a hundred. */
const PAGE_COINS = 120;
/** Tiles around the homes a page may stand in. */
const REACH = 14;

class TownPages implements Advisor {
  private last = -EVERY_DAYS;
  private readonly tried = new Map<string, number>();
  /** Festival pieces put up for a festival ground, to be kept once they stand. */
  private keeping = false;

  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  visit({ afternoon }: { afternoon: boolean }): void {
    const w = this.w;
    if (!rankAtLeast(w, 'town') || w.economy.leanTimes) return;
    if (this.keeping) this.keepPieces();
    if (!afternoon || this.p.runDay - this.last < EVERY_DAYS) return;
    if (this.p.coins() < PAGE_COINS + (loansOwed(w) > 0 ? 40 : 0)) return;
    const found = new Set(w.hearth.discovered.map((d) => d.pattern));
    const pages = content.patterns
      .filter((d) => d.rank === 'town' && !found.has(d.id) && MAKE.has(d.id))
      .sort((a, b) => Number(w.hearth.hints.includes(b.id)) - Number(w.hearth.hints.includes(a.id)));
    for (const page of pages) {
      if (this.p.runDay - (this.tried.get(page.id) ?? -RETRY_DAYS) < RETRY_DAYS) continue;
      this.tried.set(page.id, this.p.runDay);
      if (!MAKE.get(page.id)!(this)) continue;
      this.last = this.p.runDay;
      return;
    }
  }

  // --- What the pages are made with ---------------------------------------------------------------

  private bare(x: number, z: number): boolean {
    const m = this.w.map;
    const i = idx(x, z);
    return (
      x > 0 && z > 0 && x < S - 1 && z < S - 1 && !m.occupant[i] && !m.road[i] && !m.zone[i] && !m.water[i]
    );
  }

  private fits([def, x, z]: Piece): boolean {
    const d = content.decorById.get(def);
    return (
      !!d &&
      this.bare(x, z) &&
      canPlaceDecor(worldIndex(this.w).reader, d, center(x), center(z), 0).ok &&
      !handlerFor(place([def, x, z]))?.validate(this.w, 1, place([def, x, z]) as never)
    );
  }

  /** Puts the pieces up if every one of them may stand; true when they were sent. */
  private put(page: string, pieces: readonly Piece[]): boolean {
    if (!pieces.every((x) => this.fits(x))) return false;
    if (pieces.some(([d]) => d === 'lantern') && !candlesAllow(this.w)) return false;
    return this.p.do(`${page}: ${pieces.length} pieces`, pieces.map(place), 1);
  }

  /** The nearest `n` tiles within `r` of a rectangle that take the piece, none of them taken twice. */
  private around(def: string, x0: number, z0: number, x1: number, z1: number, r: number, n: number): Piece[] {
    const out: [number, Piece][] = [];
    for (let z = z0 - r; z <= z1 + r; z++)
      for (let x = x0 - r; x <= x1 + r; x++) {
        const gap = Math.max(x0 - x, x - x1, 0) + Math.max(z0 - z, z - z1, 0);
        if (gap > 0 && gap <= r && this.fits([def, x, z])) out.push([gap, [def, x, z]]);
      }
    return out
      .sort((a, b) => a[0] - b[0])
      .slice(0, n)
      .map(([, x]) => x);
  }

  private homes(): Building[] {
    return this.w.buildings.filter((b) => b.stage === 'built' && !!content.buildingById.get(b.def)?.housing);
  }

  /**
   * Tiles round the homes that the town can walk to, nearest their middle first (willow's sanctuary went
   * under three fine trees on the far bank, where nobody could sit).
   */
  private near(): Pt[] {
    const homes = this.homes();
    if (homes.length === 0) return [];
    const xs = homes.map((b) => b.x);
    const zs = homes.map((b) => b.z);
    const mx = Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
    const mz = Math.round(zs.reduce((a, b) => a + b, 0) / zs.length);
    const out: Pt[] = [];
    for (let z = Math.min(...zs) - REACH; z <= Math.max(...zs) + REACH; z++)
      for (let x = Math.min(...xs) - REACH; x <= Math.max(...xs) + REACH; x++)
        if (x > 1 && z > 1 && x < S - 8 && z < S - 8) out.push([x, z]);
    const reach = reachOf(this.w);
    const reader = worldIndex(this.w).reader;
    const far = ([x, z]: Pt) => Math.abs(x - mx) + Math.abs(z - mz);
    return out
      .filter(([x, z]) => reachesTile(reach, reader, idx(x, z)))
      .sort((a, b) => far(a) - far(b) || a[1] - b[1] || a[0] - b[0]);
  }

  // --- The pages ----------------------------------------------------------------------------------

  /** Three grown trees or more with nothing built by them: flowers and two seats beneath. */
  sanctuary(): boolean {
    const w = this.w;
    const seen = new Set<number>();
    for (const [x, z] of this.near()) {
      const start = idx(x, z);
      if (seen.has(start) || !grownTreeAt(w, start)) continue;
      seen.add(start);
      const grove: Pt[] = [[x, z]];
      for (let k = 0; k < grove.length && grove.length < 60; k++)
        for (let dz = -3; dz <= 3; dz++)
          for (let dx = -3; dx <= 3; dx++) {
            const [nx, nz] = [grove[k]![0] + dx, grove[k]![1] + dz];
            const i = idx(nx, nz);
            if (nx < 0 || nz < 0 || nx >= S || nz >= S || seen.has(i) || !grownTreeAt(w, i)) continue;
            seen.add(i);
            grove.push([nx, nz]);
          }
      if (grove.length < 3 || grove.length >= 60 || !grove.every((t) => this.clearOfHouses(t, 5))) continue;
      const by = grove.flatMap(([tx, tz]) => this.around('wildflowers', tx, tz, tx, tz, 2, 4));
      const spots = [...new Map(by.map((s) => [idx(s[1], s[2]), s])).values()];
      if (spots.length < 5) continue;
      const pieces = spots
        .slice(0, 5)
        .map(([, sx, sz], k): Piece => [k < 3 ? 'wildflowers' : 'bench', sx, sz]);
      if (this.put('Old Tree Sanctuary', pieces)) return true;
    }
    return false;
  }

  private clearOfHouses([x, z]: Pt, r: number): boolean {
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        const [nx, nz] = [x + dx, z + dz];
        if (nx >= 0 && nz >= 0 && nx < S && nz < S && this.w.map.occupant[idx(nx, nz)]) return false;
      }
    return true;
  }

  /** Four beds round a path, a tool rack, a rain barrel and a bench close by. */
  allotments(): boolean {
    const bed = content.buildingById.get('garden-bed');
    if (!bed || this.p.coins() < 2 * PAGE_COINS) return false;
    const reader = worldIndex(this.w).reader;
    for (const [x, z] of this.near()) {
      const beds: Pt[] = [
        [x, z],
        [x + 3, z],
        [x, z + 3],
        [x + 3, z + 3],
      ];
      const path: [number, number][] = [-1, 0, 1, 2, 3, 4, 5].map((k) => [x + k, z + 2]);
      const pieces: Piece[] = [
        ['tool-rack', x + 6, z + 1],
        ['rain-barrel', x + 6, z + 4],
        ['bench', x - 2, z + 1],
      ];
      let open = true;
      for (let dz = 0; open && dz < 5; dz++)
        for (let dx = -1; open && dx < 6; dx++) open = this.bare(x + dx, z + dz);
      if (!open || !pieces.every((q) => this.fits(q)) || !canPaintRoad(reader, 'path', path).ok) continue;
      if (!beds.every(([bx, bz]) => canPlaceBuilding(reader, bed, bx, bz, 0).ok)) continue;
      if (!this.p.do('Allotments: a path', [{ t: 'road.paint', kind: 'path', tiles: path }], 1)) return false;
      beds.forEach(([bx, bz], k) => this.p.buildAt('Allotments: a bed', bed.id, bx, bz, 0, k === 0));
      this.put('Allotments', pieces);
      return true;
    }
    return false;
  }

  /** The bandstand's lawn: six seats round it, and two trees where none has grown. */
  bandstand(): boolean {
    const stand = this.w.buildings.find((b) => b.def === 'bandstand' && b.stage === 'built');
    if (!stand) return false;
    const def = content.buildingById.get(stand.def)!;
    const [x1, z1] = [stand.x + def.size[0] - 1, stand.z + def.size[1] - 1];
    const seats = this.around('bench', stand.x, stand.z, x1, z1, 4, 6);
    if (seats.length < 6 || !this.put('Bandstand on the Green', seats)) return false;
    const taken = new Set(seats.map(([, x, z]) => idx(x, z)));
    const trees = this.around('wildflowers', stand.x, stand.z, x1, z1, 5, 40)
      .filter(([, x, z]) => !taken.has(idx(x, z)))
      .slice(-2);
    for (const [, x, z] of trees)
      this.p.do('a tree by the bandstand', [{ t: 'tree.plant', species: 'oak', x, z }], 1);
    return true;
  }

  /** Two seats along the lane or path with the most front doors on eight tiles of it. */
  quietLane(): boolean {
    const w = this.w;
    const doors = new Map<number, number>();
    for (const b of this.homes()) doors.set(doorTile(b), (doors.get(doorTile(b)) ?? 0) + 1);
    let best: [n: number, x: number, z: number, along: boolean] | null = null;
    for (const [x, z] of this.near())
      for (const along of [true, false]) {
        let n = 0;
        let k = 0;
        for (; k < 8; k++) {
          const i = along ? idx(x + k, z) : idx(x, z + k);
          if (!w.map.road[i]) break;
          n += doors.get(i) ?? 0;
        }
        if (k === 8 && n >= 4 && (!best || n > best[0])) best = [n, x, z, along];
      }
    if (!best) return false;
    const [, x, z, along] = best;
    const seats = this.around('bench', x, z, along ? x + 7 : x, along ? z : z + 7, 1, 2);
    return seats.length === 2 && this.put('Quiet Lane', seats);
  }

  /** Three homes or shops side by side given arcades, and two lanterns along their fronts. */
  arcade(): boolean {
    const w = this.w;
    const m = content.moduleById.get('arcade');
    if (!m) return false;
    const lines = new Map<string, Building[]>();
    for (const b of w.buildings) {
      const def = content.buildingById.get(b.def);
      if (b.stage !== 'built' || !def?.moduleSlots?.some(([s]) => s === m.slot)) continue;
      const deep = def.size[1];
      const front = [b.z + deep, b.x - 1, b.z - 1, b.x + deep][b.rot]!;
      const key = `${b.rot}:${front}`;
      lines.set(key, [...(lines.get(key) ?? []), b]);
    }
    for (const list of lines.values()) {
      const along = list[0]!.rot % 2 === 0;
      const at = (b: Building) => (along ? b.x : b.z);
      const wide = (b: Building) => content.buildingById.get(b.def)!.size[0];
      list.sort((a, b) => at(a) - at(b));
      for (let i = 0; i + 2 < list.length; i++) {
        const run = list.slice(i, i + 3);
        if (run.some((b, k) => k > 0 && at(b) - at(run[k - 1]!) - wide(run[k - 1]!) > 1)) continue;
        const cmds = run
          .filter((b) => !(b.rt!.modules ?? []).some(([, id]) => id === m.id))
          .map((b) => ({ t: 'build.setModule', id: b.id, slot: m.slot, module: m.id }) as const);
        if (cmds.some((c) => handlerFor(c)?.validate(w, 1, c as never))) continue;
        const [first, last] = [run[0]!, run[2]!];
        const front = { 0: first.z + content.buildingById.get(first.def)!.size[1], 2: first.z - 1 };
        const lights = along
          ? this.around(
              'lantern',
              first.x,
              front[first.rot as 0 | 2],
              last.x + wide(last) - 1,
              front[first.rot as 0 | 2],
              1,
              2,
            )
          : this.around(
              'lantern',
              this.frontX(first),
              first.z,
              this.frontX(first),
              last.z + wide(last) - 1,
              1,
              2,
            );
        if (lights.length < 2 || !this.put('Arcade Street', lights)) continue;
        for (const c of cmds) this.p.do('Arcade Street: an arcade', [c], 1);
        return true;
      }
    }
    return false;
  }

  private frontX(b: Building): number {
    return b.rot === 1 ? b.x - 1 : b.x + content.buildingById.get(b.def)!.size[1];
  }

  /** A path up a bank that climbs a level by the river, with a seat and a lantern where it meets the water. */
  riverside(): boolean {
    const w = this.w;
    const reader = worldIndex(w).reader;
    for (const [x, z] of this.near())
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        if (!this.bare(x, z) || !reader.water(x - dx, z - dz)) continue;
        const tiles = [0, 1, 2, 3, 4, 5].map((k): [number, number] => [x + dx * k, z + dz * k]);
        if (!tiles.every(([tx, tz]) => this.bare(tx, tz))) continue;
        const h = tiles.map(([tx, tz]) => w.map.height[idx(tx, tz)]!);
        if (!h.slice(1, 5).some((v, k) => v === h[k]! + 1)) continue;
        if (!canPaintRoad(reader, 'path', tiles).ok) continue;
        const pieces: Piece[] = [
          ['bench', x + dz + dx, z + dx + dz],
          ['lantern', x - dz + dx, z - dx + dz],
        ];
        if (!pieces.every((q) => this.fits(q)) || !candlesAllow(w)) continue;
        if (!this.p.do('Riverside Steps: a path', [{ t: 'road.paint', kind: 'path', tiles }], 1)) continue;
        return this.put('Riverside Steps', pieces);
      }
    return false;
  }

  /** A lawn six tiles square with four seats at its edge, and two of the festival's own pieces to keep. */
  festivalGround(): boolean {
    const plan = currentPlan(this.w);
    if (!plan) return false;
    const two = content.decor.filter((d) => d.festival?.keepable).map((d) => d.id);
    for (const [x, z] of this.near()) {
      let open = true;
      for (let dz = 0; open && dz < 6; dz++)
        for (let dx = 0; open && dx < 6; dx++) open = this.bare(x + dx, z + dz);
      if (!open) continue;
      const seats: Piece[] = [
        ['bench', x, z + 6],
        ['bench', x + 2, z + 6],
        ['bench', x + 4, z + 6],
        ['bench', x + 6, z + 3],
      ];
      const kept = two.filter((d) => this.fits([d, x + 1, z + 1])).slice(0, 2);
      if (kept.length < 2) return false;
      const pieces: Piece[] = [[kept[0]!, x + 1, z + 1], [kept[1]!, x + 4, z + 4], ...seats];
      if (!this.put('Festival Ground', pieces)) continue;
      this.keeping = true;
      this.keepPieces();
      return true;
    }
    return false;
  }

  private keepPieces(): void {
    this.keeping = false;
    const w = this.w;
    const mine = w.decor.slice(-6).filter((d) => d.festival && !d.festival.kept);
    for (const d of mine) this.p.do(`keep the ${d.def}`, [{ t: 'festival.keepPiece', decor: d.id }], 1);
  }
}

const grownTreeAt = (w: WorldState, i: number): boolean =>
  w.map.tree[i] !== 0 && treeStage(w.map.tree[i]!) >= TREE_MATURE;
const center = (t: number): number => t * TILE_FP + TILE_FP / 2;
const place = ([def, x, z]: Piece) =>
  ({ t: 'decor.place', def, fx: center(x), fz: center(z), rot: 0 }) as const;

/** How each Town page is composed, by pattern id. */
const MAKE: ReadonlyMap<string, (a: TownPages) => boolean> = new Map([
  ['allotments', (a) => a.allotments()],
  ['arcade-street', (a) => a.arcade()],
  ['bandstand-on-green', (a) => a.bandstand()],
  ['festival-ground', (a) => a.festivalGround()],
  ['old-tree-sanctuary', (a) => a.sanctuary()],
  ['quiet-lane', (a) => a.quietLane()],
  ['riverside-steps', (a) => a.riverside()],
]);

export const townPages: AdvisorDef = {
  id: 'townPages',
  lane: 'hearth',
  // After the Hearth's places, lamps, book and styles.
  slot: 67,
  plays: (opts) => opts.hearth !== false && !!opts.village,
  create: (p) => new TownPages(p),
};
