// @vitest-environment happy-dom
// An evening of the grown village as the agents layer draws it, scenes and all: whoever stops being drawn is indoors by
// then, and so is whoever starts to be (doorways.long.test.ts holds a whole day to it, without the layer).
import { readFileSync } from 'node:fs';
import {
  agentFrame,
  applyTurn,
  base64ToBytes,
  buildView,
  createTickCtx,
  deserialize,
  MAP_SIZE,
  runTick,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import { MeshBasicMaterial, PerspectiveCamera, Scene } from 'three';
import { expect, it } from 'vitest';
import { readValleyFile } from '../../app/valleyFile';
import { Mirror } from '../../state/mirror';
import { createWorldEnv } from '../env';
import { agentsLayer } from './agents';

// (A day of the grown village takes 27 seconds on an ordinary host.)
it('has folk go and come by their doors, whatever scene they are in', { timeout: 120_000 }, () => {
  const bytes = readFileSync(`${process.cwd()}/apps/client/src/app/fixtures/grown.qoti`);
  const s = deserialize(base64ToBytes(readValleyFile(new Uint8Array(bytes)).snapshot.data));
  s.time.connected = [0];
  s.guide.over = true;
  const ctx = createTickCtx(s);
  const hour = (): number => ((s.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR;
  while (Math.abs(hour() - 17) > 1e-6) {
    runTick(s, ctx);
    ctx.events.length = 0;
  }
  ctx.dirty.clear();
  const m = new Mirror();
  m.load(buildView(s));
  // The whole village in one picture.
  const camera = new PerspectiveCamera(100, 1.6, 0.1, 1000);
  camera.position.set(125, 130, 92);
  camera.up.set(0, 0, -1);
  camera.lookAt(125, 0, 92);
  camera.updateMatrixWorld();
  const env = createWorldEnv(camera);
  const layer = agentsLayer();
  layer.init({
    scene: new Scene(),
    mirror: m,
    material: new MeshBasicMaterial(),
    invalidate: () => {},
    camera,
    env,
  } as never);
  const inside = (x: number, z: number): boolean => {
    const [tx, tz] = [Math.floor(x), Math.floor(z)];
    if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return true;
    return m.occupant(tx, tz) !== 0;
  };
  const open: string[] = [];
  let [page, all] = [0, 0];
  let last = new Map<number, { x: number; z: number }>();
  for (let tick = 0; tick < 3 * TICKS_PER_HOUR; tick++) {
    applyTurn(s, { t: s.lastTurn + 1, cmds: [] }, ctx);
    const patches = ctx.dirty.collectPatches(s.map);
    const events = ctx.events;
    ctx.events = [];
    const change = m.apply({ t: s.lastTurn, tick: s.tick, events, patches } as never);
    layer.update(change);
    m.applyAgents(s.lastTurn, agentFrame(s), page * 1000);
    page += 0.1;
    layer.frame!(env.town.step(0.1, 1, page));
    const now = new Map<number, { x: number; z: number }>();
    for (const id of m.residents.keys()) {
      const p = layer.positionOf(id);
      if (p) now.set(id, { x: p.x, z: p.z });
    }
    for (const [what, a, b] of [
      ['gone', last, now],
      ['there', now, last],
    ] as const) {
      if (tick === 0) continue;
      for (const [id, p] of a) {
        if (b.has(id)) continue;
        all++;
        if (!inside(p.x, p.z))
          open.push(`${id} ${what} at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}, ${hour().toFixed(2)}`);
      }
    }
    last = now;
  }
  expect(all).toBeGreaterThan(100);
  expect(open).toEqual([]);
});
