// The green's oak (docs/spec/23-two-at-the-table.md, 8) and the earth it goes into: a tree of the valley in small,
// that somebody can stand under and hold.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { oakFill, oakHeap, oakSapling, SAPLING_TALL } from './index';
import { GROWS, PLACE } from './kits/trees';

/** How high a head is with a hat on it (tiles). */
const HEAD = 0.48;

const triangles = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

/** The lowest and highest of its leaf, and how far out it goes, each card at its full size. */
function crown(g: BufferGeometry): { low: number; high: number; out: number } {
  const [at, card, dab] = [g.getAttribute('position'), g.getAttribute('card'), g.getAttribute('dab')];
  const size = { low: Infinity, high: 0, out: 0 };
  for (let v = 0; v < at.count; v++) {
    if (Math.floor(dab.getX(v) + 0.001) !== GROWS.leaf || Math.abs(card.getZ(v)) < 0.5) continue;
    const [w, h] = [Math.abs(card.getX(v)), Math.abs(card.getY(v))];
    size.low = Math.min(size.low, at.getY(v) - h);
    size.high = Math.max(size.high, at.getY(v) + h);
    size.out = Math.max(size.out, Math.hypot(at.getX(v), at.getZ(v)) + w);
  }
  return size;
}

describe('the oak on the green, while it is young', () => {
  it('is drawn as the woods are: leaves on lobes, twigs for the winter, and bark', () => {
    const g = oakSapling(0);
    const dab = g.getAttribute('dab');
    const kinds = new Set(Array.from({ length: dab.count }, (_, v) => Math.floor(dab.getX(v) + 0.001)));
    for (const k of [GROWS.leaf, GROWS.twig, GROWS.wood]) expect(kinds.has(k)).toBe(true);
    const card = g.getAttribute('card');
    const places = new Set(Array.from({ length: card.count }, (_, v) => Math.abs(card.getZ(v))));
    for (const p of [PLACE.spray, PLACE.nearPuff]) expect(places.has(p)).toBe(true);
    // One of it stands there at a time, and it costs no more than a grown one does.
    expect(triangles(g)).toBeLessThan(700);
  });

  it('has its leaves over the head of whoever holds it, and is twice as tall as they are', () => {
    const { low, high, out } = crown(oakSapling(0));
    expect(low).toBeGreaterThan(HEAD - 0.03);
    expect(high).toBeGreaterThan(SAPLING_TALL * 0.98);
    expect(high).toBeLessThan(SAPLING_TALL * 1.15);
    expect(out).toBeLessThan(0.45);
  });

  it('is a head taller and wider a season on', () => {
    const [young, older] = [crown(oakSapling(0)), crown(oakSapling(1))];
    expect(older.high).toBeGreaterThan(young.high * 1.2);
    expect(older.out).toBeGreaterThan(young.out * 1.1);
  });
});

describe('the earth', () => {
  it('lies on the grass and not under it, the heap with its clods about it', () => {
    for (const g of [oakHeap(), oakFill()]) {
      g.computeBoundingBox();
      expect(g.boundingBox!.min.y).toBeGreaterThan(-0.02);
      expect(triangles(g)).toBeLessThan(1100);
    }
  });
});
