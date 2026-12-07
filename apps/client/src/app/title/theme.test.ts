// P7B: the title's theme (app/title/theme.ts). It starts only after a gesture, costs nothing while
// music is muted (no context woken, nothing fetched), rests 20 s between plays, follows the volume,
// and fades out over 3 s when a valley opens, telling the valley's engine to wait for it.
import { signal } from '@preact/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_DEFAULTS, type AudioSettings } from '../../audio/settings';
import { startTitleTheme, THEME_FADE, THEME_REST, type ThemeDeps, type ThemeTrack } from './theme';

class FakeParam {
  value = 1;
  calls: string[] = [];
  setTargetAtTime(v: number): void {
    this.calls.push(`target ${v.toFixed(3)}`);
  }
  cancelScheduledValues(): void {}
  setValueAtTime(): void {}
  linearRampToValueAtTime(v: number, t: number): void {
    this.calls.push(`ramp ${v} @${t}`);
  }
}

interface FakeSource {
  started: number[];
  stoppedAt: number | null;
  onended: (() => void) | null;
}

function fakeContext() {
  const sources: FakeSource[] = [];
  const gains: FakeParam[] = [];
  const ctx = {
    currentTime: 10,
    destination: {},
    createBufferSource() {
      const s = {
        buffer: null,
        started: [] as number[],
        stoppedAt: null as number | null,
        onended: null as (() => void) | null,
        connect() {},
        start(when: number, offset: number, dur: number) {
          s.started = [when, offset, dur];
        },
        stop(when: number) {
          s.stoppedAt = when;
        },
      };
      sources.push(s);
      return s;
    },
    createGain() {
      const gain = new FakeParam();
      gains.push(gain);
      return { gain, connect() {} };
    },
  };
  return { ctx: ctx as unknown as AudioContext, sources, gains };
}

function setup(settings: Partial<AudioSettings> = {}, awake = false, listed = true) {
  const f = fakeContext();
  const target = new EventTarget();
  const track: ThemeTrack | null = listed ? { url: '/t.m4a', lead: 0.4, seconds: 88, gain: 0.7 } : null;
  const log = { woke: 0, loads: 0, fadeUntil: -1 };
  const s = signal<AudioSettings>({ ...AUDIO_DEFAULTS, ...settings });
  const deps: ThemeDeps = {
    allowed: () => true,
    context: () => {
      log.woke++;
      return f.ctx;
    },
    running: () => (awake ? f.ctx : null),
    find: () => Promise.resolve(track),
    decode: () => {
      log.loads++;
      return Promise.resolve({} as AudioBuffer);
    },
    settings: s,
    fadingUntil: (t) => (log.fadeUntil = t),
    target: target as unknown as Window,
  };
  return { ...f, target, deps, log, settings: s };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => vi.useRealTimers());
afterEach(() => vi.useRealTimers());

describe('the title theme', () => {
  it('waits for a gesture, then plays from its lead at the music volume', async () => {
    const t = setup();
    const stop = startTitleTheme(t.deps);
    await flush();
    expect(t.log.loads).toBe(0);
    expect(t.log.woke).toBe(0);
    t.target.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(t.log.loads).toBe(1);
    expect(t.sources).toHaveLength(1);
    expect(t.sources[0]!.started.slice(1)).toEqual([0.4, 88]);
    // (0.8 * 0.6)^2 at the theme's own gain.
    expect(t.gains[0]!.value).toBeCloseTo(0.7 * (0.8 * 0.6) ** 2, 5);
    stop();
  });

  it('costs nothing while music is muted, and starts when it is unmuted', async () => {
    const t = setup({ muted: true });
    const stop = startTitleTheme(t.deps);
    t.target.dispatchEvent(new Event('keydown'));
    await flush();
    expect(t.log.woke).toBe(0);
    expect(t.log.loads).toBe(0);
    t.settings.value = { ...t.settings.value, muted: false };
    await flush();
    expect(t.log.loads).toBe(1);
    expect(t.sources).toHaveLength(1);
    stop();
  });

  it('wakes nothing while the library has no theme', async () => {
    const t = setup({}, false, false);
    const stop = startTitleTheme(t.deps);
    t.target.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(t.log.woke).toBe(0);
    expect(t.log.loads).toBe(0);
    stop();
    expect(t.log.fadeUntil).toBe(-1);
  });

  it('starts at once when a gesture already woke the context (back from a valley)', async () => {
    const t = setup({}, true);
    const stop = startTitleTheme(t.deps);
    await flush();
    expect(t.sources).toHaveLength(1);
    stop();
  });

  it('rests between plays', async () => {
    const t = setup();
    const stop = startTitleTheme(t.deps);
    t.target.dispatchEvent(new Event('pointerdown'));
    await flush();
    vi.useFakeTimers();
    t.sources[0]!.onended!();
    vi.advanceTimersByTime((THEME_REST - 1) * 1000);
    expect(t.sources).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(t.sources).toHaveLength(2);
    stop();
  });

  it('fades out when a valley opens, and the engine waits for the fade', async () => {
    const t = setup();
    const stop = startTitleTheme(t.deps);
    t.target.dispatchEvent(new Event('pointerdown'));
    await flush();
    stop();
    expect(t.gains[0]!.calls).toContain(`ramp 0 @${10 + THEME_FADE}`);
    expect(t.sources[0]!.stoppedAt).toBe(10 + THEME_FADE);
    expect(t.log.fadeUntil).toBe(10 + THEME_FADE);
  });

  it('never starts once the title has gone', async () => {
    const t = setup();
    const stop = startTitleTheme(t.deps);
    stop();
    t.target.dispatchEvent(new Event('pointerdown'));
    await flush();
    expect(t.log.loads).toBe(0);
    expect(t.log.fadeUntil).toBe(-1);
  });
});
