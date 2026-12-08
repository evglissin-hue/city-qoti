// @vitest-environment happy-dom
// Decor that blocks walking may not shut a door in: the ghosts say CUT_OFF where the sim does (the
// sim's own tests are packages/sim/test/decor-door.test.ts).
import { content } from '@qoti/content';
import { doorFront, footprintTiles, MAP_SIZE, type BuildingView, type Command } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { TilePick } from '../../render/api';
import { mockVillageSession } from '../../ui/mocks/session';
import { rejectText } from '../../ui/messages';
import type { ToolContext } from '../context';
import type { PointerInfo } from '../tool';
import { decorTool } from './decor';
import { fenceTool } from './fence';

const S = MAP_SIZE;
const mid = (t: number) => t * 256 + 128;

function setup() {
  const { session } = mockVillageSession();
  const sent: Command[] = [];
  const toasts: string[] = [];
  const ghosts: unknown[] = [];
  const ctx: ToolContext = {
    mirror: session.mirror,
    render: {
      pickTile: () => null,
      pickEntity: () => null,
      setGhost: (g: unknown) => void ghosts.push(g),
      setOverlay: () => {},
      setPresence: () => {},
      ping: () => {},
      focus: () => {},
      setQuality: () => {},
    } as unknown as ToolContext['render'],
    camera: {} as ToolContext['camera'],
    seat: 0,
    submit: (cmd) => {
      sent.push(cmd);
      return sent.length;
    },
    ui: {
      toast: (t: string) => void toasts.push(t),
      confirm: () => Promise.resolve(true),
      prompt: () => Promise.resolve(null),
      select: () => {},
      lens: () => 'hearth',
    },
  };
  const m = session.mirror;
  const cottage: BuildingView = {
    id: 9001,
    def: 'cottage',
    x: 50,
    z: 90,
    rot: 0,
    builtBy: 0,
    handmade: true,
    stage: 'built',
    foundation: false,
  };
  m.apply({
    t: 1,
    events: [{ e: 'building.added', b: cottage }],
    patches: [{ layer: 'occupant', rect: [50, 90, 51, 91], data: new Int32Array(4).fill(9001) }],
  });
  const front = doorFront(cottage);
  const fx = front % S;
  const fz = Math.floor(front / S);
  const own = new Set(
    footprintTiles(content.buildingById.get('cottage')!, 50, 90, 0).map(([a, b]) => b * S + a),
  );
  const ways = (
    [
      [fx + 1, fz],
      [fx - 1, fz],
      [fx, fz + 1],
      [fx, fz - 1],
    ] as [number, number][]
  ).filter(([a, b]) => !own.has(b * S + a));
  let id = 9100;
  const hedge = ([x, z]: [number, number]) =>
    m.apply({
      t: 1,
      events: [
        { e: 'decor.added', d: { id: id++, def: 'hedge', fx: mid(x), fz: mid(z), rot: 0, builtBy: 0 } },
      ],
      patches: [],
    });
  return { ctx, m, sent, toasts, ways, hedge, cottage };
}

function at(x: number, z: number): PointerInfo {
  const tile: TilePick = { x, z, fx: mid(x), fz: mid(z), h: 2 };
  return {
    clientX: 0,
    clientY: 0,
    button: 0,
    buttons: 1,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    tile,
  };
}

describe('the ghosts and a door shut in by decor', () => {
  it('the decor tool refuses the last way onto a door and allows a lantern there', () => {
    const { ctx, sent, toasts, ways, hedge } = setup();
    for (const t of ways.slice(1)) hedge(t);
    const [x, z] = ways[0]!;
    const tool = decorTool(ctx);
    tool.enter!();
    tool.variant!.value = 'hedge';
    tool.pointerDown!(at(x, z));
    tool.pointerUp!(at(x, z));
    expect(sent).toHaveLength(0);
    expect(toasts).toContain(rejectText('CUT_OFF'));
    tool.variant!.value = 'lantern';
    tool.pointerDown!(at(x, z));
    tool.pointerUp!(at(x, z));
    expect(sent.map((c) => c.t)).toEqual(['decor.place']);
  });

  it('the fence tool refuses a run across the last way', () => {
    const { ctx, sent, toasts, ways, hedge } = setup();
    for (const t of ways.slice(1)) hedge(t);
    const [x, z] = ways[0]!;
    const tool = fenceTool(ctx);
    tool.variant!.value = 'hedge';
    tool.pointerDown!(at(x, z));
    tool.pointerUp!(at(x, z));
    expect(sent).toHaveLength(0);
    expect(toasts).toContain(rejectText('CUT_OFF'));
  });

  it('the mirror says a building cannot stand where every way onto its door is a hedge', () => {
    const { m, ways, hedge } = setup();
    const spot = { def: 'cottage', x: 50, z: 90, rot: 0 as const };
    // Take the cottage away, so it is a site to place.
    m.apply({
      t: 2,
      events: [{ e: 'building.removed', id: 9001 }],
      patches: [{ layer: 'occupant', rect: [50, 90, 51, 91], data: new Int32Array(4) }],
    });
    for (const t of ways) hedge(t);
    expect(m.placedReaches(spot)).toBe(false);
    expect(m.decorClosedTiles().size).toBe(ways.length);
  });

  it('the reach follows decor added and removed (the cache key)', () => {
    const { m, ways, hedge, cottage } = setup();
    expect(m.townReaches(cottage)).toBe(true);
    for (const t of ways) hedge(t);
    expect(m.decorClosedTiles().size).toBe(ways.length);
    m.apply({ t: 2, events: [{ e: 'decor.removed', id: 9100 }], patches: [] });
    expect(m.decorClosedTiles().size).toBe(ways.length - 1);
  });
});
