// @vitest-environment happy-dom
import type { ThreadSubject, ThreadView } from '@qoti/sim';
import { h } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { mockSession } from '../mocks/session';
import { mount, settle, type Mounted } from '../test/dom';
import { folkCount, Thread, threadParts } from './Thread';

let view: Mounted | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const subject: ThreadSubject = { kind: 'good', good: 'cider' };

function withThread(answer: Partial<ThreadView>) {
  const m = mockSession();
  (m.session as unknown as { thread: unknown }).thread = (s: ThreadSubject) =>
    Promise.resolve({ subject: s, text: '', refs: [], route: [], ...answer });
  return m;
}
const highlights = (calls: { method: string; args: unknown[] }[]) =>
  calls.filter((c) => c.method === 'highlight').map((c) => c.args[0]);

const TEXT =
  'This cider: fruit from the Mill orchard, pressed on Mill Lane, sold at Mill Lane, drunk at the Promenade.';
const REFS = [
  { name: 'Mill', ref: 'building:3' },
  { name: 'Mill Lane', ref: 'building:4' },
  { name: 'Mill Lane', ref: 'building:5' },
  { name: 'Promenade', ref: 'seats:9' },
];

describe('Thread', () => {
  it('shows its names as a strip of chips, in order, with the sentence as the tooltip (P4A)', async () => {
    const { session } = withThread({ text: TEXT, refs: REFS, route: [] });
    view = await mount(h(Thread, { session, subject, routeWhen: 'request' }));
    const p = view.get('thread');
    expect(p.textContent).toContain(TEXT);
    expect(p.querySelector('[role="tooltip"]')?.textContent).toBe(TEXT);
    expect([...p.querySelectorAll('button.thread-chip')].map((b) => b.getAttribute('aria-label'))).toEqual([
      'Mill',
      'Mill Lane',
      'Mill Lane',
      'Promenade',
    ]);
    // No route, no map glyph; and a count of folk when the sentence has one.
    expect(view.find('thread-route')).toBeNull();
    expect(folkCount('drunk by 14 folk at the Promenade')).toBe(14);
    expect(folkCount(TEXT)).toBeNull();
  });

  it('prefers a whole word over a name inside another word', () => {
    const parts = threadParts('Millie sells to Mill folk.', [{ name: 'Mill', ref: 'building:1' }], () => {});
    expect(parts[0]).toBe('Millie sells to ');
  });

  it('opens what a chip points at', async () => {
    const { session } = withThread({ text: TEXT, refs: REFS });
    view = await mount(h(Thread, { session, subject, routeWhen: 'request' }));
    const links = [...view.get('thread').querySelectorAll('button.thread-chip')];
    await view.click(links[2]!);
    expect(session.ui.selection.value).toEqual({ kind: 'building', id: 5 });
    await view.click(links[3]!);
    expect(session.ui.selection.value).toEqual({ kind: 'place', id: 'seats:9' });
    const r = withThread({ text: 'Bo works at Mill.', refs: [{ name: 'Bo', ref: 'resident:7' }] });
    view.unmount();
    view = await mount(h(Thread, { session: r.session, subject, routeWhen: 'request' }));
    await view.click(view.get('thread').querySelector('button')!);
    expect(r.session.ui.selection.value).toEqual({ kind: 'resident', id: 7 });
  });

  it('renders nothing for an empty sentence or no answer', async () => {
    const { session } = withThread({ text: '' });
    view = await mount(h(Thread, { session, subject, routeWhen: 'request' }));
    expect(view.find('thread')).toBeNull();
    expect(view.root.textContent).toBe('');
  });

  it('draws its route only on request, and a second click or closing the card clears it (P4A)', async () => {
    const { session, calls } = withThread({ text: TEXT, refs: REFS, route: [0, 1, 2] });
    view = await mount(h(Thread, { session, subject, routeWhen: 'request' }));
    // Opening the card draws nothing on the roads.
    expect(highlights(calls)).toEqual([]);
    await view.click('thread-route');
    expect(highlights(calls).at(-1)).toEqual({
      tiles: [
        [0, 0],
        [1, 0],
        [2, 0],
      ],
      tone: 'ledger',
      path: true,
    });
    await view.click('thread-route');
    expect(highlights(calls).at(-1)).toBeNull();
    await view.click('thread-route');
    expect(highlights(calls).at(-1)).not.toBeNull();
    await act(() => {
      view!.unmount();
    });
    await settle();
    expect(highlights(calls).at(-1)).toBeNull();
    view = null;
  });

  it('on hover draws its route only while the pointer is over it', async () => {
    const { session, calls } = withThread({ text: TEXT, refs: REFS, route: [0, 1] });
    view = await mount(h(Thread, { session, subject, routeWhen: 'hover' }));
    expect(highlights(calls)).toEqual([]);
    const p = view.get('thread');
    await act(() => {
      p.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      p.dispatchEvent(new MouseEvent('mouseenter'));
    });
    await settle();
    expect(highlights(calls).at(-1)).toMatchObject({ tone: 'ledger' });
    await act(() => {
      p.dispatchEvent(new MouseEvent('mouseleave'));
    });
    await settle();
    expect(highlights(calls).at(-1)).toBeNull();
  });
});
