// @vitest-environment happy-dom
import { h, type ComponentChildren } from 'preact';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  crashed,
  CRASHES_PER_PAGE,
  dismissCrash,
  isNoise,
  reportCrash,
  resetCrashesForTest,
  setCrashHost,
} from '../app/crash';
import type { StoredReport } from '@qoti/protocol';
import { CrashBoundary, CrashCard } from './CrashCard';
import { mount, settle, type Mounted } from './test/dom';

const where = {
  build: 'b1',
  simVersion: 's1',
  turn: 40,
  tick: 200,
  hash: { t: 0, h: 'abc' },
  browser: 'happy-dom',
};

function soloHost(): void {
  localStorage.clear();
  setCrashHost({
    target: { valleyId: 'a'.repeat(32), seat: 1, token: 't', mode: 'solo' },
    context: () => where,
  });
}

const kept = (): StoredReport[] =>
  JSON.parse(localStorage.getItem(`qoti.reports.v1.${'a'.repeat(32)}`) ?? '[]');

let view: Mounted | null = null;
beforeEach(() => {
  resetCrashesForTest();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe('reportCrash', () => {
  it('keeps the report with the valley, with where it was, and puts the card up', async () => {
    soloHost();
    expect(await reportCrash(new TypeError('x is undefined'), 'window')).toBe(true);
    const [r] = kept();
    expect(r).toMatchObject({
      kind: 'crash',
      where: 'window',
      message: 'TypeError: x is undefined',
      seat: 1,
    });
    expect(r).toMatchObject(where);
    expect(crashed.value).toMatchObject({ where: 'window', fatal: false, kept: true });
  });

  it('sends the same error once, and a handful a page at most', async () => {
    soloHost();
    const same = new Error('again');
    await reportCrash(same, 'window');
    await reportCrash(same, 'window');
    expect(kept()).toHaveLength(1);
    for (let i = 0; i < CRASHES_PER_PAGE + 3; i++) await reportCrash(new Error(`e${i}`), 'promise');
    expect(kept()).toHaveLength(CRASHES_PER_PAGE);
  });

  it('only shows the card when there is no valley to keep it with', async () => {
    expect(await reportCrash('plain string', 'promise')).toBe(false);
    expect(crashed.value).toMatchObject({ message: 'plain string', kept: false });
  });

  it('lets a fatal crash take over the card, and a carry-on clear only a non-fatal one', async () => {
    soloHost();
    await reportCrash(new Error('small'), 'window');
    await reportCrash(new Error('big'), 'interface', { fatal: true });
    expect(crashed.value).toMatchObject({ message: 'Error: big', fatal: true });
    dismissCrash();
    expect(crashed.value).not.toBeNull();
  });

  it('ignores the browser and extensions', () => {
    expect(isNoise('ResizeObserver loop completed with undelivered notifications.')).toBe(true);
    expect(isNoise('Script error.')).toBe(true);
    expect(isNoise('boom', 'chrome-extension://abc/inject.js')).toBe(true);
    expect(isNoise('TypeError: x is undefined', `${location.origin}/assets/game.js`)).toBe(false);
  });
});

function Broken(): ComponentChildren {
  throw new Error('the panel fell over');
}

describe('the boundary and the card', () => {
  it('catches a render error, reports it and shows the card with a way back', async () => {
    soloHost();
    view = await mount(
      h('div', null, h(CrashBoundary, null, h('p', null, 'before'), h(Broken, null)), h(CrashCard, null)),
    );
    await settle();
    expect(view.text()).toContain('Something came loose');
    expect(view.text()).toContain('The valley itself is safe');
    expect(view.text()).not.toContain('before');
    expect(view.find('crash-reload')).not.toBeNull();
    // Fatal: the part that failed is gone, so there is no carrying on, only reloading.
    expect(view.find('crash-carry-on')).toBeNull();
    expect(kept()[0]).toMatchObject({
      kind: 'crash',
      where: 'interface',
      message: 'Error: the panel fell over',
    });
  });

  it('offers to carry on after a window error and goes away when asked', async () => {
    soloHost();
    view = await mount(h(CrashCard, null));
    await reportCrash(new Error('hiccup'), 'window');
    await settle();
    expect(view.text()).toContain('tripped over its own feet');
    await view.click('crash-carry-on');
    expect(view.find('crash-card')).toBeNull();
  });
});
