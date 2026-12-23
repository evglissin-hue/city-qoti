// @vitest-environment happy-dom
// Where a line leads: one case a kind of ref, the lens it is worked in, and what lights on the ground.
import { MAP_SIZE, type AskRef, type TableLane } from '@qoti/sim';
import { describe, expect, it, vi } from 'vitest';
import { mockSession, type MockSession } from '../mocks/session';
import { mockLine } from '../mocks/table';
import { askArea, askSpot, holdAsk, lightAsk, openAsk } from './openAsk';

interface Bench extends MockSession {
  picked: [string, string | undefined][];
}

function bench(): Bench {
  const mock = mockSession() as Bench;
  mock.picked = [];
  const lanes: Record<string, string> = { zone: 'ledger', street: 'ledger', wall: 'ledger', decor: 'hearth' };
  (mock.session as unknown as { tools: unknown }).tools = {
    tool: (id: string) => ({ lane: lanes[id] ?? 'shared' }),
    select: (id: string, variant?: string) => mock.picked.push([id, variant]),
  };
  const m = mock.session.mirror;
  m.places.set('host:10', { id: 'host:10', tile: 52 * MAP_SIZE + 57, tiles: [] } as never);
  m.streets.set(3, {
    id: 3,
    name: 'Mill Lane',
    tiles: [40, 41, 42, 43].map((x) => 50 * MAP_SIZE + x),
  } as never);
  return mock;
}

const ask = (ref: AskRef | undefined, lane: TableLane = 'hearth') =>
  mockLine({ key: 'test:1', lane, ...(ref && { ref }) });
const focused = (b: Bench) => b.calls.filter((c) => c.method === 'focus').map((c) => c.args);
const lit = (b: Bench) => b.calls.filter((c) => c.method === 'highlight').at(-1)?.args[0];

describe('a click on a line', () => {
  it('goes to a building and opens it', () => {
    const b = bench();
    openAsk(b.session, ask({ kind: 'building', id: 10 }));
    expect(b.session.ui.selection.value).toEqual({ kind: 'building', id: 10 });
    // The middle of the well's one tile.
    expect(focused(b)).toEqual([[57.5, 52.5]]);
  });

  it('goes to a place, a street and a tile', () => {
    const b = bench();
    openAsk(b.session, ask({ kind: 'place', id: 'host:10' }));
    expect(b.session.ui.selection.value).toEqual({ kind: 'place', id: 'host:10' });
    openAsk(b.session, ask({ kind: 'street', id: 3 }));
    openAsk(b.session, ask({ kind: 'tile', tile: 60 * MAP_SIZE + 20, radius: 4 }));
    const [, street, tile] = focused(b);
    expect([41.5, 42.5]).toContain(street![0]);
    expect(street![1]).toBe(50.5);
    expect(tile).toEqual([20.5, 60.5]);
  });

  it('finds a person at home', () => {
    const b = bench();
    const r = [...b.session.mirror.residents.values()].find((x) => b.session.mirror.buildings.has(x.homeId))!;
    openAsk(b.session, ask({ kind: 'resident', id: r.id }));
    expect(b.session.ui.selection.value).toEqual({ kind: 'resident', id: r.id });
    expect(focused(b)).toHaveLength(1);
  });

  it('opens the book it is settled in, on its page, in the lens that keeps it', () => {
    const b = bench();
    const ui = b.session.ui;
    openAsk(b.session, ask({ kind: 'panel', panel: 'balances', page: 'fuel' }, 'ledger'));
    expect([ui.lens.value, ui.panel.value, ui.balancesTab.value, ui.balancesFamily.value]).toEqual([
      'ledger',
      'balances',
      'families',
      'fuel',
    ]);
    for (const page of ['trade', 'neighbors', 'families'] as const) {
      openAsk(b.session, ask({ kind: 'panel', panel: 'balances', page }, 'ledger'));
      expect(ui.balancesTab.value).toBe(page);
    }
    openAsk(b.session, ask({ kind: 'panel', panel: 'festival' }));
    expect([ui.lens.value, ui.panel.value]).toEqual(['hearth', 'festival']);
    // The Charter is both lanes': the lens stays where it was.
    openAsk(b.session, ask({ kind: 'panel', panel: 'charter' }, 'both'));
    expect([ui.lens.value, ui.panel.value]).toEqual(['hearth', 'charter']);
  });

  it('opens the Wishes on the wish itself', () => {
    const b = bench();
    const id = [...b.session.mirror.wishes.keys()][0]!;
    openAsk(b.session, ask({ kind: 'wish', id }));
    expect(b.session.ui.panel.value).toBe('wishes');
    expect(b.session.ui.wishFocus.value).toBe(id);
  });

  it('takes out the tool, in the lens it is worked in, on what is wanted', () => {
    const b = bench();
    const tool = (t: string, variant?: string) =>
      openAsk(b.session, ask({ kind: 'tool', tool: t, ...(variant && { variant }) }));
    tool('zone', 'shops');
    expect(b.session.ui.lens.value).toBe('ledger');
    tool('decor', 'bench');
    expect(b.session.ui.lens.value).toBe('hearth');
    tool('building', 'fishery');
    expect(b.session.ui.lens.value).toBe('ledger');
    tool('building', 'well');
    expect(b.session.ui.lens.value).toBe('hearth');
    // A palisade is a building to the sim and a run of wall to the hand.
    tool('building', 'palisade');
    expect(b.session.ui.lens.value).toBe('ledger');
    expect(b.picked).toEqual([
      ['zone', 'shops'],
      ['decor', 'bench'],
      ['building', 'fishery'],
      ['building', 'well'],
      ['wall', 'palisade'],
    ]);
  });

  it('goes to a place with the tool that would do it already in hand, and opens nothing over it', () => {
    const b = bench();
    const line = (ref: AskRef, take: { tool: string; variant?: string }) =>
      openAsk(b.session, { ...ask(ref), take });
    line({ kind: 'tile', tile: 60 * MAP_SIZE + 20, radius: 4 }, { tool: 'decor', variant: 'lantern' });
    line({ kind: 'building', id: 10 }, { tool: 'building', variant: 'well' });
    // A hedge is a piece to the sim and drawn in a run by the hand.
    line({ kind: 'building', id: 10 }, { tool: 'decor', variant: 'hedge' });
    expect(b.picked).toEqual([
      ['decor', 'lantern'],
      ['building', 'well'],
      ['fence', 'hedge'],
    ]);
    expect(focused(b)).toHaveLength(3);
    expect(b.session.ui.selection.value).toBeNull();
    // The place has gone: the tool stays on its shelf.
    line({ kind: 'place', id: 'seats:99999' }, { tool: 'decor', variant: 'bench' });
    expect(b.picked).toHaveLength(3);
  });

  it('opens the Purse on the page of the lever', () => {
    const b = bench();
    openAsk(b.session, ask({ kind: 'panel', panel: 'purse', page: 'loans' }, 'ledger'));
    expect([b.session.ui.panel.value, b.session.ui.purseTab.value]).toEqual(['purse', 'loans']);
  });

  it('brings the row a line is about into view, and marks it for a moment', async () => {
    const b = bench();
    const page = document.createElement('div');
    page.innerHTML = '<p data-ask="commission:7"></p><p data-ask="commission:8"></p><p data-ask="deal"></p>';
    document.body.append(page);
    const marked = () => [...page.children].map((e) => e.classList.contains('asked'));
    const at = { kind: 'panel', panel: 'balances', page: 'neighbors' } as const;
    openAsk(b.session, mockLine({ key: 'commission:offer.8', lane: 'both', ref: at }));
    await vi.waitFor(() => expect(marked()).toEqual([false, true, false]));
    openAsk(b.session, mockLine({ key: 'deal:0.2', lane: 'ledger', ref: at }));
    await vi.waitFor(() => expect(marked()).toEqual([false, true, true]));
    page.remove();
  });

  it('does nothing about what has gone since, and never throws', () => {
    const b = bench();
    for (const ref of [
      undefined,
      { kind: 'building', id: 99_999 },
      { kind: 'place', id: 'seats:99999' },
      { kind: 'street', id: 99_999 },
      { kind: 'resident', id: 99_999 },
    ] as (AskRef | undefined)[]) {
      openAsk(b.session, ask(ref));
      expect(askSpot(b.session, ask(ref))).toBeNull();
    }
    expect(b.session.ui.selection.value).toBeNull();
    expect(focused(b)).toEqual([]);
  });
});

describe('the light on the ground', () => {
  it('shines in the ink of the line, to be found from across the valley, and goes out', () => {
    const b = bench();
    lightAsk(b.session, ask({ kind: 'tile', tile: 60 * MAP_SIZE + 20, radius: 4 }, 'both'));
    expect(lit(b)).toEqual({ x: 20, z: 60, radius: 4, tone: 'both', lit: true });
    lightAsk(b.session, ask({ kind: 'street', id: 3 }, 'ledger'));
    expect(lit(b)).toMatchObject({
      tone: 'ledger',
      lit: true,
      tiles: [
        [40, 50],
        [41, 50],
        [42, 50],
        [43, 50],
      ],
    });
    lightAsk(b.session, null);
    expect(lit(b)).toBeNull();
  });

  it('stays on under the line in hand when the pointer has looked at another', () => {
    const b = bench();
    const mine = ask({ kind: 'tile', tile: 60 * MAP_SIZE + 20, radius: 4 });
    holdAsk(b.session, mine);
    lightAsk(b.session, ask({ kind: 'street', id: 3 }));
    expect(lit(b)).toHaveProperty('tiles');
    lightAsk(b.session, null);
    expect(lit(b)).toMatchObject({ x: 20, z: 60 });
    holdAsk(b.session, null);
    expect(lit(b)).toBeNull();
    lightAsk(b.session, null);
    expect(lit(b)).toBeNull();
  });

  it('is wider than the walls of a building, and there is none for a book or a tool', () => {
    const b = bench();
    const area = askArea(b.session, ask({ kind: 'building', id: 10 }));
    expect((area as { radius: number }).radius).toBeGreaterThan(1);
    expect(askArea(b.session, ask({ kind: 'panel', panel: 'purse' }))).toBeNull();
    expect(askArea(b.session, ask({ kind: 'tool', tool: 'street' }))).toBeNull();
  });
});
