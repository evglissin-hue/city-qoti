// @vitest-environment node
// A day of the grown village with everybody at a walk of their own (pace.ts) and through their own doors: whoever stops
// being drawn is indoors by then, and whoever starts to be is indoors still. The class check for the villager who was
// seen to vanish at the end of a path: nobody does, and nobody is suddenly there.
import { readFileSync } from 'node:fs';
import {
  AGENT_STRIDE,
  AgentAnim,
  agentFrame,
  applyTurn,
  base64ToBytes,
  buildView,
  createTickCtx,
  deserialize,
  MAP_SIZE,
  START_HOUR,
  TICKS_PER_DAY,
  TICKS_PER_HOUR,
} from '@qoti/sim';
import { expect, it } from 'vitest';
import { readValleyFile } from '../app/valleyFile';
import { keepSeats } from '../state/keepSeats';
import { Mirror } from '../state/mirror';
import { doorwayAt } from './doorways';
import { Pace } from './pace';

it('lets nobody vanish in the open, or be there all of a sudden', { timeout: 60_000 }, () => {
  const bytes = readFileSync(new URL('../app/fixtures/grown.qoti', import.meta.url));
  const s = deserialize(base64ToBytes(readValleyFile(new Uint8Array(bytes)).snapshot.data));
  s.time.connected = [0];
  s.guide.over = true;
  const ctx = createTickCtx(s);
  const m = new Mirror();
  m.load(buildView(s));
  const pace = new Pace();
  const hour = (): number => ((s.tick + START_HOUR * TICKS_PER_HOUR) % TICKS_PER_DAY) / TICKS_PER_HOUR;
  /** Behind a wall, or over the edge of the map on the road out of the valley. */
  const inside = (x: number, z: number): boolean => {
    const [tx, tz] = [Math.floor(x), Math.floor(z)];
    if (tx < 0 || tz < 0 || tx >= MAP_SIZE || tz >= MAP_SIZE) return true;
    return m.occupant(tx, tz) !== 0;
  };
  const open: string[] = [];
  let [went, came] = [0, 0];
  let before: Float32Array = new Float32Array(0);
  let last = new Map<number, [number, number]>();
  for (let tick = 0; tick < TICKS_PER_DAY; tick++) {
    applyTurn(s, { t: s.lastTurn + 1, cmds: [] }, ctx);
    const patches = ctx.dirty.collectPatches(s.map);
    const events = ctx.events;
    ctx.events = [];
    m.apply({ t: s.lastTurn, tick: s.tick, events, patches } as never);
    const frame = agentFrame(s);
    keepSeats(before, frame);
    before = frame;
    const rows = pace.step({
      frame,
      prev: frame,
      prevIndex: undefined,
      alpha: 1,
      dt: 0.1,
      speed: 1,
      hour: Math.floor(s.tick / TICKS_PER_HOUR),
      inView: () => true,
      inStepWith: (id) => id,
      exact: () => false,
      door: (id, x, z) => doorwayAt(m, id, x, z),
    });
    const now = new Map<number, [number, number]>();
    for (let o = 0; o < rows.length; o += AGENT_STRIDE)
      if (rows[o + 5] !== AgentAnim.cart) now.set(rows[o]!, [rows[o + 1]!, rows[o + 2]!]);
    const say = (what: string, id: number, [x, z]: [number, number]): string =>
      `${id} ${what} at ${x.toFixed(2)}, ${z.toFixed(2)}, ${hour().toFixed(2)}`;
    if (tick > 0) {
      for (const [id, at] of last) {
        if (now.has(id)) continue;
        went++;
        if (!inside(...at)) open.push(say('gone', id, at));
      }
      for (const [id, at] of now) {
        if (last.has(id)) continue;
        came++;
        if (!inside(...at)) open.push(say('there', id, at));
      }
    }
    last = now;
  }
  expect(went).toBeGreaterThan(250);
  expect(came).toBeGreaterThan(250);
  expect(open).toEqual([]);
});
