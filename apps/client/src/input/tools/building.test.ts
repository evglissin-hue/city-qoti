// @vitest-environment happy-dom
// The building tool draws the reach of a specialized building on the ground (a ring around the
// ghost and around the ones already standing), and clears it when the tool is put away.
import { content } from '@qoti/content';
import { MAP_SIZE } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import type { TilePick } from '../../render/api';
import { groundMarks } from '../../ui/marks';
import { mockVillageSession } from '../../ui/mocks/session';
import type { ToolContext } from '../context';
import type { PointerInfo } from '../tool';
import { buildingTool } from './building';

function setup() {
  const { session } = mockVillageSession();
  const ghosts: ({ rot?: number; valid?: boolean } | null)[] = [];
  const ctx: ToolContext = {
    mirror: session.mirror,
    render: {
      pickTile: () => null,
      pickEntity: () => null,
      setGhost: (g) => ghosts.push(g as { rot?: number; valid?: boolean } | null),
      setOverlay: () => {},
      setPresence: () => {},
      ping: () => {},
      focus: () => {},
      setQuality: () => {},
    },
    camera: {} as ToolContext['camera'],
    seat: 0,
    submit: () => 1,
    ui: {
      toast: () => {},
      confirm: () => Promise.resolve(true),
      prompt: () => Promise.resolve(null),
      select: () => {},
      lens: () => 'ledger',
    },
  };
  return { session, tool: buildingTool(ctx), ghost: () => ghosts.at(-1)! };
}

function at(x: number, z: number): PointerInfo {
  const tile: TilePick = { x, z, fx: x * 256 + 128, fz: z * 256 + 128, h: 2 };
  return { clientX: 0, clientY: 0, tile, button: 0, shiftKey: false } as unknown as PointerInfo;
}

describe('reach rings', () => {
  it('rings the ghost of a building with a reach, and clears when the tool goes away', () => {
    const { tool } = setup();
    const windmill = content.buildingById.get('windmill')!;
    expect(windmill.reach).toBeGreaterThan(0);
    tool.variant!.value = 'windmill';
    tool.enter!();
    tool.pointerMove!(at(50, 50));
    // Marks are road tiles in reach, or (where no road is in reach) the straight-line ring.
    const marks = groundMarks.value.filter((m) => m.ring || m.fill);
    expect(marks.length).toBeGreaterThanOrEqual(1);
    expect(marks.filter((m) => m.ring).every((r) => r.ring === windmill.reach)).toBe(true);
    // The ghost's own are the solid ones.
    expect(marks.some((r) => !r.dashed)).toBe(true);
    tool.exit!();
    expect(groundMarks.value).toHaveLength(0);
  });

  it('R1X: draws the road tiles in reach, not a circle, and only roads', () => {
    const { session, tool } = setup();
    const m = session.mirror;
    // A lane along z = 52, and none anywhere else near the ghost.
    for (let x = 0; x < MAP_SIZE; x++) {
      for (let z = 30; z < 70; z++) m.layers.road[z * MAP_SIZE + x] = 0;
      m.layers.road[52 * MAP_SIZE + x] = 1;
    }
    m.layerRevision++;
    tool.variant!.value = 'windmill';
    tool.enter!();
    tool.pointerMove!(at(60, 52));
    const ghost = groundMarks.value.filter((k) => k.fill && !k.dashed);
    expect(ghost.length).toBeGreaterThan(10);
    expect(groundMarks.value.some((k) => k.ring && !k.dashed)).toBe(false);
    for (const k of ghost) expect(m.road(k.x, k.z)).toBeGreaterThan(0);
    // Walked along the road: nothing beyond the reach and its hop from the door.
    const reach = content.buildingById.get('windmill')!.reach!;
    expect(Math.max(...ghost.map((k) => Math.abs(k.x - 60)))).toBeLessThanOrEqual(reach + 6);
    tool.exit!();
  });

  it('draws no ring for a building that has no reach', () => {
    const { tool } = setup();
    expect(content.buildingById.get('well')!.reach).toBeUndefined();
    tool.variant!.value = 'well';
    tool.enter!();
    tool.pointerMove!(at(50, 50));
    expect(groundMarks.value).toHaveLength(0);
    tool.exit!();
  });

  it('rings the standing ones too, fainter', () => {
    const { session, tool } = setup();
    const stall = [...session.mirror.buildings.values()].find((b) => b.def === 'market-stall');
    tool.variant!.value = 'market-stall';
    tool.enter!();
    tool.pointerMove!(at(50, 50));
    // Faint road washes where the stall has roads in reach, its faint ring where it has none.
    const dashed = groundMarks.value.filter((m) => (m.ring || m.fill) && m.dashed);
    if (stall) expect(dashed.length).toBeGreaterThan(0);
    tool.exit!();
  });
});

describe('the way round it is held', () => {
  const press = (tool: ReturnType<typeof buildingTool>, key: string, shiftKey = false) =>
    tool.key!({ key, shiftKey } as KeyboardEvent);

  it('is its own affair until somebody turns it, and theirs from then until it is put away', () => {
    const { tool, session, ghost } = setup();
    tool.variant!.value = 'cottage';
    tool.enter!();
    // Beside a road, and well away from one.
    const m = session.mirror;
    const spots = { road: null as [number, number] | null, open: null as [number, number] | null };
    for (let z = 4; z < MAP_SIZE - 6 && !(spots.road && spots.open); z++)
      for (let x = 4; x < MAP_SIZE - 6; x++) {
        tool.pointerMove!(at(x, z));
        const g = ghost();
        if (!g.valid) continue;
        if (g.rot !== 0) spots.road ??= [x, z];
        else if (![-4, -2, 0, 2, 4].some((d) => m.road(x + d, z) || m.road(x, z + d))) spots.open ??= [x, z];
      }
    expect(spots.road && spots.open).toBeTruthy();
    // It turned its door to the road by itself, and turns back on open ground.
    tool.pointerMove!(at(...spots.road!));
    const own = ghost().rot!;
    expect(own).not.toBe(0);
    tool.pointerMove!(at(...spots.open!));
    expect(ghost().rot).toBe(0);
    // R goes on from the way it stands, and from there it stays as it was put, wherever it goes.
    tool.pointerMove!(at(...spots.road!));
    press(tool, 'r');
    const put = (own + 1) % 4;
    expect(ghost().rot).toBe(put);
    tool.pointerMove!(at(...spots.open!));
    expect(ghost().rot).toBe(put);
    press(tool, 'r', true);
    expect(ghost().rot).toBe(own);
    // Another building, or the same one taken up again, turns itself.
    tool.exit!();
    tool.enter!();
    tool.pointerMove!(at(...spots.road!));
    expect(ghost().valid).toBe(true);
  });
});
