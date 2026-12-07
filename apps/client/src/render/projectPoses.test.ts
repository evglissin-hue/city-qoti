// P7I: the look of a Village project: the site's stage and piles, the buildings layer leaving the
// site to the projects layer, and the work day's crew (render/projectPoses.ts).
import { content } from '@qoti/content';
import {
  AGENT_STRIDE,
  AgentAnim,
  buildView,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
  type ProjectView,
} from '@qoti/sim';
import { MOTION } from '@qoti/art';
import { afterEach, describe, expect, it } from 'vitest';
import { villageFixture } from '../../../../packages/sim/test/fixtures/village';
import { Mirror } from '../state/mirror';
import { hidesForProject, stagePiles, visualStage } from './layers/projects';
import { POSE_ORDER } from './poseProviders';
import type { PoseFrame } from './poses';
import {
  CREW_REACH,
  crewState,
  crewPose,
  jobFor,
  planCrew,
  projectPoses,
  resetProjectPoses,
  workWindow,
  type CrewPlan,
} from './projectPoses';

const view = buildView(villageFixture().state);
const DAY = 12;
const at = (hour: number, day = DAY): number =>
  day * TICKS_PER_DAY + Math.round((hour - START_HOUR) * TICKS_PER_HOUR);

/** A Mirror with one building turned into a project's site and the project called for DAY. */
function mirror(volunteers = 3): Mirror {
  const m = new Mirror();
  m.load(view);
  const b = [...m.buildings.values()].find((x) => x.stage === 'built')!;
  m.buildings.set(b.id, { ...b, stage: 'construction' });
  const p: ProjectView = {
    def: 'village-sign',
    siteId: b.id,
    x: b.x,
    z: b.z,
    rot: b.rot,
    startedBy: 0,
    stage: 1,
    workDay: DAY,
    calledBy: 0,
    volunteers,
  };
  m.project.value = p;
  return m;
}

/** An agent frame: idle residents at the given points. */
function frameOf(points: [number, number][]): Float32Array {
  const f = new Float32Array(points.length * AGENT_STRIDE);
  points.forEach(([x, z], i) => {
    f[i * AGENT_STRIDE] = 1000 + i;
    f[i * AGENT_STRIDE + 1] = x;
    f[i * AGENT_STRIDE + 2] = z;
    f[i * AGENT_STRIDE + 5] = AgentAnim.idle;
  });
  return f;
}

afterEach(() => resetProjectPoses());

describe('the project site', () => {
  it('shows a stage a quarter-turn of the piece at a time, whatever the project has', () => {
    expect([0, 1, 2].map((s) => visualStage(s, 3))).toEqual([0, 1, 2]);
    expect([0, 1, 2, 3].map((s) => visualStage(s, 4))).toEqual([0, 1, 2, 3]);
    expect([0, 1, 2, 3, 4].map((s) => visualStage(s, 5))).toEqual([0, 0, 1, 2, 3]);
    for (const def of content.projects)
      for (let s = 0; s < def.stages.length; s++)
        expect(visualStage(s, def.stages.length), `${def.id} ${s}`).toBeLessThanOrEqual(3);
  });

  it("piles up this stage's goods only, the earlier stages being built into the piece", () => {
    // Stage 1 of the sign needs timber 6; its stone 4 is spent on stage 0.
    expect(stagePiles('village-sign', 1, [['stone', 4]])).toEqual({});
    expect(
      stagePiles('village-sign', 1, [
        ['stone', 4],
        ['timber', 3],
      ]),
    ).toEqual({ timber: 2 });
    expect(
      stagePiles('village-sign', 1, [
        ['stone', 4],
        ['timber', 6],
      ]),
    ).toEqual({ timber: 4 });
    expect(stagePiles('village-sign', 0, [['stone', 4]])).toEqual({ stone: 4 });
  });

  it('is left to the projects layer by the buildings layer, until it is built', () => {
    const m = mirror();
    const p = m.project.value!;
    const b = m.buildings.get(p.siteId)!;
    expect(hidesForProject(m, b)).toBe(true);
    expect(hidesForProject(m, { ...b, stage: 'built' })).toBe(false);
    m.project.value = null;
    expect(hidesForProject(m, b)).toBe(false);
  });
});

describe('a work day', () => {
  const frame = (): Float32Array => {
    const m = mirror();
    const p = m.project.value!;
    return frameOf([
      [p.x - 1.2, p.z + 0.5],
      [p.x - 1.0, p.z + 1.5],
      [p.x + 0.5, p.z - 1.2],
      [p.x + 1.0, p.z - 1.0],
      [p.x - 30, p.z - 30],
    ]);
  };

  it('opens at 09:00 and closes at 16:00', () => {
    expect(workWindow(8.9)).toBe(false);
    expect(workWindow(9)).toBe(true);
    expect(workWindow(15.9)).toBe(true);
    expect(workWindow(16)).toBe(false);
  });

  it('puts the volunteers standing round the site to work, and no more than came', () => {
    const m = mirror(3);
    const out = new Map<number, CrewPlan>();
    planCrew(m, frame(), at(12), out);
    expect(out.size).toBe(3);
    expect(out.has(1004)).toBe(false);
    resetProjectPoses();
    const more = new Map<number, CrewPlan>();
    planCrew(mirror(10), frame(), at(12), more);
    // Four stand within reach; the far one never joins.
    expect(more.size).toBe(4);
    expect(CREW_REACH).toBeGreaterThan(2);
  });

  it('does nothing before 09:00, after 16:00, on another day or with nobody come', () => {
    const f = frame();
    const out = new Map<number, CrewPlan>();
    for (const t of [at(8.5), at(16.5), at(12, DAY + 1), at(12, DAY - 1)]) {
      planCrew(mirror(3), f, t, out);
      expect(out.size).toBe(0);
    }
    planCrew(mirror(0), f, at(12), out);
    expect(out.size).toBe(0);
    const m = mirror(3);
    m.project.value = null;
    planCrew(m, f, at(12), out);
    expect(out.size).toBe(0);
  });

  it('gives both players the same crew and jobs, and changes jobs by the half hour', () => {
    const a = new Map<number, CrewPlan>();
    const b = new Map<number, CrewPlan>();
    planCrew(mirror(4), frame(), at(11), a);
    planCrew(mirror(4), frame(), at(11), b);
    expect([...a.values()].map((c) => [c.id, c.job, c.offset])).toEqual(
      [...b.values()].map((c) => [c.id, c.job, c.offset]),
    );
    const jobs = new Set<string>();
    for (let id = 1000; id < 1040; id++)
      for (let slot = 0; slot < 6; slot++) jobs.add(jobFor(id, slot, true));
    expect([...jobs].sort()).toEqual(['hammer', 'plane', 'plank', 'post']);
    // Nobody is sent to carry a plank from where there is no room to walk.
    for (let id = 0; id < 100; id++) expect(jobFor(id, 3, false)).not.toBe('plank');
  });

  it('poses each job: a hammer, a plank on the walk, a board planed, a post held', () => {
    const base = { id: 1, tx: 10, tz: 10, reach: 1, offset: 0 };
    const hammer = crewPose({ ...base, job: 'hammer' }, 8, 10, 3);
    expect(hammer).toMatchObject({ motion: AgentAnim.work, kind: 0, prop: 'hammer' });
    const plane = crewPose({ ...base, job: 'plane' }, 8, 10, 3);
    expect(plane).toMatchObject({ motion: AgentAnim.work, kind: 3 });
    expect(plane.prop).toBeUndefined();
    expect(crewPose({ ...base, job: 'post' }, 8, 10, 3)).toMatchObject({ motion: MOTION.hold });
    // A carrier walks out with the plank, sets it down, and comes back with empty hands.
    const out = crewPose({ ...base, job: 'plank' }, 8, 10, 0.5);
    expect(out).toMatchObject({ motion: AgentAnim.walk, prop: 'plank' });
    expect(out.x).toBeGreaterThan(8);
    const set = crewPose({ ...base, job: 'plank' }, 8, 10, 1 / 0.6 + 0.2);
    expect(set).toMatchObject({ motion: MOTION.hold, prop: 'plank' });
    const back = crewPose({ ...base, job: 'plank' }, 8, 10, 1 / 0.6 + 0.8 + 0.5);
    expect(back.motion).toBe(AgentAnim.walk);
    expect(back.prop).toBeUndefined();
    // Always on the ground between where they stand and the site.
    for (let t = 0; t < 8; t += 0.1) {
      const p = crewPose({ ...base, job: 'plank' }, 8, 10, t);
      expect(p.x).toBeGreaterThanOrEqual(8 - 1e-9);
      expect(p.x).toBeLessThanOrEqual(9 + 1e-9);
    }
  });

  it('is asked after the festival and the moments, before the doings', () => {
    const ids = POSE_ORDER.map((p) => p.id);
    expect(ids.indexOf('projects')).toBeGreaterThan(ids.indexOf('festival'));
    expect(ids.indexOf('projects')).toBeGreaterThan(ids.indexOf('moments'));
    expect(ids.indexOf('projects')).toBeLessThan(ids.indexOf('doings'));
    expect(projectPoses.priority).toBe(15);
  });

  it('poses a volunteer through the provider and leaves everyone else alone', () => {
    const m = mirror(2);
    const sim = frame();
    m.agents.latest = sim;
    const f: PoseFrame = { mirror: m, now: 5, outdoors: new Set() };
    // The provider reads the Mirror's own tick (the doings' debug hour aside).
    m.tick.value = at(11);
    expect(projectPoses.frame(f)).toBe(true);
    const crew = [...crewState().keys()];
    expect(crew.length).toBe(2);
    for (const id of crew) expect(projectPoses.pose(id, 0, 0, f)).not.toBeNull();
    expect(projectPoses.pose(1004, 0, 0, f)).toBeNull();
    expect(projectPoses.pose(7, 0, 0, f)).toBeNull();
  });
});
