import { describe, expect, it } from 'vitest';
import { content } from '@qoti/content';
import { artKitId, kitById, kits } from './kits';
import { plantingOf } from './geometry';
import { CENTERPIECE_BUDGET, CENTERPIECES } from './kits/centerpieces';
import { readLampGlow } from './kits/lamplight';
import { LAMP_BUDGETS, LIT_GLASS, PIECE_BUDGETS } from './kits/pieceBudgets';

/** Triangle budgets for the bigger buildings (the rest get 2,600). */
const BUILDING_BUDGETS: Record<string, number> = {
  // Homes carry their character near (curved, laid roofs, gables on brackets, turrets, planted walls):
  // about a third more than plain boxes, and only within the near distance.
  cottage: 4700,
  farmstead: 5200,
  house: 3800,
  // (The one with its goods in the window: two shelves of them, about 700.)
  shop: 6000,
  townhouse: 5300,
  workshop: 4200,
  // The townhouse at three storeys, with its balcony.
  'merchant-house': 5300,
  // The workplaces and landmarks carry near what they are known by from across the valley (a hoist
  // tower, a slatted loft, a gallery, a belfry, a great cheese), under roofs laid in courses: up to
  // about a third more than they took as plain boxes.
  // (The bakery's window is a case of bread, a thousand of its triangles.)
  bakery: 4150,
  'brick-kiln': 4000,
  brickworks: 4000,
  'builders-yard': 4650,
  'cart-shed': 3600,
  cheesemaker: 4500,
  'chopping-shed': 2800,
  'cider-press': 3400,
  dairy: 3750,
  'foresters-lodge': 4300,
  granary: 7450,
  'great-barn': 3650,
  'herb-garden': 3350,
  herbalist: 3350,
  'market-square': 11200,
  orchard: 3500,
  school: 5450,
  smithy: 3500,
  storehouse: 6600,
  tavern: 7650,
  weaver: 3650,
  // The two fronts the town puts on: the hall with its arcade, chamber, turret and clock tower (one to
  // a town), and the trading post, whose laid roof, name gable and glazed lookout the plain box had none of.
  'town-hall': 9550,
  'trading-post': 4300,
  // Only their roofs changed: a long hip laid in courses of slate takes about 700 more.
  'bath-house': 4450,
  'herbalists-cottage': 3450,
  library: 5900,
  'steam-mill': 5500,
  tailor: 3150,
  // A Town's buildings: three storeys, a landmark feature each (a stack, a cone, a fly tower, a gable
  // with the matron's window over a planted physic garden, a gallery in flower).
  clinic: 6750,
  glassworks: 5000,
  inn: 6800,
  lighthouse: 5000,
  'post-office': 5000,
  'printing-press': 5000,
  theater: 6800,
  // What stands in a yard is made now (crates of slats, coopered casks, tied sacks, spoked wheels, joined
  // benches: `kits/handwork.ts`), which took a hundred to a thousand more on most of the above. These few
  // are made of nothing else: the stages on their piles with boats and cranes, the square's six dressed
  // stalls, a well laid stone by stone. There are few of them in a frame and none is a draw.
  carpenter: 2700,
  chandler: 2750,
  farmhouse: 2900,
  'fishers-hut': 5900,
  'market-stall': 3600,
  'river-dock': 6850,
  // The Watch's: a notice board, a rack of staffs, a shield and a bench before the house; a tower of lashed
  // poles with every board of its rail.
  'watch-house': 3900,
  watchtower: 3250,
  well: 3050,
  woodcutter: 2750,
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
  'ivy',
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
      // Buildings may sink a little (half-buried heaps), a dock's piles go down to the river's bed;
      // everything else sits on y 0. (What is nothing but a plant has no triangles of its own.)
      const floor = kit.id === 'river-dock' ? -0.7 : kit.kind === 'building' ? -0.2 : -0.001;
      if (pos.count) expect(g.boundingBox!.min.y, kit.id).toBeGreaterThanOrEqual(floor);
    }
  });

  it('are deterministic from options and seed', () => {
    for (const kit of kits) {
      const a = kit.build({ ...OPTS, seed: 42 }).getAttribute('color').array;
      const b = kit.build({ ...OPTS, seed: 42 }).getAttribute('color').array;
      // (Told apart in a loop: a matcher over a million numbers is most of this test's time.)
      expect(a.length, kit.id).toBe(b.length);
      let differ = 0;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) differ++;
      expect(differ, kit.id).toBe(0);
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
        // sculpted as a cat, whiskers and all, measured 454 to 1,242 (yard.test.ts holds it to 1,250).
        // A centerpiece (centerpieces.ts) has a town's square to itself, and the arbor seat its rose.
        const centerpiece = CENTERPIECES.includes(kit.id);
        const cap =
          kit.id === 'resident'
            ? 1400
            : kit.id === 'yard-cat'
              ? 1250
              : centerpiece
                ? CENTERPIECE_BUDGET.near
                : kit.id === 'arbor-seat'
                  ? 600
                  : kit.id in LAMP_BUDGETS
                    ? LAMP_BUDGETS[kit.id]![0] + LIT_GLASS * (kit.id === 'lamp-post' ? 2 : 1)
                    : (PIECE_BUDGETS[kit.id]?.[0] ?? 400);
        expect(tris(kit.id, {}), kit.id).toBeLessThanOrEqual(cap);
        if (centerpiece)
          expect(tris(kit.id, { lod: 'low' }), kit.id).toBeLessThanOrEqual(CENTERPIECE_BUDGET.far);
      } else if (kit.kind === 'vehicle' || kit.kind === 'animal') {
        // Drawn by the dozen as moving parts; the assembled kit is for portraits. (The cart is joined and
        // wheeled for real: a body, two wheels of ten spokes, a load, and the pony.)
        expect(tris(kit.id, {}), kit.id).toBeLessThan(kit.kind === 'vehicle' ? 4000 : 900);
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
    expect(flame.some((v) => readLampGlow(v)?.base === 2)).toBe(true);
    expect(flame.some((v) => v === 1)).toBe(false);
    expect(lantern.anchors!().lights!.length).toBe(1);
  });
});
