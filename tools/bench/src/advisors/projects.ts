// The projects advisor (P7I, docs/build/cycle-p7i-projects.md): the Hearth takes on the Village
// projects in content order, the village sign first. At the afternoon visit, with none under way, it
// starts the next one it may once the town has all its goods over the timber reserve and the stone,
// brick and timber the Ledger's wants hold back, at the nearest spot the planner's findSpot offers (else
// the nearest the sim accepts round the town hall);
// at every visit it calls a work day as soon as a stage's goods are at the site.
import { content } from '@qoti/content';
import { availableInTown, findById, handlerFor, rankAtLeast, type Command, type WorldState } from '@qoti/sim';
import { findSpot } from '../hamlet';
import { TIMBER_RESERVE, type Planner } from '../planner';
import { G } from '../town';
import type { Advisor, AdvisorDef, Visit } from './types';

const SEAT = 1;

function ok(w: WorldState, cmd: Command): boolean {
  const h = handlerFor(cmd) as
    { validate(s: WorldState, seat: 0 | 1, c: Command): string | null } | undefined;
  return !!h && h.validate(w, SEAT, cmd) === null;
}

/** True when the town has every good the project takes over its reserves. */
function canSpare(w: WorldState, id: string): boolean {
  const p = content.projectById.get(id)!;
  const need = new Map<string, number>();
  for (const s of p.stages) for (const [g, q] of s.goods) need.set(g, (need.get(g) ?? 0) + q);
  for (const [g, q] of need) if (availableInTown(w, G(g)) < q + (TIMBER_RESERVE.get(g) ?? 0)) return false;
  return true;
}

class Projects implements Advisor {
  constructor(readonly p: Planner) {}

  visit(v: Visit): void {
    const w = this.p.w;
    if (!rankAtLeast(w, 'village')) return;
    const active = w.projects.active;
    if (active) {
      const site = findById(w.buildings, active.siteId);
      const needs = site?.rt?.construction?.needs;
      if (active.workDay < 0 && needs && needs.every((n) => n === 0))
        this.p.do('call a work day', [{ t: 'project.workDay' }], SEAT);
      return;
    }
    if (!v.afternoon) return;
    for (const def of content.projects.slice().sort((a, b) => order(a.id) - order(b.id))) {
      const probe: Command = { t: 'project.start', def: def.id, x: -1, z: -1, rot: 0 };
      // An off-map probe: LOCKED, TOO_MANY or NOT_READY mean the project itself waits.
      const h = handlerFor(probe) as { validate(s: WorldState, seat: 0 | 1, c: Command): string | null };
      const why = h.validate(w, SEAT, probe);
      if (why === 'LOCKED' || why === 'TOO_MANY' || why === 'NOT_READY' || why === 'NOT_FOUND') continue;
      if (!canSpare(w, def.id)) return;
      const cmd = siteFor(w, def.id, def.building);
      if (!cmd) continue;
      this.p.do(`start ${def.id}`, [cmd], SEAT);
      return;
    }
  }
}

/**
 * Where the site goes: the planner's findSpot, else the nearest spot the sim accepts in rings round
 * the town hall (a 4x3 barn that wants a road at its door rarely passes findSpot's tidiness checks).
 */
function siteFor(w: WorldState, id: string, building: string): Command | null {
  const spot = findSpot(w, building, 30);
  if (spot) {
    const cmd: Command = { t: 'project.start', def: id, x: spot[0], z: spot[1], rot: spot[2] };
    if (ok(w, cmd)) return cmd;
  }
  const hall = w.buildings.find((b) => b.def === 'town-hall');
  if (!hall) return null;
  for (let r = 2; r <= 24; r++)
    for (let dz = -r; dz <= r; dz++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        for (const rot of [0, 1, 2, 3] as const) {
          const cmd: Command = { t: 'project.start', def: id, x: hall.x + dx, z: hall.z + dz, rot };
          if (ok(w, cmd)) return cmd;
        }
      }
  return null;
}

/** The village sign first, then the others in content order. */
function order(id: string): number {
  return id === 'village-sign' ? -1 : content.projects.findIndex((p) => p.id === id);
}

export const projects: AdvisorDef = {
  id: 'projects',
  lane: 'hearth',
  slot: 68,
  plays: (opts) => opts.hearth !== false && content.projects.length > 0,
  create: (p) => new Projects(p),
};
