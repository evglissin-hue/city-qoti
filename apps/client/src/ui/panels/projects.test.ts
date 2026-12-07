// @vitest-environment happy-dom
// P7I: the Projects book in each of its states (locked, open, under way with materials short, ready to
// call, called, finished), the work-day words, the alert, and the finish card with its hook.
import { content } from '@qoti/content';
import {
  FESTIVAL,
  restDay,
  type BuildingView,
  type FinishedProjectView,
  type ProjectView,
  type ViewSnapshot,
} from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { projectsAfterUpdate } from '../../app/projectsHook';
import { createUiState } from '../state';
import { Mirror, type MirrorChange } from '../../state/mirror';
import { computeAlerts } from '../alerts';
import { mockBuildings } from '../mocks/hamlet';
import { mockSession, mockView } from '../mocks/session';
import { mockCharter } from '../mocks/village';
import { mount, type Mounted } from '../test/dom';
import { today } from '../seasons';
import { ProjectDonePanel, handsOf } from './ProjectDone';
import { ProjectsPanel, dayWord, giveUpLines, workDayLine, WORK_HOURS } from './Projects';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const VILLAGE = { ...mockCharter, rank: 'village' as const, next: 'town' as const };

/** The sign's site, with `needs` still to come (what the sim's view calls what is outstanding). */
function site(needs: [string, number][]): BuildingView {
  return {
    id: 800,
    def: 'village-sign',
    x: 50,
    z: 44,
    rot: 0,
    builtBy: 0,
    handmade: false,
    stage: 'construction',
    foundation: false,
    rt: {
      jobs: 0,
      workers: 0,
      present: 0,
      status: 0,
      condition: 100,
      paused: false,
      progress: 0.2,
      input: [],
      output: [],
      store: [],
      construction: { stage: 1, progress: 0.2, needs, delivered: [], priority: false },
    },
  };
}

function project(over: Partial<ProjectView> = {}): ProjectView {
  return {
    def: 'village-sign',
    siteId: 800,
    x: 50,
    z: 44,
    rot: 0,
    startedBy: 0,
    stage: 0,
    workDay: -1,
    calledBy: -1,
    volunteers: 0,
    ...over,
  };
}

function setup(over: Partial<ViewSnapshot> = {}) {
  const out = mockSession(mockView({ charter: VILLAGE, ...over }));
  return out;
}

describe('the Projects book', () => {
  it('names all four projects, each with its blurb and what it gives', async () => {
    const { session } = setup();
    view = await mount(h(ProjectsPanel, { session }));
    for (const def of content.projects) {
      const card = view.get(`project-${def.id}`);
      expect(card.textContent).toContain(def.name);
      expect(card.textContent).toContain(def.blurb);
      expect(card.textContent).toContain(def.gives);
    }
  });

  it('below Village rank says so, and offers no Start', async () => {
    const { session } = setup({ charter: { ...mockCharter, rank: 'hamlet' } });
    view = await mount(h(ProjectsPanel, { session }));
    for (const def of content.projects) {
      expect(view.get(`project-${def.id}`).dataset.status).toBe('rank');
      expect(view.get(`project-note-${def.id}`).textContent).toBe('At Village rank.');
      expect(view.find(`project-start-${def.id}`)).toBeNull();
    }
  });

  it('opens the sign first; the other three wait for it', async () => {
    const { session } = setup();
    view = await mount(h(ProjectsPanel, { session }));
    expect(view.get('project-village-sign').dataset.status).toBe('open');
    expect(view.get('project-village-sign').textContent).toContain('By the gate is traditional.');
    for (const id of ['barn-raising', 'bandstand', 'beacon']) {
      expect(view.get(`project-${id}`).dataset.status).toBe('waiting');
      expect(view.get(`project-note-${id}`).textContent).toContain('Waits for the village sign');
      expect(view.find(`project-start-${id}`)).toBeNull();
    }
  });

  it('Start takes the project to the placement tool and steps the book aside', async () => {
    const { session } = setup();
    const select = vi.fn();
    (session as { tools: unknown }).tools = { select };
    session.ui.panel.value = 'projects';
    view = await mount(h(ProjectsPanel, { session }));
    await view.click('project-start-village-sign');
    expect(select).toHaveBeenCalledWith('project', 'village-sign');
    expect(session.ui.panel.value).toBeNull();
  });

  it('after the sign is finished the other three open, and the sign is done', async () => {
    const { session } = setup({
      projectsDone: [{ def: 'village-sign', siteId: 800, tick: 5 }],
    });
    view = await mount(h(ProjectsPanel, { session }));
    expect(view.get('project-village-sign').dataset.status).toBe('done');
    for (const id of ['barn-raising', 'bandstand', 'beacon']) {
      expect(view.get(`project-${id}`).dataset.status).toBe('open');
      expect(view.find(`project-start-${id}`)).not.toBeNull();
    }
  });

  it('while one is under way the others wait their turn', async () => {
    const { session } = setup({
      projectsDone: [{ def: 'village-sign', siteId: 7, tick: 5 }],
      project: project({ def: 'bandstand', siteId: 801 }),
    });
    view = await mount(h(ProjectsPanel, { session }));
    expect(view.get('project-bandstand').dataset.status).toBe('underway');
    expect(view.get('project-beacon').dataset.status).toBe('busy');
    expect(view.get('project-note-beacon').textContent).toContain('One at a time');
  });

  it('under way with the materials short: the stacks, no work day to call', async () => {
    const { session, submitted } = setup({
      buildings: [...mockBuildings, site([['stone', 3]])],
      project: project(),
    });
    view = await mount(h(ProjectsPanel, { session }));
    expect(view.get('project-underway-village-sign')).toBeTruthy();
    expect(view.get('stage-0').textContent).toContain('1/4');
    expect(view.get('stage-1').textContent).toContain('6');
    expect(view.get('project-hearth').textContent).toContain('The Hearth calls the work days');
    const call = view.get('project-workday') as HTMLButtonElement;
    expect(call.disabled).toBe(true);
    expect(view.get('project-waiting').textContent).toContain('needs its materials first');
    await view.click(call);
    expect(submitted).toEqual([]);
  });

  it('with the materials in: names the day, what the town gives up, and sends the work day', async () => {
    const { session, submitted } = setup({
      buildings: [...mockBuildings, site([])],
      project: project(),
    });
    view = await mount(h(ProjectsPanel, { session }));
    const call = view.get('project-workday') as HTMLButtonElement;
    expect(call.disabled).toBe(false);
    expect(view.get('project-ready').textContent).toContain('tomorrow, 9 to 4');
    expect(view.get('project-giveup').textContent).toBe(
      'Volunteers come instead of going to work; no Food workplace loses more than half its hands.',
    );
    await view.click(call);
    expect(submitted).toEqual([{ t: 'project.workDay' }]);
  });

  it('a called day shows its day and keeps the button down', async () => {
    const m0 = new Mirror();
    m0.load(mockView());
    const now = today(m0.tick.value);
    const { session } = setup({
      buildings: [...mockBuildings, site([])],
      project: project({ workDay: now + 1, calledBy: 1 }),
    });
    view = await mount(h(ProjectsPanel, { session }));
    expect(view.get('project-called').textContent).toContain('Work day: tomorrow, 9 to 4.');
    expect(view.get('project-called').textContent).toContain('Called by Bo');
    expect((view.get('project-workday') as HTMLButtonElement).disabled).toBe(true);
  });

  it('Call it off asks first, then cancels', async () => {
    const { session, submitted } = setup({
      buildings: [...mockBuildings, site([['stone', 3]])],
      project: project(),
    });
    view = await mount(h(ProjectsPanel, { session }));
    await view.click('project-cancel');
    const dialog = session.ui.dialog.value;
    expect(dialog?.kind).toBe('confirm');
    expect(dialog?.kind === 'confirm' && dialog.text).toBe(
      'Call it off? What was delivered goes back to the stores.',
    );
    expect(submitted).toEqual([]);
    if (dialog?.kind === 'confirm') dialog.resolve(false);
    expect(submitted).toEqual([]);
    await view.click('project-cancel');
    const again = session.ui.dialog.value;
    if (again?.kind === 'confirm') again.resolve(true);
    expect(submitted).toEqual([{ t: 'project.cancel' }]);
  });

  it('slots in the workplaces that lose hands when the view names them', () => {
    const { session } = setup({ project: project() });
    const m = session.mirror;
    const named = { ...project(), losing: [[mockBuildings[0]!.id, 2]] } as ProjectView;
    const lines = giveUpLines(m, named);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("The day's hands come from:");
    expect(lines[1]).toContain('(2)');
  });
});

describe('the work day in words', () => {
  it('says today, tomorrow, or the date', () => {
    expect(dayWord(10, 10)).toBe('today');
    expect(dayWord(11, 10)).toBe('tomorrow');
    expect(dayWord(13, 10)).toMatch(/^[A-Z][a-z]+ \d+/);
  });

  it('keeps the hours as the sim does', () => {
    expect(WORK_HOURS).toBe('9 to 4');
  });

  it('skips the festival day when tomorrow is one', () => {
    // The festival is day 6 of its season, index 5: from the day before, the work day is the day after it.
    const before = FESTIVAL.day - 2;
    expect(restDay(before + 1)).toBe(true);
    expect(workDayLine(project(), before, 12)).toBe(
      `If called now, the work day falls on ${dayWord(before + 2, before)}, 9 to 4.`,
    );
    expect(workDayLine(project(), before, 12)).not.toContain('tomorrow');
  });

  it('counts the hands on the day itself, and only from 9 to 4', () => {
    const called = project({ workDay: 8, volunteers: 5 });
    expect(workDayLine(called, 7, 12)).toBe('Work day: tomorrow, 9 to 4.');
    expect(workDayLine(called, 8, 8)).toBe('Work day: today, 9 to 4.');
    expect(workDayLine(called, 8, 11)).toBe('Work day: today, 9 to 4. 5 pairs of hands have turned out.');
    expect(workDayLine({ ...called, volunteers: 1 }, 8, 11)).toContain('One pair of hands has turned out');
    expect(workDayLine({ ...called, volunteers: 0 }, 8, 11)).toContain('Nobody has turned out yet');
    expect(workDayLine(called, 8, 16)).toBe('Work day: today, 9 to 4.');
  });
});

describe('the alert', () => {
  it('says the materials are in while no day is called, in the Hearth, and clears when one is', () => {
    const ready = setup({ buildings: [...mockBuildings, site([])], project: project() });
    const alert = computeAlerts(ready.session.mirror, [], { seat: 0 }).find((a) =>
      a.key.startsWith('project-ready'),
    );
    expect(alert?.lens).toBe('hearth');
    expect(alert?.text).toBe('The materials for pegs and string are in. Call a work day.');
    expect(alert?.action).toEqual({ kind: 'panel', panel: 'projects' });

    const short = setup({ buildings: [...mockBuildings, site([['stone', 2]])], project: project() });
    expect(
      computeAlerts(short.session.mirror, [], { seat: 0 }).some((a) => a.key.startsWith('project-ready')),
    ).toBe(false);
    const called = setup({
      buildings: [...mockBuildings, site([])],
      project: project({ workDay: 9 }),
    });
    expect(
      computeAlerts(called.session.mirror, [], { seat: 0 }).some((a) => a.key.startsWith('project-ready')),
    ).toBe(false);
  });
});

describe('the finish card', () => {
  const done: FinishedProjectView = { def: 'village-sign', siteId: 800, tick: 99 };

  it('names the piece, the hands that raised it and what the town gets, and goes to look', async () => {
    const { session, calls } = setup({ buildings: [...mockBuildings, { ...site([]), stage: 'built' }] });
    session.ui.projectCard.value = done;
    view = await mount(h(ProjectDonePanel, { session }));
    const def = content.projectById.get('village-sign')!;
    expect(view.text()).toContain(def.name);
    expect(view.get('project-done-hands').textContent).toBe(
      `Built by ${handsOf('village-sign')} pairs of hands`,
    );
    expect(handsOf('village-sign')).toBe(10);
    expect(view.get('project-done-gives').textContent).toBe(def.gives);
    await view.click('project-done-look');
    expect(calls.find((c) => c.method === 'focus')).toBeTruthy();
    expect(session.ui.projectCard.value).toBeNull();
  });

  it('opens from a new finish, not from a valley that loads with some done', () => {
    const ui = createUiState();
    const mirror = { projectsDone: { value: [done] as FinishedProjectView[] } };
    const change = (full: boolean) => ({ full }) as MirrorChange;
    projectsAfterUpdate({ ui, mirror }, change(true));
    expect(ui.projectCard.value).toBeNull();
    mirror.projectsDone.value = [done, { def: 'beacon', siteId: 9, tick: 120 }];
    projectsAfterUpdate({ ui, mirror }, change(false));
    // The silent audio engine returns 0 seconds, so the card opens at once.
    expect(ui.projectCard.value?.def).toBe('beacon');
  });
});

describe('the hands so far (P7I, ProjectView.hands)', () => {
  it('reads the ask, and after a short-handed day the hands that came', async () => {
    const { handsLine } = await import('./Projects');
    expect(handsLine(8, undefined)).toBe('8 pairs of hands');
    expect(handsLine(8, 0)).toBe('8 pairs of hands');
    expect(handsLine(8, 5)).toBe('5 of 8 pairs of hands so far');
  });
});
