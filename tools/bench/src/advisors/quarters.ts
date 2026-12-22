// The quarters advisor: from Town rank the Ledger draws the town's districts and says what each is
// for. Three do for a town this size: a market quarter round the shops, a mill quarter round the
// workshops, and the core round the oldest gathering place, which either keeps its old ways (an old
// town, nothing in it restyled) or stays open for the Hearth to turn to the new age (`styles.ts`). Which
// of the two a pair prefers is its own taste, read from the valley's seed so a run always plays the same.
// A district is drawn once and grown now and then as its streets grow; the Ledger draws nothing twice.
import { content } from '@qoti/content';
import type { DistrictPolicyId } from '@qoti/content';
import { rankAtLeast, Zone, type Building, type WorldState } from '@qoti/sim';
import type { Planner } from '../planner';
import { idx, S } from '../town';
import type { Advisor, AdvisorDef } from './types';

/** Buildings this near one another (tiles between footprints) belong to one quarter. */
const JOIN = 4;
/** The fewest buildings worth a quarter. */
const QUARTER_MIN = 4;
/** Tiles a quarter takes round each of its buildings (its share of the street). */
const PAD = 1;
/** Tiles one command may paint. */
const PAINT_MAX = 256;
/** Days between two times a quarter is drawn further. */
const GROW_DAYS = 8;
/** New buildings beside a quarter that are worth drawing it further for. */
const GROW_MIN = 2;
/** How far from its gathering place the core reaches (Old Town counts buildings within six). */
const CORE_REACH = 7;

/** Whether this pair keeps its core as an old town, or turns it to the new age. */
export function keepsOldTown(w: WorldState): boolean {
  let n = 0;
  for (let i = 0; i < w.seed.length; i++) n += w.seed.charCodeAt(i);
  return n % 2 === 0;
}

/** A works, as the mill quarter counts them: any building the content tags a workshop. */
function isWorkshop(b: Building): boolean {
  return content.buildingById.get(b.def)?.tags?.includes('workshop') ?? false;
}

type Tile = [x: number, z: number];

function rectOf(b: Building): [x0: number, z0: number, x1: number, z1: number] {
  const [w, d] = content.buildingById.get(b.def)!.size;
  return b.rot % 2 === 0 ? [b.x, b.z, b.x + w - 1, b.z + d - 1] : [b.x, b.z, b.x + d - 1, b.z + w - 1];
}

/** Tiles between two footprints (0 when they touch or overlap). */
function between(a: Building, b: Building): number {
  const [ax0, az0, ax1, az1] = rectOf(a);
  const [bx0, bz0, bx1, bz1] = rectOf(b);
  return Math.max(0, bx0 - ax1 - 1, ax0 - bx1 - 1, bz0 - az1 - 1, az0 - bz1 - 1);
}

/** The biggest run of these buildings that stand near one another (ties to the lowest id). */
export function cluster(of: readonly Building[]): Building[] {
  const left = [...of].sort((a, b) => a.id - b.id);
  let best: Building[] = [];
  while (left.length > 0) {
    const group = [left.shift()!];
    for (let h = 0; h < group.length; h++)
      for (let i = left.length - 1; i >= 0; i--)
        if (between(group[h]!, left[i]!) <= JOIN) group.push(...left.splice(i, 1));
    if (group.length > best.length) best = group;
  }
  return best;
}

/** What a quarter is drawn round. */
interface Quarter {
  key: 'market' | 'mill' | 'core';
  policy: DistrictPolicyId | null;
  buildings: () => Building[];
}

class Quarters implements Advisor {
  /** The district id of each quarter drawn, and the run day it was last drawn further. */
  private readonly drawn = new Map<Quarter['key'], { id: number; day: number }>();

  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  /** A resumed valley's quarters, by their policy (the core is the one district with no trade in it). */
  resume(): void {
    for (const d of this.w.districts.list) {
      const key = d.policy === 'market' ? 'market' : d.policy === 'mill' ? 'mill' : 'core';
      if (!this.drawn.has(key)) this.drawn.set(key, { id: d.id, day: this.p.runDay });
    }
  }

  private built(ok: (b: Building) => boolean): Building[] {
    return this.w.buildings.filter((b) => b.stage === 'built' && ok(b));
  }

  private quarters(): Quarter[] {
    const w = this.w;
    const zoneOf = (b: Building) => w.map.zone[idx(b.x, b.z)];
    return [
      {
        key: 'core',
        policy: keepsOldTown(w) ? 'old-town' : null,
        buildings: () => this.core(),
      },
      {
        key: 'market',
        policy: 'market',
        buildings: () => cluster(this.built((b) => zoneOf(b) === Zone.shops)),
      },
      { key: 'mill', policy: 'mill', buildings: () => cluster(this.built((b) => isWorkshop(b))) },
    ];
  }

  /** The buildings round the gathering place (a well, a square) with the most of them near. */
  private core(): Building[] {
    const heart = this.built(
      (b) => b.def === 'well' || b.def === 'market-square' || b.def === 'fountain' || b.def === 'town-hall',
    );
    let best: Building[] = [];
    for (const h of heart) {
      const near = this.built((b) => between(b, h) <= CORE_REACH);
      if (near.length > best.length) best = near;
    }
    return best;
  }

  /** The quarter's tiles not yet in a district, nearest its middle first, as many as one command may paint. */
  private tiles(of: readonly Building[]): Tile[] {
    const w = this.w;
    const seen = new Set<number>();
    const out: Tile[] = [];
    let cx = 0;
    let cz = 0;
    for (const b of of) {
      const [x0, z0, x1, z1] = rectOf(b);
      cx += (x0 + x1) / 2 / of.length;
      cz += (z0 + z1) / 2 / of.length;
      for (let z = Math.max(1, z0 - PAD); z <= Math.min(S - 2, z1 + PAD); z++)
        for (let x = Math.max(1, x0 - PAD); x <= Math.min(S - 2, x1 + PAD); x++) {
          const i = idx(x, z);
          if (seen.has(i) || w.map.district[i]) continue;
          seen.add(i);
          out.push([x, z]);
        }
    }
    const far = ([x, z]: Tile) => (x - cx) * (x - cx) + (z - cz) * (z - cz);
    out.sort((a, b) => far(a) - far(b) || a[1] - b[1] || a[0] - b[0]);
    return out.slice(0, PAINT_MAX);
  }

  /** The lowest id no district uses (what a new district must take), or 0. */
  private freeId(): number {
    for (let id = 1; id <= content.districts.max; id++)
      if (!this.w.districts.list.some((d) => d.id === id)) return id;
    return 0;
  }

  visit({ afternoon }: { afternoon: boolean }): void {
    if (afternoon || !rankAtLeast(this.w, 'town')) return;
    for (const q of this.quarters()) {
      const mine = this.drawn.get(q.key);
      // One district a morning: the Ledger draws, looks at it, and goes on tomorrow.
      if (!mine) {
        if (this.draw(q)) return;
      } else if (this.p.runDay - mine.day >= GROW_DAYS && this.grow(q, mine)) return;
    }
  }

  private draw(q: Quarter): boolean {
    const of = q.buildings();
    const id = this.freeId();
    if (of.length < QUARTER_MIN || id === 0) return false;
    const tiles = this.tiles(of);
    if (tiles.length === 0 || !this.p.do(`draw the ${q.key} quarter`, [{ t: 'district.paint', id, tiles }]))
      return false;
    this.drawn.set(q.key, { id, day: this.p.runDay });
    if (q.policy)
      this.p.do(`${q.policy} for the ${q.key} quarter`, [{ t: 'district.setPolicy', id, policy: q.policy }]);
    return true;
  }

  /** Buildings of the quarter's kind have grown beside it: draw it out to them. */
  private grow(q: Quarter, mine: { id: number; day: number }): boolean {
    mine.day = this.p.runDay;
    // The core stays as drawn: an old town is the town as it was.
    if (q.key === 'core' || !this.w.districts.list.some((d) => d.id === mine.id)) return false;
    const out = q.buildings().filter((b) => !this.w.map.district[idx(b.x, b.z)]);
    if (out.length < GROW_MIN) return false;
    const tiles = this.tiles(out);
    return (
      tiles.length > 0 &&
      this.p.do(`draw the ${q.key} quarter further`, [{ t: 'district.paint', id: mine.id, tiles }])
    );
  }
}

export const quarters: AdvisorDef = {
  id: 'quarters',
  lane: 'ledger',
  slot: 47,
  plays: (opts) => !!opts.village && content.districtPolicyById.size > 0,
  create: (p) => new Quarters(p),
};
