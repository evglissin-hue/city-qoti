// @vitest-environment happy-dom
// The era's fireworks: one show on the moment's evening, solo too, never doubled with the together
// moment's or run a second night.
import { TICKS_PER_HOUR } from '@qoti/sim';
import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { Mirror, type MirrorChange } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { ERA_BEGAN, ERA_SHOW_HOUR, tickAtHour } from '../eraMoment';
import { festivalFxLayer } from './festivalFx';
import type { LayerContext } from './types';

function setup(turned: number, since: number) {
  const mirror = new Mirror();
  mirror.era.value = { era: 'steam', since, opens: { hearth: [], ledger: [] } };
  mirror.chronicle.value = [{ id: 1, tick: turned, kind: ERA_BEGAN, text: '', refs: [], seats: [] }];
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
  const layer = festivalFxLayer();
  layer.init(ctx);
  /** Moves the clock to `hour` on `day`, a few minutes in, and runs a frame. */
  const at = (day: number, hour: number): boolean => {
    mirror.tick.value = tickAtHour(day, hour) + TICKS_PER_HOUR / 6;
    return layer.frame?.(0.016) === true;
  };
  return { mirror, layer, at };
}

describe("the era's fireworks", () => {
  it('go up at nine on the evening of the moment, in a solo valley, and only that evening', () => {
    const r = setup(tickAtHour(40, 3), 40);
    expect(r.at(40, 12)).toBe(false);
    expect(r.at(40, ERA_SHOW_HOUR - 1)).toBe(false);
    expect(r.layer.glowing?.()).toBe(false);
    expect(r.at(40, ERA_SHOW_HOUR)).toBe(true);
    expect(r.layer.glowing?.()).toBe(true);
    // The show runs out (16 rockets, under a minute), and the hour brings no second one.
    for (let i = 0; i < 60 * 40; i++) r.layer.frame?.(0.05);
    expect(r.layer.glowing?.()).toBe(false);
    expect(r.at(40, ERA_SHOW_HOUR)).toBe(false);
    expect(r.at(41, ERA_SHOW_HOUR)).toBe(false);
  });

  it("are the together moment's own show when both seats are there: one show, not two", () => {
    const r = setup(tickAtHour(40, 3), 40);
    // The sealed Charter's fireworks arrive on the hour.
    r.mirror.tick.value = tickAtHour(40, ERA_SHOW_HOUR);
    r.layer.update({ full: false, rects: new Map(), together: ['fireworks'] } as unknown as MirrorChange);
    expect(r.layer.glowing?.()).toBe(true);
    for (let i = 0; i < 60 * 40; i++) r.layer.frame?.(0.05);
    expect(r.layer.glowing?.()).toBe(false);
    expect(r.at(40, ERA_SHOW_HOUR)).toBe(false);
  });

  it('wait for the next evening when the seal came late at night', () => {
    const r = setup(tickAtHour(40, 22) + 8, 40);
    expect(r.at(40, 22.5)).toBe(false);
    expect(r.at(41, ERA_SHOW_HOUR)).toBe(true);
  });
});
