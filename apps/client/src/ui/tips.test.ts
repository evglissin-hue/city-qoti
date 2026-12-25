// @vitest-environment happy-dom
import { h } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HELD,
  installTips,
  parseTip,
  placeTip,
  TIP_DWELL,
  TIP_LINES,
  tipLines,
  Tips,
  tipShown,
} from './Tips';
import { mount, type Mounted } from './test/dom';

describe('reading a tip', () => {
  it('takes a short lead before a colon as the heading', () => {
    expect(parseTip('Food: 50 in store, 4 days.\nOpens Balances.')).toEqual({
      heading: 'Food',
      body: ['50 in store, 4 days.'],
      footer: 'Opens Balances.',
    });
  });

  it('capitalizes the body after the heading and reads a key cap', () => {
    expect(parseTip('Photo mode: hide the interface and take a picture (F2)')).toEqual({
      heading: 'Photo mode',
      body: ['Hide the interface and take a picture'],
      key: 'F2',
    });
    expect(parseTip('Undo your last change (Ctrl+Z)')).toEqual({
      body: ['Undo your last change'],
      key: 'Ctrl+Z',
    });
    expect(parseTip('3 residents in 1 household. (K)').key).toBe('K');
    expect(parseTip('Open the notebook (Shift+N)').key).toBe('Shift+N');
  });

  it('leaves counts and asides in brackets alone', () => {
    expect(parseTip('Wishes (3)').key).toBeUndefined();
    expect(parseTip('Hazel (you): here').key).toBeUndefined();
    expect(parseTip('Hazel (you): here').heading).toBe('Hazel (you)');
  });

  it('takes a first sentence of a word or three as the heading when more follows', () => {
    expect(parseTip('Village.\nOpens the Charter board (H)')).toEqual({
      heading: 'Village',
      body: [],
      key: 'H',
      footer: 'Opens the Charter board',
    });
    expect(parseTip('Hamlet. 0 of 6 goals toward Village.')).toEqual({
      heading: 'Hamlet',
      body: ['0 of 6 goals toward Village.'],
    });
    expect(parseTip('Undo your last change.').heading).toBeUndefined();
    expect(
      parseTip('167 folk in 63 households, 128 at work. More homes bring more folk.').heading,
    ).toBeUndefined();
  });

  it('never takes a clock time for a heading', () => {
    expect(parseTip('No deliveries from 17:00 to 21:00.').heading).toBeUndefined();
  });

  it('sets a closing "Opens" or "Click" sentence apart, on its own line or the last', () => {
    expect(parseTip('Mood: content. Opens the Folk book.')).toEqual({
      heading: 'Mood',
      body: ['Content.'],
      footer: 'Opens the Folk book.',
    });
    expect(parseTip('Click to look closer.')).toEqual({ body: ['Click to look closer.'] });
  });

  it('takes data-tip-title as the heading, and never repeats it in the body', () => {
    expect(parseTip('A quiet corner.', 'The green')).toEqual({
      heading: 'The green',
      body: ['A quiet corner.'],
    });
    expect(parseTip('Books', 'Books')).toEqual({ heading: 'Books', body: [] });
  });
});

describe('a tip with a great deal to say', () => {
  const said = (n: number) => Array.from({ length: n }, (_, i) => `Line ${i + 1}.`);

  it('prints what fits a glance and says how many lines it kept back', () => {
    expect(tipLines(said(18))).toEqual({ lines: said(TIP_LINES), more: 18 - TIP_LINES });
    // One line too many is printed: saying "and 1 more" would be as long.
    expect(tipLines(said(TIP_LINES + 1))).toEqual({ lines: said(TIP_LINES + 1), more: 0 });
    expect(tipLines(said(2)).more).toBe(0);
  });
});

describe('placing a tip', () => {
  const vw = 1440;
  const vh = 900;
  it('goes below things near the top and above the rest, never over the element', () => {
    const chip = { left: 600, right: 680, top: 10, bottom: 50 };
    const a = placeTip(chip, 200, 80, vw, vh);
    expect(a.below).toBe(true);
    expect(a.top).toBeGreaterThanOrEqual(chip.bottom);
    const tool = { left: 600, right: 650, top: 840, bottom: 890 };
    const b = placeTip(tool, 200, 80, vw, vh);
    expect(b.below).toBe(false);
    expect(b.top + 80).toBeLessThanOrEqual(tool.top);
  });

  it('stays 8 px inside the window at the edges', () => {
    expect(placeTip({ left: 0, right: 20, top: 10, bottom: 30 }, 240, 60, vw, vh).left).toBe(8);
    expect(placeTip({ left: 1420, right: 1440, top: 10, bottom: 30 }, 240, 60, vw, vh).left).toBe(
      vw - 240 - 8,
    );
  });
});

describe('the tip layer', () => {
  let undo: () => void = () => undefined;
  let view: Mounted | null = null;
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = '';
  });
  afterEach(() => {
    undo();
    view?.unmount();
    view = null;
    tipShown.value = null;
    vi.useRealTimers();
  });

  const chip = (title: string, text = 'Food'): HTMLButtonElement => {
    const b = document.createElement('button');
    b.title = title;
    b.textContent = text;
    document.body.appendChild(b);
    return b;
  };
  const over = (el: Element) =>
    el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  const out = (el: Element, to: Element | null = document.body) =>
    el.dispatchEvent(
      new PointerEvent('pointerout', { bubbles: true, relatedTarget: to, pointerType: 'mouse' }),
    );

  it('holds the title while the card shows and puts it back on leave', () => {
    undo = installTips(document);
    const b = chip('Food: 50 in store.');
    over(b);
    expect(tipShown.value).toBeNull();
    expect(b.getAttribute('title')).toBe('Food: 50 in store.');
    vi.advanceTimersByTime(TIP_DWELL + 5);
    expect(tipShown.value?.el).toBe(b);
    expect(b.hasAttribute('title')).toBe(false);
    expect(b.getAttribute(HELD)).toBe('Food: 50 in store.');
    out(b);
    expect(tipShown.value).toBeNull();
    expect(b.getAttribute('title')).toBe('Food: 50 in store.');
    expect(b.hasAttribute(HELD)).toBe(false);
  });

  it('closes on Escape and stays shut until the pointer leaves, title still held', () => {
    undo = installTips(document);
    const b = chip('Coins: 120.');
    over(b);
    vi.advanceTimersByTime(TIP_DWELL + 5);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tipShown.value).toBeNull();
    expect(b.hasAttribute('title')).toBe(false);
    over(b);
    vi.advanceTimersByTime(TIP_DWELL * 3);
    expect(tipShown.value).toBeNull();
    out(b);
    expect(b.getAttribute('title')).toBe('Coins: 120.');
  });

  it('holds the title when Escape comes before the card has shown', () => {
    undo = installTips(document);
    const b = chip('Coins: 120.');
    over(b);
    vi.advanceTimersByTime(TIP_DWELL / 2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(tipShown.value).toBeNull();
    expect(b.hasAttribute('title')).toBe(false);
    vi.advanceTimersByTime(TIP_DWELL * 3);
    expect(tipShown.value).toBeNull();
    out(b);
    expect(b.getAttribute('title')).toBe('Coins: 120.');
  });

  it('closes on a click and on scroll', () => {
    undo = installTips(document);
    const b = chip('Rank: Hamlet.');
    over(b);
    vi.advanceTimersByTime(TIP_DWELL + 5);
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(tipShown.value).toBeNull();
    out(b);
    const c = chip('Folk: 12.');
    vi.advanceTimersByTime(TIP_DWELL * 3);
    over(c);
    vi.advanceTimersByTime(TIP_DWELL + 5);
    expect(tipShown.value?.el).toBe(c);
    document.dispatchEvent(new Event('scroll'));
    expect(tipShown.value).toBeNull();
  });

  it('swaps at once along a row of chips once one has shown', () => {
    undo = installTips(document);
    const a = chip('Food: 50.');
    const b = chip('Timber: 12.');
    over(a);
    vi.advanceTimersByTime(TIP_DWELL + 5);
    out(a, b);
    over(b);
    expect(tipShown.value?.el).toBe(b);
    expect(a.getAttribute('title')).toBe('Food: 50.');
  });

  it('lends an aria-label to a bare icon while it holds the title, and takes it back', () => {
    undo = installTips(document);
    const b = chip('Settings', '');
    over(b);
    vi.advanceTimersByTime(TIP_DWELL + 5);
    expect(b.getAttribute('aria-label')).toBe('Settings');
    out(b);
    expect(b.hasAttribute('aria-label')).toBe(false);
  });

  it('reads data-tip too, and a title written again by a re-render stays held', async () => {
    undo = installTips(document);
    const b = document.createElement('button');
    b.setAttribute('data-tip', 'Overlays: see the valley another way');
    document.body.appendChild(b);
    over(b);
    vi.advanceTimersByTime(TIP_DWELL + 5);
    expect(tipShown.value?.text).toBe('Overlays: see the valley another way');
    const c = chip('Food: 50.');
    out(b, c);
    over(c);
    c.setAttribute('title', 'Food: 51.');
    await Promise.resolve();
    expect(c.hasAttribute('title')).toBe(false);
    expect(tipShown.value?.text).toBe('Food: 51.');
    out(c);
    expect(c.getAttribute('title')).toBe('Food: 51.');
  });

  it('shows nothing for touch', () => {
    undo = installTips(document);
    const b = chip('Food: 50.');
    b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'touch' }));
    vi.advanceTimersByTime(TIP_DWELL * 3);
    expect(tipShown.value).toBeNull();
  });

  it('draws a paper card with the heading, the key cap and the footer', async () => {
    vi.useRealTimers();
    view = await mount(h(Tips, {}));
    const b = chip('Undo your last change (Ctrl+Z)', '');
    await act(() => {
      tipShown.value = { el: b, text: 'Storehouse: 40 of 60 in store.\nOpens Balances. (K)' };
    });
    const card = view.get('tip-card');
    expect(card.getAttribute('role')).toBe('tooltip');
    expect(card.querySelector('.tips-head b')?.textContent).toBe('Storehouse');
    expect(card.querySelector('.tips-key')?.textContent).toBe('K');
    expect(card.querySelector('.tips-foot')?.textContent).toBe('Opens Balances.');
    expect(card.querySelector('.tips-line')?.textContent).toBe('40 of 60 in store.');
  });
});
