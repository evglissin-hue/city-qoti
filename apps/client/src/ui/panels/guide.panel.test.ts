// @vitest-environment happy-dom
// P8A: the guide on screen against the mock lists: the welcome opens once and holds the founder's
// clock in the first hour, the card lists the seat's own lens with the partner's under it, notes
// page, a fresh tick says so, and the card folds.
import { content } from '@qoti/content';
import { type Command, type GuideView, type Lens } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Session } from '../../app/session';
import type { ToolContext } from '../../input/context';
import { ToolManager } from '../../input/manager';
import type { RenderApi } from '../../render/api';
import { pointTargets } from '../guide';
import { mockGuide } from '../mocks/seasons';
import { mockSession } from '../mocks/session';
import { mount, settle, type Mounted } from '../test/dom';
import { Toolbar } from '../Toolbar';
import { GuidePanel } from './Guide';

let view: Mounted | null = null;
let tools: ToolManager | null = null;
beforeEach(() => localStorage.clear());
afterEach(() => {
  view?.unmount();
  view = null;
  tools?.dispose();
  tools = null;
});

/** A mock session with the real tools on a stub renderer (as toolbar.test.ts does). */
function withTools(session: Session): Session {
  const render = {
    pickTile: () => null,
    pickEntity: () => null,
    setGhost: () => {},
    setOverlay: () => {},
    setPresence: () => {},
    ping: () => {},
    focus: () => {},
    setQuality: () => {},
  } as RenderApi;
  const ctx: ToolContext = {
    mirror: session.mirror,
    render,
    camera: { panByPixels: () => {} } as unknown as ToolContext['camera'],
    seat: 0,
    submit: (cmd) => session.submit(cmd),
    ui: {
      toast: () => {},
      confirm: () => Promise.resolve(true),
      prompt: () => Promise.resolve(null),
      select: (sel) => (session.ui.selection.value = sel),
      lens: () => session.ui.lens.value,
    },
  };
  tools = new ToolManager(ctx, render, document.createElement('canvas'), {
    pointer: () => {},
    globalKey: () => false,
  });
  (session as { tools: ToolManager }).tools = tools;
  return session;
}

const speeds = (submitted: Command[]) =>
  submitted
    .filter((c): c is Extract<Command, { t: 'time.setSpeed' }> => c.t === 'time.setSpeed')
    .map((c) => c.speed);

function session(seat: 0 | 1 = 0, g: GuideView = mockGuide, tick = 40, speed = 1) {
  const out = mockSession(undefined, seat);
  const m = out.session.mirror;
  m.guide.value = g;
  m.tick.value = tick;
  m.clock.value = { ...m.clock.value, tick, speed: speed as 0 };
  return out;
}

describe('the guide on screen', () => {
  it('opens the welcome once, holding the founder clock until it is put away', async () => {
    const { session: s, submitted } = session(0);
    view = await mount(h(GuidePanel, { session: s }));
    expect(view.get('guide-letter').getAttribute('data-step')).toBe('welcome');
    expect(speeds(submitted)).toEqual([0]);
    s.mirror.clock.value = { ...s.mirror.clock.value, speed: 0 };
    view.unmount();
    view = await mount(h(GuidePanel, { session: s }));
    expect(view.get('guide-letter-close').textContent).toBe('Start the day');
    await view.click('guide-letter-close');
    expect(speeds(submitted)).toEqual([0, 1]);
    expect(view.find('guide-letter')).toBeNull();
    // Read once per browser and valley.
    view.unmount();
    view = await mount(h(GuidePanel, { session: mockSession(undefined, 0).session }));
    expect(view.find('guide-letter')).toBeNull();
  });

  it('leaves the clock be for the partner, after the first hour, or at another speed', async () => {
    for (const [seat, tick, speed] of [
      [1, 40, 1],
      [0, 400, 1],
      [0, 40, 3],
    ] as const) {
      localStorage.clear();
      const { session: s, submitted } = session(seat, mockGuide, tick, speed);
      view = await mount(h(GuidePanel, { session: s }));
      expect(view.get('guide-letter-close').textContent).toBe('Back to it');
      await view.click('guide-letter-close');
      expect(speeds(submitted), `${seat} ${tick} ${speed}`).toEqual([]);
      view.unmount();
      view = null;
    }
  });

  it("lists the seat's lens, the partner's under it, and pages the notes", async () => {
    const { session: s } = session(1);
    view = await mount(h(GuidePanel, { session: s }));
    await view.click('guide-letter-close');
    s.ui.lens.value = 'ledger';
    await settle();
    const card = view.get('guide-card');
    expect(card.getAttribute('data-lens')).toBe('ledger');
    expect(view.get('guide-task-lane-to-gate').getAttribute('data-done')).toBe('true');
    expect(view.find('guide-task-first-flowers')).toBeNull();
    // The next open task shows its hint in full with Show me and Why.
    expect(view.get('guide-hint').textContent).toContain('Homes zoned');
    expect(view.find('guide-show')).not.toBeNull();
    expect(view.get('guide-count').textContent).toBe('1 of 6');
    expect(view.get('guide-partner').textContent).toContain("The Hearth's list: 1 of 6");
    // A tick lands: one quiet line says so.
    expect(view.get('guide-ticked').textContent).toContain('Take the lane to work');
    await view.click('guide-partner');
    expect(view.get('guide-task-first-flowers').getAttribute('data-done')).toBe('false');
    // Why opens the note, paged from the welcome.
    await view.click('guide-why');
    expect(view.get('guide-letter').getAttribute('data-step')).toBe('first-homes');
    expect(view.get('guide-page').textContent).toBe('Note 3 of 7');
    await view.click('guide-prev');
    expect(view.get('guide-letter').getAttribute('data-step')).toBe('lane-to-gate');
    await view.click('guide-letter-close');
    // Folds to a pill, and remembers it.
    await view.click('guide-fold');
    expect(view.get('guide-fold').textContent).toBe('First days 1/6');
    view.unmount();
    view = await mount(h(GuidePanel, { session: s }));
    expect(view.get('guide-fold').textContent).toBe('First days 1/6');
  });
});

describe('Show me finds something on screen', () => {
  it('for every task with a tool, from either lens, a button on the toolbar', async () => {
    const s = withTools(mockSession().session);
    view = await mount(h(Toolbar, { session: s }));
    for (const step of content.guide.steps.filter((x) => x.point?.tool)) {
      for (const lens of ['hearth', 'ledger'] as Lens[]) {
        s.ui.lens.value = lens;
        await settle();
        const targets = pointTargets(
          { lens: step.lens, point: { tool: step.point!.tool! } },
          { lens, panel: null, overlay: null, tool: null, overlayListOpen: false },
        );
        const found = targets.find((id) => view!.find(id));
        expect(found, `${step.id} from the ${lens}`).toBeTruthy();
        // In the task's own lens it is never the lens switch that is outlined.
        if (step.lens === lens) expect(found, `${step.id} in its lens`).not.toMatch(/^lens-/);
      }
    }
  });
});
