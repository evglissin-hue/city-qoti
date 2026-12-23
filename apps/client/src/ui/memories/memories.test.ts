// @vitest-environment happy-dom
// The page "What happened here": what it says of each thing, who tells it, and how a card comes to be
// turned over; the hover's line; and the question written out.
import { memoryKinds, memoryWords } from '@qoti/content';
import { MAP_SIZE, TILE_FP, type PlaceMemory, type PlaceView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockSession } from '../mocks/session';
import { InspectorPanel } from '../panels/Inspector';
import { PlaceCard } from '../panels/PlaceCard';
import { mount, type Mounted } from '../test/dom';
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
