import { MAP_SIZE } from '@qoti/sim';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPeek, peek, PEEK_DWELL } from '../../ui/peekState';
import type { ToolContext } from '../context';
import type { PointerInfo } from '../tool';
import { inspectTool } from './inspect';

type Hit = { kind: 'building' | 'resident' | 'decor' | 'tree'; id: number } | null;

function rig(
  hit: () => Hit,
  opts: { road?: boolean; place?: boolean; water?: boolean; sign?: boolean } = {},
) {
  const selected: unknown[] = [];
  const ctx = {
    mirror: {
      road: () => (opts.road ? 1 : 0),
      water: () => (opts.water ? 1 : 0),
      terrain: () => 0,
      layers: {},
      placeAt: () => (opts.place ? { id: 'seats:1' } : undefined),
    },
    render: {
      pickEntity: () => hit(),
      pickSign: () => (opts.sign ? { building: 7, group: [7] } : null),
    },
    ui: { select: (s: unknown) => selected.push(s) },
    camera: { panByPixels: () => undefined },
  } as unknown as ToolContext;
  return { tool: inspectTool(ctx), selected };
}

const at = (x: number, y: number, extra: Partial<PointerInfo> = {}): PointerInfo =>
  ({ clientX: x, clientY: y, buttons: 0, tile: { x: 10, z: 12 }, ...extra }) as unknown as PointerInfo;

beforeEach(() => {
  vi.useFakeTimers();
  clearPeek();
});
afterEach(() => {
  vi.useRealTimers();
  clearPeek();
});

describe('the inspect tool: the peek card', () => {
  it('shows for a building after the pointer rests, and goes when it moves on', () => {
    const { tool } = rig(() => ({ kind: 'building', id: 7 }));
    tool.pointerMove!(at(300, 300));
    expect(peek.value).toBeNull();
    vi.advanceTimersByTime(PEEK_DWELL + 5);
    expect(peek.value).toMatchObject({ kind: 'building', id: 7, x: 300, y: 300 });
    // A wobble of a pixel or two leaves it be; a real move clears it.
    tool.pointerMove!(at(302, 301));
    expect(peek.value).not.toBeNull();
    tool.pointerMove!(at(400, 380));
    expect(peek.value).toBeNull();
  });

  it('shows for a resident, and not before the rest', () => {
    const { tool } = rig(() => ({ kind: 'resident', id: 3 }));
    tool.pointerMove!(at(100, 100));
    vi.advanceTimersByTime(PEEK_DWELL - 50);
    expect(peek.value).toBeNull();
    vi.advanceTimersByTime(100);
    expect(peek.value).toMatchObject({ kind: 'resident', id: 3 });
  });

  it('never shows over open grass', () => {
    const { tool } = rig(() => null);
    tool.pointerMove!(at(50, 50));
    vi.advanceTimersByTime(5000);
    expect(peek.value).toBeNull();
  });

  it('P8D: names a piece, a tree, a road and water', () => {
    const cases: [Hit, Parameters<typeof rig>[1], string][] = [
      [{ kind: 'decor', id: 1 }, {}, 'decor'],
      [{ kind: 'tree', id: 2 }, {}, 'tree'],
      [null, { road: true }, 'road'],
      [null, { water: true }, 'water'],
    ];
    for (const [hit, opts, kind] of cases) {
      clearPeek();
      const { tool } = rig(() => hit, opts);
      tool.pointerMove!(at(50, 50));
      vi.advanceTimersByTime(PEEK_DWELL + 5);
      expect(peek.value?.kind).toBe(kind);
      tool.exit!();
    }
    const road = rig(() => null, { road: true });
    road.tool.pointerMove!(at(50, 50));
    vi.advanceTimersByTime(PEEK_DWELL + 5);
    expect(peek.value?.id).toBe(12 * MAP_SIZE + 10);
  });

  it('P8D: leaves a sign to the sign hover (no building peek over it)', () => {
    const { tool } = rig(() => ({ kind: 'building', id: 7 }), { sign: true });
    tool.pointerMove!(at(50, 50));
    vi.advanceTimersByTime(5000);
    expect(peek.value).toBeNull();
  });

  it('goes on a key press, on leaving the valley and on choosing another tool', () => {
    const { tool } = rig(() => ({ kind: 'building', id: 7 }));
    for (const away of [
      () => tool.key!({ key: 'w' } as unknown as KeyboardEvent),
      () => tool.pointerLeave!(),
      () => tool.exit!(),
    ]) {
      tool.pointerMove!(at(300, 300));
      vi.advanceTimersByTime(PEEK_DWELL + 5);
      expect(peek.value).not.toBeNull();
      away();
      expect(peek.value).toBeNull();
    }
  });
});

describe('the inspect tool: a click', () => {
  const click = (tool: ReturnType<typeof rig>['tool']) => {
    tool.pointerDown!(at(10, 10, { buttons: 1 }));
    tool.pointerUp!(at(10, 10));
  };

  it('on bare ground opens nothing and closes the open card', () => {
    const { tool, selected } = rig(() => null);
    click(tool);
    expect(selected).toEqual([null]);
  });

  it('on a building or a resident opens its card', () => {
    const a = rig(() => ({ kind: 'building', id: 7 }));
    click(a.tool);
    expect(a.selected).toEqual([{ kind: 'building', id: 7 }]);
    const b = rig(() => ({ kind: 'resident', id: 4 }));
    click(b.tool);
    expect(b.selected).toEqual([{ kind: 'resident', id: 4 }]);
  });

  it('on a tree opens the tree card', () => {
    const { tool, selected } = rig(() => ({ kind: 'tree', id: 5 * MAP_SIZE + 9 }));
    click(tool);
    expect(selected).toEqual([{ kind: 'tree', x: 9, z: 5 }]);
  });

  it('on a road keeps the street card, and on a tile in a place keeps the place card', () => {
    const road = rig(() => null, { road: true });
    click(road.tool);
    expect(road.selected).toEqual([{ kind: 'tile', x: 10, z: 12 }]);
    const place = rig(() => null, { place: true });
    click(place.tool);
    expect(place.selected).toEqual([{ kind: 'tile', x: 10, z: 12 }]);
  });
});
