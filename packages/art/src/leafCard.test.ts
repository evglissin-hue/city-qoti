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
  LEAF_CELL,
  LEAF_MASK_GLSL,
  LEAF_VARIANTS,
  leafMaskAtlas,
  leafMaskData,
} from './leafCard';
import { createLeanKitMaterial, kitSurfaceUniforms } from './materials';
import { createPatternArray } from './patterns';
import { SURFACE, SURFACE_LAYERS } from './surface';

describe('the leaf mask atlas (P5B performance round)', () => {
  it('is the same bytes every time, a cell a spray, three kinds down', () => {
    const a = leafMaskData();
    const b = leafMaskData();
    expect(a.width).toBe(LEAF_VARIANTS * LEAF_CELL);
    expect(a.height).toBe(4 * LEAF_CELL);
    expect(a.data.length).toBe(b.data.length);
    let differ = 0;
    for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) differ++;
    expect(differ).toBe(0);
  });

  it('every spray has leaves inside and nothing at its cell edge (mips never bleed a neighbor in)', () => {
    const { data, width } = leafMaskData();
    const seen = new Set<string>();
    for (let kind = 0; kind < 3; kind++)
      for (let v = 0; v < LEAF_VARIANTS; v++) {
        let inside = 0;
        let sum = 0;
        for (let py = 0; py < LEAF_CELL; py++)
          for (let px = 0; px < LEAF_CELL; px++) {
            const r = data[((kind * LEAF_CELL + py) * width + v * LEAF_CELL + px) * 4]!;
            const edge = px === 0 || py === 0 || px === LEAF_CELL - 1 || py === LEAF_CELL - 1;
            if (edge) expect(r, `kind ${kind} variant ${v} edge`).toBeLessThan(128);
            if (r >= 128) inside++;
            sum = (sum * 31 + r) >>> 0;
          }
        // Between about a sixth and three fifths of the card is leaf: a spray, not a disc and not a twig.
        expect(inside / (LEAF_CELL * LEAF_CELL), `kind ${kind} variant ${v}`).toBeGreaterThan(0.15);
        expect(inside / (LEAF_CELL * LEAF_CELL), `kind ${kind} variant ${v}`).toBeLessThan(0.6);
        seen.add(`${kind}:${sum}`);
      }
    // No two sprays alike.
    expect(seen.size).toBe(3 * LEAF_VARIANTS);
  });

  it('the cut is one fetch: no loop left in the shader', () => {
    expect(LEAF_MASK_GLSL).toContain('texture2D(uLeafAtlas');
    expect(LEAF_MASK_GLSL).not.toContain('for (');
    expect(leafMaskAtlas()).toBe(leafMaskAtlas());
  });
});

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
