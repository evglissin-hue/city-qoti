// @vitest-environment happy-dom
// The first days on screen, over real new valleys: the welcome is a postcard and holds the founder's clock, the card
// says what is wanted in the words of whoever wants it, where it goes and which button it is come later or to whoever
// asks, following what it points at always ends with the right thing in hand, the day's card lies there while it has
// nothing to ask, and the whole list, the reasons and the partner's list are there for whoever wants them.
import { content } from '@qoti/content';
import {
  buildView,
  LEAN_IDS,
  TICKS_PER_HOUR,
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
import { firstMorning } from '../firstDays/byTheCard';
import { coachNow } from '../firstDays/coach';
import { CHALK_AFTER, POINT_AFTER } from '../firstDays/ladder';
import { QUIET_AFTER } from '../firstDays/quiet';
import { handsOf } from '../firstDays/StepCard';
import { topGroundLayer } from '../groundHighlight';
import { guideList } from '../guide';
import { mockSession } from '../mocks/session';
import { mockCard } from '../mocks/table';
import { TableCard } from '../table/TableCard';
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
  vi.useRealTimers();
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

/**
 * A new valley of a kind as its two families come in at the gate, a founder or a pair at the table, with the real tools
 * on a stub renderer.
 */
function valley(o: { lean?: LeanId; me?: 0 | 1; pair?: boolean; tick?: number; speed?: number } = {}) {
  const { state } = firstMorning(o.lean, 'willow', { townName: 'Puddleby' });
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

/** What one of the two families of this kind of valley says as it comes in. */
const asked = (kind: string, lens: Lens) => content.guide.asks![kind]![lens][0]!;
const coachOf = (id: string) => content.guide.steps.find((s) => s.id === id)!.coach!;

/** Lets so many ms go by, and everything that was waiting for them. */
async function wait(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
}
const faked = () =>
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'], shouldAdvanceTime: true });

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
    expect(view!.get('guide-card').getAttribute('data-step')).toBe('first-wish');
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

  const card = () => view!.get('guide-card');
  const turn = () => ['data-step', 'data-turn', 'data-rung'].map((k) => card().getAttribute(k));

  it('says what is wanted in the words of whoever wants it, and nothing of how', async () => {
    const { session } = await started({ lean: 'river' });
    const ask = asked('river', 'hearth');
    const who = session.mirror.guide.value!.asks![0]!;
    expect(turn()).toEqual(['first-wish', 'take', '0']);
    expect(view!.get('guide-step-first-wish').textContent).toContain(ask.title.replace('{name}', who.name));
    expect(view!.get('guide-said').textContent).toBe(ask.said);
    expect(view!.get('guide-said').querySelector('svg')).toBeTruthy();
    expect(view!.find('guide-say')).toBeNull();
    expect(view!.find('guide-along')).toBeNull();
    expect(view!.get('guide-count').textContent).toBe('0 of 8');
    expect(view!.root.querySelectorAll('.guide-step')).toHaveLength(1);
    // Nothing chalked out, nothing pointed at; and they say it themselves, over their own head.
    expect(topGroundLayer(session)).toBeNull();
    expect(view!.root.querySelector('.guide-layer')).toBeNull();
    expect(session.ui.voice.value).toMatchObject({ id: who.residentId, name: who.name, line: ask.said });
  });

  it('chalks out where after a while, and points at the button a while after that', async () => {
    faked();
    const { session, calls } = await started({ lean: 'river' });
    await wait(CHALK_AFTER - 500);
    expect(turn()[2]).toBe('0');
    await wait(600);
    expect(turn()[2]).toBe('1');
    expect(topGroundLayer(session)).toBe('chalk');
    const lit = calls.filter((c) => c.method === 'highlight').at(-1)!.args[0] as {
      tiles: unknown[];
      lit: boolean;
    };
    expect(lit.lit).toBe(true);
    expect(view!.get('guide-along').getAttribute('data-paces')).toBe(String(lit.tiles.length));
    expect(view!.find('guide-say')).toBeNull();
    await wait(POINT_AFTER - CHALK_AFTER);
    expect(turn()[2]).toBe('2');
    // Their own words stay, with the surveyor's under them.
    expect(view!.get('guide-said')).toBeTruthy();
    expect(view!.get('guide-say').textContent).toBe(coachOf('river-path').take);
    // The chalk goes with the card.
    view!.unmount();
    view = null;
    await settle();
    expect(topGroundLayer(session)).toBeNull();
  });

  it('begins the wait again with every step further, and never takes back what it has shown', async () => {
    faked();
    const { session } = await started({ lean: 'river' });
    await wait(CHALK_AFTER - 2_000);
    session.ui.lens.value = 'hearth';
    session.tools!.select('path');
    await settle();
    expect(turn()).toEqual(['first-wish', 'use', '0']);
    await wait(CHALK_AFTER - 2_000);
    expect(turn()[2]).toBe('0');
    await wait(2_500);
    expect(turn()[2]).toBe('1');
    session.tools!.putAway();
    await settle();
    expect(turn()).toEqual(['first-wish', 'take', '1']);
  });

  it('lets whoever is busy with something else be, for as long as they are', async () => {
    faked();
    const { session } = await started({ lean: 'river' });
    session.tools!.select('erase');
    await settle();
    await wait(2 * POINT_AFTER);
    expect(turn()[2]).toBe('0');
    session.tools!.putAway();
    await settle();
    await wait(CHALK_AFTER + 100);
    expect(turn()[2]).toBe('1');
  });

  it('shows all of it at once to whoever asks, and takes the thing up in the lens it lives in', async () => {
    const { session } = await started({ lean: 'works', pair: true, me: 1 });
    session.ui.lens.value = 'hearth';
    await settle();
    expect(turn()).toEqual(['works-quarry', 'take', '0']);
    expect(view!.get('guide-said').textContent).toBe(asked('works', 'ledger').said);
    await view!.click('guide-show');
    expect(session.ui.lens.value).toBe('ledger');
    expect(session.tools!.active.value).toBe('building');
    expect(session.tools!.tool('building')!.variant!.value).toBe('quarry');
    expect(turn()).toEqual(['works-quarry', 'use', '2']);
    expect(view!.get('guide-say').textContent).toBe(coachOf('works-quarry').use);
    expect(topGroundLayer(session)).toBe('chalk');
  });

  it('puts what the surveyor wants in a line of his own, which makes way for how it is done', async () => {
    const { session } = await started({ lean: 'garden' });
    const m = session.mirror;
    m.guide.value = { ...tick(m.guide.value!, 'first-wish', 'lane-to-gate'), fresh: [] };
    await settle();
    expect(turn()).toEqual(['garden-flowers', 'take', '0']);
    expect(view!.find('guide-said')).toBeNull();
    expect(view!.get('guide-say').textContent).toBe(coachOf('garden-flowers').want);
    expect(view!.get('guide-along').textContent).toBe('0 of 6');
    await view!.click('guide-show');
    expect(session.tools!.active.value).toBe('flowers');
    expect(view!.get('guide-say').textContent).toBe(coachOf('garden-flowers').use);
  });

  it('has whoever asked say what they make of it, and goes on to the next by itself', async () => {
    faked();
    const { session } = await started({ lean: 'garden' });
    const m = session.mirror;
    const g = m.guide.value!;
    const [one, two] = g.asks!;
    m.guide.value = { ...tick(g, 'first-wish'), asks: [{ ...one!, at: [60, 60] }, two!] };
    await settle();
    expect(card().getAttribute('data-turn')).toBe('ticked');
    expect(view!.get('guide-ticked').textContent).toContain(one!.name);
    // (Nobody is in sight of a stub renderer, so it is the card that says it.)
    expect(view!.get('guide-said').textContent).toBe(asked('garden', 'hearth').thanks);
    expect(session.ui.voice.value).toMatchObject({ id: one!.residentId, line: one!.thanks });
    expect(session.ui.voice.value!.take).toBeUndefined();
    expect(topGroundLayer(session)).toBeNull();
    await wait(3_700);
    expect(turn()).toEqual(['lane-to-gate', 'take', '0']);
    expect(view!.get('guide-said').textContent).toBe(asked('garden', 'ledger').said);
    expect(view!.get('guide-count').textContent).toBe('1 of 9');
    // The thanks wait until somebody has seen them said, and then the other one speaks.
    await wait(5_000);
    expect(session.ui.voice.value).toMatchObject({ id: one!.residentId, line: one!.thanks });
    session.ui.voice.value!.heard!();
    await settle();
    expect(session.ui.voice.value).toMatchObject({ id: two!.residentId, line: two!.said });
    // One of the surveyor's own is ticked with a word of his.
    m.guide.value = tick(m.guide.value, 'garden-flowers');
    await settle();
    expect(view!.get('guide-ticked').textContent).toContain('Plant six beds of flowers');
    expect(view!.get('guide-ticked').textContent).toContain(content.guide.ticked![1]);
  });

  it('keeps the whole list behind a fold, and the reasons for whoever asks', async () => {
    const { session } = await started({ lean: 'shrine' });
    const m = session.mirror;
    m.guide.value = { ...tick(m.guide.value!, 'first-wish'), fresh: [] };
    await settle();
    expect(view!.find('guide-task-shrine-light')).toBeNull();
    await view!.click('guide-list');
    const rows = [...view!.root.querySelectorAll('[data-testid^="guide-task-"]')].map((r) =>
      r.getAttribute('data-testid')!.slice('guide-task-'.length),
    );
    // (The path up to it is what the first family asked for, so the surveyor does not ask for it again.)
    expect(rows).toEqual(
      content.guide.lists!.shrine!.filter((id) => id !== 'together' && id !== 'shrine-path'),
    );
    expect(view!.get('guide-task-first-wish').getAttribute('data-done')).toBe('true');
    // Any open one can be taken first.
    await view!.click('guide-task-shrine-seat');
    expect(view!.get('guide-card').getAttribute('data-step')).toBe('shrine-seat');
    // Why opens one note, not a pile of them.
    await view!.click('guide-why');
    expect(view!.get('guide-letter').getAttribute('data-step')).toBe('shrine-seat');
    expect(view!.get('guide-letter').textContent).toContain('Dear Ada,');
    expect(view!.find('guide-card')).toBeNull();
    await view!.click('guide-letter-close');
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
      // Ten between them, less the bench somebody has asked for, and two for both.
      const [one, two] = session.mirror.guide.value!.asks!;
      expect(view!.get('guide-count').textContent).toBe(me ? '0 of 7' : '0 of 6');
      expect(view!.get('guide-partner').textContent).toBe(
        me ? `Ada: A bench for ${one!.name}0 of 6` : `Bo: Work for ${two!.name}0 of 7`,
      );
      await view!.click('guide-partner');
      const theirs = me ? 'guide-task-first-flowers' : 'guide-task-farmland';
      expect(view!.get(theirs).getAttribute('data-done')).toBe('false');
      view!.unmount();
      localStorage.clear();
    }
    expect(steps).toEqual(['first-wish', 'first-wish', 'lane-to-gate', 'lane-to-gate']);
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
      expect(view!.get('guide-card').getAttribute('data-step')).toBe('first-wish');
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

  /** A plain valley with nothing left to do but wait for a fishery to go up. */
  const waiting = async (speed = 1) => {
    const out = await started({ lean: 'plain' });
    const m = out.session.mirror;
    const ids = content.guide.lists!.plain!.filter((id) => id !== 'food-in-store');
    m.guide.value = { ...tick(m.guide.value!, ...ids), fresh: [] };
    const b = [...m.buildings.values()][0]!;
    m.buildings.set(9001, { ...b, id: 9001, def: 'fishery', stage: 'construction' });
    m.clock.value = { ...m.clock.value, speed: speed as 0 };
    m.villageRevision.value++;
    await settle();
    return out;
  };

  it('says why nothing is happening, once the clock is stopped and only time is wanted', async () => {
    const { session } = await waiting(0);
    expect(card().getAttribute('data-turn')).toBe('wait');
    expect(view!.get('guide-say').textContent).toBe(coachOf('food-in-store').wait);
    expect(view!.get('guide-paused')).toBeTruthy();
    session.mirror.clock.value = { ...session.mirror.clock.value, speed: 1 };
    await settle();
    expect(view!.find('guide-paused')).toBeNull();
  });

  it('makes room for the day’s card while it waits, and takes the corner back when it wants something', async () => {
    faked();
    const { session } = await waiting();
    const m = session.mirror;
    view!.unmount();
    view = await mount(h('div', null, h(GuidePanel, { session }), h(TableCard, { session })));
    const face = () => view!.get('table-card').getAttribute('data-face');
    // No card, nothing to make room for.
    m.table.value = null;
    await wait(QUIET_AFTER + 100);
    expect(face()).toBe('guide');
    m.table.value = mockCard;
    await settle();
    await wait(QUIET_AFTER + 100);
    expect(view.root.querySelectorAll('.table-corner')).toHaveLength(1);
    expect(face()).toBe('asks');
    expect(view.find('guide-card')).toBeNull();
    const line = view.get('card-first-days').textContent;
    expect(line).toContain('First days 8/9');
    expect(line).toContain('Put by three days of food');
    // Somebody stops the clock: the card stays where it is.
    m.clock.value = { ...m.clock.value, speed: 0 };
    await settle();
    expect(face()).toBe('asks');
    // The list is one click away, and the card is back when it is shut.
    await view.click('card-first-days');
    expect(face()).toBe('guide');
    expect(view.get('guide-task-food-in-store')).toBeTruthy();
    m.clock.value = { ...m.clock.value, speed: 1 };
    await view.click('guide-list');
    await wait(QUIET_AFTER + 100);
    expect(face()).toBe('asks');
    // The fishery comes to nothing, and there is something to do again: at once.
    m.buildings.delete(9001);
    m.villageRevision.value++;
    await settle();
    expect(view.root.querySelectorAll('.table-corner')).toHaveLength(1);
    expect(face()).toBe('guide');
    expect(card().getAttribute('data-turn')).toBe('take');
  });

  it('offers the first evening to whoever has their hands free, and goes back to work after a while', async () => {
    faked();
    const { session } = await started();
    const m = session.mirror;
    const g = m.guide.value!;
    const [one, two] = g.asks!;
    m.guide.value = { ...tick(g, 'first-wish'), asks: [{ ...one!, at: [60, 60] }, two!], fresh: [] };
    const five = (17 - 6) * TICKS_PER_HOUR;
    m.tick.value = five - 10;
    m.villageRevision.value++;
    await settle();
    expect(card().getAttribute('data-step')).toBe('lane-to-gate');
    m.tick.value = five + 10;
    m.villageRevision.value++;
    await settle();
    expect(turn().slice(0, 2)).toEqual(['first-evening', 'go']);
    expect(view!.get('guide-say').textContent).toBe(coachOf('first-evening').use);
    expect(view!.get('guide-show').textContent).toBe(`Go along with ${one!.name}`);
    // With a tool in hand it is the job in hand.
    session.ui.lens.value = 'ledger';
    session.tools!.select('lane');
    await settle();
    expect(card().getAttribute('data-step')).toBe('lane-to-gate');
    session.tools!.putAway();
    await settle();
    expect(card().getAttribute('data-step')).toBe('first-evening');
    await wait(41_000);
    expect(card().getAttribute('data-step')).toBe('lane-to-gate');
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
