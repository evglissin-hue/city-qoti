import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { artKitId, kitById, kits } from './kits';
import { plantingOf } from './geometry';
import { CENTERPIECE_BUDGET, CENTERPIECES } from './kits/centerpieces';

/** Triangle budgets for the bigger buildings (the rest get 2,600). */
const BUILDING_BUDGETS: Record<string, number> = {
  // Homes carry their character near (curved, laid roofs, gables on brackets, turrets, planted walls):
  // about a third more than plain boxes, and only within the near distance.
  cottage: 4700,
  farmstead: 5200,
  house: 3800,
  // (The one with its goods in the window: two shelves of them, about 700.)
  shop: 5900,
  townhouse: 5300,
  workshop: 3800,
  // The townhouse at three storeys, with its balcony.
  'merchant-house': 5300,
  // The workplaces and landmarks carry near what they are known by from across the valley (a hoist
  // tower, a slatted loft, a gallery, a belfry, a great cheese), under roofs laid in courses: up to
  // about a third more than they took as plain boxes.
  // (Every one of them has 100 to 900 more since its windows stand in frames with a reveal and its doors
  // are made of boards: ten triangles a window, a hundred and some a door. The bakery's window is a case of
  // bread besides, a thousand of them.)
  bakery: 4200,
  'brick-kiln': 4000,
  brickworks: 4000,
  'builders-yard': 3500,
  carpenter: 2800,
  'cart-shed': 2850,
  chandler: 2900,
  cheesemaker: 4600,
  'chopping-shed': 2800,
  'cider-press': 2900,
  dairy: 3700,
  'foresters-lodge': 3650,
  granary: 5100,
  'great-barn': 3400,
  'herb-garden': 2800,
  herbalist: 3400,
  'market-square': 4000,
  orchard: 3200,
  school: 5500,
  smithy: 2850,
  storehouse: 4900,
  tavern: 7300,
  'watch-house': 3000,
  weaver: 3700,
  // The two fronts the town puts on: the hall with its arcade, chamber, turret and clock tower (one to
  // a town), and the trading post, whose laid roof, name gable and glazed lookout the plain box had none of.
  'town-hall': 10100,
  'trading-post': 4300,
  // Only their roofs changed: a long hip laid in courses of slate takes about 700 more.
  'bath-house': 4500,
  'herbalists-cottage': 3500,
  library: 5700,
  'steam-mill': 6000,
  tailor: 3300,
  // A Town's buildings: three storeys, a landmark feature each (a stack, a cone, a fly tower, a gable
  // with the matron's window over a planted physic garden, a gallery in flower).
  clinic: 7200,
  glassworks: 5000,
  inn: 7300,
  lighthouse: 5000,
  'post-office': 5000,
  'printing-press': 5000,
  theater: 6800,
};

/**
 * The bigger things of the woods and the old fields (nature's others get 160). They are this fine only
 * within thirty tiles of the eye and stand by the dozen there, not by the thousand; past that their far
 * level is a quarter of it or less.
 */
const NATURE_BUDGETS: Record<string, number> = {
  'field-stone': 320,
  hawthorn: 180,
  ledge: 330,
  'mossy-log': 180,
  'old-apple': 220,
  scree: 540,
  snag: 300,
};

/** Grown and village buildings draw at a distance in their low detail: keep that cheap. */
const LOW_BUDGET = 1500;
/** The plants people put in, drawn from the client's pools. */
const PLANTED: ReadonlySet<string> = new Set([
  'apple',
  'cherry',
  'espalier',
  'climbing-rose',
  'clipped-box',
  'creeper',
  'hedge-box',
  'hedge-rose',
  'hedge-thorn',
  'pear',
  'pleached',
  'plum',
  'wisteria',
]);

const OPTS = { size: [2, 2] as [number, number], entrance: [1, 1] as [number, number] };

function tris(kitId: string, opts: object): number {
  return kitById.get(kitId)!.build(opts).getAttribute('position').count / 3;
}

describe('art kits', () => {
  it('are registered once each, in alphabetical order', () => {
    const ids = kits.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual([...ids].sort());
  });

  it('build vertex-colored geometry with outward normals', () => {
    for (const kit of kits) {
      const g = kit.build(OPTS);
      const pos = g.getAttribute('position');
      // (A tree set out on its own is all plant, and so is a verge: the kit plants it and draws nothing.)
      const grows = plantingOf(g);
      expect(pos.count + grows.woody.length + grows.sown.length, kit.id).toBeGreaterThan(0);
      expect(pos.count % 3, kit.id).toBe(0);
      expect(g.getAttribute('color').count).toBe(pos.count);
      expect(g.getAttribute('glow').count).toBe(pos.count);
      // Buildings may sink a little (jetty piles, half-buried heaps); everything else sits on y 0.
      if (pos.count)
        expect(g.boundingBox!.min.y, kit.id).toBeGreaterThanOrEqual(kit.kind === 'building' ? -0.2 : -0.001);
    }
  });

  it('are deterministic from options and seed', () => {
    for (const kit of kits) {
      const a = kit.build({ ...OPTS, seed: 42 }).getAttribute('color').array;
      const b = kit.build({ ...OPTS, seed: 42 }).getAttribute('color').array;
      expect(Array.from(a), kit.id).toEqual(Array.from(b));
    }
  });

  it('stay within triangle budgets', { tags: ['long'], timeout: 60000 }, () => {
    // Every seed, with every stock pile full, crops grown and a sign: the worst case per kit.
    const full: Record<string, number | string> = { growth: 3, sign: 'Sign' };
    for (const g of content.goods.map((x) => x.id)) {
      full[`stock:${g}`] = 4;
      full[`out:${g}`] = 4;
      full[`in:${g}`] = 4;
    }
    for (const kit of kits) {
      if (kit.kind === 'building') {
        const def = content.buildings.find((b) => artKitId(b.art) === kit.id);
        const size = def?.size ?? kit.footprint?.size ?? [2, 2];
        const entrance = def?.entrance ?? kit.footprint?.entrance ?? [0, 1];
        const budget = BUILDING_BUDGETS[kit.id] ?? 2600;
        // Grown and village kits in every district style too (fewer seeds), the rest as they are.
        const styled = !!kit.footprint || kit.id === 'cottage';
        for (const style of styled ? ['', 'timber', 'stone', 'brick', 'plaster'] : ['']) {
          const base = { size, entrance, params: { ...full, ...(style ? { style } : {}) } };
          for (let seed = 1; seed <= (style ? 3 : 8); seed++) {
            const high = tris(kit.id, { ...base, seed });
            expect(high, `${kit.id} seed ${seed} ${style}`).toBeLessThan(budget);
            const low = tris(kit.id, { ...base, seed, lod: 'low' });
            expect(low, `${kit.id} low`).toBeLessThanOrEqual(high);
            if (kit.footprint) expect(low, `${kit.id} low ${style}`).toBeLessThan(LOW_BUDGET);
          }
        }
      } else if (kit.kind === 'decor') {
        // The resident kit is a full figure with legs, hands and a face. The finer figure
        // (measured 1,264 to 1,344 by the head of hair; the cycle's cap is 1,400). The yard cat
        // sculpted as a cat, measured 729 to 889 (yard.test.ts holds it to 890).
        // A centerpiece (centerpieces.ts) has a town's square to itself, and the arbor seat its rose.
        const centerpiece = CENTERPIECES.includes(kit.id);
        const cap =
          kit.id === 'resident'
            ? 1400
            : kit.id === 'yard-cat'
              ? 890
              : centerpiece
                ? CENTERPIECE_BUDGET.near
                : kit.id === 'arbor-seat'
                  ? 600
                  : 400;
        expect(tris(kit.id, {}), kit.id).toBeLessThanOrEqual(cap);
        if (centerpiece)
          expect(tris(kit.id, { lod: 'low' }), kit.id).toBeLessThanOrEqual(CENTERPIECE_BUDGET.far);
      } else if (kit.kind === 'vehicle' || kit.kind === 'animal') {
        // Drawn by the dozen as moving parts; the assembled kit is for portraits.
        expect(tris(kit.id, {}), kit.id).toBeLessThan(kit.kind === 'vehicle' ? 2400 : 900);
      } else if (kit.kind === 'nature') {
        // What people plant is a tree at a time (fruitTrees.test.ts, hedges.test.ts and climbers.test.ts hold each to its budget).
        if (PLANTED.has(kit.id)) continue;
        // Scattered by the thousand: keep them tiny, and the low version no bigger.
        const near = tris(kit.id, {});
        const far = tris(kit.id, { lod: 'low' });
        expect(near, kit.id).toBeLessThan(NATURE_BUDGETS[kit.id] ?? 160);
        expect(far, kit.id).toBeLessThanOrEqual(near);
        if (NATURE_BUDGETS[kit.id]) expect(far, `${kit.id} far`).toBeLessThanOrEqual(near / 3.6);
      } else {
        // A far tree is its lobes, its wood as lines, and its whole year (trees.test.ts has the rest).
        expect(tris(kit.id, { lod: 'low' }), kit.id).toBeLessThanOrEqual(160);
        expect(tris(kit.id, { stage: 0 }), kit.id).toBeLessThanOrEqual(tris(kit.id, {}));
      }
    }
  });

  it('expose glowing panes, anchors and windmill parts', () => {
    const cottage = kitById.get('cottage')!;
    const glow = cottage.build(OPTS).getAttribute('glow').array;
    expect(Array.from(glow).some((v) => v === 1)).toBe(true);
    expect(cottage.anchors!(OPTS).smoke!.length).toBeGreaterThan(0);
    expect(cottage.anchors!(OPTS).lights!.length).toBeGreaterThan(0);
    const parts = kitById.get('windmill')!.parts!(OPTS);
    expect(parts.length).toBe(1);
    expect(parts[0]!.spinAxis).toEqual([0, 0, 1]);
    const lantern = kitById.get('lantern')!;
    // Lantern flames are lit every night (2), not in the seeded share of windows (1).
    const flame = Array.from(lantern.build().getAttribute('glow').array);
    expect(flame.some((v) => v === 2)).toBe(true);
    expect(flame.some((v) => v === 1)).toBe(false);
    expect(lantern.anchors!().lights!.length).toBe(1);
  });
});
