import { MAP_SIZE, TREE_SPECIES, treeValue, type Command } from '@qoti/sim';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { removalRequest } from '../input/removal';
import { Mirror } from '../state/mirror';
import { asksFirst, dearIn } from './duetGuard';

const TILE = 50 * MAP_SIZE + 40;
let m: Mirror;

beforeEach(() => {
  removalRequest.value = null;
  m = new Mirror();
  m.layers.tree = new Uint8Array(MAP_SIZE * MAP_SIZE);
  m.layers.tree[TILE] = treeValue(TREE_SPECIES.oak, 0);
  m.seats.value = [{ seat: 0, name: 'Ada' } as never, { seat: 1, name: 'Bo' } as never];
  m.decor.set(9, { id: 9, def: 'oak-rail' } as never);
  m.decor.set(8, { id: 8, def: 'plaque-oak' } as never);
  m.decor.set(7, { id: 7, def: 'bench' } as never);
  m.duets.value = {
    now: null,
    over: null,
    ready: [],
    done: [{ act: 'oak', tile: TILE, seats: [0, 1], day: 3, plaque: 8 } as never],
  } as never;
});

const fell: Command = { t: 'tree.remove', tiles: [[39, 50], [40, 50]] }; // prettier-ignore

describe('what the two of them made', () => {
  it('is known for what it is, and nothing else is', () => {
    expect(dearIn(m, fell)?.what).toBe('oak');
    expect(dearIn(m, { t: 'tree.remove', tiles: [[39, 50]] })).toBeNull();
    expect(dearIn(m, { t: 'decor.remove', ids: [7] })).toBeNull();
    expect(dearIn(m, { t: 'decor.remove', ids: [7, 8] })?.what).toBe('plate');
    expect(dearIn(m, { t: 'decor.remove', ids: [9] })?.what).toBe('rail');
    m.layers.tree[TILE] = 0;
    expect(dearIn(m, fell)).toBeNull();
  });

  it('is asked about once, by name, and goes only on a yes', async () => {
    const send = vi.fn();
    expect(asksFirst(m, fell, send)).toBe(true);
    expect(removalRequest.value!.title).toContain('Ada');
    removalRequest.value!.resolve(null);
    await Promise.resolve();
    expect(send).not.toHaveBeenCalled();
    expect(asksFirst(m, fell, send)).toBe(true);
    removalRequest.value!.resolve('');
    await Promise.resolve();
    await Promise.resolve();
    expect(send).toHaveBeenCalledExactlyOnceWith(fell);
    // The answer goes with the command: it is not asked again on its way out.
    expect(asksFirst(m, fell, send)).toBe(false);
  });

  it('lets a town that has made nothing yet fell what it likes', () => {
    m.duets.value = { now: null, over: null, ready: [], done: [] } as never;
    expect(asksFirst(m, fell, () => {})).toBe(false);
  });
});
