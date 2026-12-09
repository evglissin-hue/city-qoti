// P9E0: every resident pool carries the gait attribute the rig shader reads, zeros unless pushed.
import { createResidentMaterial, GAIT_ATTRIBUTE, GAIT_SIZE, residentGeometry } from '@qoti/art';
import { Color, Matrix4, Scene, type InstancedBufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { Pool } from './agents';

describe('the resident pools gait (P9E0)', () => {
  it('writes zeros by default and a figure gait when pushed with one, through a regrow', () => {
    const scene = new Scene();
    const pool = new Pool(scene, residentGeometry('rabbit', 'full'), createResidentMaterial(), 1);
    const c = new Color();
    pool.push(new Matrix4(), c, c, c, 1, 0.5, 3);
    // The second push outgrows the one-instance mesh, so the first instance's gait must carry over.
    pool.push(new Matrix4(), c, c, c, 1, 0.5, 3, 0, { damp: 0.25, stride: 0.25, posture: -0.5 });
    pool.finish();
    const g = pool.mesh.geometry.getAttribute(GAIT_ATTRIBUTE) as InstancedBufferAttribute;
    expect(g.itemSize).toBe(GAIT_SIZE);
    expect(pool.mesh.count).toBe(2);
    expect(Array.from(g.array.slice(0, 8))).toEqual([0, 0, 0, 0, 0.25, 0.25, -0.5, 0]);
    pool.dispose();
  });
});
