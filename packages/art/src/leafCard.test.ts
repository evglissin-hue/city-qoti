// P5B: leaf cards in the kit material: additive, and only fruit and orchard foliage uses them.
import { describe, expect, it } from 'vitest';
import { kitById, kits } from './kits';
import {
  CARD_SIZE_MIN,
  CARD_SIZE_STEP,
  CARD_SIZES,
  CARD_SURFACE,
  cardOfSurface,
  cardSurface,
} from './leafCard';
import { createLeanKitMaterial, kitSurfaceUniforms } from './materials';
import { createPatternArray } from './patterns';
import { SURFACE, SURFACE_LAYERS } from './surface';

describe('kit leaf cards (P5B)', () => {
  it('a card corner and its size round trip through the surface byte, past every real surface', () => {
    expect(CARD_SURFACE).toBeGreaterThanOrEqual(SURFACE_LAYERS);
    for (const id of Object.values(SURFACE)) expect(cardOfSurface(id)).toBeNull();
    for (let corner = 0; corner < 4; corner++)
      for (let step = 0; step < CARD_SIZES; step++) {
        const size = CARD_SIZE_MIN + step * CARD_SIZE_STEP;
        const id = cardSurface(corner, size);
        expect(id).toBeLessThan(256);
        const back = cardOfSurface(id)!;
        expect(back.corner).toBe(corner);
        expect(back.size).toBeCloseTo(size, 6);
      }
  });

  it('the kit shader spreads and cuts card vertices only: every other surface takes the old path', () => {
    const m = createLeanKitMaterial(kitSurfaceUniforms(createPatternArray()));
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>',
    };
    m.onBeforeCompile(shader as never, null as never);
    // The decode is gated on the card range, the spread and the cut on the flag the decode sets.
    expect(shader.vertexShader).toContain(`if (surface > ${(CARD_SURFACE - 0.5).toFixed(1)})`);
    const spread = shader.vertexShader.indexOf('mvPosition.xy += vQCard.xy');
    expect(shader.vertexShader.lastIndexOf('if (vQCard.z > 0.5)', spread)).toBeGreaterThan(0);
    const cut = shader.fragmentShader.indexOf('discard');
    expect(shader.fragmentShader.lastIndexOf('if (vQCard.z > 0.5)', cut)).toBeGreaterThan(0);
    // The surface's own pattern still follows, for cards (as leaves) and everything else.
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = qKitSurface(diffuseColor.rgb);');
  });

  it('only fruit trees and orchards carry cards, as whole quads of one size at one point', () => {
    const carded = new Set<string>();
    for (const kit of kits) {
      const g = kit.build({});
      const surf = g.getAttribute('surface');
      const pos = g.getAttribute('position');
      for (let i = 0; i < surf.count; i++) {
        const c = cardOfSurface(surf.getX(i));
        if (!c) continue;
        carded.add(kit.id);
        // A card is six consecutive vertices: check each from its first corner.
        if (i % 3 !== 0 || c.corner !== 0 || cardOfSurface(surf.getX(i + 3))?.corner !== 0) continue;
        const corners = [0, 1, 2, 3, 4, 5].map((k) => cardOfSurface(surf.getX(i + k))!);
        expect(corners.map((k) => k.corner)).toEqual([0, 1, 2, 0, 2, 3]);
        for (let k = 1; k < 6; k++) {
          expect(corners[k]!.size).toBe(c.size);
          expect(pos.getX(i + k)).toBe(pos.getX(i));
          expect(pos.getY(i + k)).toBe(pos.getY(i));
        }
        i += 5;
      }
    }
    for (const id of ['apple-tree', 'cherry-tree', 'pear-tree']) expect(carded.has(id), id).toBe(true);
    for (const id of carded) expect(kitById.get(id)!.kind, id).not.toBe('tree');
    expect(carded.has('cottage')).toBe(false);
    expect(carded.has('bush')).toBe(false);
  });
});
