// P7.0: the stories pass gives an arc added to content a row (no migration needed).
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { createWorld, defaultSettings } from '../../src/state/create';
import { hashState } from '../../src/state/hash';
import { ensureStoryRows, stories } from '../../src/systems/stories';
import { createTickCtx } from '../../src/turn';

function world() {
  return createWorld('p7-stories', { ...defaultSettings(), mode: 'standard' });
}

describe('ensureStoryRows', () => {
  it('puts a missing row back in its sorted place when the system ticks', () => {
    const s = world();
    const before = s.stories.map((r) => r.arc);
    expect(before.length).toBe(content.stories.length);
    expect(before.length).toBeGreaterThan(2);
    s.stories.splice(1, 1);
    expect(s.stories).toHaveLength(before.length - 1);
    stories.tick(s, createTickCtx(s));
    expect(s.stories.map((r) => r.arc)).toEqual(before);
    expect(s.stories[1]).toEqual({ arc: before[1], residentId: 0, step: -1, stepTick: 0 });
  });

  it('leaves the state alone with every row present', () => {
    const s = world();
    const h = hashState(s);
    ensureStoryRows(s);
    expect(hashState(s)).toBe(h);
  });

  it('is not run in a sandbox valley', () => {
    const s = createWorld('p7-stories', { ...defaultSettings(), mode: 'sandbox' });
    s.stories.length = 0;
    stories.tick(s, createTickCtx(s));
    expect(s.stories).toHaveLength(0);
  });
});
