// @vitest-environment happy-dom
// P12A: the raid's words for spots that hold (raidWords.ts), on the bar and on the result card.
import type { RaidHeldView } from '@qoti/sim';
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockRaid, mockRaidResult } from '../mocks/seasons';
import { mockSeasonsSession } from '../mocks/session';
import { mount, type Mounted } from '../test/dom';
import { RaidPanel } from './Raid';
import { heldAside, heldFact, heldLine } from './raidWords';

const well: RaidHeldView = {
  id: 'host:15',
  name: 'the well by the Underbank cottage',
  tiles: [1, 2],
  folk: 6,
};
const bench: RaidHeldView = { id: 'seats:40', name: 'the bench on Mill Lane', tiles: [3], folk: 7 };
const door: RaidHeldView = { id: 'door:2', name: 'the storehouse door', tiles: [4], folk: 3 };

describe('the words for spots that hold', () => {
  it('say nothing when nothing holds', () => {
    expect(heldLine(undefined)).toBeNull();
    expect(heldLine([])).toBeNull();
    expect(heldFact([])).toBeNull();
    expect(heldAside(undefined)).toBeNull();
  });

  it('name one place, its folk and its lantern; a kept door without the lantern', () => {
    expect(heldLine([well])).toBe(
      'Holding at the well by the Underbank cottage: six neighbors and a lantern.',
    );
    expect(heldLine([door])).toBe('Holding at the storehouse door: three neighbors, arms folded.');
  });

  it('name two or three, and count four or more', () => {
    expect(heldLine([bench, well])).toBe(
      'Holding at the bench on Mill Lane and the well by the Underbank cottage: 13 neighbors out in the lantern light.',
    );
    expect(heldLine([bench, well, door, { ...well, id: 'host:16' }])).toContain('Holding at four spots');
  });

  it('after the raid: where it held, and an aside', () => {
    expect(heldFact([bench, well])).toBe(
      'The bench on Mill Lane (7) and the well by the Underbank cottage (6)',
    );
    expect(heldAside([well])).toContain('Six neighbors stayed out');
    expect(heldAside([door])).toContain('door');
  });

  it('never an em dash, an exclamation mark or a partner', () => {
    const lines = [
      heldLine([well]),
      heldLine([door]),
      heldLine([bench, well]),
      heldLine([bench, well, door, well]),
      heldFact([bench, well, door]),
      heldAside([well]),
      heldAside([door]),
    ];
    for (const l of lines) {
      expect(l).not.toMatch(/\u2014|!/);
      expect(l).not.toMatch(/partner|both of you/i);
    }
  });
});

describe('on the raid bar and the result card', () => {
  let view: Mounted | null = null;
  afterEach(() => {
    view?.unmount();
    view = null;
  });

  it('the bar says who is holding while the raid runs', async () => {
    const { session } = await mockSeasonsSession('threat');
    session.mirror.raid.value = { ...mockRaid, held: [well] };
    view = await mount(h(RaidPanel, { session }));
    expect(view.get('raid-held').textContent).toContain('six neighbors and a lantern');
  });

  it('the result card lists where it held', async () => {
    const { session } = await mockSeasonsSession('threat');
    session.ui.raidCard.value = { ...mockRaidResult, held: [well] };
    view = await mount(h(RaidPanel, { session }));
    expect(view.get('raid-held-fact').textContent).toContain('The well by the Underbank cottage (6)');
    expect(view.get('raid-result').textContent).toContain('stayed out through the worst of it');
  });
});
