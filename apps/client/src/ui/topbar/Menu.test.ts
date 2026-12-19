// @vitest-environment happy-dom
// The menu's Esc: it closes an open menu, and a menu that has just closed takes no key, so the Esc
// that follows reaches whatever the menu opened (the note slip closes on it).
import { h } from 'preact';
import { afterEach, describe, expect, it } from 'vitest';
import { mockSession } from '../mocks/session';
import { mount, settle, type Mounted } from '../test/dom';
import { TopMenu } from './Menu';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

/** Presses Esc in a field, as the note slip's is, and says whether the field heard it. */
function escapeReachesAField(): boolean {
  const field = document.createElement('input');
  document.body.appendChild(field);
  let reached = false;
  field.addEventListener('keydown', () => (reached = true));
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  field.remove();
  return reached;
}

describe('the menu and Esc', () => {
  it('closes on Esc, and keeps the key while it is open', async () => {
    const { session } = mockSession();
    view = await mount(h(TopMenu, { session, onLeave: () => {} }));
    await view.click('menu-open');
    expect(view.find('builder-note-open')).not.toBeNull();
    expect(escapeReachesAField()).toBe(false);
    await settle();
    expect(view.find('builder-note-open')).toBeNull();
  });

  it('lets the next Esc through the moment an item is chosen, before its listeners leave', async () => {
    const { session } = mockSession();
    view = await mount(h(TopMenu, { session, onLeave: () => {} }));
    await view.click('menu-open');
    // A bare click, so nothing flushes the menu's effects before the key comes.
    view.get('builder-note-open').click();
    expect(session.ui.builderNoteOpen.value).toBe(true);
    expect(escapeReachesAField()).toBe(true);
  });
});
