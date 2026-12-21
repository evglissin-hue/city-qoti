// @vitest-environment happy-dom
// The Town's lines where a player reads them: the building inspector, the place card and the
// evening edition, through the Mirror, as a solo valley and as a pair.
import { content } from '@qoti/content';
import type { BuildingView, EveningView, TourismView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockPlace, mockTally } from '../mocks/evening';
import { mockSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { EditionPanel } from './Edition';
import { InspectorPanel } from './Inspector';
import { editionTarget } from '../eveningFeed';
import type { SteamMillView } from './townViews';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const NOT_A_PARTNER = /partner|both of you|the two of you|you both/i;

function building(id: number, def: string, over: Partial<BuildingView> = {}): BuildingView {
  return {
    id,
    def,
    x: 70 + id,
    z: 50,
    rot: 0,
    builtBy: 0,
    handmade: false,
    stage: 'built',
    foundation: false,
    ...over,
  };
}

/** A session with these buildings standing, and the inspector answering with `detail` on top. */
function town(
  buildings: BuildingView[],
  selected: number,
  detail: Record<string, unknown> = {},
  era: 'old' | 'steam' = 'steam',
) {
  const out = mockSession();
  const m = out.session.mirror;
  for (const b of buildings) m.buildings.set(b.id, b);
  m.era.value = { era, since: 4, opens: { hearth: [], ledger: [] } };
  (out.session as { inspect: unknown }).inspect = (_k: string, i: number) =>
    Promise.resolve({ b: m.buildings.get(i)!, workers: [], status: [], ...(i === selected ? detail : {}) });
  out.session.ui.selection.value = { kind: 'building', id: selected };
  return out;
}

describe('the steam mill in the inspector', () => {
  const mill = building(60, 'steam-mill', { era: 'steam', style: 'terrace' });
  const windmill = building(61, 'windmill');

  it('counts the coal and the smoke, links the mill it drives and names no partner', async () => {
    const { session } = town([mill, windmill], 60, {
      steam: {
        drives: { id: 61, def: 'windmill', room: 2 },
        coal: 5,
        burnedToday: 1,
        perDay: 4,
        inStore: 9,
        smoke: 30,
      } satisfies SteamMillView,
    });
    view = await mount(h(InspectorPanel, { session }));
    expect(view.get('town-steam-coal').textContent).toContain('The bunker holds 5 coal');
    expect(view.get('town-steam-smoke').textContent).toBe('A steady plume today (30 of 100).');
    expect(view.get('town-steam-drives').textContent).toBe(
      'Drives the windmill, giving it room for two more bakers.',
    );
    expect(view.find('town-steam-rests')).toBeNull();
    expect(view.get('town-lines').textContent).not.toMatch(NOT_A_PARTNER);
    await view.click(view.get('town-steam-drives').querySelector('button')!);
    expect(session.ui.selection.value).toEqual({ kind: 'building', id: 61 });
  });

  it('says why it rests', async () => {
    const { session } = town([mill], 60, {
      steam: { coal: 0, burnedToday: 0, perDay: 4, inStore: 0, smoke: 0, resting: 'no-coal' },
    });
    view = await mount(h(InspectorPanel, { session }));
    expect(view.get('town-steam-rests').textContent).toContain('out of coal');
  });

  it('says in the fold that the Age of Steam built it, and what opened it', async () => {
    const { session } = town([mill], 60, {
      steam: { coal: 1, burnedToday: 0, perDay: 4, inStore: 1, smoke: 0 },
    });
    view = await mount(h(InspectorPanel, { session }));
    const fold = view.get('town-era-lines').textContent!;
    expect(fold).toContain('Opened by the Steam Engine innovation.');
    expect(fold).toContain('Built in the Age of Steam.');
    expect(fold).toContain('In the Brick Terrace style.');
  });

  it('tells the windmill a steam mill drives it, and says nothing without the field', async () => {
    const { session } = town([mill, windmill], 61, { drivenBy: { id: 60, room: 2 } });
    view = await mount(h(InspectorPanel, { session }));
    expect(view.get('town-driven-by').textContent).toBe(
      'A steam mill drives this one, giving it room for two more bakers.',
    );
    view.unmount();
    const plain = town([mill, windmill], 61);
    view = await mount(h(InspectorPanel, { session: plain.session }));
    expect(view.find('town-driven-by')).toBeNull();
  });
});

describe('the Old Age stays quiet', () => {
  it('prints no era or style line for an Old Age building in an Old Age valley', async () => {
    const { session } = town([building(62, 'windmill', { era: 'old', style: 'brick' })], 62, {}, 'old');
    view = await mount(h(InspectorPanel, { session }));
    expect(view.find('town-era-lines')).toBeNull();
    expect(view.find('town-lines')).toBeNull();
  });
});

describe('the inn, the theater, the clinic and the bandstand', () => {
  it('counts the inn guests from the tourism view', async () => {
    const out = town([building(63, 'inn')], 63);
    const tourism: TourismView = { guests: 3, rooms: 8, byInn: [[63, 3]], season: { guests: 3, pennies: 0 } };
    out.session.mirror.tourism.value = tourism;
    view = await mount(h(InspectorPanel, { session: out.session }));
    expect(view.get('town-inn').textContent).toBe('Eight rooms upstairs; three guests are staying tonight.');
  });

  it('says an empty inn is empty', async () => {
    const out = town([building(63, 'inn')], 63);
    out.session.mirror.tourism.value = { guests: 0, rooms: 8, byInn: [], season: { guests: 0, pennies: 0 } };
    view = await mount(h(InspectorPanel, { session: out.session }));
    expect(view.get('town-inn').textContent).toContain('all empty tonight');
  });

  it('gives the theater its next show and the clinic its reach', async () => {
    const out = town([building(64, 'theater')], 64);
    view = await mount(h(InspectorPanel, { session: out.session }));
    expect(view.get('town-show').textContent).toMatch(/^Next show: /);
    view.unmount();
    const clinic = town([building(65, 'clinic')], 65, { served: { residents: 30, capacity: 120 } });
    view = await mount(h(InspectorPanel, { session: clinic.session }));
    expect(view.get('town-clinic').textContent).toBe(
      'Looks after the health of 30 of the folk within 16 tiles, with room for 120.',
    );
  });

  it('keeps band nights for the Age of Steam and names the bandmaster', async () => {
    const old = town([building(66, 'bandstand')], 66, {}, 'old');
    view = await mount(h(InspectorPanel, { session: old.session }));
    expect(view.get('town-band').textContent).toContain('begin with the Age of Steam');
    view.unmount();
    const master = { id: 12, name: 'Juniper Reed', trade: 'bandstand', title: 'bandmaster', apprentices: [] };
    const steam = town([building(66, 'bandstand')], 66, { master });
    view = await mount(h(InspectorPanel, { session: steam.session }));
    expect(view.get('town-band').textContent).toMatch(/^Next band night: .*bandmaster up front/);
  });

  it('reads the library evening from the place it hosts', async () => {
    const out = town([building(67, 'library')], 67);
    out.session.mirror.places.set('host:67', mockPlace({ id: 'host:67', members: [67], visitors: [2, 6] }));
    view = await mount(h(InspectorPanel, { session: out.session }));
    expect(view.get('town-library').textContent).toBe('Seats ten of an evening; six came last time.');
  });
});

describe('the place card', () => {
  const host = (over: Parameters<typeof mockPlace>[0]) =>
    mockPlace({ source: 'host', def: 'theater', name: 'the Theater', ...over });

  async function card(p: ReturnType<typeof mockPlace>) {
    const { session } = mockSession();
    session.mirror.places.set(p.id, p);
    session.ui.selection.value = { kind: 'place', id: p.id };
    view = await mount(h(InspectorPanel, { session }));
    return view;
  }

  it('says tonight guests in words and tonight show', async () => {
    const parts = { ...mockPlace({ id: 'x' }).parts, performance: content.tourism.showDraw };
    const v = await card(host({ id: 'host:9', guests: [0, 3], parts }));
    expect(v.get('place-guests').textContent).toMatch(
      /^(Tonight|Last evening): three of the inn's guests stopped by\.$/,
    );
    expect(v.get('place-performance').textContent).toBe(
      `A show is on tonight: it adds ${content.tourism.showDraw} to the draw.`,
    );
    expect(v.get('place-nights').textContent).not.toMatch(NOT_A_PARTNER);
  });

  it('draws the performance as a part of the draw, so the sum still adds up', async () => {
    const parts = { ...mockPlace({ id: 'x' }).parts, performance: 15 };
    const p = host({ id: 'host:9', parts, draw: 51 + 15 });
    const v = await card(p);
    expect(v.get('place-draw-sum').textContent).toBe(
      '38 charm + 4 pieces + 5 lanterns lit + 4 treats + 15 a show or band night = 66',
    );
  });

  it('has no such lines for a plain bench', async () => {
    const v = await card(mockPlace({ id: 'seats:3' }));
    expect(v.find('place-nights')).toBeNull();
  });
});

describe("the edition's guests line", () => {
  // The two texts guestsEditionLine writes (packages/sim/src/view/tourism.ts, cycle/i4e-town-evenings).
  const GUEST_LINES = [
    "One of the inn's guests took the evening air and stopped at the Old Mill Green.",
    "The inn's guests took the evening air: 7 stops on the round, and the bench by the Hollybush cottage saw the most of them.",
  ];

  function edition(guests: string): EveningView {
    return {
      tally: mockTally({ day: 6 }),
      lines: [
        { text: "Bo's stall by the well sold to the 12 who came.", seats: [1], refs: ['host:9'] },
        { text: guests, seats: [], refs: ['host:9'] },
        { text: 'Three folk stood for want of a seat.', seats: [], refs: [] },
      ],
      places: [],
    };
  }

  for (const text of GUEST_LINES)
    it(`reads well in place: ${text.slice(0, 30)}`, async () => {
      const { session } = mockSession();
      session.mirror.places.set('host:9', mockPlace({ id: 'host:9', tile: 50 * 192 + 52 }));
      session.ui.edition.value = edition(text);
      view = await mount(h(EditionPanel, { session }));
      const lines = [...view.root.querySelectorAll('.edition-text')].map((e) => e.textContent!);
      expect(lines).toContain(text);
      for (const l of lines) {
        expect(l).not.toMatch(/[.,;:!?]{2}|\s[.,;:]|\u2014|!/);
        expect(l).not.toMatch(NOT_A_PARTNER);
        expect(l).toMatch(/[.]$/);
      }
      // It points somewhere: a click takes the camera to the place it names.
      expect(editionTarget(session.mirror, 'host:9')).not.toBeNull();
      expect(view.root.querySelectorAll('[data-testid="edition-line"]').length).toBe(2);
    });
});
