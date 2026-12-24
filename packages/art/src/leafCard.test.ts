// Leaf cards in the kit material: additive, and only fruit and orchard foliage uses them.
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
  LEAF_KIND,
  LEAF_MASK_GLSL,
  LEAF_ROWS,
  LEAF_VARIANTS,
  leafCuts,
  leafMaskAtlas,
  leafMaskData,
} from './leafCard';
import { createLeanKitMaterial, kitSurfaceUniforms } from './materials';
import { createPatternArray } from './patterns';
import { SURFACE, SURFACE_LAYERS } from './surface';

describe('the leaf mask atlas', () => {
  it('is the same bytes every time, a cell a cut, a row a kind or two kinds sharing one', () => {
    const a = leafMaskData();
    const b = leafMaskData();
    expect(a.width).toBe(LEAF_VARIANTS * LEAF_CELL);
    expect(a.height).toBe(LEAF_ROWS * LEAF_CELL);
    expect(a.data.length).toBe(b.data.length);
    let differ = 0;
    for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) differ++;
    expect(differ).toBe(0);
    // Every cell is some kind's, and only one's.
    const cells = new Set<string>();
    for (const kind of Object.values(LEAF_KIND)) {
      const { first, count } = leafCuts(kind);
      for (let v = first; v < first + count; v++) cells.add(`${Math.floor(kind)}:${v}`);
    }
    expect(cells.size).toBe(LEAF_ROWS * LEAF_VARIANTS);
  });

  it('every cut has something inside and nothing at its cell edge (mips never bleed a neighbor in)', () => {
    const { data, width } = leafMaskData();
    const seen = new Set<string>();
    let cuts = 0;
    /** How much of its card each kind covers, about: a spray is not a disc, and twigs are mostly sky. */
    const cover: Record<keyof typeof LEAF_KIND, [number, number]> = {
      bell: [0.1, 0.5],
      blossom: [0.25, 0.65],
      bough: [0.2, 0.6],
      broad: [0.15, 0.5],
      cherries: [0.1, 0.4],
      cloud: [0.4, 0.8],
      fallen: [0.12, 0.5],
      frond: [0.08, 0.5],
      fruit: [0.35, 0.65],
      haws: [0.12, 0.5],
      lace: [0.25, 0.65],
      needle: [0.12, 0.5],
      needles: [0.1, 0.5],
      puff: [0.4, 0.75],
      rose: [0.25, 0.7],
      small: [0.12, 0.45],
      spike: [0.12, 0.45],
      strand: [0.1, 0.45],
      twig: [0.05, 0.4],
    };
    for (const [name, kind] of Object.entries(LEAF_KIND) as [keyof typeof LEAF_KIND, number][]) {
      const { first, count } = leafCuts(kind as (typeof LEAF_KIND)[keyof typeof LEAF_KIND]);
      const row = Math.floor(kind);
      for (let v = first; v < first + count; v++) {
        cuts++;
        const at = `${name} ${v}`;
        let inside = 0;
        let mass = 0;
        let sum = 0;
        for (let py = 0; py < LEAF_CELL; py++)
          for (let px = 0; px < LEAF_CELL; px++) {
            const o = ((row * LEAF_CELL + py) * width + v * LEAF_CELL + px) * 4;
            const [r, closed] = [data[o]!, data[o + 2]!];
            const edge = px === 0 || py === 0 || px === LEAF_CELL - 1 || py === LEAF_CELL - 1;
            if (edge) {
              expect(r, `${at} edge`).toBeLessThan(128);
              expect(closed, `${at} edge of its mass`).toBeLessThan(128);
            }
            if (r >= 128) inside++;
            if (closed >= 128) mass++;
            sum = (sum * 31 + r) >>> 0;
          }
        const share = inside / (LEAF_CELL * LEAF_CELL);
        expect(share, at).toBeGreaterThan(cover[name][0]);
        expect(share, at).toBeLessThan(cover[name][1]);
        // What a fine cut closes up into covers at least most of what it was.
        expect(mass, `${at} closed`).toBeGreaterThan(inside * 0.6);
        seen.add(`${name}:${sum}`);
      }
    }
    // No two cuts alike.
    expect(seen.size).toBe(cuts);
  });

  it('the cut is one fetch: no loop left in the shader', () => {
    expect(LEAF_MASK_GLSL).toContain('texture2D(uLeafAtlas');
    expect(LEAF_MASK_GLSL).not.toContain('for (');
    expect(leafMaskAtlas()).toBe(leafMaskAtlas());
  });
});

describe('kit leaf cards', () => {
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
