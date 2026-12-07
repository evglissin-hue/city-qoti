// The story folk advisor (P7H): at 15:00 both seats read the open step of every story whose goal is
// an `all` of parts and each does its own: the Hearth sets the pieces a part names by a building
// (flowers by the hives, seats by the Town Hall, a skep by the stall), builds the Hearth's buildings
// it counts (a second apiary) and fits a module (the Town Hall's Tower); the Ledger sets its own
// pieces (a weathervane) and builds what a part counts of its lane (a Trading Post). Businesses,
// stock and shelves are left to the advisors that already mind them. And when a character has waited
// a day for a home in a town with none empty, the Ledger puts up a cottage for them. Of the older
// arcs it reads a counted building and three first steps (`first`): a windmill for Pippa's baker, a
// garden bed by Mother Thornbury's door, charm round Juniper's home.
import { content, type Condition } from '@qoti/content';
import {
  evaluate,
  findById,
  hasTag,
  placeableNow,
  storyBinding,
  TILE_FP,
  townStock,
  type Building,
  type WorldState,
} from '@qoti/sim';
import { costOf, type Planner } from '../planner';
import { count, storyWaiting, vacantHomes } from '../town';
import type { Advisor, AdvisorDef, Visit } from './types';

/** The piece the players set for a tag a goal names. */
const PIECE: readonly [tag: string, def: string][] = [
  ['flower', 'flower-bed'],
  ['lantern', 'lantern'],
  ['seat', 'bench'],
];

function parts(goal: Condition): Condition[] {
  return 'all' in goal ? goal.all.flatMap(parts) : [goal];
}

function param(params: readonly [string, number][] | undefined, name: string, fallback: number): number {
  for (const [k, v] of params ?? []) if (k === name) return v;
  return fallback;
}

class StoryFolk implements Advisor {
  /** Afternoons a character has waited for a home. */
  private waited = 0;

  constructor(readonly p: Planner) {}

  private get w(): WorldState {
    return this.p.w;
  }

  visit(v: Visit): void {
    if (!v.afternoon) return;
    this.home();
    const w = this.w;
    for (const s of w.stories) {
      const arc = content.storyById.get(s.arc);
      const goal = arc && s.step >= 0 ? arc.steps[s.step]?.goal : undefined;
      const r = goal && s.residentId ? findById(w.residents, s.residentId) : undefined;
      if (!goal || !r) continue;
      const bind = storyBinding(w, r);
      for (const part of parts(goal)) {
        if (evaluate(w, part, bind)) continue;
        // The arcs written for both lanes (every step an `all` of parts) have every part read; of
        // the older arcs a counted building (Odette's Trading Post, which Ansel asks for too) and
        // three first steps: Pippa's baker, Mother Thornbury's garden bed, Juniper's charm.
        if ('all' in goal || ('count' in part && part.count.what === 'buildings'))
          this.part(part, bind.market ?? 0);
        else if (s.step === 0) this.first(part, findById(w.buildings, bind.home ?? 0));
      }
    }
  }

  /**
   * A first step of the older arcs, as a player reading the letter would meet it: a trade that wants
   * a specialized building's reach gets that building (a baker's windmill; the baker then opens on
   * Workshops land in its reach by its own choice), a building asked for by the character's door is
   * built there (a garden bed), and charm round their home is flowers, a tree and a seat, a few a day.
   */
  private first(part: Condition, home: Building | undefined): void {
    const w = this.w;
    if ('count' in part && part.count.what === 'businesses' && part.count.ref) {
      const reach = content.tradeById.get(part.count.ref)?.wants.reach;
      const def = reach ? content.buildingById.get(reach) : undefined;
      if (!def || !placeableNow(w, def) || w.buildings.some((b) => b.def === def.id)) return;
      this.p.propose({ def: def.id, priority: 5, cost: costOf(def.id), pressing: true, essential: true });
      return;
    }
    if (!home) return;
    if ('near' in part && part.near.of === 'home' && 'building' in part.near) {
      const n = part.near;
      const def = content.buildingById.get(n.building);
      if (!def || def.grows || !placeableNow(w, def)) return;
      if (w.buildings.some((b) => b.def === def.id && b.stage === 'construction')) return;
      const reach = n.within;
      const rect = this.rect(home);
      this.p.build(def.id, (x, z, bw, bd) => {
        const gx = Math.max(0, rect[0] - (x + bw - 1), x - rect[2]);
        const gz = Math.max(0, rect[1] - (z + bd - 1), z - rect[3]);
        return gx * gx + gz * gz <= reach * reach;
      });
      return;
    }
    if ('charm' in part && part.charm.of === 'home') {
      const r = part.charm.radius ?? 3;
      this.set(['flower-bed', 'cherry-tree', 'bench', 'planter'][this.p.runDay % 4]!, home, r, 2);
    }
  }

  /** A building's footprint: [x0, z0, x1, z1]. */
  private rect(b: Building): [number, number, number, number] {
    const def = content.buildingById.get(b.def)!;
    const [sw, sd] = b.rot % 2 === 0 ? def.size : [def.size[1], def.size[0]];
    return [b.x, b.z, b.x + sw - 1, b.z + sd - 1];
  }

  /** A cottage for a character who has waited a day with no home empty and none going up. */
  private home(): void {
    const w = this.w;
    if (!storyWaiting(w) || vacantHomes(w) > 0) {
      this.waited = 0;
      return;
    }
    if (++this.waited < 2) return;
    if (w.buildings.some((b) => b.def === 'cottage' && b.stage === 'construction')) return;
    this.p.propose({
      def: 'cottage',
      priority: 6,
      cost: costOf('cottage'),
      pressing: true,
      essential: true,
    });
  }

  private part(part: Condition, market: number): void {
    const w = this.w;
    if ('count' in part && part.count.what === 'buildings' && part.count.ref) {
      const def = content.buildingById.get(part.count.ref);
      // Hand-placed buildings only (a business grows on its zone; the land advisors mind those).
      if (
        !def ||
        !placeableNow(w, def) ||
        def.grows ||
        def.tags?.includes('wall') ||
        w.buildings.some((b) => b.def === def.id && b.stage === 'construction')
      )
        return;
      // A letter has asked for it: it goes ahead of what can wait, past the bank's caution.
      this.p.propose({
        def: def.id,
        priority: 5,
        cost: costOf(def.id),
        pressing: true,
        essential: true,
      });
      return;
    }
    if ('near' in part && part.near.of === 'nearestMarket') {
      const stall = findById(w.buildings, market);
      const n = part.near;
      const piece = 'decor' in n ? n.decor : 'tag' in n ? n.tag : undefined;
      if (stall && piece) this.set(piece, stall, n.within, 1);
      return;
    }
    if (!('code' in part) || !part.ref) return;
    const i = part.ref.indexOf(':');
    if (i <= 0) return;
    const [what, host] = [part.ref.slice(0, i), part.ref.slice(i + 1)];
    const hosts = w.buildings.filter((b) => b.stage === 'built' && hasTag(b, host));
    if (part.code === 'fitted') {
      const m = content.moduleById.get(what);
      const b = hosts[0];
      if (!m || !b || b.rt?.moduleNext) return;
      this.p.do(
        `fit a ${m.name} on the ${b.def}`,
        [{ t: 'build.setModule', id: b.id, slot: m.slot, module: m.id }],
        1,
      );
      return;
    }
    if (part.code !== 'decorBy') return;
    if (hosts.length === 0) {
      // No host yet: the Hearth builds its own (an apiary); the rest wait for their advisors.
      const def = content.buildingById.get(host);
      if (def && !def.grows && def.lane === 'hearth' && count(w, host) === 0)
        this.p.propose({ def: host, priority: 5, cost: costOf(host), pressing: true, essential: false });
      return;
    }
    const within = param(part.params, 'within', 3);
    const need = param(part.params, 'atLeast', 1);
    // The host that is nearest done.
    let best = hosts[0]!;
    let most = -1;
    for (const b of hosts) {
      const have = this.near(what, b, within);
      if (have > most) [best, most] = [b, have];
    }
    this.set(what, best, within, need - Math.max(0, most));
  }

  private matches(def: string, what: string): boolean {
    return def === what || (content.decorById.get(def)?.tags.includes(what) ?? false);
  }

  /** The gap in tiles between a decor point and a building's footprint, as the sim measures it (squared). */
  private gap2(fx: number, fz: number, b: Building): number {
    const def = content.buildingById.get(b.def)!;
    const [sw, sd] = b.rot % 2 === 0 ? def.size : [def.size[1], def.size[0]];
    const x = Math.floor(fx / TILE_FP);
    const z = Math.floor(fz / TILE_FP);
    const gx = Math.max(0, b.x - x, x - (b.x + sw - 1));
    const gz = Math.max(0, b.z - z, z - (b.z + sd - 1));
    return gx * gx + gz * gz;
  }

  private near(what: string, b: Building, within: number): number {
    let n = 0;
    for (const d of this.w.decor)
      if (this.matches(d.def, what) && this.gap2(d.fx, d.fz, b) <= within * within) n++;
    return n;
  }

  /** Sets `more` pieces of `what` (a decor id or a tag) within `within` tiles of the building. */
  private set(what: string, b: Building, within: number, more: number): void {
    const w = this.w;
    const id = content.decorById.has(what) ? what : PIECE.find(([tag]) => tag === what)?.[1];
    const def = id ? content.decorById.get(id) : undefined;
    if (!def || (def.locked && !w.hearth.unlocked.includes(def.id))) return;
    const size = content.buildingById.get(b.def)!.size;
    const cx = b.x + Math.floor(size[0] / 2);
    const cz = b.z + Math.floor(size[1] / 2);
    for (let k = 0; k < more; k++) {
      // A piece costs coins and goods on the spot: with either short the letter waits (birch sent a
      // weathervane and a sundial six days running into a town with no stone).
      if (this.p.coins() < (def.cost?.coins ?? 0)) return;
      for (const [g, q] of def.cost?.goods ?? [])
        if ((townStock(w)[content.goodIndex.get(g)!] ?? 0) < q) return;
      const spot = this.p.decorSpot(
        def.id,
        cx,
        cz,
        within + Math.max(size[0], size[1]),
        // Rounded corners count as the sim counts them: the squared gap within the squared reach.
        (fx, fz) => this.gap2(fx, fz, b) <= (within - 1) * (within - 1) + 1,
      );
      if (!spot) return;
      const seat = def.lane === 'ledger' ? 0 : 1;
      if (
        !this.p.do(
          `${def.id} by the ${b.trade ?? b.def} for a story`,
          [{ t: 'decor.place', def: def.id, fx: spot[0], fz: spot[1], rot: 0 }],
          seat,
        )
      )
        return;
    }
  }
}

export const storyfolk: AdvisorDef = {
  id: 'storyfolk',
  lane: 'both',
  slot: 71,
  // Only where a run asks for it (the playability audit): the tuned runs' numbers were set without it.
  plays: (opts) => opts.storyfolk === true && opts.together !== false,
  create: (p) => new StoryFolk(p),
};
