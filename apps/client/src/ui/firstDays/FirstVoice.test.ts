// @vitest-environment happy-dom
// What a family says hangs over the head of whoever says it, while they can be seen, and for as long as it takes to
// read: not a moment of it is spent on somebody still behind the trees.
import { h } from 'preact';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../../app/session';
import { mockSession } from '../mocks/session';
import { mount, settle, type Mounted } from '../test/dom';
import { FirstVoice, SAID_MS } from './FirstVoice';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
  vi.useRealTimers();
});

/** A session whose renderer has one head in it, in sight or not. */
function crowd(): {
  session: Session;
  head: { x: number; y: number } | null;
  set(at: [number, number] | null): void;
} {
  const { session } = mockSession();
  const out = {
    session,
    head: null as { x: number; y: number } | null,
    set(at: [number, number] | null) {
      out.head = at && { x: at[0], y: at[1] };
    },
  };
  (session as { renderer: unknown }).renderer = {
    headOf: () => (out.head ? { x: 0, y: 0, z: 0 } : null),
    project: () => out.head && { ...out.head, onScreen: true },
  };
  return out;
}

const slip = () => view!.find('first-voice') as HTMLElement | null;

const faked = () =>
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'Date',
      'performance',
      'requestAnimationFrame',
      'cancelAnimationFrame',
    ],
    shouldAdvanceTime: true,
  });

async function pass(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
  await settle();
}

describe('what a family says', () => {
  it('hangs over the head of whoever says it, and only while they are in sight', async () => {
    faked();
    const c = crowd();
    const take = vi.fn();
    const heard = vi.fn();
    c.session.ui.voice.value = { id: 7, name: 'Lilac', line: 'A bench, please.', take, heard };
    view = await mount(h(FirstVoice, { session: c.session }));
    await pass(3 * SAID_MS);
    expect(slip()!.style.visibility).toBe('hidden');
    c.set([300, 200]);
    await pass(100);
    expect(slip()!.style.visibility).toBe('visible');
    expect(slip()!.style.transform).toContain('300.0px, 200.0px');
    expect(slip()!.textContent).toBe('A bench, please.Lilac, to you');
    await view.click('first-voice');
    expect(take).toHaveBeenCalledOnce();
    expect(heard).not.toHaveBeenCalled();
    // Long enough to be read, and then it is the card's.
    await pass(SAID_MS + 200);
    expect(slip()).toBeNull();
    expect(heard).toHaveBeenCalledOnce();
  });

  it('is not said twice', async () => {
    faked();
    const c = crowd();
    c.set([300, 200]);
    const line = { id: 7, name: 'Lilac', line: 'A bench, please.' };
    c.session.ui.voice.value = line;
    view = await mount(h(FirstVoice, { session: c.session }));
    await pass(SAID_MS + 200);
    c.session.ui.voice.value = null;
    await settle();
    c.session.ui.voice.value = { ...line };
    await pass(100);
    expect(slip()).toBeNull();
    c.session.ui.voice.value = { ...line, line: 'Exactly the right height.' };
    await pass(100);
    expect(slip()!.textContent).toContain('Exactly the right height.');
  });
});
