// @vitest-environment happy-dom
// P4D: calm tools and places. Nothing lights up on the valley unless the player asked, a card never
// turns into another by itself, the Plans button is gone, and Lay it out builds in one click.
import { MAP_SIZE } from '@qoti/sim';
import { Color } from 'three';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { selectionGone } from '../app/selectionGone';
import { OUTLINE_ALPHA, tileOutline } from '../render/overlayTownDraw';
import { mockPlace } from './mocks/evening';
import { mockSession } from './mocks/session';
import { mount, settle, type Mounted } from './test/dom';
import { InspectorPanel } from './panels/Inspector';
import { PingMenuView } from './PingMenu';
import { pingMenu, setNoteAsker } from './pingBus';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
  pingMenu.value = null;
  setNoteAsker(null);
});

const tile = (x: number, z: number) => z * MAP_SIZE + x;

describe('a card stays what the player opened', () => {
  it('a bench card never draws on the ground or turns into the place card as places come and go', async () => {
    const { session, calls } = mockSession();
    session.mirror.decor.set(501, { id: 501, def: 'bench', fx: 40.5, fz: 41.5, rot: 0, builtBy: 0 });
    session.ui.selection.value = { kind: 'decor', id: 501 };
    view = await mount(h(InspectorPanel, { session }));
    expect(view.find('place-card')).toBeNull();
    // Two scripted days of places forming, growing and going, one change every game hour.
    for (let hour = 0; hour < 48; hour++) {
      const ids = hour % 3 === 0 ? [] : ['seats:77', 'host:5'];
      session.mirror.setPlaces({
        places: ids.map((id) => mockPlace({ id, tiles: [tile(40, 41), tile(41, 41)], members: [501] })),
      });
      await settle();
      expect(view.find('place-card'), `hour ${hour}`).toBeNull();
      expect(session.ui.selection.value).toEqual({ kind: 'decor', id: 501 });
    }
    expect(calls.filter((c) => c.method === 'highlight')).toEqual([]);
  });

  it('a tile clicked on bare ground keeps its own card when a place forms over it later', async () => {
    const { session, calls } = mockSession();
    session.ui.selection.value = { kind: 'tile', x: 20, z: 21 };
    view = await mount(h(InspectorPanel, { session }));
    expect(view.find('place-card')).toBeNull();
    session.mirror.setPlaces({ places: [mockPlace({ id: 'seats:5', tiles: [tile(20, 21)] })] });
    await settle();
    expect(view.find('place-card')).toBeNull();
    expect(view.get('inspector').textContent).toContain('Of an evening');
    expect(calls.filter((c) => c.method === 'highlight')).toEqual([]);
  });

  it('opens the place card, with its quiet outline, when the place link is clicked', async () => {
    const { session, calls } = mockSession();
    session.mirror.setPlaces({ places: [mockPlace({ id: 'seats:5', tiles: [tile(20, 21)] })] });
    session.ui.selection.value = { kind: 'place', id: 'seats:5' };
    view = await mount(h(InspectorPanel, { session }));
    const drawn = calls.filter((c) => c.method === 'highlight').at(-1)?.args[0] as { outline?: boolean };
    expect(drawn.outline).toBe(true);
  });
});

describe('a selection that is gone is dropped', () => {
  it('names a place, building, resident, piece or note that has left the Mirror', () => {
    const { session } = mockSession();
    const m = session.mirror;
    m.setPlaces({ places: [mockPlace({ id: 'ice:1' })] });
    expect(selectionGone({ kind: 'place', id: 'ice:1' }, m)).toBe(false);
    m.setPlaces({ places: [] });
    expect(selectionGone({ kind: 'place', id: 'ice:1' }, m)).toBe(true);
    expect(selectionGone({ kind: 'decor', id: 999999 }, m)).toBe(true);
    expect(selectionGone({ kind: 'building', id: 999999 }, m)).toBe(true);
    expect(selectionGone({ kind: 'resident', id: 999999 }, m)).toBe(true);
    expect(selectionGone({ kind: 'note', id: 999999 }, m)).toBe(true);
    expect(selectionGone({ kind: 'tile', x: 1, z: 1 }, m)).toBe(false);
  });
});

describe('the place outline is quiet', () => {
  it('is one still line, at a soft opacity, with no wash inside', () => {
    const { session } = mockSession();
    const geo = tileOutline(
      session.mirror,
      [
        [10, 10],
        [11, 10],
        [10, 11],
        [11, 11],
      ],
      new Color(0x7f9c6c),
    )!;
    const alpha = geo.getAttribute('color');
    expect(alpha.count).toBeGreaterThan(0);
    for (let i = 0; i < alpha.count; i++) expect(alpha.getW(i)).toBeCloseTo(OUTLINE_ALPHA, 5);
    expect(OUTLINE_ALPHA).toBeLessThanOrEqual(0.4);
  });

  it('has no time term: nothing in the highlight and town frame code breathes', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync(`${process.cwd()}/apps/client/src/render/layers/overlays.ts`, 'utf8');
    const frame = src.slice(src.indexOf('    frame(dt) {'), src.indexOf('    set(k) {'));
    expect(frame).not.toContain('glintMaterial.opacity');
    expect(frame).not.toContain('hlMaterial.opacity');
  });
});

describe('Leave a note from the Alt+click menu', () => {
  it('asks for the words at the tile that was clicked', async () => {
    const asked: [number, number][] = [];
    setNoteAsker((x, z) => asked.push([x, z]));
    pingMenu.value = { x: 12, z: 34, sx: 10, sy: 10 };
    view = await mount(h(PingMenuView, {}));
    await view.click('ping-note');
    expect(asked).toEqual([[12, 34]]);
    expect(pingMenu.value).toBeNull();
  });
});
