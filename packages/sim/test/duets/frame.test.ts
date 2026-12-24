// Raise the frame (docs/spec/23-two-at-the-table.md, 8), from the timber on the grass to the plate on the post.
import { DUETS, FRAME, frameCalls } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAP_SIZE, TILE_FP } from '../../src/constants';
import type { WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { deserialize, serialize } from '../../src/state/serialize';
import { duetTurn } from '../../src/systems/duets';
import { createTickCtx, effectiveSpeed } from '../../src/turn';
import { begun, does, FRAME_AT, framedVillage, look, playOn, puller, refused, said } from './kit';

const row = (s: WorldState) => s.duets.done[0]!;

describe('the moment of the frame', () => {
  it('comes with the timber on the ground, in a letter the first time and a line of news', () => {
    const s = framedVillage();
    const ctx = look(s);
    expect(s.duets.ready).toEqual([['frame', 1, expect.any(Number), s.projects.active!.siteId]]);
    expect(said(ctx.events, 'letter')).toHaveLength(1);
    expect(said(ctx.events, 'duet')).toHaveLength(1);
    expect(said(ctx.events, 'duet')[0]).toContain('the village sign');
    expect(look(s).events.filter((e) => e.e === 'notify')).toEqual([]);
  });

  it('waits for the materials, and for the stage that is a frame', () => {
    const s = framedVillage();
    s.buildings.find((b) => b.id === s.projects.active!.siteId)!.rt!.construction!.needs[7] = 2;
    look(s);
    expect(s.duets.ready).toEqual([]);
    const t = framedVillage();
    t.projects.active!.stage = 0;
    look(t);
    expect(t.duets.ready).toEqual([]);
  });

  it('goes again when the volunteers have raised it themselves, and comes back with the next', () => {
    const s = framedVillage();
    look(s);
    s.projects.active!.stage = 2;
    look(s);
    expect(s.duets.ready).toEqual([]);
    s.projects.active!.stage = 1;
    look(s);
    expect(s.duets.ready).toHaveLength(1);
    expect(s.duets.came).toBe(2);
  });
});

describe('two hands on the ropes', () => {
  it('the first waits, the second starts it, and it starts a clock that stood still', () => {
    const s = framedVillage();
    look(s);
    s.time.desired = [0, 0, 0, 0];
    expect(does(s, { t: 'duet.begin', act: 'frame' })).toBeNull();
    expect(s.duets.now).toMatchObject({ hands: [0, null], count: -1 });
    expect(effectiveSpeed(s)).toBe(0);
    expect(does(s, { t: 'duet.join' }, 0)).toBe('ALREADY_SET');
    expect(does(s, { t: 'duet.join' }, 1)).toBeNull();
    expect(s.duets.now!.hands).toEqual([0, 1]);
    expect(effectiveSpeed(s)).toBe(1);
    expect(s.duets.now!.count).toBe(1);
  });

  it('two people who reach for the first rope at once have one each', () => {
    const s = framedVillage();
    look(s);
    does(s, { t: 'duet.begin', act: 'frame' }, 1);
    expect(does(s, { t: 'duet.begin', act: 'frame' }, 0)).toBeNull();
    expect(s.duets.now!.hands).toEqual([1, 0]);
  });

  it('holds the clock to 1x, lets it go after, and a pause holds the beat', () => {
    const s = framedVillage();
    s.time.desired = [3, 3, 3, 3];
    begun(s, 'frame');
    expect(effectiveSpeed(s)).toBe(1);
    const count = s.duets.now!.count;
    does(s, { t: 'time.setSpeed', speed: 0 });
    playOn(s, [], 50);
    expect(s.duets.now!.count).toBe(count);
    does(s, { t: 'time.setSpeed', speed: 3 });
    expect(s.duets.now!.count).toBe(count + 1);
    does(s, { t: 'duet.stop' });
    expect(effectiveSpeed(s)).toBe(3);
  });

  it('is not begun in the dark', () => {
    const s = framedVillage();
    look(s);
    s.tick += 200 * 12;
    expect(does(s, { t: 'duet.begin', act: 'frame' })).toBe('NOT_YET');
  });
});

describe.each([0, 100, 250])('eight heaves with the relay %i ms away', (wire) => {
  it('all land for two people as good as people are, and the frame stands', () => {
    const s = framedVillage();
    begun(s, 'frame');
    const events = playOn(s, [
      puller(0, wire, (k) => [0, 2, -1, 1, 3, -2, 0, 1][k % 8]!),
      puller(1, wire, (k) => [1, -2, 4, 0, -3, 2, 1, 0][k % 8]!),
    ]);
    expect(refused(events)).toEqual([]);
    expect(s.duets.now).toBeNull();
    expect(row(s)).toMatchObject({
      act: 'frame',
      day: 1,
      seats: [0, 1],
      missed: 0,
      thing: 'the village sign',
    });
    // Under a minute, all of it.
    expect(row(s).took).toBeLessThan(600);
    // The stage of the project is done by it, and the plate is up.
    expect(s.projects.active!.stage).toBe(2);
    expect(s.decor.find((d) => d.id === row(s).plaque)?.def).toBe('plaque-frame');
    const page = s.chronicle.find((e) => e.kind === 'duet-frame')!;
    expect(page.id).toBe(row(s).entry);
    expect(page.seats).toEqual([0, 1]);
    expect(page.text).toMatch(/Ada and Bo/);
    expect(s.duets.ready).toEqual([]);
  });

  it('has its plate a little further off where every step beside it is a plot somebody means to build on', () => {
    const s = framedVillage();
    begun(s, 'frame');
    const site = s.buildings.find((b) => b.id === s.duets.now!.subject)!;
    for (let z = site.z - 7; z <= site.z + 8; z++)
      for (let x = site.x - 7; x <= site.x + 8; x++) s.map.lot[z * MAP_SIZE + x] = 1;
    playOn(s, [puller(0, wire), puller(1, wire)]);
    const plate = s.decor.find((d) => d.id === row(s).plaque)!;
    expect(plate.def).toBe('plaque-frame');
    expect(s.map.lot[Math.floor(plate.fz / TILE_FP) * MAP_SIZE + Math.floor(plate.fx / TILE_FP)]).toBe(0);
  });

  it('lands with one of you beside the relay and the other an ocean off', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0), puller(1, wire)]);
    expect(row(s).missed).toBe(0);
  });

  it('a second early or late is a slip, whoever it was, and never the thing itself', () => {
    const s = framedVillage();
    begun(s, 'frame');
    const slips: { why: string; hand: unknown; beat: number }[] = [];
    let before = 0;
    playOn(
      s,
      [puller(0, wire, (k) => (k === 2 ? -10 : 0)), puller(1, wire, (k) => (k === 4 ? 9 : 0))],
      1200,
      () => {
        const d = s.duets.now;
        if (d?.struck && d.missed > before) {
          before = d.missed;
          slips.push({ why: d.struck.why, hand: d.struck.hand, beat: d.beat });
        }
        return [];
      },
    );
    // Two up and one back; two more up, and one back.
    expect(slips).toEqual([
      { why: 'early', hand: 0, beat: 1 },
      { why: 'late', hand: 1, beat: 1 },
    ]);
    expect(row(s).missed).toBe(2);
  });
});

describe('the wire', () => {
  it('cannot be used to say one pulled in the past or in the future', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [], DUETS.settle + 3);
    const d = s.duets.now!;
    expect(d.call).toBeGreaterThan(0);
    does(s, { t: 'duet.act', n: 1, at: d.call }, 0);
    // The word is taken for no later than now, which is well before the beat.
    expect(d.struck?.why).toBe('early');
  });
});

describe('when somebody does not pull', () => {
  it('one who never does is late every time, and the frame lies where it lay', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0)], 400);
    expect(s.duets.now!.beat).toBe(0);
    expect(s.duets.now!.missed).toBeGreaterThan(3);
    expect(s.duets.now!.struck).toMatchObject({ why: 'late', hand: 1 });
  });

  it('when nobody does nothing slips, and after a while everybody goes home, and it keeps', () => {
    const s = framedVillage();
    begun(s, 'frame');
    const events = playOn(s, [], 1200);
    expect(s.duets.now).toBeNull();
    expect(s.duets.done).toEqual([]);
    expect(s.duets.ready).toHaveLength(1);
    expect(said(events, 'duet').join()).toContain('It keeps');
  });

  it('one can let go, the other hears who, and it can be begun again', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0), puller(1, 0)], 120);
    expect(s.duets.now!.beat).toBeGreaterThan(0);
    const events = playOn(s, [], 1, () => [{ seat: 1, cmd: { t: 'duet.stop' } }]);
    expect(said(events, 'duet')[0]).toMatch(/^Bo /);
    expect(s.duets.now).toBeNull();
    begun(s, 'frame');
    expect(s.duets.now!.beat).toBe(0);
  });
});

describe('a founder who drops with a hand on the rope', () => {
  const drop = (s: WorldState, who: 0 | 1) => does(s, { t: 'sys.seatLeft', seat: who }, who);
  const back = (s: WorldState, who: 0 | 1) => does(s, { t: 'sys.seatJoined', seat: who }, who);

  it('is held for, and goes on where it was when they are back in a moment', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0), puller(1, 0)], 100);
    drop(s, 1);
    const count = s.duets.now!.count;
    playOn(s, [puller(0, 0)], 40);
    expect(s.duets.now!.count).toBe(count);
    expect(s.duets.now!.hands).toEqual([0, 1]);
    back(s, 1);
    playOn(s, [puller(0, 0), puller(1, 0)]);
    expect(row(s)).toMatchObject({ seats: [0, 1], missed: 0 });
    expect(row(s).helper).toBeUndefined();
  });

  it('somebody takes the rope when they are not, and gives it back when they are', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0), puller(1, 0)], 100);
    drop(s, 1);
    const events = playOn(s, [puller(0, 0)], DUETS.slack + 5);
    expect(s.duets.now!.hands).toEqual([0, -1]);
    const helper = s.residents.find((r) => r.id === s.duets.now!.helper)!;
    expect(said(events, 'duet')[0]).toContain(helper.given);
    back(s, 1);
    expect(does(s, { t: 'duet.join' }, 1)).toBeNull();
    expect(s.duets.now!.hands).toEqual([0, 1]);
    playOn(s, [puller(0, 0), puller(1, 0)]);
    expect(row(s).seats).toEqual([0, 1]);
  });

  it('or finishes it with them, and the plate has all the names that were on a rope at the end', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0), puller(1, 0)], 100);
    drop(s, 1);
    playOn(s, [puller(0, 0)]);
    expect(row(s).seats).toEqual([0]);
    expect(row(s).helper).toMatch(/\w+ \w+/);
  });

  it('both gone, the valley stops with the frame half way; saved and opened again, it goes on', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0), puller(1, 0)], 150);
    drop(s, 0);
    drop(s, 1);
    const beat = s.duets.now!.beat;
    const t = deserialize(serialize(s));
    expect(hashState(t)).toBe(hashState(s));
    back(t, 0);
    back(t, 1);
    expect(t.duets.now!.beat).toBe(beat);
    playOn(t, [puller(0, 0), puller(1, 0)]);
    expect(row(t).seats).toEqual([0, 1]);
  });
});

describe('a founder alone', () => {
  it('is lent a hand by name, which is good and human, and nobody speaks of a partner', () => {
    const s = framedVillage(['Ada']);
    const letter = said(look(s).events, 'letter')[0]!;
    expect(letter).not.toMatch(/the other will be told/);
    expect(does(s, { t: 'duet.begin', act: 'frame' })).toBeNull();
    const d = s.duets.now!;
    expect(d.hands).toEqual([0, -1]);
    const helper = s.residents.find((r) => r.id === d.helper)!;
    const events = playOn(s, [puller(0, 100)]);
    expect(row(s)).toMatchObject({ seats: [0], helper: `${helper.given} ${helper.family}` });
    const page = s.chronicle.find((e) => e.kind === 'duet-frame')!;
    expect(page.text).toContain(helper.given);
    expect(page.text).not.toContain('Bo');
    expect(events.length).toBeGreaterThan(0);
  });

  it(
    'the hand that is lent is late about one time in eight, never twice running, never on the last',
    { tags: ['long'] },
    () => {
      let heaves = 0;
      let late = 0;
      for (let k = 0; k < 40; k++) {
        const s = framedVillage(['Ada']);
        s.seed = `frame-${k}`;
        begun(s, 'frame');
        playOn(s, [puller(0, 0)]);
        heaves += FRAME.heaves + row(s).missed;
        late += row(s).missed;
        expect(row(s).missed).toBeLessThan(5);
      }
      expect(late / heaves).toBeGreaterThan(0.04);
      expect(late / heaves).toBeLessThan(0.2);
    },
  );

  it('nobody can lend a hand where nobody lives yet', () => {
    const s = framedVillage(['Ada']);
    look(s);
    s.residents = [];
    expect(does(s, { t: 'duet.begin', act: 'frame' })).toBe('NOT_READY');
  });
});

describe('one of you away', () => {
  it('may ask somebody from the town, or leave a hand on it, or leave it for later', () => {
    const s = framedVillage();
    s.time.connected = [0];
    look(s);
    expect(does(s, { t: 'duet.begin', act: 'frame', helper: true })).toBeNull();
    expect(s.duets.now!.hands).toEqual([0, -1]);
    does(s, { t: 'duet.stop' });
    expect(does(s, { t: 'duet.begin', act: 'frame' })).toBeNull();
    expect(s.duets.now!.hands).toEqual([0, null]);
    // Tired of waiting.
    expect(does(s, { t: 'duet.begin', act: 'frame', helper: true })).toBeNull();
    expect(s.duets.now!.hands).toEqual([0, -1]);
  });
});

describe('once', () => {
  it('and never again: not begun, not offered, not with the next project', () => {
    const s = framedVillage();
    begun(s, 'frame');
    playOn(s, [puller(0, 0), puller(1, 0)]);
    expect(does(s, { t: 'duet.begin', act: 'frame' })).toBe('ALREADY_SET');
    s.projects.active!.stage = 1;
    look(s);
    expect(s.duets.ready).toEqual([]);
  });

  it('a raid in the middle puts it down, and it keeps', () => {
    const s = framedVillage();
    begun(s, 'frame');
    s.raid = { phase: 'approach' } as never;
    duetTurn(s, createTickCtx(s));
    expect(s.duets.now).toBeNull();
    expect(s.duets.ready).toHaveLength(1);
  });
});

describe('the calls', () => {
  it('begin with the plain one, end with the last one, and are said in time with themselves', () => {
    for (const c of frameCalls) {
      const times = c.say.map(([, t]) => t);
      expect(times[0]).toBe(0);
      expect([...times].sort((a, b) => a - b)).toEqual(times);
      // Never so quick that a wire's length is longer than the warning.
      expect(times[times.length - 1]).toBeGreaterThan(DUETS.lag);
    }
    const s = framedVillage();
    begun(s, 'frame');
    const heard: number[] = [];
    playOn(s, [puller(0, 0), puller(1, 0)], 1200, () => {
      const d = s.duets.now;
      if (d && d.call >= 0 && heard.length < d.data[FRAME_AT.made]!) heard.push(d.data[FRAME_AT.call]!);
      return [];
    });
    expect(heard[0]).toBe(0);
    expect(heard[heard.length - 1]).toBe(frameCalls.length - 1);
    expect(new Set(heard).size).toBe(heard.length);
  });
});
