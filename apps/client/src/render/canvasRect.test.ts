// P4 (smoothness): the world's labels project every frame after writing their own transforms, so a
// projection that measured the canvas forced a page layout per label per frame. The renderer measures
// the canvas once between resizes; this keeps any new call from measuring it again.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./renderer.ts', import.meta.url), 'utf8');

describe('the canvas rect', () => {
  it('is measured in one place, cached, and dropped on a resize', () => {
    expect(source.match(/getBoundingClientRect\(/g)?.length).toBe(1);
    expect(source).toMatch(/this\.canvasRect \?\?= this\.three\.domElement\.getBoundingClientRect\(\)/);
    expect(source).toMatch(/private resize\(\): void \{\n\s+this\.canvasRect = null;/);
  });
});
