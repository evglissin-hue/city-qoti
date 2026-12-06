import { DAYS_PER_SEASON } from '@qoti/sim';
import { BoxGeometry, MeshBasicMaterial, PerspectiveCamera, Scene, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { createWorldEnv } from './env';
import { addInstance, emptyScatterChunk, ScatterField } from './scatter';
import { seasonBlendAt } from './seasons';
import { cherryLook, StepCache, THIN_STEPS, thinStep } from './thin';

const spring = 0;
const summer = 1;
const autumn = 2;
const winter = 3;

describe('thinStep (V2B)', () => {
  it('follows the season table', () => {
    expect(thinStep(spring, 1)).toBe(0.5);
    for (let d = 2; d <= DAYS_PER_SEASON; d++) expect(thinStep(spring, d)).toBe(1);
    for (let d = 1; d <= DAYS_PER_SEASON; d++) expect(thinStep(summer, d)).toBe(1);
    expect([1, 2, 3, 4, 5, 6].map((d) => thinStep(autumn, d))).toEqual([1, 1, 1, 0.75, 0.5, 0.25]);
    for (let d = 1; d <= DAYS_PER_SEASON; d++) expect(thinStep(winter, d)).toBe(0);
  });

  it('only ever gives one of the five steps, and changes at most once a day over a year', () => {
    let prev = thinStep(winter, DAYS_PER_SEASON);
    let changes = 0;
    for (let year = 0; year < 2; year++) {
      for (let season = 0; season < 4; season++) {
        for (let day = 1; day <= DAYS_PER_SEASON; day++) {
          const step = thinStep(season, day);
          expect(THIN_STEPS).toContain(step);
          // The hour is not an input, so every frame of a day gives the same step by construction.
          expect(thinStep(season, day)).toBe(step);
          if (step !== prev) changes++;
          prev = step;
        }
      }
    }
    // Two years: per year the steps go 0 to 0.5 to 1 to 0.75, 0.5, 0.25, 0, which is six changes.
    expect(changes).toBe(12);
  });
});

describe('StepCache (V2B)', () => {
  it('builds each step once, however many days walk through it', () => {
    const made: number[] = [];
    const cache = new StepCache<{ thin: number }>((thin) => {
      made.push(thin);
      return { thin };
    });
    for (let year = 0; year < 2; year++)
      for (let season = 0; season < 4; season++)
        for (let day = 1; day <= DAYS_PER_SEASON; day++) {
          const step = thinStep(season, day);
          expect(cache.get(step).thin).toBe(step);
        }
    expect(cache.builds).toBeLessThanOrEqual(5);
    expect(made.length).toBe(cache.builds);
    expect(new Set(made).size).toBe(made.length);
    expect([...cache.values()].length).toBe(cache.builds);
  });
});

describe('ScatterField.setGeometry (V2B)', () => {
  it('swaps the geometry of the kind and its existing mesh without rebuilding instances', () => {
    const scene = new Scene();
    const env = createWorldEnv(new PerspectiveCamera());
    const a = new BoxGeometry(1, 1, 1);
    const b = new BoxGeometry(2, 2, 2);
    const field = new ScatterField(
      scene,
      new MeshBasicMaterial(),
      [{ id: 'k', high: a, shadows: false }],
      env,
    );
    const chunk = emptyScatterChunk(1);
    addInstance(chunk, 0, 8, 0, 8, 0, 1, 0, 0, 1, 1, 1, 1);
    field.setChunk(0, chunk);
    const camera = new PerspectiveCamera(60, 1, 0.1, 500);
    camera.position.set(8, 6, 16);
    camera.lookAt(8, 0, 8);
    expect(field.update(camera)).toBe(true);
    const mesh = scene.children[0] as InstancedMesh;
    expect(mesh.geometry).toBe(a);
    expect(mesh.count).toBe(1);

    field.setGeometry(0, b);
    expect(field.kinds[0]!.high).toBe(b);
    expect(mesh.geometry).toBe(b);
    expect(mesh.count).toBe(1);
    expect(scene.children.length).toBe(1);
  });
});

describe('ScatterField.setChunk (V2B)', () => {
  it('refills at once when trees are planted into a chunk in view that was built empty', () => {
    const scene = new Scene();
    const env = createWorldEnv(new PerspectiveCamera());
    const field = new ScatterField(
      scene,
      new MeshBasicMaterial(),
      [{ id: 'k', high: new BoxGeometry(1, 1, 1), shadows: false }],
      env,
    );
    const camera = new PerspectiveCamera(60, 1, 0.1, 500);
    camera.position.set(8, 6, 16);
    camera.lookAt(8, 0, 8);
    // A neighbor with trees, so the field has drawn something; chunk 0 starts empty.
    const other = emptyScatterChunk(1);
    addInstance(other, 0, 24, 0, 8, 0, 1, 0, 0, 1, 1, 1, 1);
    field.setChunk(1, other);
    field.setChunk(0, emptyScatterChunk(1));
    expect(field.update(camera)).toBe(true);
    expect(field.update(camera)).toBe(false);
    const planted = emptyScatterChunk(1);
    addInstance(planted, 0, 8, 0, 8, 0, 1, 0, 0, 1, 1, 1, 1);
    field.setChunk(0, planted);
    // The camera has not moved: the new trees still show on the next update.
    expect(field.update(camera)).toBe(true);
    expect(field.drawn.get('k')!.high).toBe(2);
  });
});

describe('ScatterField.setChunk (P6, the still frame holds while far chunks stream)', () => {
  /** A field of small things (seen within 10) and big ones (seen from anywhere), and a far camera. */
  function farField() {
    const scene = new Scene();
    const env = createWorldEnv(new PerspectiveCamera());
    const field = new ScatterField(
      scene,
      new MeshBasicMaterial(),
      [
        { id: 'small', high: new BoxGeometry(1, 1, 1), maxDistance: 10, shadows: false },
        { id: 'big', high: new BoxGeometry(1, 1, 1), shadows: false },
      ],
      env,
    );
    const camera = new PerspectiveCamera(60, 1, 0.1, 500);
    camera.position.set(8, 30, 60);
    camera.lookAt(8, 0, 8);
    const chunk = (small: [number, number][], big: [number, number][]) => {
      const c = emptyScatterChunk(2);
      for (const [x, z] of small) addInstance(c, 0, x, 0, z, 0, 1, 0, 0, 1, 1, 1, 1);
      for (const [x, z] of big) addInstance(c, 1, x, 0, z, 0, 1, 0, 0, 1, 1, 1, 1);
      return c;
    };
    return { field, camera, chunk };
  }

  it('refills for a rebuild that changes what is drawn, not for one that only moves things out of reach', () => {
    const { field, camera, chunk } = farField();
    field.setChunk(0, chunk([[6, 6]], [[8, 8]]));
    expect(field.update(camera)).toBe(true);
    expect(field.drawn.get('small')!.high).toBe(0);
    expect(field.update(camera)).toBe(false);
    // The small things moved (a quality change moved the carpet): too far off to see, no refill.
    field.setChunk(0, chunk([[7, 7]], [[8, 8]]));
    expect(field.update(camera)).toBe(false);
    // A big one moved: that shows from here.
    field.setChunk(0, chunk([[7, 7]], [[9, 8]]));
    expect(field.update(camera)).toBe(true);
    expect(field.update(camera)).toBe(false);
    // Nearer, the small things are within reach, and a rebuild that moves them refills at once.
    camera.position.set(8, 3, 14);
    camera.lookAt(8, 0, 8);
    expect(field.update(camera)).toBe(true);
    expect(field.drawn.get('small')!.high).toBe(1);
    field.setChunk(0, chunk([[6, 7]], [[9, 8]]));
    expect(field.update(camera)).toBe(true);
  });

  it('waits for the camera on a first build of small things far off, but not on a big one', () => {
    const { field, camera, chunk } = farField();
    // A neighbor with a big thing, so the field has drawn something; chunk 0 starts empty.
    field.setChunk(1, chunk([], [[24, 8]]));
    field.setChunk(0, emptyScatterChunk(2));
    expect(field.update(camera)).toBe(true);
    expect(field.update(camera)).toBe(false);
    field.setChunk(0, chunk([[8, 8]], []));
    expect(field.update(camera)).toBe(false);
    field.setChunk(0, chunk([[8, 8]], [[8, 8]]));
    expect(field.update(camera)).toBe(true);
    expect(field.drawn.get('big')!.high).toBe(2);
  });
});

describe('cherryLook (R3X)', () => {
  it('blossoms on spring days 1 to 4, as the woods do', () => {
    for (const d of [1, 2, 3, 4]) expect(cherryLook(0, d)).toBe('blossom');
    // seasonBlendAt's blossom is gone on day 5 by evening.
    expect(seasonBlendAt(0, 5, 22).blossom).toBeLessThan(0.01);
    expect(seasonBlendAt(0, 4, 12).blossom).toBeGreaterThan(0.5);
  });

  it('is in leaf from spring day 5 through summer and autumn day 1', () => {
    for (const d of [5, 6]) expect(cherryLook(0, d)).toBe('leaf');
    for (let d = 1; d <= 6; d++) expect(cherryLook(1, d)).toBe('leaf');
    expect(cherryLook(2, 1)).toBe('leaf');
  });

  it('turns from autumn day 2 to its end, and is in leaf in winter', () => {
    for (let d = 2; d <= 6; d++) expect(cherryLook(2, d)).toBe('autumn');
    for (let d = 1; d <= 6; d++) expect(cherryLook(3, d)).toBe('leaf');
  });
});
