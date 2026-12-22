// @vitest-environment happy-dom
// The schematic cards. A card reads as shapes, but every string the old card showed is still
// reachable: in its text, in a tooltip (always in the DOM, shown on hover or focus) or in its fold.
import { content } from '@qoti/content';
import type { BuildingView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockBuildings } from '../mocks/hamlet';
import { mockSession, mockView } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { STATUS_WORDS, statusWords } from '../hamlet';
import { CHIP_MAX_WORDS, chipTone, chipWords, kindGlyph } from './cardWords';
import { doingLine, kindWord } from './buildingWords';
import { InspectorPanel } from './Inspector';
import { Tip } from './parts';
import { placeName } from '../format';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

/** A built building of a def, with a plain runtime and one job open so the rows have something to say. */
function builtOf(def: string, id: number): BuildingView {
  const d = content.buildingById.get(def)!;
  return {
    id,
    def,
    x: 60 + (id % 20),
    z: 60 + Math.floor(id / 20),
    rot: 0,
    builtBy: 0,
    handmade: false,
    stage: 'built',
    foundation: false,
    rt: {
      jobs: 2,
      workers: 1,
      present: 1,
      status: 0,
      condition: 80,
      paused: false,
      progress: 0.4,
      input: [],
      output: [],
      store: d.storage ? [['timber', 12]] : [],
    },
  };
}

describe('every building keeps its words reachable', () => {
  it('shows the kind, the name, the status and what it does for every def in the content', async () => {
    for (const def of content.buildings) {
      const b = builtOf(def.id, 900);
      const { session } = mockSession(mockView({ buildings: [...mockBuildings, b] }));
      session.ui.selection.value = { kind: 'building', id: b.id };
      view = await mount(h(InspectorPanel, { session }));
      const text = view.text();
      // The kind's word is the glyph's tooltip; the name is the title.
      expect(text, `${def.id} kind`).toContain(kindWord(def, undefined));
      expect(text, `${def.id} name`).toContain(placeName(b));
      // The status sentence is the chip's tooltip (or the chip itself).
      expect(statusWords(0)).toEqual([]);
      expect(text, `${def.id} status`).toContain('Humming along.');
      // What it does lives in the fold.
      const doing = doingLine(def, { detail: undefined, winter: false });
      if (doing) expect(text, `${def.id} doing`).toContain(doing);
      // The card has a status chip, a fold and glyph buttons with accessible names.
      expect(view.get('building-status')).toBeTruthy();
      expect(view.get('card-more')).toBeTruthy();
      for (const btn of view.root.querySelectorAll('button')) {
        const name = btn.getAttribute('aria-label') ?? btn.textContent ?? '';
        expect(name.trim().length, `${def.id}: a button without a name`).toBeGreaterThan(0);
      }
      // A store says what it holds as a count against its room.
      if (def.storage) expect(text, `${def.id} store`).toContain(`12 of ${def.storage}`);
      view.unmount();
      view = null;
    }
  });
});

describe('the schematic parts', () => {
  it('says a status as a short clause, the state and why, and keeps the sentence', () => {
    for (const [sentence, short] of [
      ['Waiting for inputs', 'Waiting for supplies'],
      ['Nobody works here yet', 'Nobody works here yet'],
      ['Resting: no grain; the carrier brings some at ten', 'Resting: no grain'],
      ['Resting: no fruit, and the carrier may not bring it', 'Resting: no fruit'],
      ['Resting: the shelves are full', 'Resting: the shelves are full'],
      ['Waiting at the edge of an evening street until 21:00', 'Waiting till 21:00'],
      ['No road at the door. No porters yet.', 'No road at the door'],
      ['Humming along.', 'Humming along'],
      [
        'Nearly a Kitchen Garden; a second plot at the door, and a bit of fence or hedge, would do it',
        'Nearly a Kitchen Garden',
      ],
    ] as const)
      expect(chipWords(sentence)).toBe(short);
    // Every status the bits can raise reads whole, and no chip runs past its limit.
    for (const [, sentence] of STATUS_WORDS)
      expect(chipWords(sentence).split(/\s+/).length, sentence).toBeLessThanOrEqual(CHIP_MAX_WORDS);
    expect(chipWords('One two three four five six seven eight nine')).toBe(
      'One two three four five six\u2026',
    );
    expect(chipTone('Paused', true)).toBe('quiet');
    expect(chipTone('Waiting for inputs', true)).toBe('trouble');
    expect(chipTone('Humming along.', false)).toBe('ok');
    expect(kindGlyph(content.buildingById.get('cottage'))).toBe('home');
    expect(kindGlyph(content.buildingById.get('granary'))).toBe('stores');
  });

  it('a tooltip is in the DOM, shown on hover and on focus, and hidden again', async () => {
    view = await mount(
      h(Tip, { text: 'Two of four jobs filled', focusable: true, children: h('span', null, 'glyph') }),
    );
    const tip = view.root.querySelector('[role="tooltip"]') as HTMLElement;
    expect(tip.textContent).toBe('Two of four jobs filled');
    expect(tip.className).not.toContain('open');
    const host = view.root.querySelector('.tip-host') as HTMLElement;
    expect(host.tabIndex).toBe(0);
    host.dispatchEvent(new MouseEvent('mouseenter'));
    await vi.waitFor(() => expect(tip.className).toContain('open'));
    host.dispatchEvent(new MouseEvent('mouseleave'));
    await vi.waitFor(() => expect(tip.className).not.toContain('open'));
    host.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await vi.waitFor(() => expect(tip.className).toContain('open'));
  });

  it('the fold is closed by default and holds the prose', async () => {
    const { session } = mockSession();
    session.ui.selection.value = { kind: 'building', id: 6 };
    view = await mount(h(InspectorPanel, { session }));
    const more = view.get('card-more') as HTMLDetailsElement;
    expect(more.open).toBe(false);
    expect(more.textContent).toContain('Built by you');
    expect(view.get('customize-open').getAttribute('aria-label')).toBe('Customize');
  });
});
