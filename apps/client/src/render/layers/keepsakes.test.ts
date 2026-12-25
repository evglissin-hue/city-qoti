// @vitest-environment happy-dom
// What happened at a place, standing on it: on the very bench it happened on, never two on one perch, one
// mesh for the whole town, and there only from near by.
import { STAKE, STAKE_SUNK } from '@qoti/art';
import { content } from '@qoti/content';
import { MAP_SIZE, TILE_FP, type DecorView, type PlaceMemory, type PlaceView } from '@qoti/sim';
import { MeshLambertMaterial, PerspectiveCamera, Scene, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror, type MirrorChange } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { KEEPSAKES_NEAR, keepsakesGeometry, keepsakesLayer, standingKeepsakes } from './keepsakes';
import type { LayerContext } from './types';

const at = (x: number, z: number) => z * MAP_SIZE + x;
const memory = (kind: string, tile: number, day = 5): PlaceMemory => ({
  kind,
  day,
  who: [],
  text: `${kind}.`,
  tile,
});

function town() {
  const m = new Mirror();
  const put = (id: number, def: string, x: number, z: number, rot = 0) =>
    m.decor.set(id, {
      id,
      def,
      fx: (x + 0.5) * TILE_FP,
      fz: (z + 0.5) * TILE_FP,
      rot,
      builtBy: 0,
    } as DecorView);
  const remembers = (id: string, members: number[], memories: PlaceMemory[]) =>
    m.places.set(id, { id, members, memories } as unknown as PlaceView);
  return { m, put, remembers };
}

const foot = (k: { matrix: { elements: number[] } }) =>
  new Vector3(k.matrix.elements[12], k.matrix.elements[13], k.matrix.elements[14]);

describe('where a keepsake stands', () => {
  it('is on the very bench of a green it happened on', () => {
    const { m, put, remembers } = town();
    put(1, 'bench', 40, 40);
    put(2, 'bench', 48, 40);
    put(3, 'lamp-post', 41, 40);
    remembers('site:village-green:1', [1, 2, 3], [memory('picnic', at(40, 40)), memory('tea', at(48, 41))]);
    const [picnic, tea] = standingKeepsakes(m);
    expect(foot(picnic!).x).toBeGreaterThan(40);
    expect(foot(picnic!).x).toBeLessThan(41);
    expect(foot(tea!).x).toBeGreaterThan(48);
    // The lamp beside the bench holds nothing while there is a seat to hang it on.
    expect(picnic!.stake || tea!.stake).toBe(false);
  });

  it('is a perch of its own for each of five, off the ground, whichever way the bench is turned', () => {
    for (const rot of [0, 1, 2, 3]) {
      const { m, put, remembers } = town();
      put(1, 'bench', 40, 40, rot);
      const kinds = ['newcomers', 'first-evening', 'proposal', 'wedding', 'festival'];
      remembers(
        'seats:1',
        [1],
        kinds.map((k, i) => memory(k, at(40, 40), i)),
      );
      const feet = standingKeepsakes(m).map(foot);
      expect(feet).toHaveLength(5);
      for (const [i, a] of feet.entries()) {
        expect(a.y).toBeGreaterThan(0.1);
        expect(Math.max(Math.abs(a.x - 40.5), Math.abs(a.z - 40.5))).toBeLessThan(0.75);
        // A bow beside a horseshoe takes up a little over a tenth of a tile between their middles.
        for (const b of feet.slice(i + 1)) expect(a.distanceTo(b)).toBeGreaterThan(0.11);
      }
    }
  });

  it('has somewhere to stand on every piece there is, a tree with nothing made in it too', () => {
    for (const { id: def } of content.decor) {
      const { m, put, remembers } = town();
      put(1, def, 40, 40);
      remembers(
        'seats:1',
        [1],
        ['picnic', 'tea', 'wedding', 'festival', 'proposal'].map((k, i) => memory(k, at(40, 40), i)),
      );
      const list = standingKeepsakes(m);
      expect(list, def).toHaveLength(5);
      // By the piece, and in one draw with a middle and a size (a camera has to be told where to look for it).
      for (const k of list) expect(foot(k).distanceTo(new Vector3(40.5, 0, 40.5)), def).toBeLessThan(4);
      const geo = keepsakesGeometry(list)!;
      geo.computeBoundingSphere();
      expect(Number.isFinite(geo.boundingSphere!.radius), def).toBe(true);
    }
  });

  it('hangs by its hook from the rail, and its stake is driven into the ground', () => {
    const box = (memories: PlaceMemory[], bench: boolean) => {
      const { m, put, remembers } = town();
      if (bench) put(1, 'bench', 40, 40);
      remembers('seats:1', bench ? [1] : [], memories);
      const [k] = standingKeepsakes(m);
      const geo = keepsakesGeometry([k!])!;
      geo.computeBoundingBox();
      return { hook: k!.matrix.elements[13]!, ...geo.boundingBox! };
    };
    for (const kind of ['picnic', 'raid-turned', 'wedding']) {
      const { hook, min, max } = box([memory(kind, at(40, 40))], true);
      expect(max.y, kind).toBeGreaterThan(hook - 0.03);
      expect(min.y, kind).toBeLessThan(hook - 0.02);
      expect(min.y, kind).toBeGreaterThan(hook - 0.15);
    }
    // A painted pebble has nothing to hang by: it sits on the rail.
    const pebble = box([memory('newcomers', at(40, 40))], true);
    expect(Math.abs(pebble.min.y - pebble.hook)).toBeLessThan(0.02);
    const { hook, min } = box([memory('picnic', at(40, 40))], false);
    expect(min.y).toBeCloseTo(hook - STAKE - STAKE_SUNK, 2);
  });

  it('is a stake by the door where there is nothing to hang it on, and what nobody has heard of stands nowhere', () => {
    const { m, remembers } = town();
    remembers('host:9', [], [memory('raid-turned', at(60, 60)), memory('no-such-thing', at(60, 60))]);
    const list = standingKeepsakes(m);
    expect(list.map((k) => [k.index, k.stake])).toEqual([[0, true]]);
  });
});

describe('the layer', () => {
  function setup(distance: number) {
    const t = town();
    t.put(1, 'bench', 40, 40);
    const env = createWorldEnv(new PerspectiveCamera(60, 1.6, 0.5, 500));
    env.focus.set(40, 0, 40);
    const look = (d: number) => env.camera.position.set(40, 0, 40 + d);
    look(distance);
    const scene = new Scene();
    let drawn = 0;
    const layer = keepsakesLayer();
    layer.init({
      scene,
      mirror: t.m,
      material: new MeshLambertMaterial(),
      invalidate: () => drawn++,
      camera: env.camera,
      env,
    } as LayerContext);
    const mesh = () => scene.children[0] as Mesh | undefined;
    const write = (memories: PlaceMemory[]) => {
      t.remembers('seats:1', [1], memories);
      t.m.placesRevision.value++;
    };
    return { ...t, layer, look, mesh, write, scene, drawn: () => drawn };
  }

  it('is one mesh for all of them, made again only when a memory comes, goes or is moved', () => {
    const s = setup(12);
    expect(s.mesh()).toBeUndefined();
    s.write([memory('picnic', at(40, 40)), memory('tea', at(40, 40))]);
    const first = s.mesh();
    expect(s.scene.children).toHaveLength(1);
    const n = s.drawn();
    s.write([memory('picnic', at(40, 40)), memory('tea', at(40, 40))]);
    expect(s.mesh()).toBe(first);
    expect(s.drawn()).toBe(n);
    // The bench is nudged along, and its ribbon with it.
    s.put(1, 'bench', 41, 40);
    s.layer.update({ full: false, rects: new Map(), added: ['decor:1'] } as unknown as MirrorChange);
    expect(s.mesh()).not.toBe(first);
    expect(s.scene.children).toHaveLength(1);
    s.write([]);
    expect(s.scene.children).toHaveLength(0);
    s.layer.dispose();
  });

  it('is there from near by and not from over the roofs, and says so only when that changes', () => {
    const s = setup(12);
    s.write([memory('picnic', at(40, 40))]);
    expect(s.mesh()!.visible).toBe(true);
    expect(s.layer.frame!(0.016)).toBe(false);
    s.look(KEEPSAKES_NEAR + 5);
    expect(s.layer.frame!(0.016)).toBe(true);
    expect(s.mesh()!.visible).toBe(false);
    expect(s.layer.frame!(0.016)).toBe(false);
  });

  it('draws a town of forty things in a few thousand triangles', () => {
    const { m, put, remembers } = town();
    const kinds = ['proposal', 'tea', 'raid-turned', 'festival', 'high-water', 'wish', 'circus', 'newcomers'];
    for (let i = 0; i < 8; i++) {
      put(i + 1, 'bench', 40 + i * 3, 40);
      remembers(
        `seats:${i + 1}`,
        [i + 1],
        [0, 1, 2, 3, 4].map((n) => memory(kinds[(i + n) % kinds.length]!, at(40 + i * 3, 40), n)),
      );
    }
    const geo = keepsakesGeometry(standingKeepsakes(m))!;
    const triangles = (geo.index?.count ?? geo.getAttribute('position').count) / 3;
    expect(triangles).toBeLessThan(9000);
  });
});
