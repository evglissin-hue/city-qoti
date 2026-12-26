// Dogs (render/layers/pets.ts). A household keeps a dog by its seed, so both players see the
// same dogs; at home it keeps to open ground by its door (indoors in the rain); out, it trots at
// the side of whoever of its family is out near it.
import { DOG_VARIANTS, dogArt, dogScale } from '@qoti/art';
import { buildView, START_HOUR, TICKS_PER_DAY, TICKS_PER_HOUR, type WeatherKind } from '@qoti/sim';
import { PerspectiveCamera, Scene, Vector3, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { villageFixture } from '../../../../../packages/sim/test/fixtures/village';
import { Mirror } from '../../state/mirror';
import { homeDoors, standable } from '../doingPoses';
import { CAT_WALLS, catWeather, sunnyCats, wallTop } from '../sunnySpots';
import type { AgentsLayer } from './agents';
import { chimneysOf, gableOf } from './birds';
import { DOG_SHARE, dogAtHome, dogOf, dogTurns, petsLayer } from './pets';
import type { LayerContext } from './types';

const view = buildView(villageFixture().state);

function mirror(weather: WeatherKind = 'clear'): Mirror {
  const m = new Mirror();
  m.load(view);
  m.weather.value = { today: weather, forecast: [], events: [], frozen: false };
  return m;
}

describe('dogs', () => {
  it('belong to about a third of households, the same ones for everyone', () => {
    let kept = 0;
    for (let h = 1; h <= 2000; h++) {
      const d = dogOf(h);
      expect(dogOf(h)).toBe(d);
      if (d !== null) {
        kept++;
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThan(DOG_VARIANTS);
      }
    }
    expect(kept / 2000).toBeGreaterThan(DOG_SHARE - 0.05);
    expect(kept / 2000).toBeLessThan(DOG_SHARE + 0.05);
  });

  it('keep to open ground by their own door: waiting, flopped in the sun, asleep at night', () => {
    const m = mirror();
    const modes = new Set<string>();
    for (const home of homeDoors(m)) {
      for (const hour of [7, 13, 23]) {
        const at = dogAtHome(m, home, hour);
        if (!at) continue;
        modes.add(`${hour}:${at.mode}`);
        expect(standable(m, at.x, at.z)).toBe(true);
        expect(Math.hypot(at.x - home.x, at.z - home.z)).toBeLessThan(0.6);
      }
    }
    expect(modes).toEqual(new Set(['7:sit', '13:flop', '23:sleep']));
  });

  it('are indoors in the rain', () => {
    const m = mirror('rain');
    for (const home of homeDoors(m)) expect(dogAtHome(m, home, 12)).toBeNull();
  });

  it('come in four breeds and two coats, small beside the folk', () => {
    const breeds = new Set<number>();
    for (let v = 0; v < DOG_VARIANTS; v++) {
      const a = dogArt(v);
      breeds.add(a.breed);
      expect(a.hips).toHaveLength(4);
      a.body.computeBoundingBox();
      const b = a.body.boundingBox!;
      // At the withers, drawn at its breed's scale beside a villager of 0.46
      // tiles, a terrier 0.100, a spaniel 0.120, a collie 0.154, a hound 0.160 (measured).
      const k = dogScale(v);
      const withers = b.max.y * k;
      expect(withers).toBeGreaterThan(0.095);
      expect(withers).toBeLessThan(0.165);
      expect(b.max.z - b.min.z).toBeGreaterThan(0.09);
      expect(b.max.z - b.min.z).toBeLessThan(0.4);
      for (const g of [a.body, a.head, a.leg, a.tail])
        expect(g.getAttribute('position').count).toBeGreaterThan(0);
    }
    expect(breeds.size).toBe(4);
  });

  it('trot along beside one of their family who is out', () => {
    const m = mirror();
    m.tick.value = 10 * TICKS_PER_DAY + (13 - START_HOUR) * TICKS_PER_HOUR;
    const home = homeDoors(m).find((h) => dogOf(h.household) !== null)!;
    expect(home).toBeDefined();
    const owner = m.households.get(home.household)!.members[0]!;
    let ox = home.x + home.fx * 1.5;
    let oz = home.z + home.fz * 1.5;
    const agents = {
      positionOf: (id: number) => (id === owner ? new Vector3(ox, 0, oz) : null),
    } as unknown as AgentsLayer;
    const layer = petsLayer();
    const ctx: LayerContext = {
      scene: new Scene(),
      mirror: m,
      material: undefined as never,
      invalidate: () => {},
      camera: new PerspectiveCamera(),
    };
    layer.init(ctx);
    layer.setAgents(agents);
    for (let i = 0; i < 120; i++) {
      // The owner strolls along the street.
      ox += home.fz * 0.01;
      oz -= home.fx * 0.01;
      layer.frame?.(1 / 30);
    }
    expect(layer.counts.dogs).toBeGreaterThan(0);
    expect(layer.counts.out).toBeGreaterThanOrEqual(1);
  });
});

describe('how they are drawn', () => {
  it('on their joints near and far, in two pieces far off, and never without their legs', () => {
    const m = mirror();
    m.tick.value = 10 * TICKS_PER_DAY + (8 - START_HOUR) * TICKS_PER_HOUR;
    // One household that keeps a dog, waiting at its door.
    const home = homeDoors(m).find((h) => dogOf(h.household) !== null && dogAtHome(m, h, 8))!;
    for (const id of [...m.households.keys()]) if (id !== home.household) m.households.delete(id);
    m.hamletRevision.value++;
    const at = dogAtHome(m, home, 8)!;
    const camera = new PerspectiveCamera();
    const scene = new Scene();
    const layer = petsLayer();
    layer.init({ scene, mirror: m, material: undefined as never, invalidate: () => {}, camera });
    const drawn = (height: number, near: number): number[] => {
      layer.setNear(near);
      camera.position.set(at.x, height, at.z);
      camera.updateMatrixWorld();
      layer.frame?.(1 / 30);
      const counts: number[] = [];
      scene.traverse((o) => {
        const n = (o as InstancedMesh).isInstancedMesh ? (o as InstancedMesh).count : 0;
        if (n) counts.push(n);
      });
      return counts.sort((a, b) => a - b);
    };
    // Near: its body, head, ears and tail, two of each leg's upper part and two of each lower. A draw each.
    expect(drawn(4, 14)).toEqual([1, 1, 1, 1, 2, 2, 2, 2]);
    // Farther the ears are on the head, and one lower part does for all four legs.
    expect(drawn(10, 0)).toEqual([1, 1, 1, 2, 2, 4]);
    // Far off: the trunk, and four legs.
    expect(drawn(22, 0)).toEqual([1, 4]);
    expect(drawn(40, 0)).toEqual([]);
    layer.dispose?.();
  });
});

describe('how they settle', () => {
  it('a dog goes round three times before it lies down, and ends as it began', () => {
    expect(dogTurns(0)).toEqual({ turned: 0, off: 0 });
    expect(dogTurns(1).turned).toBeCloseTo(6 * Math.PI, 6);
    expect(dogTurns(1).off).toBeCloseTo(0, 6);
    let last = 0;
    for (let u = 0; u <= 1; u += 0.02) {
      const t = dogTurns(u);
      expect(t.turned).toBeGreaterThanOrEqual(last);
      expect(t.off).toBeLessThan(0.06);
      last = t.turned;
    }
  });

  it("a gable is the roof's own ridge, off the chimneys and lower than they are", () => {
    const m = mirror();
    const stacks = chimneysOf(m);
    let found = 0;
    for (const c of stacks) {
      const g = gableOf(m, c.id);
      if (!g) continue;
      found++;
      expect(g.y).toBeLessThan(c.y);
      expect(g.y).toBeGreaterThan(c.y * 0.5);
      for (const s of stacks) expect(Math.hypot(s.x - g.x, s.z - g.z), `house ${c.id}`).toBeGreaterThan(0.18);
      expect(gableOf(m, c.id)).toBe(g);
    }
    expect(found).toBeGreaterThan(stacks.length * 0.6);
  });

  it('a cat finds a warm wall or a roof on a fine day, the same one for both seats', () => {
    expect(catWeather(1, 3, 12, true)).toBe(true);
    expect(catWeather(1, 3, 12, false)).toBe(false);
    expect(catWeather(3, 3, 12, true)).toBe(false);
    expect(catWeather(1, 3, 22, true)).toBe(false);
    for (const w of CAT_WALLS) {
      expect(wallTop(w), w).toBeGreaterThan(0.08);
      expect(wallTop(w), w).toBeLessThan(0.7);
    }
    const m = mirror();
    let found = 0;
    for (let day = 1; day <= 12; day++) {
      const b = [...m.buildings.values()][0]!;
      const cats = sunnyCats(m, b.x, b.z, day, 2);
      expect(sunnyCats(m, b.x, b.z, day, 2)).toEqual(cats);
      expect(cats.length).toBeLessThanOrEqual(2);
      for (const c of cats) expect(c.y).toBeGreaterThan(0.1);
      found += cats.length;
    }
    expect(found).toBeGreaterThan(0);
  });
});
