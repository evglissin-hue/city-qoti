// @vitest-environment happy-dom
// The first days on screen, over real new valleys: the welcome is a postcard and holds the founder's clock,
// the card asks for one thing at a time and goes on by itself, following what it points at always ends with the
// right thing in hand, and the whole list, the reasons and the partner's list are there for whoever asks.
import { content } from '@qoti/content';
import {
  buildView,
  createValley,
  defaultSettings,
  LEAN_IDS,
  type Command,
  type GuideView,
  type LeanId,
  type Lens,
  type SeatView,
} from '@qoti/sim';
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../app/session';
import type { ToolContext } from '../../input/context';
import { ToolManager } from '../../input/manager';
import type { RenderApi } from '../../render/api';
import { coachNow } from '../firstDays/coach';
import { handsOf } from '../firstDays/StepCard';
import { topGroundLayer } from '../groundHighlight';
import { guideList } from '../guide';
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

const seat = (n: 0 | 1, name: string): SeatView => ({
  seat: n,
  name,
  color: 0xd9a441,
  lens: n ? 'ledger' : 'hearth',
  connected: true,
  desiredSpeed: 1,
  lastSeenTick: 0,
});

/** A new valley of a kind, a founder or a pair at the table, with the real tools on a stub renderer. */
function valley(o: { lean?: LeanId; me?: 0 | 1; pair?: boolean; tick?: number; speed?: number } = {}) {
  const state = createValley('willow', {
    ...defaultSettings(),
    mode: 'standard',
    guide: true,
    townName: 'Puddleby',
    ...(o.lean && { lean: o.lean }),
  });
  const seats = o.pair ? [seat(0, 'Ada'), seat(1, 'Bo')] : [seat(0, 'Ada')];
  const out = mockSession({ ...buildView(state), seats }, o.me ?? 0);
  const { session } = out;
  if (o.pair) (session.target as { mode: string }).mode = 'online';
  const m = session.mirror;
  const tick = o.tick ?? 40;
  m.tick.value = tick;
  m.clock.value = { ...m.clock.value, tick, speed: (o.speed ?? 1) as 0 };
  const render = {
    ...session.render,
    pickTile: () => null,
    pickEntity: () => null,
    setGhost: () => {},
    setPresence: () => {},
    ping: () => {},
    setQuality: () => {},
  } as unknown as RenderApi;
  const ctx: ToolContext = {
    mirror: m,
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
  tools?.dispose();
  tools = new ToolManager(ctx, render, document.createElement('canvas'), {
    pointer: () => {},
    globalKey: () => false,
  });
  (session as { tools: ToolManager }).tools = tools;
  return { ...out, state };
}

const speeds = (submitted: Command[]) =>
  submitted
    .filter((c): c is Extract<Command, { t: 'time.setSpeed' }> => c.t === 'time.setSpeed')
    .map((c) => c.speed);

/** The view after the simulation has ticked these. */
function tick(g: GuideView, ...ids: string[]): GuideView {
  const tasks = g.tasks!.map((t) => (ids.includes(t.id) ? { ...t, done: true } : t));
  return {
    ...g,
    tasks,
    step: tasks.filter((t) => t.done).length,
    fresh: ids,
    done: tasks.map((t) => t.done),
  };
}

const show = async (session: Session) => (view = await mount(h(GuidePanel, { session })));

describe('the welcome', () => {
  it('is a postcard that goes by the kind of valley, and holds the founder clock until it is put away', async () => {
    const { session, submitted } = valley({ lean: 'river' });
    await show(session);
    expect(view!.get('guide-welcome').textContent).toContain('Welcome to Puddleby');
    expect(view!.get('guide-hello').textContent).toBe(content.guide.hello!.river);
    // Nothing else: no letter over the valley, no list yet.
    expect(view!.find('guide-letter')).toBeNull();
    expect(view!.find('guide-card')).toBeNull();
    expect(speeds(submitted)).toEqual([0]);
    session.mirror.clock.value = { ...session.mirror.clock.value, speed: 0 };
    await view!.click('guide-start');
    expect(speeds(submitted)).toEqual([0, 1]);
    expect(view!.find('guide-welcome')).toBeNull();
    expect(view!.get('guide-card').getAttribute('data-step')).toBe('river-fishery');
    // Once per browser and valley.
    view!.unmount();
    await show(valley({ lean: 'river' }).session);
    expect(view!.find('guide-welcome')).toBeNull();
  });

  it('leaves the clock be for the partner, after the first hour, or at another speed', async () => {
    for (const [me, at, speed] of [
      [1, 40, 1],
      [0, 400, 1],
      [0, 40, 3],
    ] as const) {
      localStorage.clear();
      const { session, submitted } = valley({ pair: true, me, tick: at, speed });
      await show(session);
      await view!.click('guide-start');
      expect(speeds(submitted), `${me} ${at} ${speed}`).toEqual([]);
      view!.unmount();
      view = null;
    }
  });

  it('lets whoever knows the way go their own, and begins by itself for whoever just begins', async () => {
    const known = valley();
    await show(known.session);
    known.session.mirror.clock.value = { ...known.session.mirror.clock.value, speed: 0 };
    await view!.click('guide-skip');
    expect(known.submitted).toContainEqual({ t: 'guide.setHidden', on: true });
    expect(speeds(known.submitted)).toEqual([0, 1]);
    view!.unmount();
    localStorage.clear();
    const begun = valley();
    await show(begun.session);
    begun.session.tools!.select('path');
    await settle();
    expect(view!.find('guide-welcome')).toBeNull();
    expect(view!.get('guide-card')).toBeTruthy();
  });
});

describe('the card', () => {
  const started = async (o: Parameters<typeof valley>[0] = {}) => {
    const out = valley(o);
    await show(out.session);
    await view!.click('guide-start');
    return out;
  };

  it('asks for one thing, in the words for what is in hand, and chalks out where', async () => {
    const { session, calls } = await started({ lean: 'garden' });
    const say = content.guide.steps.find((s) => s.id === 'garden-flowers')!.coach!;
    const card = () => view!.get('guide-card');
    expect([card().getAttribute('data-step'), card().getAttribute('data-turn')]).toEqual([
      'garden-flowers',
      'take',
    ]);
    expect(view!.get('guide-say').textContent).toBe(say.take);
    expect(view!.get('guide-count').textContent).toBe('0 of 9');
    expect(view!.get('guide-along').textContent).toBe('0 of 6');
    expect(view!.root.querySelectorAll('.guide-step')).toHaveLength(1);
    expect(topGroundLayer(session)).toBe('chalk');
    const lit = calls.filter((c) => c.method === 'highlight').at(-1)!.args[0] as {
      tiles: unknown[];
      lit: boolean;
    };
    expect(lit.tiles).toHaveLength(6);
    expect(lit.lit).toBe(true);
    // Up with the tool, and the sentence is about using it.
    await view!.click('guide-show');
    expect(session.tools!.active.value).toBe('flowers');
    expect(card().getAttribute('data-turn')).toBe('use');
    expect(view!.get('guide-say').textContent).toBe(say.use);
    // The chalk goes with the card.
    view!.unmount();
    view = null;
    await settle();
    expect(topGroundLayer(session)).toBeNull();
  });

  it('takes the right thing up in the lens it lives in, for whoever asks to be taken there', async () => {
    const { session } = await started({ lean: 'works' });
    expect(session.ui.lens.value).toBe('hearth');
    await view!.click('guide-show');
    expect(session.ui.lens.value).toBe('ledger');
    expect(session.tools!.active.value).toBe('building');
    expect(session.tools!.tool('building')!.variant!.value).toBe('quarry');
    expect(view!.get('guide-card').getAttribute('data-turn')).toBe('use');
  });

  it('says a word when one is ticked, and goes on to the next by itself', async () => {
    const { session } = await started({ lean: 'garden' });
    const m = session.mirror;
    m.guide.value = tick(m.guide.value!, 'garden-flowers');
    await settle();
    expect(view!.get('guide-card').getAttribute('data-turn')).toBe('ticked');
    expect(view!.get('guide-ticked').textContent).toContain('Plant six beds of flowers');
    expect(view!.get('guide-ticked').textContent).toContain(content.guide.ticked![0]);
    expect(topGroundLayer(session)).toBeNull();
    await new Promise((r) => setTimeout(r, 3700));
    await settle();
    expect(view!.get('guide-card').getAttribute('data-step')).toBe('lane-to-gate');
    expect(view!.get('guide-count').textContent).toBe('1 of 9');
  });

  it('keeps the whole list behind a fold, and the reasons for whoever asks', async () => {
    const { session } = await started({ lean: 'shrine' });
    const m = session.mirror;
    m.guide.value = { ...tick(m.guide.value!, 'shrine-path'), fresh: [] };
    await settle();
    expect(view!.find('guide-task-shrine-light')).toBeNull();
    await view!.click('guide-list');
    const rows = [...view!.root.querySelectorAll('[data-testid^="guide-task-"]')].map((r) =>
      r.getAttribute('data-testid')!.slice('guide-task-'.length),
    );
    expect(rows).toEqual(content.guide.lists!.shrine!.filter((id) => id !== 'together'));
    expect(view!.get('guide-task-shrine-path').getAttribute('data-done')).toBe('true');
    // Any open one can be taken first.
    await view!.click('guide-task-shrine-seat');
    expect(view!.get('guide-card').getAttribute('data-step')).toBe('shrine-seat');
    // Why opens one note, not a pile of them.
    await view!.click('guide-why');
    expect(view!.get('guide-letter').getAttribute('data-step')).toBe('shrine-seat');
    expect(view!.get('guide-letter').textContent).toContain('Dear Ada,');
    expect(view!.find('guide-card')).toBeNull();
    await view!.click('guide-letter-close');
    await view!.click('guide-list');
    await view!.click('guide-read');
    expect(view!.get('guide-letter').getAttribute('data-step')).toBe('welcome');
    await view!.click('guide-letter-close');
  });

  it('folds to a pill, and remembers it', async () => {
    const { session } = await started();
    await view!.click('guide-fold');
    expect(view!.get('guide-fold').textContent).toBe('First days 0/10');
    expect(topGroundLayer(session)).toBeNull();
    view!.unmount();
    await show(valley().session);
    expect(view!.get('guide-fold').textContent).toBe('First days 0/10');
  });

  it('gives each of a pair a half of it, whichever lens is up, and says what the other one is at', async () => {
    const steps = [];
    for (const me of [0, 1] as const) {
      const { session } = await started({ pair: true, me });
      for (const lens of ['hearth', 'ledger'] as Lens[]) {
        session.ui.lens.value = lens;
        await settle();
        steps.push(view!.get('guide-card').getAttribute('data-step'));
      }
      expect(view!.get('guide-count').textContent).toBe('0 of 6');
      expect(view!.get('guide-partner').textContent).toBe(
        me ? 'Ada: Lay a footpath0 of 6' : 'Bo: Take the lane to work0 of 6',
      );
      await view!.click('guide-partner');
      const theirs = me ? 'guide-task-first-flowers' : 'guide-task-farmland';
      expect(view!.get(theirs).getAttribute('data-done')).toBe('false');
      view!.unmount();
      localStorage.clear();
    }
    expect(steps).toEqual(['first-path', 'first-path', 'lane-to-gate', 'lane-to-gate']);
  });

  it('gives whoever is alone all of it, once the other one has been gone for a while', async () => {
    const { session } = await started({ pair: true, me: 0 });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    try {
      const seats = session.mirror.seats;
      const both = seats.value;
      const half = () => view!.get('guide-card').getAttribute('data-half');
      const leave = () => (seats.value = both.map((s) => (s.seat === 1 ? { ...s, connected: false } : s)));
      expect(half()).toBe('hearth');
      // A line that drops and comes back changes nothing.
      leave();
      await vi.advanceTimersByTimeAsync(20_000);
      await settle();
      expect(half()).toBe('hearth');
      seats.value = both;
      await vi.advanceTimersByTimeAsync(60_000);
      await settle();
      expect(half()).toBe('hearth');
      leave();
      await settle();
      await vi.advanceTimersByTimeAsync(60_000);
      await settle();
      expect(half()).toBe('all');
      expect(view!.find('guide-partner')).toBeNull();
      expect(view!.get('guide-card').getAttribute('data-step')).toBe('lane-to-gate');
    } finally {
      vi.useRealTimers();
    }
  });

  it('tells each of a pair which half is theirs before it begins', async () => {
    for (const me of [0, 1] as const) {
      await show(valley({ pair: true, me }).session);
      expect(view!.get('guide-half').textContent).toContain(me ? "the Ledger's" : "the Hearth's");
      view!.unmount();
    }
    await show(valley().session);
    expect(view!.find('guide-half')).toBeNull();
  });

  it('says why nothing is happening, once the clock is stopped and only time is wanted', async () => {
    const { session } = await started({ lean: 'plain' });
    const m = session.mirror;
    const ids = content.guide.lists!.plain!.filter((id) => id !== 'food-in-store');
    m.guide.value = { ...tick(m.guide.value!, ...ids), fresh: [] };
    // Somebody is building a fishery, and the clock is stopped.
    const b = [...m.buildings.values()][0]!;
    m.buildings.set(9001, { ...b, id: 9001, def: 'fishery', stage: 'construction' });
    m.clock.value = { ...m.clock.value, speed: 0 };
    m.villageRevision.value++;
    await settle();
    expect(view!.get('guide-card').getAttribute('data-turn')).toBe('wait');
    expect(view!.get('guide-paused')).toBeTruthy();
    m.clock.value = { ...m.clock.value, speed: 1 };
    await settle();
    expect(view!.find('guide-paused')).toBeNull();
  });
});

describe('following what it points at', () => {
  // From either lens, with nothing in hand, whatever is outlined is pressed, and then whatever is outlined next.
  for (const lean of [undefined, ...LEAN_IDS]) {
    it(`ends with the right thing in hand, for every task of this kind of valley: ${lean ?? 'ordinary'}`, async () => {
      const { session } = valley(lean ? { lean } : {});
      view = await mount(h(Toolbar, { session }));
      const m = session.mirror;
      const list = guideList(m.guide.value!);
      for (const task of list) {
        for (const lens of ['hearth', 'ledger'] as Lens[]) {
          session.tools!.putAway();
          session.ui.panel.value = null;
          session.ui.lens.value = lens;
          await settle();
          const presses: string[] = [];
          for (;;) {
            const { turn } = coachNow(m, [task], handsOf(session))!;
            if (turn.kind !== 'take') break;
            const id = turn.targets.find((t) => view!.find(t));
            expect(id, `${task.id} from the ${lens} after ${presses.join(', ') || 'nothing'}`).toBeTruthy();
            expect(presses.length, `${task.id} from the ${lens}: ${presses.join(', ')}`).toBeLessThan(5);
            presses.push(id!);
            await view.click(id!);
          }
        }
      }
    });
  }
});
