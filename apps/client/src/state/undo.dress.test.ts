// P9H: dressing a whole street is one gesture of many build.customize commands; one undo takes it
// back, whichever turns carried them, and a home dressed alone stays its own undo.
import { content } from '@qoti/content';
import {
  applyTurn,
  buildView,
  canPlaceBuilding,
  createTickCtx,
  createWorld,
  defaultSettings,
  worldIndex,
  type Command,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from './mirror';
import { UndoStack } from './undo';

function rig(seed: string) {
  const world = createWorld(seed, defaultSettings());
  const ctx = createTickCtx(world);
  const mirror = new Mirror();
  mirror.load(buildView(world));
  const undo = new UndoStack(0);
  let seq = 0;
  const queue: { seq: number; cmd: Command }[] = [];
  const turn = () => {
    const t = { t: world.lastTurn + 1, cmds: queue.splice(0).map((q) => ({ seat: 0 as const, ...q })) };
    undo.sawTurn(t);
    applyTurn(world, t, ctx);
    const update = {
      t: world.lastTurn,
      tick: world.tick,
      events: ctx.events,
      patches: ctx.dirty.collectPatches(world.map),
    };
    ctx.events = [];
    undo.observe(mirror.apply(update), mirror);
  };
  const raw = (cmd: Command) => {
    queue.push({ seq: ++seq, cmd });
    return seq;
  };
  const submit = (cmd: Command) => {
    const before = undo.prepare(cmd, mirror);
    const s = raw(cmd);
    if (before) undo.submitted(s, cmd, before, mirror.lastTurn.value);
    return s;
  };
  raw({ t: 'sys.seatJoined', seat: 0 });
  turn();
  // Three houses in a row, placed without recording (they are the street, not the gesture).
  const def = content.buildingById.get('house')!;
  const reader = worldIndex(world).reader;
  const [x0, z0, x1, z1] = world.meta.startArea;
  const cx = Math.floor((x0 + x1) / 2);
  const cz = Math.floor((z0 + z1) / 2);
  let placed = 0;
  for (let dz = -12; dz <= 12 && placed < 3; dz++)
    for (let dx = -12; dx <= 12 && placed < 3; dx += 3)
      if (canPlaceBuilding(reader, def, cx + dx, cz + dz, 0).ok) {
        raw({ t: 'build.place', def: 'house', x: cx + dx, z: cz + dz, rot: 0 });
        turn();
        placed++;
      }
  const homes = [...mirror.buildings.values()].map((b) => b.id);
  return { mirror, undo, submit, raw, turn, homes };
}

describe('UndoStack, a dressed street (P9H)', () => {
  it('undoes the whole street with one undo, across turns', () => {
    const r = rig('undo-dress');
    expect(r.homes.length).toBe(3);
    r.submit({ t: 'build.customize', id: r.homes[0]!, custom: { dressing: 'door' } });
    r.turn();
    expect(r.undo.size.value).toBe(1);
    r.undo.groupNext(3, 'dressing the street');
    r.submit({ t: 'build.customize', id: r.homes[0]!, custom: { dressing: 'front' } });
    r.submit({ t: 'build.customize', id: r.homes[1]!, custom: { dressing: 'front' } });
    r.turn();
    r.submit({ t: 'build.customize', id: r.homes[2]!, custom: { dressing: 'front' } });
    r.turn();
    for (const id of r.homes) expect(r.mirror.buildings.get(id)!.custom?.dressing).toBe('front');
    expect(r.undo.size.value).toBe(2);
    // The next command after the gesture is its own entry again.
    r.submit({ t: 'build.customize', id: r.homes[1]!, custom: { wall: 'rose' } });
    r.turn();
    expect(r.undo.size.value).toBe(3);
    expect(r.undo.undo(r.mirror, r.raw)).toMatchObject({ ok: true });
    r.turn();
    const out = r.undo.undo(r.mirror, r.raw);
    expect(out).toMatchObject({ ok: true, label: 'dressing the street' });
    r.turn();
    expect(r.mirror.buildings.get(r.homes[0]!)!.custom?.dressing).toBe('door');
    expect(r.mirror.buildings.get(r.homes[1]!)!.custom?.dressing).toBeUndefined();
    expect(r.mirror.buildings.get(r.homes[2]!)!.custom?.dressing).toBeUndefined();
    expect(r.undo.size.value).toBe(1);
  });

  it('undoes a bandstand program like any other choice', () => {
    const r = rig('undo-tune');
    const id = r.homes[0]!;
    const before = r.undo.prepare({ t: 'build.customize', id, custom: { tune: 'rest' } }, r.mirror);
    expect(before).toEqual({ t: 'custom', values: { tune: null } });
  });
});
