// Ring them in (docs/spec/23-two-at-the-table.md, 8): a phrase made up at one end of the ropes and given back
// at the other, three times over, and then everything at once.
import { BELLS, DUETS } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Duet, WorldState } from '../../src/contracts';
import { hashState } from '../../src/state/hash';
import { begun, BELL_NOW, BELLS_AT, bellVillage, does, look, phraseOf, playOn, refused, ringer } from './kit';

const row = (s: WorldState) => s.duets.done[0]!;

/** Every state of the act as it goes by. */
function watch(s: WorldState): Duet[] {
  const seen: Duet[] = [];
  const keep = (): [] => {
    if (s.duets.now) seen.push(JSON.parse(JSON.stringify(s.duets.now)) as Duet);
    return [];
  };
  watchers.set(s, keep);
  return seen;
}
const watchers = new WeakMap<WorldState, () => []>();

describe('the bells on the grass', () => {
  it('come down to the nearest open ground by a tower that is built, and wait for the evening', () => {
    const s = bellVillage();
    look(s);
    const [act, , tile, subject] = s.duets.ready[0]!;
    expect(act).toBe('bells');
    expect(s.buildings.find((b) => b.id === subject)!.def).toBe('bell-tower');
    for (let j = -BELLS.ground; j <= BELLS.ground; j++)
      for (let i = -BELLS.ground; i <= BELLS.ground; i++) {
        const t = tile + j * 192 + i;
        expect(s.map.occupant[t]! + s.map.road[t]! + s.map.tree[t]! + s.map.water[t]!).toBe(0);
      }
    s.tick -= 8 * 200;
    expect(does(s, { t: 'duet.begin', act: 'bells' })).toBe('NOT_YET');
  });

  it('do not come where there is no tower, nor before it is finished', () => {
    const s = bellVillage();
    s.buildings.find((b) => b.def === 'bell-tower')!.stage = 'construction';
    look(s);
    expect(s.duets.ready).toEqual([]);
  });
});

describe('a phrase', () => {
  it.each([
    [0, 0],
    [100, 100],
    [0, 250],
    [250, 250],
  ])('is made up and given back three times, %i ms and %i ms from the relay', (a, b) => {
    const s = bellVillage();
    begun(s, 'bells');
    const events = playOn(s, [ringer(0, a), ringer(1, b, [1, 1, 2, 3, 2])]);
    // A stroke or two of the peal may still be on the wire when it is over.
    expect(refused(events).length).toBeLessThan(8);
    expect(row(s)).toMatchObject({ act: 'bells', seats: [0, 1], missed: 0, thing: 'the tower' });
    expect(row(s).took).toBeLessThan(560);
    expect(s.duets.over!.beat).toBe(BELLS.phrases.length + 1);
  });

  it('is begun by one of them and then the other, a note longer each time', () => {
    const s = bellVillage();
    begun(s, 'bells');
    const seen = watch(s);
    playOn(s, [ringer(0, 0, [1, 2, 3, 1, 2]), ringer(1, 0, [3, 3, 1, 2, 1])], 1200, watchers.get(s));
    const answers = seen.filter(
      (d) => d.data[BELLS_AT.now] === BELL_NOW.answer && d.data[BELLS_AT.got] === 0,
    );
    const phrases = [0, 1, 2].map((r) => answers.find((d) => d.data[BELLS_AT.round] === r)!);
    expect(phrases.map((d) => d.data[BELLS_AT.lead])).toEqual([0, 1, 0]);
    expect(phrases.map((d) => phraseOf(d).map(([bell]) => bell))).toEqual([
      [1, 2, 3],
      [3, 3, 1, 2],
      [1, 2, 3, 1, 2],
    ]);
    // And it is kept in the time it was rung in.
    for (const d of phrases) {
      const at = phraseOf(d).map(([, c]) => c);
      for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1]!);
    }
  });

  it('that comes back wrong is heard again, and is no worse for it', () => {
    const s = bellVillage();
    begun(s, 'bells');
    const seen = watch(s);
    const slips = (k: number): boolean => k === 0;
    playOn(s, [ringer(0, 100), ringer(1, 100, [1, 2, 3, 2], slips)], 1200, watchers.get(s));
    expect(row(s).missed).toBe(1);
    const again = seen.find((d) => d.data[BELLS_AT.now] === BELL_NOW.again)!;
    expect(again.struck).toMatchObject({ why: 'late', hand: 1 });
    expect(again.data[BELLS_AT.next]! - again.count).toBeGreaterThan(8);
    expect(phraseOf(again)).toHaveLength(3);
    expect(s.duets.over!.beat).toBe(4);
  });

  it("is nobody else's to ring, and has three bells in it", () => {
    const s = bellVillage();
    begun(s, 'bells');
    expect(does(s, { t: 'duet.act', n: 1 }, 0)).toBe('NOT_READY');
    playOn(s, [], DUETS.settle + 2);
    expect(does(s, { t: 'duet.act', n: 1 }, 1)).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: 4 }, 0)).toBe('NOT_READY');
    for (const n of [2, 2, 1]) expect(does(s, { t: 'duet.act', n }, 0)).toBeNull();
    expect(does(s, { t: 'duet.act', n: 2 }, 0)).toBe('NOT_READY');
    expect(does(s, { t: 'duet.act', n: 2 }, 1)).toBeNull();
  });
});

describe('with a hand from the town', () => {
  it('is rung in by one founder and a neighbor who gets a note wrong now and then', () => {
    let wrong = 0;
    for (let k = 0; k < 14; k++) {
      const s = bellVillage(['Ada']);
      s.seed += k * 7919;
      begun(s, 'bells');
      playOn(s, [ringer(0, 0)]);
      expect(row(s).helper, `seed ${k}`).toBeTruthy();
      expect(row(s).took).toBeLessThan(700);
      wrong += row(s).missed;
    }
    expect(wrong).toBeGreaterThan(0);
    expect(wrong).toBeLessThan(12);
  }, 60_000);

  it('goes on when one of them drops in the middle of their own phrase', () => {
    const s = bellVillage();
    begun(s, 'bells');
    playOn(s, [ringer(0, 0)], DUETS.settle + 8);
    s.time.connected = [1];
    playOn(s, [ringer(1, 0)]);
    expect(row(s)).toMatchObject({ seats: [1] });
    expect(row(s).helper).toBeTruthy();
  });

  it('is put down when nobody rings anything, and keeps', () => {
    const s = bellVillage();
    begun(s, 'bells');
    playOn(s, [], DUETS.settle + BELLS.idle + 10);
    expect(s.duets.now).toBeNull();
    expect(s.duets.ready).toHaveLength(1);
  });

  it('comes out the same twice over', () => {
    const play = (): string => {
      const s = bellVillage(['Ada']);
      begun(s, 'bells');
      playOn(s, [ringer(0, 0)]);
      return hashState(s);
    };
    expect(play()).toBe(play());
  });
});

describe('after', () => {
  it('there is a plate on the grass where the frame was, and it is never offered again', () => {
    const s = bellVillage();
    begun(s, 'bells');
    playOn(s, [ringer(0, 0), ringer(1, 0)]);
    const plate = s.decor.find((x) => x.id === row(s).plaque)!;
    expect(plate.def).toBe('plaque-bells');
    expect(s.chronicle.at(-1)!.kind).toBe('duet-bells');
    look(s);
    expect(s.duets.ready).toEqual([]);
  });

  it('leaves the tower the last phrase of it, however long anybody thought between two notes', () => {
    const s = bellVillage();
    begun(s, 'bells');
    playOn(s, [ringer(0, 0), ringer(1, 0)]);
    const tune = row(s).kept;
    const bells = tune!.filter((_, i) => i % 2 === 0);
    const when = tune!.filter((_, i) => i % 2 === 1);
    expect(bells).toHaveLength(BELLS.phrases.at(-1)!);
    expect(bells.every((b) => b >= 1 && b <= 3)).toBe(true);
    expect(when[0]).toBe(0);
    for (let i = 1; i < when.length; i++) {
      expect(when[i]! - when[i - 1]!).toBeGreaterThanOrEqual(BELLS.keeps[0]);
      expect(when[i]! - when[i - 1]!).toBeLessThanOrEqual(BELLS.keeps[1]);
    }
  });
});
