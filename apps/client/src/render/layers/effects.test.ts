// @vitest-environment happy-dom
// The works' plumes in the effects layer: where they stand, what they cost, and Low's switch.
import type { BuildingView } from '@qoti/sim';
import { PerspectiveCamera, Scene, type InstancedBufferGeometry, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { PUFFS_PER_PLUME } from '../plumes';
import { effectsLayer } from './effects';
import type { LayerContext } from './types';

const building = (
  id: number,
  def: string,
  x: number,
  z: number,
  over: Partial<BuildingView> = {},
): BuildingView => ({
  id,
  def,
  x,
  z,
  rot: 0,
  builtBy: 0,
  handmade: false,
  stage: 'built',
  foundation: false,
  ...over,
});

function setup(mirror: Mirror) {
  const env = createWorldEnv(new PerspectiveCamera());
  const scene = new Scene();
  const ctx: LayerContext = {
    scene,
    mirror,
    material: undefined as never,
    invalidate: () => {},
    camera: env.camera,
    env,
  };
  const layer = effectsLayer();
  layer.init(ctx);
  const plumes = () => scene.getObjectByName('plumes') as Mesh<InstancedBufferGeometry> | undefined;
  return { layer, scene, env, plumes };
}

describe('the effects layer', () => {
  it('draws no plume over a town with no works smoking', () => {
    const m = new Mirror();
    m.buildings.set(1, building(1, 'cottage', 20, 20));
    m.buildings.set(2, building(2, 'steam-mill', 40, 40));
    const r = setup(m);
    expect(r.layer.plumes()).toEqual([]);
    expect(r.plumes()).toBeUndefined();
  });

  it("puts a steam mill's plume in one draw, thicker when it burned more, and never over a site", () => {
    const m = new Mirror();
    m.buildings.set(2, building(2, 'steam-mill', 40, 40, { smoke: 30 }));
    m.buildings.set(3, building(3, 'steam-mill', 60, 40, { smoke: 100 }));
    m.buildings.set(4, building(4, 'steam-mill', 80, 40, { smoke: 100, stage: 'site' }));
    const r = setup(m);
    const stacks = r.layer.plumes();
    expect(stacks.length).toBeGreaterThanOrEqual(2);
    const mesh = r.plumes()!;
    expect(mesh.geometry.instanceCount).toBe(stacks.length * PUFFS_PER_PLUME);
    const near = (x: number) => stacks.filter((s) => Math.abs(s.x - x) < 4);
    expect(near(41).length).toBeGreaterThan(0);
    expect(near(81)).toEqual([]);
    expect(near(61)[0]!.thick).toBeGreaterThan(near(41)[0]!.thick);
    // Above the roof, not at the ground.
    for (const s of stacks) expect(s.y).toBeGreaterThan(1);
    // A moving layer: it asks for frames while a plume stands.
    expect(r.layer.motion).toBe('moving');
    expect(r.layer.frame?.(0.016)).toBe(true);
  });

  it('follows the day: a mill that rested shows nothing the day after', () => {
    const m = new Mirror();
    m.buildings.set(2, building(2, 'steam-mill', 40, 40, { smoke: 60 }));
    const r = setup(m);
    expect(r.plumes()).toBeDefined();
    m.buildings.set(2, building(2, 'steam-mill', 40, 40));
    r.layer.update({ full: false, buildings: new Set([2]), rects: new Map() } as never);
    expect(r.plumes()).toBeUndefined();
    expect(r.layer.plumes()).toEqual([]);
  });

  it('hides the plumes with the smoke on Low, and stops asking for frames', () => {
    const m = new Mirror();
    m.buildings.set(2, building(2, 'steam-mill', 40, 40, { smoke: 60 }));
    const r = setup(m);
    r.layer.setSmoke(false);
    expect(r.plumes()!.visible).toBe(false);
    expect(r.layer.frame?.(0.016)).toBe(false);
    r.layer.setSmoke(true);
    expect(r.plumes()!.visible).toBe(true);
  });

  it("leans the plumes by the strength of the sim's wind", () => {
    const m = new Mirror();
    m.buildings.set(2, building(2, 'steam-mill', 40, 40, { smoke: 60 }));
    m.weather.value = { ...(m.weather.value ?? {}), wind: { dir: 2, strength: 3 } } as never;
    const r = setup(m);
    const lean = (r.plumes()!.material as unknown as { uniforms: { uLean: { value: number } } }).uniforms
      .uLean;
    expect(lean.value).toBe(1);
    m.weather.value = { ...m.weather.value, wind: { dir: 2, strength: 0 } } as never;
    r.layer.frame?.(0.5);
    expect(lean.value).toBeLessThan(1);
    expect(lean.value).toBeGreaterThan(0.18);
  });
});
