// The P7 views (P7.0): the Village project under way, the finished ones and the County Show's
// results (src/contracts/community.ts). Pure: reads saved state only.
import type { FinishedProjectView, ProjectView, ShowResultView, WorldState } from '../contracts';
import { findById } from '../state/entities';
import { materialsIn, planVolunteers, stageOf, workDayFromNow } from '../systems/projects/api';

/** The project under way, or null with none or when its site building is gone. */
export function projectView(state: WorldState): ProjectView | null {
  const p = state.projects.active;
  if (!p) return null;
  const site = findById(state.buildings, p.siteId);
  if (!site) return null;
  const stage = stageOf(p);
  return {
    def: p.def,
    siteId: p.siteId,
    x: site.x,
    z: site.z,
    rot: site.rot,
    startedBy: p.startedBy,
    stage: p.stage,
    workDay: p.workDay,
    calledBy: p.calledBy,
    volunteers: p.volunteers.length,
    hands: site.rt?.construction?.workDone ?? 0,
    volunteerIds: [...p.volunteers],
    ...(p.workDay < 0 && stage && materialsIn(site)
      ? { losing: planVolunteers(state, stage, workDayFromNow(state)).losing }
      : {}),
  };
}

/** Finished projects, in the order they were finished. */
export function projectsDoneView(state: WorldState): FinishedProjectView[] {
  return state.projects.done.map((d) => ({ ...d }));
}

/** The show's results, oldest first. */
export function showView(state: WorldState): ShowResultView[] {
  return state.show.results.map((r) => ({ ...r, classes: r.classes.map((c) => ({ ...c })) }));
}
