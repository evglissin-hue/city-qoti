// @vitest-environment happy-dom
// Something that takes two, as each of you meets it: a pin over the rope, a tag that says who would take the
// other end, the other end let down in front of whoever has not got hold of it, and then nothing on the
// screen but the act, with every key of the keyboard a rope.
import type { Duet, DuetsView, SeatView, WalkView } from '@qoti/sim';
import { h } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { duetStage, duetTag, startDuets } from '../../app/duet';
import type { Session } from '../../app/session';
import { mockSession, type MockSession } from '../mocks/session';
import { button, mount, settle, type Mounted } from '../test/dom';
import { DuetInvitation, DuetPanel, DuetStage } from './Duet';

let view: Mounted | null = null;
const off: (() => void)[] = [];
beforeEach(() => {
  duetStage.value = null;
  duetTag.value = null;
});
afterEach(() => {
  view?.unmount();
  view = null;
  for (const fn of off.splice(0)) fn();
});

const SEATS: SeatView[] = [
  { seat: 0, name: 'Ada', color: 0xd9822b, lens: 'hearth', connected: true },
  { seat: 1, name: 'Bo', color: 0x3f7fb5, lens: 'ledger', connected: true },
] as SeatView[];

const duet = (over: Partial<Duet> = {}): Duet => ({
  act: 'frame',
  tile: 9999,
  subject: 0,
  hands: [0, null],
  helper: 0,
  count: -1,
  turn: 0,
  beat: 0,
  beats: 8,
  missed: 0,
  call: -1,
  said: [null, null],
  struck: null,
  slack: 0,
  idle: 0,
  data: [0, 0, 36, 0],
  things: [0],
  ...over,
});

const acts = (over: Partial<DuetsView> = {}): DuetsView => ({
  now: null,
  over: null,
  ready: [['frame', 3, 9999, 0]],
  done: [],
  lender: { id: 12, name: 'Fern Pinchbeck' },
  ...over,
});

function sit(v: DuetsView, seat: 0 | 1 = 0, seats = SEATS, hour = 10): MockSession {
  const mock = mockSession(undefined, seat);
  const m = mock.session.mirror;
  m.seats.value = seats;
  m.clock.value = { ...m.clock.value, hour, speed: 1 };
  m.duets.value = v;
  return mock;
}

const panel = async (session: Session) => (view = await mount(h(DuetPanel, { session })));

describe('before', () => {
  it('is a pin over the rope, and a tag on it', async () => {
    const { session, submitted } = sit(acts());
    await panel(session);
    expect(view!.find('duet-tag')).toBeNull();
    await view!.click('duet-pin-frame');
    expect(view!.get('duet-tag').textContent).toContain('Raise the frame');
    expect(view!.text()).toContain('Bo will be told there is another end to it.');
    await view!.click('duet-take');
    await view!.click('duet-take-helped');
    expect(submitted).toEqual([
      { t: 'duet.begin', act: 'frame' },
      { t: 'duet.begin', act: 'frame', helper: true },
    ]);
  });

  it('offers a founder alone the one who would take the other end, and names nobody else', async () => {
    const { session } = sit(acts(), 0, SEATS.slice(0, 1));
    duetTag.value = 'frame';
    await panel(session);
    expect(view!.find('duet-take')).toBeNull();
    expect(view!.get('duet-take-helped').textContent).toBe('Take a rope');
    expect(view!.text()).toContain('Fern Pinchbeck will take the other end.');
    expect(view!.text()).not.toContain('Bo');
  });

  it('can wait for a partner who is away, or not', async () => {
    const { session } = sit(acts(), 0, [SEATS[0]!, { ...SEATS[1]!, connected: false }]);
    duetTag.value = 'frame';
    await panel(session);
    expect(view!.find('duet-take')).toBeNull();
    expect(view!.text()).toContain('Or it keeps till Bo is back.');
  });

  it('says when, at an hour nobody could do it', async () => {
    const { session } = sit(acts(), 0, SEATS, 23);
    duetTag.value = 'frame';
    await panel(session);
    expect(view!.find('duet-take')).toBeNull();
    expect(view!.find('duet-take-helped')).toBeNull();
    expect(view!.text()).toContain('Nobody raises a frame in the dark.');
    await view!.click('duet-later');
    expect(view!.find('duet-tag')).toBeNull();
  });
});

describe('with one hand on it', () => {
  it('lets whoever has it wait, ask somebody else, or let go', async () => {
    const { session, submitted } = sit(acts({ now: duet() }));
    await panel(session);
    expect(view!.get('duet-waiting').textContent).toContain('Bo has been told about the other.');
    await act(() => button(view!.root, 'Ask Fern Pinchbeck').click());
    await view!.click('duet-let-go');
    expect(submitted.map((c) => c.t)).toEqual(['duet.begin', 'duet.stop']);
  });

  it('is one press for the other, from wherever they are', async () => {
    const { session, submitted } = sit(acts({ now: duet() }), 1);
    await panel(session);
    expect(view!.get('duet-invite').textContent).toContain('Ada');
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(submitted).toEqual([{ t: 'duet.join' }]);
  });

  it('reaches whoever is out on the evening walk, who goes home from it first', async () => {
    const { session, submitted } = sit(acts({ now: duet() }), 1);
    session.mirror.walk.value = {
      now: { stage: 'out', walkers: [{ seat: 1, from: 0 }] },
      last: null,
      noticed: [],
    } as unknown as WalkView;
    view = await mount(h(DuetInvitation, { session }));
    expect(view.get('duet-invite').textContent).toContain('Ada');
    await view.click('duet-join');
    expect(submitted.map((c) => c.t)).toEqual(['walk.leave', 'duet.join']);
  });

  it('has nothing to say to a walker whose own hand is on it already', async () => {
    const { session } = sit(acts({ now: duet() }), 0);
    view = await mount(h(DuetInvitation, { session }));
    expect(view.find('duet-invite')).toBeNull();
  });

  it('can be left for now, and asks again only when something has changed', async () => {
    const { session, submitted } = sit(acts({ now: duet() }), 1);
    await panel(session);
    await view!.click('duet-decline');
    expect(view!.find('duet-invite')).toBeNull();
    dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(submitted).toEqual([]);
  });
});

describe('with both hands on it', () => {
  async function stand(d: Duet, seat: 0 | 1 = 0): Promise<MockSession> {
    const mock = sit(acts({ now: d }), seat);
    startDuets(mock.session);
    off.push(() => (mock.session.mirror.duets.value = acts()));
    expect(duetStage.value).toMatchObject({ act: 'frame', phase: 'on', hand: seat });
    view = await mount(h(DuetStage, { session: mock.session, at: duetStage.value! }));
    return mock;
  }
  const press = (key: string): boolean =>
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  it('has every key for a rope, once a call, stamped with the count on this screen', async () => {
    const d = duet({ hands: [0, 1], count: 57, call: 57, data: [0, 1, 0, 0] });
    const { submitted } = await stand(d);
    press(' ');
    press('j');
    press('Enter');
    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toMatchObject({ t: 'duet.act', n: 1 });
    expect((submitted[0] as { at: number }).at).toBeGreaterThanOrEqual(57);
  });

  it('answers to the whole window, and to nothing before there is a call', async () => {
    const { session, submitted } = await stand(duet({ hands: [0, 1], count: 20 }));
    const down = () =>
      view!.get('duet-stage').dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    down();
    expect(submitted).toEqual([]);
    await act(() => {
      const d = duet({ hands: [0, 1], count: 57, call: 57, data: [0, 1, 0, 0] });
      session.mirror.duets.value = acts({ now: d });
    });
    await settle();
    down();
    expect(submitted.map((c) => c.t)).toEqual(['duet.act']);
  });

  it("names the other's hands and not one's own, and stops saying what a rope is for", async () => {
    const { session } = await stand(duet({ hands: [0, 1], count: 20 }));
    expect(view!.text()).toContain('Bo');
    expect(view!.text()).not.toContain('Ada');
    const plate = () => view!.get('duet-pull').classList.contains('knows');
    expect(plate()).toBe(false);
    await act(() => {
      const struck = { count: 90, why: 'good' as const, off: [1, 2] as [number, number] };
      session.mirror.duets.value = acts({ now: duet({ hands: [0, 1], count: 92, beat: 2, struck }) });
    });
    await settle();
    expect(plate()).toBe(true);
  });

  it('is let go of with Escape, and the interface comes back when it is', async () => {
    const { session, submitted } = await stand(duet({ hands: [0, 1], count: 20 }));
    press('Escape');
    expect(submitted).toEqual([{ t: 'duet.stop' }]);
    await act(() => void (session.mirror.duets.value = acts()));
    expect(duetStage.value).toBeNull();
  });

  it('stays to look at what was done, and goes home when told to', async () => {
    const { session } = await stand(duet({ hands: [0, 1], count: 400, beat: 8, call: 446 }));
    const over = duet({ hands: [0, 1], count: 446, beat: 8 });
    const row = { act: 'frame', day: 3, seats: [0, 1], tile: 9999, subject: 0, missed: 1, took: 446 };
    await act(() => void (session.mirror.duets.value = acts({ ready: [], over, done: [row as never] })));
    expect(duetStage.value).toMatchObject({ phase: 'up', done: row });
    press(' ');
    expect(duetStage.value).toBeNull();
  });
});
