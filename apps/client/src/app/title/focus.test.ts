// @vitest-environment happy-dom
// Where the title puts keyboard focus as its steps change: with the redraw itself, never a frame
// later, when it would take focus back from whatever the player did next.
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type Mounted } from '../../ui/test/dom';
import { rememberValley, type RecentValley } from '../recent';
import type { SessionTarget } from '../session';
import { Title } from '../Title';

// The menu alone: the backdrop is the renderer's to test.
vi.mock('./Backdrop', () => ({ TitleBackdrop: () => null }));

const valley = (valleyId: string, name: string, lastPlayed: number): RecentValley => ({
  valleyId,
  seat: 0,
  token: '',
  mode: 'solo',
  name,
  lastPlayed,
});

let view: Mounted | null = null;
let started: SessionTarget[] = [];

beforeEach(async () => {
  localStorage.clear();
  rememberValley(valley('older', 'Alderbrook', 1000));
  rememberValley(valley('newer', 'Bramblewick', 2000));
  started = [];
  view = await mount(h(Title, { onStart: (t) => started.push(t) }));
});

afterEach(() => {
  view?.unmount();
  view = null;
});

/** Lets Preact redraw (a microtask) and nothing more: no timer, no frame, so no late effect. */
async function redraw(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

const pressEnter = () =>
  (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
  );

describe('focus on the title', () => {
  it('comes back to the choice that opened a step as the menu redraws, and never later', async () => {
    await view!.click('more-valleys');
    expect(document.activeElement?.textContent).toBe('Your valleys');
    view!.get('title-back').click();
    await redraw();
    expect(document.activeElement).toBe(view!.get('more-valleys'));

    // The player clicks away before the next frame: nothing takes the focus back.
    (document.activeElement as HTMLElement).blur();
    await new Promise((r) => setTimeout(r, 150));
    expect(document.activeElement).toBe(document.body);
    pressEnter();
    expect(started.map((t) => t.valleyId)).toEqual(['newer']);
  });

  it('goes to a step, to its heading, with the redraw that shows it', async () => {
    view!.get('more-valleys').click();
    await redraw();
    expect(document.activeElement?.textContent).toBe('Your valleys');
  });
});
