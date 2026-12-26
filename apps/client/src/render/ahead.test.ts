// The beasts' makes made ahead: nothing before its turn, one thing at a time and little of it, nothing twice, and in the end
// everything the valley has.
import { dogMaking, Making, type Steps } from '@qoti/art';
import { base64ToBytes, buildView, deserialize, TICKS_PER_HOUR, type BuildingView } from '@qoti/sim';
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { readValleyFile } from '../app/valleyFile';
import { Mirror } from '../state/mirror';
import { Ahead, LONG_ENOUGH_MS, SETTLED_MS, SHARE, type Coming, type Moment } from './ahead';
import { createWorldEnv } from './env';
import { isBird } from './herd';
import { animalsLayer } from './layers/animals';
import { cartsLayer } from './layers/carts';
import { crittersLayer } from './layers/critters';
import { dogOf, petsLayer } from './layers/pets';
import type { LayerContext } from './layers/types';

/** A clock of its own, on which each step of a thing takes `ms`; and the moments the machine has to spare, given by hand. */
function bench() {
  const at = { now: 1000 };
  const log: string[] = [];
  const thing = (name: string, steps: number, ms = 1): Making<string> =>
    new Making(name, function* (): Steps<string> {
      log.push(`begin ${name}`);
      for (let i = 0; i < steps; i++) {
        at.now += ms;
        yield;
      }
      log.push(`done ${name}`);
      return name;
    });
  let work: ((m: Moment) => void) | null = null;
  const ahead = new Ahead(
    () => at.now,
    (w) => (work = w),
  );
  const spare = (ms: number, didTimeout = false): number => {
    const w = work;
    work = null;
    const from = at.now;
    w?.({ timeRemaining: () => ms, didTimeout });
    return at.now - from;
  };
  /** A frame, and what there is to spare after it. */
  const frame = (list: (() => Coming[]) | null, built = 1, ms = 10): number => {
    ahead.frame(built, list);
    const spent = spare(ms);
    at.now += Math.max(0, 16 - spent);
    return spent;
  };
  return { ahead, at, frame, log, spare, thing };
}
const coming = (...m: Making[]): Coming[] => m.map((making) => ({ making }));

describe('what is made ahead', () => {
  it('waits until the town stands on the screen and nothing of it is still being built', () => {
    const { at, frame, log, thing } = bench();
    const list = () => coming(thing('cow', 3));
    // Still going up: a change a frame.
    for (let i = 0; i < 100; i++) frame(list, i);
    expect(log).toEqual([]);
    const still = at.now;
    while (!log.length) frame(list, 1000);
    expect(at.now - still).toBeGreaterThanOrEqual(SETTLED_MS);
    // A town that never quite holds still does not put it off for ever.
    const other = bench();
    const start = other.at.now;
    for (let i = 0; !other.log.length; i++) other.frame(() => coming(other.thing('cow', 3)), i);
    expect(other.at.now - start).toBeGreaterThanOrEqual(LONG_ENOUGH_MS);
    expect(other.at.now - start).toBeLessThan(LONG_ENOUGH_MS + 100);
  });

  it('is nothing at all where nobody plays', () => {
    const { ahead, frame, log } = bench();
    for (let i = 0; i < 2000; i++) frame(null);
    expect(log).toEqual([]);
    expect(ahead.left).toBe(0);
  });

  it('is one thing at a time, a little of it a frame, each of them once', () => {
    const { ahead, frame, log, thing } = bench();
    const made: string[] = [];
    const all = ['cow', 'sheep', 'hen'].map((n) => thing(n, 20));
    const list = (): Coming[] => all.map((making) => ({ making, ready: () => made.push(making.name) }));
    for (let i = 0; i < 400; i++) expect(frame(list)).toBeLessThanOrEqual(Math.ceil(16 * SHARE.coming));
    expect(log).toEqual(['begin cow', 'done cow', 'begin sheep', 'done sheep', 'begin hen', 'done hen']);
    expect(made).toEqual(['cow', 'sheep', 'hen']);
    expect(ahead.left).toBe(0);
    expect(ahead.spent.made).toBe(3);
  });

  it('takes no more than the moment has, and a share of the frame when there is no moment', () => {
    const { ahead, frame, log, spare, thing } = bench();
    const cow = thing('cow', 500, 0.5);
    while (!log.length) frame(() => coming(cow));
    for (let i = 0; i < 20; i++) expect(frame(null, 1, 1.5)).toBeLessThanOrEqual(2);
    ahead.frame(1, null);
    const spent = spare(0, true);
    expect(spent).toBeGreaterThan(2);
    expect(spent).toBeLessThanOrEqual(16 * SHARE.coming + 0.5);
  });

  it('goes first where somebody waits to draw it, and starts with the first picture', () => {
    const { ahead, frame, log, thing } = bench();
    const [cow, dog] = [thing('cow', 40), thing('dog', 4)];
    while (!log.length) frame(() => coming(cow));
    expect(ahead.has(dog)).toBe(false);
    expect(ahead.has(dog)).toBe(false);
    for (let i = 0; i < 3; i++) frame(null);
    expect(log).toEqual(['begin cow', 'begin dog', 'done dog']);
    expect(ahead.has(dog)).toBe(true);
    const fresh = bench();
    const cat = fresh.thing('cat', 2);
    fresh.ahead.has(cat);
    fresh.frame(null, 0);
    expect(fresh.log[0]).toBe('begin cat');
  });

  it('can all be made at once, for a picture that will not wait', () => {
    const { ahead, log, thing } = bench();
    const [cow, dog] = [thing('cow', 9), thing('dog', 9)];
    ahead.has(dog);
    ahead.finish(coming(cow));
    expect(log).toEqual(['begin dog', 'done dog', 'begin cow', 'done cow']);
    expect(ahead.left).toBe(0);
  });
});

describe('the farms', () => {
  const farm = (ahead?: Ahead) => {
    const mirror = new Mirror();
    for (const [id, def, x] of [
      [9, 'dairy', 20],
      [12, 'sheep-pasture', 40],
    ] as const)
      mirror.buildings.set(id, {
        id,
        def,
        x,
        z: 20,
        rot: 0,
        builtBy: 0,
        handmade: false,
        stage: 'built',
        foundation: false,
      } as BuildingView);
    mirror.tick.value = 9 * TICKS_PER_HOUR;
    const layer = animalsLayer();
    const [scene, camera] = [new Scene(), new PerspectiveCamera()];
    layer.init({
      scene,
      mirror,
      material: undefined as never,
      invalidate: () => {},
      camera,
      ahead,
    } as LayerContext);
    return { camera, layer, scene };
  };

  it('have every make of every kind they keep made, and drawn from as soon as it is there', () => {
    const { ahead, frame } = bench();
    const { camera, layer, scene } = farm(ahead);
    layer.setNear(1e4);
    layer.frame!(0.016);
    // Not a beast is there to be drawn yet: all are asked for, and nobody waited for one.
    expect(layer.count).toBeGreaterThan(4);
    const shown = (): number =>
      scene.children.reduce((n, o) => n + ((o as { count?: number }).count ?? 0), 0);
    expect(shown()).toBe(0);
    // The bench's clock stands still while a real beast is made, so a frame or two is all it takes.
    for (let i = 0; i < 4; i++) {
      frame(null);
      layer.frame!(0.016);
    }
    expect(shown()).toBeGreaterThan(layer.count);
    expect(ahead.left).toBe(0);
    const list = layer.coming!();
    const kinds = new Set(
      layer.lives().flatMap((l) => l.beasts.map((b) => `${b.stock} ${b.breed} ${b.guise ?? ''}`)),
    );
    expect(list).toHaveLength(kinds.size);
    expect(new Set(list.map((c) => c.making)).size).toBe(kinds.size);
    for (const c of list) expect(c.making.ready, c.making.name).toBe(true);
    camera.position.set(0, 0, 0);
  });

  it('and the grown village its dogs and ponies too, and nobody it has not got', () => {
    const file = readFileSync(new URL('../app/fixtures/grown.qoti', import.meta.url));
    const mirror = new Mirror();
    mirror.load(buildView(deserialize(base64ToBytes(readValleyFile(new Uint8Array(file)).snapshot.data))));
    const { ahead, at, frame } = bench();
    const pets = petsLayer();
    const layers = [animalsLayer(), pets, cartsLayer()];
    const camera = new PerspectiveCamera();
    for (const l of layers) {
      const ctx = { scene: new Scene(), mirror, material: undefined, invalidate: () => {}, camera, ahead };
      l.init(ctx as unknown as LayerContext);
      l.setNear(10);
    }
    const run = (): void => {
      for (const l of layers) l.frame!(0.016);
      frame(() => layers.flatMap((l) => l.coming!()));
    };
    run();
    // (Nobody is near: what is made so far is what they are drawn from at a distance. The cows were made above.)
    const list = layers.flatMap((l) => l.coming!()).map((c) => c.making);
    expect(pets.coming!().some((c) => c.making.ready)).toBe(false);
    const until = at.now + SETTLED_MS + 5000;
    while (at.now < until) run();
    for (const m of list) expect(m.ready, m.name).toBe(true);
    expect(ahead.left).toBe(0);
    // Every breed that somebody keeps, and no other.
    const kept = new Set([...mirror.households.keys()].flatMap((h) => dogOf(h) ?? []));
    expect(pets.counts.dogs).toBeGreaterThan(3);
    expect(pets.coming!()).toHaveLength(kept.size);
    for (let v = 0; v < 8; v++) expect(dogMaking(v, 'near').ready, `dog ${v}`).toBe(kept.has(v));
  });

  it('ask for nothing where nothing is ever drawn near', () => {
    const { layer } = farm();
    layer.setNear(0);
    layer.frame!(0.016);
    expect(layer.lives().some((l) => l.beasts.some((b) => !isBird(b.stock)))).toBe(true);
    expect(layer.coming!()).toEqual([]);
  });
});

describe('the smallest ones', () => {
  it('are not waited for by the first picture, and are there as soon as there was a moment for them', () => {
    const { ahead, frame } = bench();
    const camera = new PerspectiveCamera();
    const scene = new Scene();
    const layer = crittersLayer();
    layer.init({
      scene,
      mirror: new Mirror(),
      material: undefined as never,
      invalidate: () => {},
      camera,
      env: createWorldEnv(camera),
      ahead,
    } as LayerContext);
    expect(scene.children).toHaveLength(0);
    expect(ahead.left).toBe(2);
    for (let i = 0; i < 3; i++) {
      frame(null);
      layer.frame!(0.016);
    }
    // The flyers and the swimmers, a batch each.
    expect(scene.children).toHaveLength(2);
    expect(ahead.spent.made).toBe(2);
    layer.dispose();
  });
});
