// The leaf cards' atlas of cuts, and that only the crown material pays for them.
import { describe, expect, it } from 'vitest';
import { kits } from './kits';
import {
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
import { COAT, SURFACE_LAYERS } from './surface';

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
      blossom: [0.15, 0.6],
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

describe('the kit material', () => {
  it('draws no leaf cards: no kit writes a surface past the table, and no wall pays for a leaf', () => {
    for (const kit of kits) {
      const surf = kit.build({}).getAttribute('surface');
      // What a beast wears (26 to 31) is a mark past the table on purpose: the kits' shader reads it as plain, and snow
      // melts on it.
      const coats = new Set<number>(Object.values(COAT));
      for (let i = 0; i < surf.count; i++) {
        const id = surf.getX(i);
        if (!coats.has(id)) expect(id, kit.id).toBeLessThan(SURFACE_LAYERS);
      }
    }
    const m = createLeanKitMaterial(kitSurfaceUniforms(null as never));
    const shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>',
    };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader).not.toContain('discard');
    expect(shader.uniforms).not.toHaveProperty('uLeafAtlas');
  });
});
