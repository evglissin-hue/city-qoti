import { content } from '@qoti/content';
import { describe, expect, it } from '/tmp/claude-0/-home-claude-city-qoti/82e747a1-a3e4-58f7-9e2c-be5f0375e236/scratchpad/wardrobe/shim.mts';
import { kitById } from './kits';
import { constructionGeometry } from './kits/construction';
import { wheatTileGeometry } from './kits/fields';
import { bundleGeometry } from './kits/goods';
import {
  EXTRA_KINDS,
  extraGeometry,
  residentGeometry,
  residentLook,
  SPECIES_IDS,
  workMotion,
} from './kits/residents';

const tris = (g: { getAttribute(n: string): { count: number } }): number =>
  g.getAttribute('position').count / 3;

describe('residents', () => {
  it('build every species at three levels of detail with paint and rig channels', () => {
    expect(SPECIES_IDS).toHaveLength(7);
    for (const sp of SPECIES_IDS) {
      const full = residentGeometry(sp, 'full');
      const simple = residentGeometry(sp, 'simple');
      const dot = residentGeometry(sp, 'dot');
      for (const g of [full, simple, dot]) {
        expect(g.getAttribute('paint').count, sp).toBe(g.getAttribute('position').count);
        expect(g.getAttribute('rig').count, sp).toBe(g.getAttribute('position').count);
        expect(g.boundingBox!.min.y, sp).toBeGreaterThanOrEqual(-0.001);
      }
      // Smooth bodies with legs, hands and faces. The finer figure, by the cycle's caps
      // (measured: full 1,264 to 1,344, simple 182 or 186 with long hair).
      expect(tris(full), sp).toBeLessThanOrEqual(1400);
      expect(tris(simple), sp).toBeLessThanOrEqual(200);
      expect(tris(dot), sp).toBeLessThanOrEqual(16);
      // A person stands 0.27 of a tile to the crown, as the folk always did to theirs (doors,
      // benches and props keep their fit); a thick head of hair adds a little.
      expect(full.boundingBox!.max.y, sp).toBeGreaterThan(0.265);
      expect(full.boundingBox!.max.y, sp).toBeLessThan(0.285);
    }
    for (const kind of EXTRA_KINDS) expect(tris(extraGeometry(kind)), kind).toBeGreaterThan(0);
  });

  it('dress by look seed, job and tier, deterministically', () => {
    const a = residentLook({ species: 'fox', look: 7 });
    expect(residentLook({ species: 'fox', look: 7 })).toEqual(a);
    expect(residentLook({ species: 'fox', look: 8 })).not.toEqual(a);
    const child = residentLook({ species: 'fox', look: 7, stage: 'child' });
    expect(child.scale[1]).toBeLessThan(a.scale[1]);
    const kinds = (job: string, tier?: string): string[] =>
      residentLook({ species: 'rabbit', look: 3, job, ...(tier ? { tier } : {}) }).extras.map((e) => e.kind);
    expect(kinds('bakery')).toEqual(expect.arrayContaining(['apron', 'hat:baker']));
    expect(kinds('fishers-hut')).toContain('hat:souwester');
    expect(kinds('farmhouse')).toContain('hat:straw');
    expect(kinds('bakery', 'patron')).toContain('hat:top');
    expect(residentLook({ species: 'dragon', look: 1 }).species).toBe('rabbit');
  });

  it('wear everyday outfits on top, without changing fur, vests or work clothes (C4P)', () => {
    const looks = Array.from({ length: 200 }, (_, i) => residentLook({ species: 'mouse', look: i }));
    const share = (kind: string): number => looks.filter((l) => l.extras.some((e) => e.kind === kind)).length;
    expect(share('skirt')).toBeGreaterThan(30);
    expect(share('overalls')).toBeGreaterThan(5);
    expect(share('kerchief')).toBeGreaterThan(10);
    expect(share('bow')).toBeGreaterThan(5);
    // Overalls are for field hands, and never under an apron.
    const farmers = Array.from({ length: 100 }, (_, i) =>
      residentLook({ species: 'rabbit', look: i, job: 'farmhouse' }),
    );
    expect(farmers.filter((l) => l.extras.some((e) => e.kind === 'overalls')).length).toBeGreaterThan(45);
    for (let i = 0; i < 100; i++) {
      const kinds = residentLook({ species: 'fox', look: i, job: 'bakery' }).extras.map((e) => e.kind);
      expect(kinds).toEqual(expect.arrayContaining(['apron', 'hat:baker']));
      expect(kinds).not.toContain('overalls');
    }
    // Story characters keep their signature outfit. Under it they are dressed like anyone
    // (a skirt for some), with their folk's color at the neck.
    for (let i = 0; i < 40; i++) {
      const story = residentLook({ species: 'mouse', look: i, story: true });
      const kinds = story.extras.map((e) => e.kind);
      expect(kinds.slice(0, 3)).toEqual(['hat:cap', 'goggles', 'satchel']);
      for (const k of kinds.slice(3)) expect(['skirt', 'kerchief']).toContain(k);
      expect(story.extras.find((e) => e.kind === 'kerchief')?.color).toBe(story.folk);
    }
  });
});

describe('goods', () => {
  it('have a carried bundle for every good', () => {
    for (const good of content.goods) {
      const g = bundleGeometry(good.id);
      expect(tris(g), good.id).toBeGreaterThan(4);
      expect(g.boundingBox!.min.y, good.id).toBeGreaterThanOrEqual(-0.001);
    }
  });
});

describe('construction and runtime detail', () => {
  it('build all four stages for every building, growing toward the roof', () => {
    for (const def of content.buildings) {
      const counts = [0, 1, 2, 3].map((stage) =>
        tris(constructionGeometry({ kit: def.art.kit, size: def.size, stage, delivered: { logs: 2 } })),
      );
      for (const n of counts) expect(n, def.id).toBeGreaterThan(10);
      expect(counts[3]!, def.id).toBeGreaterThanOrEqual(counts[1]!);
    }
  });

  it('show stock piles and crops from runtime levels', () => {
    const store = content.buildingById.get('storehouse')!;
    const kit = kitById.get('storehouse')!;
    const empty = tris(kit.build({ size: store.size, entrance: store.entrance }));
    const full = tris(
      kit.build({
        size: store.size,
        entrance: store.entrance,
        params: { 'stock:logs': 4, 'stock:stone': 4 },
      }),
    );
    expect(full).toBeGreaterThan(empty);
    const plot = kitById.get('vegetable-plot')!;
    expect(tris(plot.build({ size: [2, 2], params: { growth: 3 } }))).toBeGreaterThan(
      tris(plot.build({ size: [2, 2], params: { growth: 0 } })),
    );
    expect(tris(wheatTileGeometry(3))).toBeGreaterThan(tris(wheatTileGeometry(0)));
  });

  it('honor customization: swatches, chimney and sign', () => {
    const def = content.buildingById.get('cottage')!;
    const kit = kitById.get('cottage')!;
    const base = { size: def.size, entrance: def.entrance, seed: 3 };
    const colors = (params: Record<string, string | boolean>): number[] =>
      Array.from(kit.build({ ...base, params }).getAttribute('color').array);
    expect(colors({ wall: 'rose' })).not.toEqual(colors({ wall: 'sky' }));
    expect(colors({ roof: 'plum' })).not.toEqual(colors({ roof: 'moss' }));
    expect(kit.anchors!({ ...base, params: { chimney: false } }).smoke).toHaveLength(0);
    expect(kit.anchors!({ ...base, params: { chimney: true } }).smoke!.length).toBeGreaterThan(0);
    expect(kit.anchors!({ ...base, params: { sign: 'Rose Cottage' } }).sign).toBeDefined();
    // The bakery def left content (its kit stays as the baker's look), so it is not looped here.
    for (const id of ['market-stall', 'storehouse', 'town-hall']) {
      const d = content.buildingById.get(id)!;
      const a = kitById.get(id)!.anchors!({ size: d.size, entrance: d.entrance, params: { sign: 'Hello' } });
      expect(a.sign, id).toBeDefined();
    }
  });
});

describe('villager bodies (P4F)', () => {
  it('are smooth: nearly every body triangle carries blended vertex normals', () => {
    for (const sp of SPECIES_IDS) {
      const g = residentGeometry(sp, 'full');
      const n = g.getAttribute('normal');
      let smooth = 0;
      const count = n.count / 3;
      for (let t = 0; t < count; t++) {
        const d =
          Math.abs(n.getX(t * 3) - n.getX(t * 3 + 1)) +
          Math.abs(n.getY(t * 3) - n.getY(t * 3 + 1)) +
          Math.abs(n.getZ(t * 3) - n.getZ(t * 3 + 1));
        if (d > 1e-5) smooth++;
      }
      expect(smooth / count, sp).toBeGreaterThan(0.85);
    }
  });

  it('keep every outfit inside a sane box around the body, rigid or riding a limb', () => {
    for (const kind of EXTRA_KINDS) {
      if (kind === 'pole') continue;
      const g = extraGeometry(kind);
      expect(g.boundingBox!.max.y, kind).toBeLessThan(0.5);
      expect(Math.max(Math.abs(g.boundingBox!.min.x), g.boundingBox!.max.x), kind).toBeLessThan(0.14);
      expect(g.boundingBox!.min.y, kind).toBeGreaterThanOrEqual(-0.001);
    }
  });

  it('give each trade a work motion', () => {
    expect(workMotion('quarry')).toBe(0);
    expect(workMotion('farmhouse')).toBe(1);
    expect(workMotion('bakery')).toBe(2);
    expect(workMotion('market-stall')).toBe(3);
  });
});
