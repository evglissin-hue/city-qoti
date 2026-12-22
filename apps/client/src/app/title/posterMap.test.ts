// The New Valley cards' poster map: a pure picture of the valley the card offers.
import { defaultSettings, generateValley } from '@qoti/sim';
import { describe, expect, it } from 'vitest';
import { drawPosterMap } from './posterMap';
import { cardInput } from './valleyCardInput';

/** A 2D context that writes down what it is asked to paint. */
function recorder() {
  const log: string[] = [];
  const state: Record<string, unknown> = {};
  const g = new Proxy(state, {
    get: (t, k: string) =>
      k in t
        ? t[k]
        : (...a: unknown[]) => {
            for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) log.push(`bad ${k}`);
            log.push(k === 'fill' || k === 'stroke' ? `${k} ${String(t[`${k}Style`])}` : k);
          },
    set: (t, k: string, v) => {
      t[k] = v;
      return true;
    },
  });
  return { g: g as unknown as CanvasRenderingContext2D, log };
}

const picture = (seed: string, lean: 'garden' | 'river' | 'plain', bare = false) => {
  const input = cardInput(generateValley(seed, { ...defaultSettings(), lean }));
  if (bare) input.woods = new Uint8Array(input.woods.length);
  const { g, log } = recorder();
  drawPosterMap(g, input, 288);
  return log;
};

describe('the poster map on a New Valley card', () => {
  it('paints the same valley the same way every time, with no broken number in it', () => {
    const once = picture('card-7', 'garden');
    expect(picture('card-7', 'garden')).toEqual(once);
    expect(once.filter((l) => l.startsWith('bad'))).toEqual([]);
  });

  it('stands a tree only where the valley is wooded', () => {
    const trees = (log: string[]) => log.filter((l) => l === 'ellipse').length;
    expect(trees(picture('card-7', 'garden'))).toBeGreaterThan(20);
    expect(trees(picture('card-7', 'garden', true))).toBe(0);
  });
});
