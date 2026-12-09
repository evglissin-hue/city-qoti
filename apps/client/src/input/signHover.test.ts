import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPeek, peek, SIGN_DWELL } from '../ui/peekState';
import { signHover } from './signHover';
import type { PointerInfo } from './tool';

const at = (x: number, y: number, buttons = 0): PointerInfo =>
  ({ clientX: x, clientY: y, buttons, tile: null }) as unknown as PointerInfo;

beforeEach(() => {
  vi.useFakeTimers();
  clearPeek();
});
afterEach(() => {
  vi.useRealTimers();
  clearPeek();
});

describe('a sign explains itself under any tool at rest', () => {
  const render = { pickSign: (x: number) => (x < 100 ? { building: 4, group: [4, 9] } : null) };

  it('raises the sign card after the rest, with the group, and drops it on a move', () => {
    const s = signHover(render);
    s.move(at(50, 50));
    expect(peek.value).toBeNull();
    vi.advanceTimersByTime(SIGN_DWELL + 5);
    expect(peek.value).toMatchObject({ kind: 'sign', id: 4, group: [4, 9], x: 50, y: 50 });
    s.move(at(51, 51));
    expect(peek.value).not.toBeNull();
    s.move(at(300, 300));
    expect(peek.value).toBeNull();
    vi.advanceTimersByTime(SIGN_DWELL + 5);
    expect(peek.value).toBeNull();
  });

  it('stays out of the way mid-gesture, and goes on stop', () => {
    const s = signHover(render);
    s.move(at(50, 50, 1));
    vi.advanceTimersByTime(SIGN_DWELL * 3);
    expect(peek.value).toBeNull();
    s.move(at(50, 50));
    vi.advanceTimersByTime(SIGN_DWELL + 5);
    expect(peek.value?.kind).toBe('sign');
    s.stop();
    expect(peek.value).toBeNull();
  });

  it('leaves another card be', () => {
    const s = signHover(render);
    peek.value = { kind: 'building', id: 1, x: 300, y: 300 };
    s.stop();
    expect(peek.value?.kind).toBe('building');
  });
});
