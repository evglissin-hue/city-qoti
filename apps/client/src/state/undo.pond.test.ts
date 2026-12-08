// P8H: undo after a pond dig fills it back in; a fill has no undo (the dig would cost again).
import {
  applyTurn,
  buildView,
  createTickCtx,
  createWorld,
  defaultSettings,
  MAP_SIZE,
  pondBlocked,
  type Command,
} from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { Mirror } from './mirror';
import { UndoStack } from './undo';

describe('undo, ponds', () => {
  it('a dig is undone by a fill of the same tiles; a fill is not undoable', () => {
    const world = createWorld('p8h-undo', { ...defaultSettings() });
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
      const change = mirror.apply({
        t: world.lastTurn,
        tick: world.tick,
        events: ctx.events,
        patches: ctx.dirty.collectPatches(world.map),
      });
      ctx.events = [];
      undo.observe(change, mirror);
    };
    const submit = (cmd: Command) => {
      const before = undo.prepare(cmd, mirror);
      queue.push({ seq: ++seq, cmd });
      if (before) undo.submitted(seq, cmd, before, mirror.lastTurn.value);
    };
    queue.push({ seq: ++seq, cmd: { t: 'sys.seatJoined', seat: 0 } });
    turn();
    // Find a 2 by 2 spot where the sim says a pond may go.
    let tiles: [number, number][] | null = null;
    for (let z = 2; z < MAP_SIZE - 3 && !tiles; z++) {
      for (let x = 2; x < MAP_SIZE - 3 && !tiles; x++) {
        const t: [number, number][] = [
          [x, z],
          [x + 1, z],
          [x, z + 1],
          [x + 1, z + 1],
        ];
        if (pondBlocked(world, t) === null) tiles = t;
      }
    }
    expect(tiles).not.toBeNull();
    const [x0, z0] = tiles![0]!;
    submit({ t: 'terrain.pond', tiles: tiles! });
    turn();
    expect(mirror.water(x0, z0)).toBe(3);
    expect(undo.labels()).toEqual(['the pond']);
    const sent: Command[] = [];
    const out = undo.undo(mirror, (c) => {
      sent.push(c);
      queue.push({ seq: ++seq, cmd: c });
      return seq;
    });
    expect(out.ok).toBe(true);
    expect(sent).toEqual([{ t: 'terrain.fill', tiles: tiles! }]);
    turn();
    expect(mirror.water(x0, z0)).toBe(0);
    submit({ t: 'terrain.fill', tiles: tiles! });
    turn();
    expect(undo.labels()).toEqual([]);
  });
});

describe('terrain commands and undo (the class)', () => {
  const TERRAIN_COMMANDS = ['terrain.fill', 'terrain.lower', 'terrain.pond', 'terrain.raise'];
  /** One-way on purpose: undoing a fill would dig again and charge the dig's price a second time. */
  const ONE_WAY: Record<string, string> = { 'terrain.fill': 'the dig would cost again' };

  it('lists every terrain.* command in the contract', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(`${process.cwd()}/packages/sim/src/contracts/commands.ts`, 'utf8');
    const found = [...src.matchAll(/t: '(terrain\.[a-z]+)'/g)].map((m) => m[1]).sort();
    expect(found).toEqual([...TERRAIN_COMMANDS].sort());
  });

  it('every terrain command has an undo inverse or is listed one-way with a reason', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(`${process.cwd()}/apps/client/src/state/undo.ts`, 'utf8');
    for (const t of TERRAIN_COMMANDS) {
      expect(src.includes(`case '${t}'`) || ONE_WAY[t], t).toBeTruthy();
    }
  });
});
