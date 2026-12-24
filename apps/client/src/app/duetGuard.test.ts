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
    const env = { stakes: () => Promise.resolve([]), send: vi.fn() };
    expect(asksFirst(m, fell, env)).toBe(true);
    await vi.waitFor(() => expect(removalRequest.value?.title).toContain('Ada'));
    removalRequest.value!.resolve(null);
    await Promise.resolve();
    expect(env.send).not.toHaveBeenCalled();
    expect(asksFirst(m, fell, env)).toBe(true);
    await vi.waitFor(() => expect(removalRequest.value).not.toBeNull());
    removalRequest.value!.resolve('');
    await vi.waitFor(() => expect(env.send).toHaveBeenCalledExactlyOnceWith(fell));
    expect(removalRequest.value).toBeNull();
  });

  it('is asked about in the same breath as what happened under it', async () => {
    const memories = [{ kind: 'duet', day: 3, tile: TILE, text: 'They planted it here.' }];
    const stake = [{ place: 'site:tree:9', def: 'tree', name: 'the oak', memories }] as never;
    const env = { stakes: vi.fn(() => Promise.resolve(stake)), send: vi.fn() };
    expect(asksFirst(m, fell, env)).toBe(true);
    await vi.waitFor(() => expect(removalRequest.value).not.toBeNull());
    const asked = removalRequest.value!;
    expect(env.stakes).toHaveBeenCalledExactlyOnceWith([fell]);
    expect(asked.title).toContain('Ada & Bo planted it. This spot keeps one thing that happened here.');
    expect(asked.stake).toBe(stake);
    asked.resolve('');
    await vi.waitFor(() => expect(env.send).toHaveBeenCalledOnce());
    // One question, and no second one behind it.
    expect(removalRequest.value).toBeNull();
  });

  it('lets a town that has made nothing yet fell what it likes', () => {
    m.duets.value = { now: null, over: null, ready: [], done: [] } as never;
    expect(asksFirst(m, fell, { stakes: () => Promise.resolve([]), send: () => {} })).toBe(false);
  });
});
