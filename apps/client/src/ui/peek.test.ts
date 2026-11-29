// @vitest-environment happy-dom
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'preact/test-utils';
import { mockSession } from './mocks/session';
import { mount, type Mounted } from './test/dom';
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
});
