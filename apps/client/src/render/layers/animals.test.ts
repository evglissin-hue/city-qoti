// The herds as they are drawn, frame after frame, through their day: nothing about a beast leaps, and a foot that is on
// the ground stays where it is.
import { animalArt, type AnimalGuise, type AnimalKind } from '@qoti/art';
import { TICKS_PER_HOUR, TICKS_PER_SECOND, type BuildingView } from '@qoti/sim';
import { Matrix4, PerspectiveCamera, Scene, Vector3, type BufferGeometry, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import type { Beast, Stock } from '../herd';
import { groundY } from '../surface';
import { animalsLayer } from './animals';
import type { LayerContext } from './types';

const KIND: Partial<Record<Stock, [AnimalKind, AnimalGuise?]>> = {
  calf: ['cow', 'calf'],
  cow: ['cow'],
  goat: ['goat'],
  kid: ['goat', 'kid'],
  lamb: ['sheep', 'lamb'],
  pig: ['pig'],
  piglet: ['pig', 'piglet'],
  sheep: ['sheep'],
};
const artOf = (b: Beast) => {
  const [kind, guise] = KIND[b.stock]!;
  return animalArt(kind, b.breed, 'far', b.guise ?? guise);
};

/** Whether a mesh is one of a part's (the pools copy it). */
const madeOf = (m: InstancedMesh, g: BufferGeometry): boolean => {
  const [a, b] = [m.geometry.getAttribute('position').array, g.getAttribute('position').array];
  return a.length === b.length && a[0] === b[0] && a[7] === b[7] && a[a.length - 1] === b[b.length - 1];
};

interface Part {
  beast: Beast;
  what: 'body' | 'foot' | 'head';
  at: Vector3;
}

/** One pen for so many seconds from an hour of a day, thirty frames a second, and where every part is at each. */
function* watch(def: string, hour: number, seconds: number, season = 0): Generator<Part[]> {
  const mirror = new Mirror();
  mirror.buildings.set(9, {
    id: 9,
    def,
    x: 20,
    z: 20,
    rot: 0,
    builtBy: 0,
    handmade: false,
    stage: 'built',
    foundation: false,
  } as BuildingView);
  const scene = new Scene();
  const layer = animalsLayer();
  const start = (season * 6 + 2) * 24 * TICKS_PER_HOUR + hour * TICKS_PER_HOUR;
  mirror.tick.value = start;
  mirror.clock.value = { ...mirror.clock.value, speed: 1 };
  layer.init({
    scene,
    mirror,
    material: undefined as never,
    invalidate: () => {},
    camera: new PerspectiveCamera(),
  } as LayerContext);
  const m = new Matrix4();
  for (let f = 0; f < seconds * 30; f++) {
    mirror.tick.value = start + Math.floor((f / 30) * TICKS_PER_SECOND);
    layer.frame?.(1 / 30);
    const meshes = scene.children as InstancedMesh[];
    const used = new Map<InstancedMesh, number>();
    const next = (g: BufferGeometry): Matrix4 => {
      const mesh = meshes.find((x) => madeOf(x, g) && x.count > 0)!;
      const i = used.get(mesh) ?? 0;
      used.set(mesh, i + 1);
      mesh.getMatrixAt(i, m);
      return m;
    };
    const out: Part[] = [];
    for (const life of layer.lives())
      for (const beast of life.beasts) {
        if (beast.mode === 'gone' || !KIND[beast.stock]) continue;
        const a = artOf(beast);
        const { lower } = a.quad!.limbs;
        const { lower: long } = a.quad!.limbs.built;
        out.push({ beast, what: 'body', at: new Vector3(0, a.neck[1], 0).applyMatrix4(next(a.body)) });
        out.push({ beast, what: 'head', at: new Vector3(...a.neck).applyMatrix4(next(a.head)) });
        for (let i = 0; i < 4; i++)
          out.push({ beast, what: 'foot', at: new Vector3(0, -long, 0).applyMatrix4(next(lower)) });
      }
    // (The first second is the feet being put down.)
    if (f > 30) yield out.map((p) => ({ ...p, at: p.at.setY(p.at.y - groundY(mirror, p.at.x, p.at.z)) }));
  }
  layer.dispose();
}

describe('the herds, frame after frame', () => {
  for (const [def, hour, season] of [
    ['sheep-pasture', 7, 0],
    ['sheep-pasture', 10, 2],
    ['dairy', 9, 0],
    ['farmstead', 10, 0],
  ] as const)
    it(`${def} at ${hour} in season ${season}: nothing leaps, and no foot slides or sinks`, () => {
      let was: Part[] | null = null;
      const most = { body: 0, foot: 0, head: 0 };
      let [slid, sunk, steps] = [0, 0, 0];
      for (const now of watch(def, hour, 14, season)) {
        for (const [i, p] of now.entries()) {
          const q = was?.[i];
          const b = p.beast;
          if (q?.beast !== b || was!.length !== now.length) continue;
          const far = p.at.distanceTo(q.at);
          most[p.what] = Math.max(most[p.what], far / b.size);
          if (p.what !== 'foot' || b.rest > 0 || b.prest > 0 || b.show !== 'none') continue;
          sunk = Math.min(sunk, p.at.y);
          if (Math.max(p.at.y, q.at.y) < 1e-4) slid = Math.max(slid, far);
          else steps++;
        }
        was = now;
      }
      expect(steps).toBeGreaterThan(100);
      // (Tiles a frame. The most a body goes is a lamb at a run, 0.016, and a foot is there four times as fast.)
      expect(most.body).toBeLessThan(0.03);
      expect(most.head).toBeLessThan(0.03);
      expect(most.foot).toBeLessThan(0.09);
      // (Two thousandths under, as a hoof rolls over its toe; and half a hundredth along as one leaves the ground.)
      expect(sunk).toBeGreaterThan(-0.004);
      expect(slid).toBeLessThan(0.006);
    });
});
