// Things made in steps: made once, whole, whoever asks and however far it had come; and every beast's make is made so.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { animalArt, animalMaking } from './kits/animals';
import { catMaking } from './kits/cats';
import { DOG_VARIANTS, dogMaking, WOLF_VARIANTS, wolfMaking } from './kits/dogs';
import { flierMaking } from './kits/birdPaint';
import { storkMaking } from './kits/birds';
import { fowlMaking } from './kits/fowl';
import { WILD_KINDS, wildMaking } from './kits/wildlife';
import { finish, Making, Makings, type Steps } from './making';

/** Counts up to `n`, a step at a time, and says how often it was begun. */
const counted = (n: number) => {
  const log = { begun: 0, steps: 0 };
  const make = function* (): Steps<number> {
    log.begun++;
    for (let i = 0; i < n; i++) {
      log.steps++;
      yield;
    }
    return n;
  };
  return { log, make };
};

describe('a making', () => {
  it('goes a step at a time, and says when it is done', () => {
    const { log, make } = counted(3);
    const m = new Making('three', make);
    expect([m.begun, m.ready, log.begun]).toEqual([false, false, 0]);
    expect(m.step()).toBe(false);
    expect([m.begun, m.ready, log.steps]).toEqual([true, false, 1]);
    m.step();
    m.step();
    expect(m.step()).toBe(true);
    expect(m.ready).toBe(true);
    expect(m.get()).toBe(3);
    expect(m.step()).toBe(true);
    expect(log).toEqual({ begun: 1, steps: 3 });
  });

  it('is finished, not begun again, by whoever cannot wait', () => {
    const { log, make } = counted(5);
    const m = new Making('five', make);
    m.step();
    m.step();
    expect(m.get()).toBe(5);
    expect(m.get()).toBe(5);
    expect(log).toEqual({ begun: 1, steps: 5 });
  });

  it('is one thing to all it is a part of', () => {
    const { log, make } = counted(4);
    const part = new Making('part', make);
    const whole = (k: number) =>
      new Making(`whole ${k}`, function* (): Steps<number> {
        return k * (yield* part.wait());
      });
    const [a, b] = [whole(2), whole(3)];
    // By turns, and then one of them in a hurry.
    a.step();
    b.step();
    a.step();
    expect(b.get()).toBe(12);
    expect(a.get()).toBe(8);
    expect(log).toEqual({ begun: 1, steps: 4 });
  });

  it('that needs itself says so', () => {
    const m: Making<number> = new Making('snake', function* (): Steps<number> {
      yield;
      return m.get();
    });
    m.step();
    expect(() => m.step()).toThrow('snake');
  });

  it('is kept under its name', () => {
    let begun = 0;
    const all = new Makings(
      (k: number, _note: string) => `${k}`,
      // eslint-disable-next-line require-yield
      function* (k): Steps<number> {
        begun++;
        return k * k;
      },
    );
    expect(all.of(4, 'a')).toBe(all.of(4, 'b'));
    expect(all.get(4, 'c')).toBe(16);
    expect(all.of(4, 'd').ready).toBe(true);
    expect(begun).toBe(1);
    expect(finish(all.of(5, 'e').wait())).toBe(25);
  });
});

/** The triangles of all that a make is drawn from. */
function triangles(a: unknown, seen = new Set<unknown>()): number {
  if (!a || typeof a !== 'object' || seen.has(a)) return 0;
  seen.add(a);
  if ((a as BufferGeometry).isBufferGeometry) return (a as BufferGeometry).getAttribute('position').count / 3;
  return Object.values(a).reduce((sum: number, v) => sum + triangles(v, seen), 0);
}

describe("the beasts' makes", () => {
  const near: Making[] = [
    ...(['cow', 'goat', 'pig', 'pony', 'sheep'] as const).map((k) => animalMaking(k, 1, 'near')),
    ...(['calf', 'kid', 'piglet', 'lamb', 'ram', 'shorn'] as const).map((g) =>
      animalMaking(
        g === 'calf' ? 'cow' : g === 'kid' ? 'goat' : g === 'piglet' ? 'pig' : 'sheep',
        0,
        'near',
        g,
      ),
    ),
    ...(['cock', 'goose', 'hen'] as const).map((k) => fowlMaking(k, 0, 'near')),
    ...Array.from({ length: DOG_VARIANTS }, (_, v) => dogMaking(v, 'near')),
    ...Array.from({ length: WOLF_VARIANTS }, (_, v) => wolfMaking(v, 'near')),
    ...[0, 1, 2].map((s) => catMaking(s * 4)),
    ...WILD_KINDS.filter((k) => k !== 'starling').map((k) => wildMaking(k, 'near')),
    ...(['goose', 'kestrel', 'owl', 'robin', 'rook', 'swallow'] as const).map((k) => flierMaking(k, 'near')),
    storkMaking('near'),
  ];

  it('stop for breath often enough that no step is a piece of work', () => {
    for (const m of near) {
      let steps = 0;
      while (!m.step()) steps++;
      const all = triangles(m.get());
      expect(all, m.name).toBeGreaterThan(300);
      // (A step is a few hundred corners at the most: how long one takes is the machine's affair.)
      expect(steps, m.name).toBeGreaterThan(all / 180);
    }
  });

  it('are the same thing whoever made them', () => {
    expect(animalMaking('cow', 1, 'near').get()).toBe(animalArt('cow', 1, 'near'));
    expect(animalMaking('cow', 4, 'near')).toBe(animalMaking('cow', 1, 'near'));
    // A ram is a ewe with another head on.
    const [ram, ewe] = [animalArt('sheep', 0, 'near', 'ram'), animalArt('sheep', 0, 'near')];
    expect(ram.body).toBe(ewe.body);
    expect(ram.head).not.toBe(ewe.head);
  });
});
