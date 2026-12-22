// @vitest-environment happy-dom
// The ink setting: three strengths, kept with the other settings and handed to the renderer at once.
import { h } from 'preact';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mockSession } from './mocks/session';
import { clampInk, INK_STRENGTHS, loadSettings } from './settings';
import { SettingsPanel } from './SettingsPanel';
import { mount, type Mounted } from './test/dom';

let view: Mounted | null = null;
beforeEach(() => localStorage.clear());
afterEach(() => {
  view?.unmount();
  view = null;
});

describe('ink lines in Settings', () => {
  it('starts as drawn, and a stored or odd value lands on one of the three strengths', () => {
    expect(loadSettings().inkLines).toBe(1);
    for (const [given, kept] of [
      [0, 0],
      [0.1, 0],
      [0.5, 0.55],
      [7, 1],
      [Number.NaN, 1],
      ['bold', 1],
      [undefined, 1],
    ] as const)
      expect(clampInk(given)).toBe(kept);
  });

  it('puts the pen down and takes it up again, now and on the next visit', async () => {
    const { session } = mockSession();
    const pen: number[] = [];
    (session as { renderer: unknown }).renderer = {
      qualityLevel: 'medium',
      setPen: (v: number) => pen.push(v),
    };
    session.ui.settingsOpen.value = true;
    view = await mount(h(SettingsPanel, { session }));
    expect(view.get('ink-2').getAttribute('aria-pressed')).toBe('true');
    for (const i of [0, 1, 2]) {
      await view.click(`ink-${i}`);
      expect(pen.at(-1)).toBe(INK_STRENGTHS[i]);
      expect(loadSettings().inkLines).toBe(INK_STRENGTHS[i]);
      expect(view.get(`ink-${i}`).getAttribute('aria-pressed')).toBe('true');
    }
  });
});
