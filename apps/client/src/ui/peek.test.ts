// @vitest-environment happy-dom
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'preact/test-utils';
import { BuildingStatus, MAP_SIZE, Road, Water, type BusinessView } from '@qoti/sim';
import { mockSession } from './mocks/session';
import { mount, settle, type Mounted } from './test/dom';
import { Peek } from './Peek';
import { clearPeek, peek } from './peekState';

let view: Mounted | null = null;
beforeEach(() => clearPeek());
afterEach(() => {
  view?.unmount();
  view = null;
  clearPeek();
});

describe('the peek card', () => {
  it('shows nothing until the inspect tool sets a target', async () => {
    const { session } = mockSession();
    view = await mount(h(Peek, { session }));
    expect(view.find('peek-card')).toBeNull();
  });

  it('says a building at a glance: its name, a status chip and the hands, with no buttons', async () => {
    const { session } = mockSession();
    view = await mount(h(Peek, { session }));
    await act(() => {
      peek.value = { kind: 'building', id: 6, x: 300, y: 300 };
    });
    const card = view.get('peek-card');
    expect(card.textContent).toContain('The Warm Loaf');
    expect(card.querySelector('.status-chip')).not.toBeNull();
    expect(card.querySelector('.hands')).not.toBeNull();
    expect(card.querySelectorAll('button')).toHaveLength(0);
    // It stays small: a handful of words, not a card's worth.
    expect(card.textContent!.split(/\s+/).length).toBeLessThan(14);
  });

  it('says a resident at a glance, and goes when cleared', async () => {
    const { session } = mockSession();
    view = await mount(h(Peek, { session }));
    await act(() => {
      peek.value = { kind: 'resident', id: 12, x: 300, y: 300 };
    });
    expect(view.get('peek-card').textContent).toContain('Clover Thistledown');
    await act(() => {
      clearPeek();
    });
    expect(view.find('peek-card')).toBeNull();
  });

  it('keeps out of the way of the card that is already open on the same thing', async () => {
    const { session } = mockSession();
    session.ui.selection.value = { kind: 'building', id: 6 };
    view = await mount(h(Peek, { session }));
    await act(() => {
      peek.value = { kind: 'building', id: 6, x: 10, y: 10 };
    });
    expect(view.find('peek-card')).toBeNull();
  });

  it('goes on a key press', async () => {
    const { session } = mockSession();
    view = await mount(h(Peek, { session }));
    await act(() => {
      peek.value = { kind: 'building', id: 6, x: 300, y: 300 };
    });
    expect(view.find('peek-card')).not.toBeNull();
    await act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'w' }));
    });
    expect(view.find('peek-card')).toBeNull();
  });

  it('puts a sign trouble on a business chip before its own line (no "At work" under a road sign)', async () => {
    const { session } = mockSession();
    const m = session.mirror;
    const b = m.buildings.get(6)!;
    b.rt = { ...b.rt!, status: BuildingStatus.noRoad };
    m.businesses.set(6, {
      id: 6,
      def: 'workshop',
      trade: 'baker',
      level: 1,
      keeperId: 13,
      pinned: false,
      hands: 1,
      crew: 2,
      status: 'At work',
      levelDays: 0,
    } as BusinessView);
    view = await mount(h(Peek, { session }));
    await act(() => {
      peek.value = { kind: 'building', id: 6, x: 300, y: 300 };
    });
    const chip = view.get('peek-card').querySelector('.status-chip')!;
    expect(chip.textContent).toContain('No road at the door');
    expect(chip.classList.contains('tone-trouble')).toBe(true);
    expect(view.get('peek-card').textContent).not.toContain('At work');
  });

  it("a sign's card says the trouble, then what to do, then the sim's own line when it comes", async () => {
    const { session } = mockSession();
    const b = session.mirror.buildings.get(6)!;
    b.rt = { ...b.rt!, status: BuildingStatus.missingInput };
    const inspect = session.inspect.bind(session);
    session.inspect = (async (k: string, id: number) => {
      const d = (await inspect(k as 'building', id)) as { status: string[] } | null;
      return d ? { ...d, status: ['Waiting for flour'] } : d;
    }) as typeof session.inspect;
    view = await mount(h(Peek, { session }));
    await act(() => {
      peek.value = { kind: 'sign', id: 6, x: 300, y: 300, group: [6] };
    });
    await settle();
    const card = view.get('peek-card');
    expect(card.textContent).toContain('The Warm Loaf');
    expect(card.textContent).toContain('Waiting for inputs');
    expect(view.get('peek-fix').textContent).toMatch(/carrier/);
    expect(view.get('peek-specific').textContent).toBe('Waiting for flour.');
    expect(card.querySelector('canvas.sign-badge')).not.toBeNull();
  });

  it('a merged group of signs lists its buildings, most pressing first, and how many more', async () => {
    const { session } = mockSession();
    const m = session.mirror;
    const ids = [...m.buildings.keys()].slice(0, 6);
    ids.forEach((id, i) => {
      const b = m.buildings.get(id)!;
      b.stage = 'built';
      b.rt = {
        ...(b.rt ?? {
          jobs: 0,
          workers: 0,
          present: 0,
          condition: 100,
          paused: false,
          progress: 0,
          input: [],
          store: [],
        }),
        status: i === 3 ? BuildingStatus.noRoad : BuildingStatus.noWorkers,
      } as typeof b.rt;
    });
    view = await mount(h(Peek, { session }));
    await act(() => {
      peek.value = { kind: 'sign', id: ids[0]!, x: 300, y: 300, group: ids };
    });
    const card = view.get('peek-card');
    const rows = card.querySelectorAll('.peek-signs li');
    expect(rows).toHaveLength(4);
    expect(rows[0]!.textContent).toContain('no road at the door');
    expect(card.textContent).toContain('6 places want a hand');
    expect(card.textContent).toContain('And 2 more nearby.');
  });

  it('names the ground: a lane, the river and a sapling', async () => {
    const { session } = mockSession();
    const m = session.mirror;
    const at = (x: number, z: number) => z * MAP_SIZE + x;
    m.layers.road[at(10, 10)] = Road.lane;
    m.layers.water[at(20, 20)] = Water.river;
    m.layers.tree[at(30, 30)] = 8 * 1 + 0;
    view = await mount(h(Peek, { session }));
    const cases: [kind: 'road' | 'water' | 'tree', id: number, words: string][] = [
      ['road', at(10, 10), 'Carts keep to lanes and streets.'],
      ['water', at(20, 20), 'The river'],
      ['tree', at(30, 30), 'A sapling'],
    ];
    for (const [kind, id, words] of cases) {
      await act(() => {
        peek.value = { kind, id, x: 300, y: 300 };
      });
      expect(view.get('peek-card').textContent).toContain(words);
    }
  });
});
