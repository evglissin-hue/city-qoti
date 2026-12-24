// @vitest-environment happy-dom
// The page "What happened here": what it says of each thing, who tells it, and how a card comes to be
// turned over; the hover's line; and the question written out.
import { memoryKinds, memoryWords } from '@qoti/content';
import { MAP_SIZE, TILE_FP, type PlaceMemory, type PlaceView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { removalRequest } from '../../input/removal';
import { mockSession } from '../mocks/session';
import { InspectorPanel } from '../panels/Inspector';
import { PlaceCard } from '../panels/PlaceCard';
import { mount, type Mounted } from '../test/dom';
import { heardFrom, HEARD_MS, overhear, overheard, type Told } from './hearsay';
import { Overheard } from './Overheard';
import { keptBy } from './Remembered';
import { dated, toldAt } from './telling';
import { roomWords } from './WhatHappened';

const memory = (
  kind: string,
  day: number,
  who: number[],
  text = `${kind}, once.`,
  tile = 100,
): PlaceMemory => ({
  kind,
  day,
  who,
  text,
  tile,
});

function town() {
  const { session, submitted } = mockSession();
  const folk = [...session.mirror.residents.values()];
  const place = (over: Partial<PlaceView> = {}): PlaceView => ({
    id: 'seats:7',
    name: 'the bench by the Underbank cottage',
    generated: 'the bench by the Underbank cottage',
    source: 'seats',
    def: 'bench',
    tile: 100,
    tiles: [100],
    members: [7],
    seats: 4,
    childSeats: 0,
    standing: 2,
    kinds: ['sit'],
    sheltered: false,
    warm: false,
    serves: [],
    draw: 30,
    parts: { charm: 24, site: 0, pieces: 0, water: 0, lit: 0, treats: 0, winter: 0, memories: 6 },
    visitors: [4],
    takings: [0],
    sold: [0],
    present: 0,
    wants: [],
    ...over,
  });
  const put = (p: PlaceView) => {
    session.mirror.places.set(p.id, p);
    session.mirror.placesRevision.value++;
    return p;
  };
  return { session, submitted, folk, place, put };
}

let open: Mounted | null = null;
const show = async (node: Parameters<typeof mount>[0]) => (open = await mount(node));
afterEach(() => {
  open?.unmount();
  open = null;
});

describe('a memory on the page', () => {
  it('is dated by the day of its season and its year', () => {
    expect(dated(0)).toEqual({ season: 0, day: 'Spring 1', year: 'the first year' });
    expect(dated(24 + 14)).toEqual({ season: 2, day: 'Autumn 3', year: 'the second year' });
    expect(dated(24 * 14).year).toBe('year 15');
  });

  it('is told by whom the sim says, in their own temper, or by nobody', () => {
    const { session, folk, place } = town();
    const [a, b] = folk;
    session.mirror.residents.set(a!.id, { ...a!, traits: ['grumpy'] });
    session.mirror.residents.set(b!.id, { ...b!, traits: ['shy'] });
    const p = place({
      memories: [memory('picnic', 3, []), memory('proposal', 9, [a!.id, b!.id]), memory('tea', 30, [])],
      told: [{ by: a!.id, as: 'saw' }, { by: b!.id, as: 'mine' }, null],
    });
    const told = toldAt(session.mirror, p);
    const words = new Map(memoryKinds.map((k) => [k.kind, k]));
    expect(told.map((t) => t.line)).toEqual([
      words.get('picnic')!.tells.gruff,
      words.get('proposal')!.mine!.quiet,
      memoryWords.nobody,
    ]);
    expect(told.map((t) => t.shape)).toEqual(['cork', 'flower', 'spoon']);
    expect(told[2]!.teller).toBeUndefined();
  });

  it('has the two letters cut in the wood while both of them live here', () => {
    const { session, folk, place } = town();
    const [a, b] = folk;
    const p = place({ memories: [memory('first-evening', 3, [a!.id, b!.id])], told: [null] });
    expect(toldAt(session.mirror, p)[0]!.letters).toBe(`${a!.given[0]} ${b!.given[0]}`);
    session.mirror.residents.delete(b!.id);
    expect(toldAt(session.mirror, p)[0]!.letters).toBeUndefined();
  });

  it('says how much more there is room for', () => {
    expect(roomWords(1)).toBe('There is room on the string for four more.');
    expect(roomWords(4)).toBe('There is room on the string for one more.');
    expect(roomWords(5)).toMatch(/^The string is full\./);
  });
});

describe('the card', () => {
  it('has nothing to turn over where nothing happened', async () => {
    const { session, put, place } = town();
    put(place());
    const card = await show(h(PlaceCard, { session, id: 'seats:7' }));
    expect(card.find('place-remembers')).toBeNull();
  });

  it('turns over to what happened there and back, a tag where the year turns', async () => {
    const { session, put, place, folk } = town();
    put(
      place({
        memories: [memory('picnic', 3, []), memory('tea', 9, []), memory('festival', 30, [])],
        told: [{ by: folk[0]!.id, as: 'saw' }, null, { by: folk[1]!.id, as: 'heard' }],
      }),
    );
    const card = await show(h(PlaceCard, { session, id: 'seats:7' }));
    expect(card.get('place-remembers').textContent).toContain('Three things happened here');
    await card.click('place-remembers');
    const page = card.get('place-happened');
    expect([...page.querySelectorAll('.year-tag')].map((t) => t.textContent)).toEqual([
      'the first year',
      'the second year',
    ]);
    expect([...page.querySelectorAll('.hand')].map((t) => t.textContent)).toEqual([
      'picnic, once.',
      'tea, once.',
      'festival, once.',
    ]);
    expect(page.querySelectorAll('.said').length).toBe(2);
    expect(page.textContent).toContain('There is room on the string for two more.');
    await card.click('place-turn-back');
    expect(card.find('place-visitors')).not.toBeNull();
  });

  it('opens on that side for somebody who came to read it', async () => {
    const { session, put, place } = town();
    put(place({ memories: [memory('picnic', 3, [])], told: [null] }));
    session.ui.selection.value = { kind: 'place', id: 'seats:7', turned: true };
    const card = await show(h(InspectorPanel, { session }));
    expect(card.find('place-happened')).not.toBeNull();
  });
});

describe('the hover on the ground', () => {
  it('tells what happened at the very piece, the newest first, and leaves the rest of a green to the rest of it', () => {
    const { session, put, place } = town();
    const m = session.mirror;
    const at = (x: number, z: number) => z * MAP_SIZE + x;
    const piece = (id: number, x: number, z: number) =>
      m.decor.set(id, { id, def: 'bench', fx: x * TILE_FP + 9, fz: z * TILE_FP + 9, rot: 0, builtBy: 0 });
    piece(701, 40, 40);
    piece(702, 48, 40);
    put(
      place({
        id: 'site:village-green:1',
        source: 'site',
        def: 'village-green',
        members: [701, 702],
        memories: [
          memory('picnic', 3, [], 'A', at(40, 40)),
          memory('tea', 9, [], 'B', at(48, 40)),
          memory('festival', 12, [], 'C', at(40, 41)),
        ],
      }),
    );
    expect(keptBy(m, 701).map((x) => x.text)).toEqual(['C', 'A']);
    expect(keptBy(m, 702).map((x) => x.text)).toEqual(['B']);
    expect(keptBy(m, 703)).toEqual([]);
  });
});

describe('a piece’s own card', () => {
  function piece(builtBy: 0 | 1) {
    const t = town();
    const m = t.session.mirror;
    m.decor.set(701, { id: 701, def: 'bench', fx: 40.5 * TILE_FP, fz: 40.5 * TILE_FP, rot: 0, builtBy });
    t.put(
      t.place({
        id: 'seats:701',
        members: [701],
        memories: [memory('tea', 9, [], 'Tea was had here.', 40 * MAP_SIZE + 40)],
      }),
    );
    t.session.ui.selection.value = { kind: 'decor', id: 701 };
    return t;
  }
  const remove = (view: Mounted) =>
    view.click([...view.root.querySelectorAll('button')].find((b) => b.textContent === 'Remove')!);

  it('says what happened at it, and opens the page of the place it belongs to', async () => {
    const { session } = piece(0);
    const view = await show(h(InspectorPanel, { session }));
    expect(view.text()).toContain('Tea was had here.');
    await view.click('piece-happened');
    expect(session.ui.selection.value).toEqual({ kind: 'place', id: 'seats:701', turned: true });
  });

  it('asks before it removes a partner’s piece, as the clearing tool does, and not before your own', async () => {
    const mine = piece(0);
    await remove(await show(h(InspectorPanel, { session: mine.session })));
    expect(mine.submitted).toEqual([{ t: 'decor.remove', ids: [701] }]);
    open?.unmount();
    const theirs = piece(1);
    await remove(await show(h(InspectorPanel, { session: theirs.session })));
    expect(theirs.submitted).toEqual([]);
    expect(removalRequest.value?.title).toMatch(/bench/);
    removalRequest.value?.resolve(null);
    expect(theirs.submitted).toEqual([]);
  });
});

describe('a telling overheard', () => {
  afterEach(() => {
    vi.useRealTimers();
    overheard.value = null;
  });

  function bench() {
    const t = town();
    const [ada, ben] = t.folk.filter((r) => r.stage !== 'child');
    t.put(t.place({ memories: [memory('first-friend', 5, [ada!.id, ben!.id], 'Ada and Ben met here.')] }));
    const told: Told = {
      place: 'seats:7',
      teller: { by: ada!.id, as: 'mine' },
      listener: ben!.id,
      kind: 'first-friend',
      day: 5,
    };
    return { ...t, ada: ada!, ben: ben!, told };
  }

  it('is what the regular says of it, to whom, over the very bench', () => {
    const { session, ada, ben, told } = bench();
    const heard = heardFrom(session.mirror, told)!;
    expect(heard.line).toMatch(/seat|stayed in|gone home/);
    expect(heard.teller).toBe(`${ada.given} ${ada.family}`);
    expect(heard.listener).toBe(ben.given);
    expect(heard.shape).toBe('braid');
    expect(heard.tile).toEqual([100 % MAP_SIZE, Math.floor(100 / MAP_SIZE)]);
    // The bench has gone since, or whoever was telling it has.
    expect(heardFrom(session.mirror, { ...told, place: 'seats:8' })).toBeNull();
    expect(heardFrom(session.mirror, { ...told, teller: { by: 9999, as: 'saw' } })).toBeNull();
  });

  it('is heard within earshot only, one at a time, and is over soon after', () => {
    vi.useFakeTimers();
    const { session, told } = bench();
    overhear(session.mirror, [told], () => false);
    expect(overheard.value).toBeNull();
    overhear(session.mirror, [told], () => true);
    const first = overheard.value;
    expect(first).not.toBeNull();
    overhear(session.mirror, [told], () => true);
    expect(overheard.value).toBe(first);
    vi.advanceTimersByTime(HEARD_MS + 10);
    expect(overheard.value).toBeNull();
  });

  it('opens the place on its page when somebody wants to hear the rest', async () => {
    const { session, told } = bench();
    overhear(session.mirror, [told], () => true);
    const view = await show(h(Overheard, { session }));
    expect(view.text()).toContain(', to ');
    await view.click('overheard');
    expect(session.ui.selection.value).toEqual({ kind: 'place', id: 'seats:7', turned: true });
    expect(overheard.value).toBeNull();
    expect(view.find('overheard')).toBeNull();
  });
});
