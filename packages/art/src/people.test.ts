// The villagers are people. Who each one looks like (skin, hair, build, a beard) by family name
// and id; the body and the heads the game draws, within their triangle caps; and the wardrobe on the
// new body: everything worn or held sits on it, hats on heads, hems on the group that sways them.
import { Color, Ray, Vector3, type BufferGeometry, type Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  FOLK_COLORS,
  folkColor,
  HAIR_COLORS,
  HAIR_GREY,
  HAIR_STYLES,
  HAIR_WHITE,
  personLook,
  SKIN_TONES,
} from './kits/people';
import {
  bodyGeometry,
  CARRY_AT,
  CARRY_SCALE,
  EXTRA_KINDS,
  extraGeometry,
  farHair,
  HAND_R,
  HAND_UP,
  HAT_KINDS,
  HAT_ROOM,
  HAT_SEAT,
  hatMatrix,
  headGeometry,
  headMatrix,
  headSwitches,
  headTint,
  longHair,
  PROP_KINDS,
  propGeometry,
  residentGeometry,
  residentLook,
  ridesHead,
  SPECIES_IDS,
  trunkLift,
  WAIST_Y,
  wearCoat,
  type ExtraKind,
} from './kits/residents';
import { NECK_TOP, underHat } from './kits/headForm';
import { handAxes } from './hands';
import { packFur, packFurPair, unpackFurPair } from './materials';
import {
  FIGURE,
  GROW,
  HEM_Y,
  JOINTS,
  limbShare,
  PAINT,
  RIG,
  RIG_PIVOTS,
  rigGroup,
  RigBuilder,
  type Channel,
} from './rig';

const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;
const set = (g: BufferGeometry, name: string): Set<number> => {
  const a = g.getAttribute(name);
  const s = new Set<number>();
  // A joint's ring carries its share of the bend in its fraction: the group is what counts here.
  for (let i = 0; i < a.count; i++) s.add(name === 'rig' ? rigGroup(a.getX(i)) : a.getX(i));
  return s;
};
/** The bounds of a geometry's vertices on some rig groups (all when none are named). */
function box(g: BufferGeometry, ...rigs: number[]): { min: number[]; max: number[]; n: number } {
  const pos = g.getAttribute('position');
  const rg = g.getAttribute('rig');
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let n = 0;
  for (let i = 0; i < pos.count; i++) {
    if (rigs.length > 0 && !rigs.includes(rigGroup(rg.getX(i)))) continue;
    n++;
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c]!, p[c]!);
      max[c] = Math.max(max[c]!, p[c]!);
    }
  }
  return { min, max, n };
}

const FAMILIES = ['Thistlewood', 'Marsh', 'Applewhite', 'Sedge', 'Quill', 'Fenwick', 'Reed', 'Pendle'];
const STAGES = ['child', 'young', 'adult', 'elder'];

describe('who a villager looks like (personLook)', () => {
  it('is the same every time, and takes its colors from the palettes', () => {
    for (const family of FAMILIES)
      for (const stage of STAGES)
        for (let id = 1; id < 60; id++) {
          const p = personLook(id, family, stage);
          expect(personLook(id, family, stage)).toEqual(p);
          expect(SKIN_TONES).toContain(p.skin);
          if (stage === 'elder') expect([HAIR_GREY, HAIR_WHITE]).toContain(p.hair);
          else expect(HAIR_COLORS).toContain(p.hair);
          expect(HAIR_STYLES).toContain(p.style);
          expect(p.height).toBeGreaterThanOrEqual(0.97);
          expect(p.height).toBeLessThanOrEqual(1.03);
        }
    expect(SKIN_TONES.length).toBeGreaterThanOrEqual(6);
    expect(HAIR_COLORS.length).toBeGreaterThanOrEqual(8);
  });

  it('makes a family look like a family: skin within a step, hair within two', () => {
    for (const family of FAMILIES) {
      const kin = Array.from({ length: 40 }, (_, i) => personLook(100 + i * 7, family, 'adult'));
      const skins = kin.map((p) => SKIN_TONES.indexOf(p.skin));
      expect(Math.max(...skins) - Math.min(...skins), family).toBeLessThanOrEqual(2);
      // A family's hair is one color and its two neighbors among those its skin goes with.
      expect(new Set(kin.map((p) => p.hair)).size, family).toBeLessThanOrEqual(3);
    }
    // And families differ: across many names every skin tone and most hair colors turn up.
    const names = Array.from({ length: 80 }, (_, i) => `Family${i}`);
    const all = names.flatMap((n) => [5, 6, 7, 8].map((id) => personLook(id, n, 'adult')));
    expect(new Set(all.map((p) => p.skin)).size).toBe(SKIN_TONES.length);
    expect(new Set(all.map((p) => p.hair)).size).toBeGreaterThanOrEqual(6);
  });

  it('never beards a woman or a child, and a given name settles who is which', () => {
    for (let id = 1; id < 300; id++) {
      const p = personLook(id, 'Marsh', 'adult');
      if (p.woman) {
        expect(p.beard).toBe('none');
        expect(p.bald).toBe(false);
      }
      const c = personLook(id, 'Marsh', 'child');
      expect(c.beard).toBe('none');
      expect(c.bald).toBe(false);
      expect(c.build).not.toBe('stout');
      const agatha = personLook(id, 'Marsh', 'elder', 'Agatha');
      expect(agatha.woman).toBe(true);
      expect(agatha.beard).toBe('none');
      expect(personLook(id, 'Marsh', 'adult', 'Barnaby').woman).toBe(false);
    }
    // Some men are bearded, some wear a mustache, some elders have thinned on top.
    const men = Array.from({ length: 300 }, (_, i) => personLook(i, 'Sedge', 'adult', 'Walter'));
    expect(men.filter((p) => p.beard === 'beard').length).toBeGreaterThan(40);
    expect(men.filter((p) => p.beard === 'mustache').length).toBeGreaterThan(20);
    const elders = Array.from({ length: 300 }, (_, i) => personLook(i, 'Sedge', 'elder', 'Walter'));
    expect(elders.filter((p) => p.bald).length).toBeGreaterThan(60);
  });

  it('gives each of the seven folk a color of its own', () => {
    const colors = SPECIES_IDS.map((sp) => folkColor(sp));
    expect(new Set(colors).size).toBe(7);
    for (const sp of SPECIES_IDS) expect(FOLK_COLORS[sp]).toBe(folkColor(sp));
    expect(folkColor('dragon')).toBe(folkColor('rabbit'));
  });
});

describe('what a villager wears (residentLook)', () => {
  const looks = SPECIES_IDS.flatMap((species) =>
    STAGES.flatMap((stage) =>
      Array.from({ length: 30 }, (_, i) =>
        residentLook({ species, look: i * 13 + 1, stage, id: i * 13 + 1, family: FAMILIES[i % 8]! }),
      ),
    ),
  );
  const neck = (k: ExtraKind): boolean =>
    k === 'kerchief' || k === 'scarf' || k === 'longscarf' || k === 'shawl';

  it('shows the folk at the neck and nowhere else: one piece there, in its color', () => {
    for (const l of looks) {
      const worn = l.extras.filter((e) => neck(e.kind));
      expect(worn.length, l.species).toBe(1);
      expect(worn[0]!.color, l.species).toBe(folkColor(l.species));
      expect(l.folk).toBe(folkColor(l.species));
    }
  });

  it('is the person personLook describes, by id, family name and given name', () => {
    const l = residentLook({
      species: 'otter',
      look: 9,
      id: 41,
      family: 'Marsh',
      given: 'Agatha',
      stage: 'elder',
    });
    const p = personLook(41, 'Marsh', 'elder', 'Agatha');
    expect([l.skin, l.hair, l.hairStyle, l.build, l.beard, l.bald, l.woman]).toEqual([
      p.skin,
      p.hair,
      p.style,
      p.build,
      p.beard,
      p.bald,
      p.woman,
    ]);
    // The old fields still read (fur was the body's color, furLight its second).
    expect(l.fur).toBe(l.skin);
    expect(l.furLight).toBe(l.hair);
    // Without an id or a family (an old caller) it still dresses someone, the same every time.
    expect(residentLook({ species: 'otter', look: 9 })).toEqual(residentLook({ species: 'otter', look: 9 }));
  });

  it('keeps children small with a child head, elders a little shorter, builds apart', () => {
    for (const l of looks) {
      // Up to 1.17 across over curls, which stand off the smaller head further than a crop.
      expect(l.hatScale.every((v) => v >= 1 && v < 1.2)).toBe(true);
      // The head's own size in the world: a child's is bigger for its body, never bigger than a grown one's.
      const head = l.headScale[1] * l.scale[1];
      expect(head).toBeGreaterThan(0.8);
      expect(head).toBeLessThanOrEqual(1.04);
    }
    const child = residentLook({ species: 'fox', look: 3, id: 3, family: 'Reed', stage: 'child' });
    const adult = residentLook({ species: 'fox', look: 3, id: 3, family: 'Reed', stage: 'adult' });
    const elder = residentLook({ species: 'fox', look: 3, id: 3, family: 'Reed', stage: 'elder' });
    expect(child.scale[1] / adult.scale[1]).toBeCloseTo(0.7, 2);
    expect(elder.scale[1]).toBeLessThan(adult.scale[1]);
    expect(elder.scale[1]).toBeGreaterThan(adult.scale[1] * 0.94);
    const heights = looks.filter((l) => l.scale[1] > 0.9).map((l) => l.scale[1]);
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.11);
    expect(new Set(looks.map((l) => l.build)).size).toBe(3);
  });

  it('puts merchants and patrons in a coat, and anyone with wearCoat', () => {
    for (let i = 0; i < 40; i++) {
      const m = residentLook({ species: 'badger', look: i, id: i, family: 'Quill', tier: 'merchant' });
      expect(m.extras.some((e) => e.kind === 'coat')).toBe(true);
      expect(m.sleeves).toBe(true);
      expect(m.vest).toBe(false);
      expect(m.cloth).toBe(m.extras.find((e) => e.kind === 'coat')!.color);
    }
    const l = residentLook({ species: 'mouse', look: 5, id: 5, family: 'Marsh' });
    const before = l.extras.length;
    wearCoat(l, 0x45424c);
    expect(l.cloth).toBe(0x45424c);
    expect(l.extras.length).toBe(before + 1);
    wearCoat(l, 0x112233);
    expect(l.extras.length).toBe(before + 1);
    expect(l.cloth).toBe(0x45424c);
    // A shawl or a cloak is kept instead.
    const shawled = residentLook({ species: 'hedgehog', look: 5, story: true });
    expect(shawled.extras.some((e) => e.kind === 'shawl')).toBe(true);
    wearCoat(shawled, 0x45424c);
    expect(shawled.extras.some((e) => e.kind === 'coat')).toBe(false);
    // The bib and the straps of overalls are out of sight under a coat; their legs are not.
    const denim = looks.find((o) => o.extras.some((e) => e.kind === 'overalls'))!;
    const wrapped = { ...denim, extras: [...denim.extras] };
    wearCoat(wrapped, 0x45424c);
    expect(wrapped.extras.map((e) => e.kind)).toContain('coat');
    expect(wrapped.extras.map((e) => e.kind)).not.toContain('overalls');
    expect(wrapped.legs).toBe(denim.legs);
  });

  it("puts a skirt's wearer in stockings of her own, never the skirt's color, and overalls on legs of denim", () => {
    const stockings = new Set<number>();
    let skirts = 0;
    let overalls = 0;
    for (const l of looks) {
      const skirt = l.extras.find((e) => e.kind === 'skirt');
      const bib = l.extras.find((e) => e.kind === 'overalls');
      if (skirt) {
        skirts++;
        stockings.add(l.legs);
        expect(l.legs).not.toBe(skirt.color);
        expect(l.shape.skirt).toBeGreaterThan(0);
        expect(l.woman).toBe(true);
      }
      expect(!!l.shape.skirt).toBe(!!skirt);
      if (bib) {
        overalls++;
        expect(l.legs).toBe(bib.color);
      }
      expect(skirt && bib).toBeFalsy();
    }
    expect(skirts).toBeGreaterThan(100);
    // Cream, oat, gray, dark and brown.
    expect(stockings.size).toBeGreaterThanOrEqual(4);
    expect(overalls).toBeGreaterThan(10);
  });
});

describe('the figure the game draws', () => {
  it('is a body and one of six heads, within the triangle caps at every level', () => {
    const body = bodyGeometry('full');
    const near = bodyGeometry('near');
    for (const style of HAIR_STYLES) {
      const head = headGeometry(style);
      const headNear = headGeometry(style, 'near');
      // The caps: full at most 1,400, near at most 6,976. Measured: the body 940 and 4,176, the heads 392 (bob) to
      // 428 (braid) and 2,346 (bob) to 2,720 (curls), so the worst figure is 1,368 and 6,896. (A near head took
      // 1,910 to 2,184 before its face had a form of its own; it may be a quarter more than that and no more.)
      expect(tris(body) + tris(head), style).toBeLessThanOrEqual(1400);
      expect(tris(near) + tris(headNear), style).toBeLessThanOrEqual(6976);
      expect(tris(headNear), style).toBeLessThanOrEqual(2720);
      expect(tris(headNear), style).toBeGreaterThan(tris(head) * 2);
      // A head is all on the head's group (a plait on the ears'). Up close its lids are paint, not a mesh
      // (facePaint.ts), so there are none on the lid's group either.
      for (const g of [head, headNear])
        expect([...set(g, 'rig')].sort(), style).toEqual(
          style === 'braid' ? [RIG.ears, RIG.head] : [RIG.head],
        );
      // Skin, hair, and the switched hair: a beard, a mustache, and a crown that can thin on short cuts.
      const paints = set(head, 'paint');
      for (const p of [PAINT.fur, PAINT.furLight, PAINT.beard, PAINT.mustache])
        expect(paints.has(p), style).toBe(true);
      expect(paints.has(PAINT.crown), style).toBe(style === 'crop' || style === 'part' || style === 'curls');
      expect(paints.has(PAINT.cloth), style).toBe(false);
      // It stands on the neck: nothing of it below the collar, its crown about 0.27.
      const b = box(head, RIG.head);
      expect(b.min[1]!, style).toBeGreaterThan(0.2);
      expect(b.max[1]!, style).toBeGreaterThan(0.265);
      expect(b.max[1]!, style).toBeLessThan(0.285);
    }
    // The body ends in a neck that goes up inside the jaw, and wears its switched sleeve and waistcoat.
    expect(box(body).max[1]!).toBeLessThan(FIGURE.chin + 0.005);
    const paints = set(body, 'paint');
    for (const p of [PAINT.cloth, PAINT.fur, PAINT.furLight, PAINT.sleeve, PAINT.vest])
      expect(paints.has(p)).toBe(true);
    expect(set(body, 'rig').has(RIG.head)).toBe(false);
    expect(set(body, 'rig').has(RIG.tail)).toBe(false);
  });

  it('is one mesh when far, with its hair and its legs in one tint', () => {
    for (const long of [false, true]) {
      const far = bodyGeometry('simple', long);
      // The cycle's cap is 200 (measured 190, and 194 with long hair).
      expect(tris(far)).toBeLessThanOrEqual(200);
      const paints = set(far, 'paint');
      expect(paints.has(PAINT.hairFar)).toBe(true);
      expect(paints.has(PAINT.legsFar)).toBe(true);
      expect(paints.has(PAINT.furLight)).toBe(false);
      for (const id of set(far, 'rig')) expect(id).toBeLessThanOrEqual(RIG.lid);
    }
    expect(tris(bodyGeometry('simple', true))).toBeGreaterThan(tris(bodyGeometry('simple', false)));
    const dot = bodyGeometry('dot');
    expect(tris(dot)).toBeLessThanOrEqual(16);
    expect(set(dot, 'paint').has(PAINT.legsFar)).toBe(true);
    // A dot's head: a face of skin square to the front, hair on its other three (its top, from above).
    const paint = dot.getAttribute('paint');
    const pos = dot.getAttribute('position');
    let skinFaces = 0;
    let hairFaces = 0;
    for (let t = 0; t < pos.count; t += 3) {
      const p = paint.getX(t);
      if (p !== PAINT.fur && p !== PAINT.hairFar) continue;
      const z = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
      const x = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
      if (p === PAINT.fur) {
        skinFaces++;
        expect(z).toBeGreaterThan(0.01);
        expect(Math.abs(x)).toBeLessThan(1e-6);
      } else hairFaces++;
    }
    expect([skinFaces, hairFaces]).toEqual([1, 3]);
    // A whole figure by species id (stills, old callers) keeps the plain two tints.
    for (const sp of SPECIES_IDS)
      for (const level of ['simple', 'dot'] as const)
        for (const p of set(residentGeometry(sp, level), 'paint'))
          expect(p).toBeLessThanOrEqual(PAINT.furLight);
    expect(longHair('bob') && longHair('braid')).toBe(true);
    expect(longHair('crop') || longHair('bun') || longHair('curls') || longHair('part')).toBe(false);
  });

  it('gives a far child a bigger head on the same neck, for the same triangles', () => {
    for (const long of [false, true]) {
      const grown = bodyGeometry('simple', long);
      const child = bodyGeometry('simple', long, true);
      expect(tris(child)).toBe(tris(grown));
      const g = box(grown, RIG.head);
      const c = box(child, RIG.head);
      // About 1.3 times as tall from the neck (the head is smaller, a child's stays big on its
      // body), a little rounder across.
      const neck = RIG_PIVOTS[RIG.head][1];
      expect((c.max[1]! - neck) / (g.max[1]! - neck)).toBeCloseTo(1.3, 2);
      expect(c.max[0]! / g.max[0]!).toBeCloseTo(1.3 * 1.08, 2);
      // The body under it is the same.
      expect(box(child, RIG.none, RIG.armL, RIG.legL)).toEqual(box(grown, RIG.none, RIG.armL, RIG.legL));
    }
  });

  it('sets a head on its neck by the look, and a hat on that head about its seat', () => {
    const apply = (m: Matrix4, p: readonly number[]): number[] =>
      new Vector3(p[0], p[1], p[2]).applyMatrix4(m).toArray();
    const near = (a: number[], b: readonly number[]): void =>
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6));
    for (const stage of STAGES)
      for (let id = 1; id < 40; id++) {
        const look = residentLook({ species: 'otter', look: id, stage, id, family: FAMILIES[id % 8]! });
        const head = headMatrix(look);
        const pivot = RIG_PIVOTS[RIG.head];
        // The neck stays where it is; the head grows from it by the look's head scale.
        near(apply(head, pivot), pivot);
        const [sx, sy, sz] = look.headScale;
        near(apply(head, [pivot[0] + 0.01, pivot[1] + 0.03, pivot[2] + 0.02]), [
          pivot[0] + 0.01 * sx,
          pivot[1] + 0.03 * sy,
          pivot[2] + 0.02 * sz,
        ]);
        // The hat's seat is the head's own; the hat is roomier about it by the hair's room.
        const hat = hatMatrix(look);
        near(apply(hat, HAT_SEAT), apply(head, HAT_SEAT));
        const up = apply(hat, [HAT_SEAT[0], HAT_SEAT[1] + 0.01, HAT_SEAT[2]]);
        expect(up[1]! - apply(hat, HAT_SEAT)[1]!).toBeCloseTo(0.01 * sy * look.hatScale[1], 6);
        // A child's head is big for its body; a grown one's is its body's or a little less.
        if (stage === 'child') expect(sy).toBeGreaterThan(1.15);
        else expect(sy).toBeLessThan(1.12);
      }
  });

  it('rests a carried bundle on the hands, in front of the chest', () => {
    expect(CARRY_AT[0]).toBe(0);
    expect(CARRY_AT[1]).toBeGreaterThan(WAIST_Y - 0.01);
    expect(CARRY_AT[1]).toBeLessThan(FIGURE.chest - 0.02);
    // Its back (the kit's bundles are about 0.045 deep from their middle) clears the chest.
    expect(trunkLift([0, CARRY_AT[1], CARRY_AT[2] - 0.045 * CARRY_SCALE])).toBeGreaterThan(-0.002);
    expect(CARRY_SCALE).toBeGreaterThan(0.7);
    expect(CARRY_SCALE).toBeLessThanOrEqual(1);
  });

  it('switches a beard, a mustache and a thinning crown by the head instance color', () => {
    expect(headSwitches('none', false)).toEqual([0, 0, 1]);
    expect(headSwitches('mustache', false)).toEqual([0, 1, 1]);
    expect(headSwitches('beard', true)).toEqual([1, 1, 0]);
    // A woman's bare lip is told from a man's by a quarter, which no level reads as a mustache (worn from a half up).
    expect(headSwitches('none', false, true)).toEqual([0, 0.25, 1]);
    expect(headSwitches('none', false, true)[1]).toBeLessThan(0.5);
    // Hair under a hat is worn still, a quarter down, by which it lies flat; a bald head has none to lie.
    const look = residentLook({ species: 'otter', look: 3, id: 3, family: 'Marsh', job: 'windmill' });
    expect(look.extras.some((e) => e.kind.startsWith('hat:'))).toBe(true);
    expect(headTint(look)).toEqual(headSwitches(look.beard, look.bald, look.woman, true));
    expect(headSwitches('none', false, false, true)[2]).toBe(0.75);
    expect(headSwitches('none', true, false, true)[2]).toBe(0);
    look.extras.length = 0;
    expect(headTint(look)).toEqual(headSwitches(look.beard, look.bald, look.woman));
  });

  it('keeps a thinning crown bald from afar: the far hair of a bald look is its skin', () => {
    // A playtest found a man bald in his portrait and dark-crowned on a bench at game distance.
    let bald = 0;
    for (const stage of STAGES)
      for (let id = 1; id < 400; id++) {
        const look = residentLook({ species: 'badger', look: id, stage, id, family: FAMILIES[id % 8]! });
        expect(farHair(look)).toBe(look.bald ? look.skin : look.hair);
        if (look.bald) bald++;
      }
    expect(bald).toBeGreaterThan(0);
    // The close head's crown is switched off for him (the skin under it shows), and only short cuts thin.
    expect(headSwitches('none', true)[2]).toBe(0);
  });

  it('packs a tint with its switch, and a far figure hair and legs in one float', () => {
    const c = new Color(0x8a5a3a);
    expect(packFur(c)).toBe(0x8a5a3a);
    expect(packFur(c, true)).toBe(-(0x8a5a3a + 1));
    // Black with its switch set is still told from black without (the sign of -1).
    expect(packFur(new Color(0), true)).toBe(-1);
    for (const hair of [...HAIR_COLORS, HAIR_GREY, HAIR_WHITE])
      for (const legs of [0x5b4a3a, 0x4f6d8f, 0xf3ead8, 0x000000, 0xffffff]) {
        const v = packFurPair(new Color(hair), new Color(legs));
        // Exact as a 32-bit float (below 2^24), so the shader reads back what was written.
        expect(Math.fround(v)).toBe(v);
        expect(v).toBeLessThan(16777216);
        const [h, l] = unpackFurPair(v);
        for (const [got, want] of [
          [h, hair],
          [l, legs],
        ] as const)
          for (const shift of [16, 8, 0])
            expect(Math.abs(((got >> shift) & 255) - ((want >> shift) & 255))).toBeLessThanOrEqual(8);
      }
  });
});

describe('P11A round two: the head', () => {
  const pts = (g: BufferGeometry, paint: number): [number, number, number][] => {
    const pos = g.getAttribute('position');
    const pa = g.getAttribute('paint');
    const out: [number, number, number][] = [];
    for (let i = 0; i < pos.count; i++)
      if (pa.getX(i) === paint) out.push([pos.getX(i), pos.getY(i), pos.getZ(i)]);
    return out;
  };

  it('grows a beard along the jaw: from the sideburn at the eyes down to under the lip, clear of the mouth', () => {
    for (const detail of ['full', 'near'] as const) {
      const beard = pts(headGeometry('crop', detail), PAINT.beard);
      expect(beard.length).toBeGreaterThan(60);
      // Its top is the sideburn before the ear, at the eyes' height and no higher.
      const top = beard.reduce((a, b) => (b[1] > a[1] ? b : a));
      expect(top[1]).toBeLessThan(0.2466 + 0.0005);
      expect(top[1]).toBeGreaterThan(0.243);
      expect(Math.abs(top[0])).toBeGreaterThan(0.012);
      // Before the face it stays under the lower lip, and the cheek beside the nose is bare.
      for (const [x, y] of beard) {
        if (Math.abs(x) < 0.003) expect(y).toBeLessThan(0.2338 - 0.0018);
        if (Math.abs(x) < 0.008) expect(y).toBeLessThan(0.2338 + 0.0012);
      }
      // It ends in a point under the chin.
      expect(Math.min(...beard.map((q) => q[1]))).toBeLessThan(0.2245);
    }
  });

  it('cuts each head of hair along a hairline that clears the brow and comes down before the ear', () => {
    for (const style of HAIR_STYLES) {
      const hair = pts(headGeometry(style, 'near'), PAINT.furLight).concat(
        pts(headGeometry(style, 'near'), PAINT.crown),
      );
      // On the brow's middle (the eyebrows aside, which are hair's color and lie lower) the hair ends
      // above the brow; a bob's fringe comes lowest.
      const front = hair.filter((q) => Math.abs(q[0]) < 0.0025 && q[2] > 0.012 && q[1] > 0.2525);
      expect(front.length, style).toBeGreaterThan(0);
      expect(Math.min(...front.map((q) => q[1])), style).toBeGreaterThan(0.2535);
      // Before the ear it comes down at least to the eyes' height (a sideburn, or a bob's side).
      const side = hair.filter((q) => Math.abs(q[0]) > 0.013 && q[2] > 0.001 && q[2] < 0.01);
      expect(Math.min(...side.map((q) => q[1])), style).toBeLessThan(0.2475);
    }
  });
});

describe("P11A: the figure's measures, read off the geometry", () => {
  // The cycle's table (figure units, feet at y 0); each within 3% of it. They are read off the near
  // level, the finest make of the forms both levels lie on (a ring of the full level is the same
  // round with fewer sides).
  const within = (got: number, want: number, label: string): void => {
    expect(got, label).toBeGreaterThan(want * 0.97);
    expect(got, label).toBeLessThan(want * 1.03);
  };
  interface Vert {
    x: number;
    y: number;
    z: number;
    rig: number;
    /** How much of its limb's turn it takes (rig.ts, `limbShare`): under a third, it is still the trunk's. */
    share: number;
    paint: number;
  }
  const verts = (g: BufferGeometry): Vert[] => {
    const pos = g.getAttribute('position');
    const rg = g.getAttribute('rig');
    const paint = g.getAttribute('paint');
    const grow = g.getAttribute('grow');
    // The forms themselves: not the small things that grow out of them up close (buttons, a cuff).
    return Array.from({ length: pos.count }, (_, i) => ({
      x: pos.getX(i),
      y: pos.getY(i),
      z: pos.getZ(i),
      rig: rigGroup(rg.getX(i)),
      share: limbShare(rg.getX(i)),
      paint: paint.getX(i),
      detail: grow ? grow.getW(i) > 0 && grow.getW(i) < GROW.edge : false,
    })).filter((v) => !v.detail);
  };
  const span = (vs: Vert[], axis: 'x' | 'y' | 'z'): [number, number] => [
    Math.min(...vs.map((v) => v[axis])),
    Math.max(...vs.map((v) => v[axis])),
  ];
  /** The rings of a part (its vertices by height), each its height and how far across and through it is. */
  const rings = (vs: Vert[]): { y: number; across: number; through: number }[] => {
    const by = new Map<number, Vert[]>();
    for (const v of vs) {
      const k = Math.round(v.y * 1e5);
      by.set(k, [...(by.get(k) ?? []), v]);
    }
    // A ring of a part, not the few points of a thumb that share a height.
    return [...by.entries()]
      .map(([k, r]) => {
        const [x0, x1] = span(r, 'x');
        const [z0, z1] = span(r, 'z');
        return { y: k / 1e5, across: x1 - x0, through: z1 - z0 };
      })
      .filter((r) => r.across > 0.004 && r.through > 0.004);
  };
  const body = verts(bodyGeometry('near'));
  const head = verts(headGeometry('crop', 'near'));
  const ARM_L: number[] = [RIG.armL, RIG.forearmL, RIG.elbowL];
  const LEG_L: number[] = [RIG.legL, RIG.shinL, RIG.kneeL];
  /** The trunk's own skin: what no limb moves, and what a limb that grows out of it moves less than a third of its way. */
  const TRUNK = body.filter(
    (v) => v.y > 0.1255 && (v.rig === RIG.none || (v.rig <= RIG.legR && v.share < 0.335)),
  );

  it('stands six and a half heads tall: the crown, the chin and the head on its neck', () => {
    // (Behind the chin the head's skin runs on down the neck a little way: that is no part of its height.)
    const skin = head.filter((v) => v.paint === PAINT.fur && (v.y * 1000 > NECK_TOP || v.z > 0.004));
    within(span(skin, 'y')[1], 0.2685, 'crown');
    within(span(skin, 'y')[0], 0.227, 'chin');
    within(span(skin, 'y')[1] - span(skin, 'y')[0], 0.0415, 'head height');
    expect(FIGURE.crown).toBe(0.2685);
    expect(FIGURE.chin).toBe(0.227);
    // Across at the brow (above the ears) and through from the brow to the back of the hair: the
    // skull is 0.036 deep, and a crop of hair lies up to 0.0025 thick on the back of it.
    const brow = skin.filter((v) => v.y > 0.249 && v.y < 0.262);
    within(span(brow, 'x')[1] - span(brow, 'x')[0], 0.031, 'head width');
    const depth =
      span(brow, 'z')[1] -
      span(
        head.filter((v) => v.rig === RIG.head),
        'z',
      )[0];
    expect(depth).toBeGreaterThan(0.036 * 0.97);
    expect(depth).toBeLessThan(0.036 * 1.03 + 0.0025);
    expect(RIG_PIVOTS[RIG.head][1]).toBe(0.224);
    // The neck goes up from the shoulders to inside the jaw, narrower than the head.
    const neck = rings(body.filter((v) => v.rig === RIG.none && v.y > 0.2216));
    expect(neck.length).toBeGreaterThan(0);
    for (const r of neck) expect(r.across).toBeLessThan(0.02);
  });

  it('has shoulders that slope to the joints, a chest, a waist and hips', () => {
    expect(RIG_PIVOTS[RIG.armL]).toEqual([0.031, 0.214, 0]);
    expect(RIG_PIVOTS[RIG.legL]).toEqual([0.017, 0.138, 0]);
    // The arm comes out over the joint and is round it where it has all of its turn, and the shoulders are 0.077
    // across with the arms (measured 0.0769).
    const cap = body.filter((v) => v.rig === RIG.armL && v.y > 0.2 && v.y < 0.2035 && v.x > 0.0245);
    within((span(cap, 'x')[0] + span(cap, 'x')[1]) / 2, 0.0316, 'the arm under the shoulder joint');
    const high = body.filter((v) => v.y > 0.2 && v.y < 0.216);
    within(span(high, 'x')[1] - span(high, 'x')[0], 0.077, 'shoulders with arms');
    // The trunk's rings: widest at the chest, narrowest at the waist where the belt draws it in, the fork under the seat.
    const trunk = rings(TRUNK);
    const chest = trunk.filter((r) => r.y > 0.175).sort((a, b) => b.across - a.across)[0]!;
    within(chest.y, 0.2, 'chest height');
    within(chest.across, 0.0548, 'chest width');
    const waist = trunk.filter((r) => r.y > 0.155 && r.y < 0.19).sort((a, b) => a.across - b.across)[0]!;
    within(waist.y, 0.165, 'waist height');
    within(waist.across, 0.0445, 'waist width');
    // Flatter front to back than across, everywhere from the hips to the shoulders.
    for (const r of trunk)
      if (r.y > 0.13 && r.y < 0.215) expect(r.through, `at ${r.y}`).toBeLessThan(r.across * 0.75);
    within(Math.min(...TRUNK.map((v) => v.y)), 0.128, 'fork');
    // The slope: from the neck's foot the shoulder line falls to the joint, never rising.
    const slope = trunk.filter((r) => r.y > 0.2145 && r.y < 0.2216).sort((a, b) => b.y - a.y);
    expect(slope.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < slope.length; i++) expect(slope[i]!.across).toBeGreaterThan(slope[i - 1]!.across);
  });

  it('has arms to mid thigh and legs half its height: elbow, wrist, fingertips, knee, ankle, foot', () => {
    expect(RIG_PIVOTS[RIG.forearmL][1]).toBe(0.172);
    expect(RIG_PIVOTS[RIG.shinL][1]).toBe(0.074);
    expect(RIG_PIVOTS[RIG.shoeL][1]).toBe(0.013);
    expect([JOINTS.elbowL.y, JOINTS.kneeL.y]).toEqual([0.172, 0.074]);
    const arm = body.filter((v) => ARM_L.includes(v.rig));
    // The sleeve (rolled or long) ends at the wrist, the hand at the fingertips.
    within(
      span(
        arm.filter((v) => v.paint === PAINT.sleeve),
        'y',
      )[0],
      0.134,
      'wrist',
    );
    within(span(arm, 'y')[0], 0.106, 'fingertips');
    // The arm at rest hangs close to the side: the hand's nearest within a finger of the hip's side, and clear of it.
    const hand = arm.filter((v) => v.y < 0.13);
    const hip = body.filter((v) => !ARM_L.includes(v.rig) && v.x > 0 && v.y > 0.105 && v.y < 0.15);
    expect(span(hand, 'x')[0] - span(hip, 'x')[1]).toBeLessThan(0.006);
    expect(span(hand, 'x')[0]).toBeGreaterThan(span(hip, 'x')[1] + 0.001);
    // The palm is turned to the thigh, and in a little (`HAND_TURN`): the hand is twice as broad across it as it is
    // thick, and broader front to back than from side to side.
    const { across, back } = handAxes();
    const palm = hand.filter((v) => v.y > 0.1215 && v.y < 0.1225);
    const along = (d: readonly number[]): number => {
      const at = palm.map((v) => v.x * d[0]! + v.z * d[2]!);
      return Math.max(...at) - Math.min(...at);
    };
    expect(along(across)).toBeGreaterThan(along(back) * 2);
    expect(along([0, 0, 1])).toBeGreaterThan(along([1, 0, 0]));
    const shoe = body.filter((v) => v.rig === RIG.shoeL);
    within(span(shoe, 'z')[1] - span(shoe, 'z')[0], 0.038, 'foot length');
    expect(span(shoe, 'z')[0]).toBeLessThan(FIGURE.heelZ + 0.001);
    expect(span(shoe, 'z')[1]).toBeGreaterThan(FIGURE.ballZ);
    // A thigh, a knee, a calf behind the shin's line, an ankle: the leg tapers, and the calf swells back.
    const leg = rings(body.filter((v) => LEG_L.includes(v.rig)));
    const at = (y: number): { y: number; across: number; through: number } =>
      leg.sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]!;
    expect(at(0.106).across).toBeGreaterThan(at(0.074).across);
    expect(at(0.074).across).toBeGreaterThan(at(0.03).across);
    expect(at(0.05).through).toBeGreaterThan(at(0.074).through * 0.98);
  });

  it('keeps every limb at the full level over a pixel across at the play camera, from the wrist and the hem up', () => {
    const full = verts(bodyGeometry('full'));
    const arm = rings(
      full.filter((v) => ARM_L.includes(v.rig) && v.share > 0.9 && v.y >= FIGURE.wrist - 1e-6 && v.y < 0.195),
    );
    const leg = rings(
      full.filter((v) => LEG_L.includes(v.rig) && v.paint !== PAINT.fixed && v.y < FIGURE.hipY),
    );
    expect(arm.length).toBeGreaterThanOrEqual(7);
    expect(leg.length).toBeGreaterThanOrEqual(6);
    // (A figure is about 45 pixels high there, 0.006 a pixel. Measured: 0.0073 at the wrist, 0.0152 at the ankle. It was
    // 0.0086 and more when an arm was a rod.)
    for (const r of arm)
      expect(Math.min(r.across, r.through), `arm at ${r.y}`).toBeGreaterThanOrEqual(0.0072);
    for (const r of leg) expect(Math.min(r.across, r.through), `leg at ${r.y}`).toBeGreaterThanOrEqual(0.014);
    // And the full level's rings are as thick as the near level's rounds: within a tenth either way (an eighth at the
    // wrist, which keeps a little more from afar).
    const fine = rings(body.filter((v) => ARM_L.includes(v.rig)));
    for (const r of arm) {
      const f = fine.sort((a, b) => Math.abs(a.y - r.y) - Math.abs(b.y - r.y))[0]!;
      expect(r.across / f.across, `arm at ${r.y}`).toBeGreaterThan(0.9);
      expect(r.across / f.across, `arm at ${r.y}`).toBeLessThan(r.y < 0.15 ? 1.25 : 1.1);
    }
  });

  it('keeps a child at seven tenths with a bigger head (about five heads) and an elder a little shorter', () => {
    const tall = (stage: string): { heads: number; height: number } => {
      const look = residentLook({ species: 'otter', look: 5, stage, id: 5, family: 'Marsh' });
      const neck = RIG_PIVOTS[RIG.head][1];
      const headTall = (FIGURE.crown - FIGURE.chin) * look.headScale[1] * look.scale[1];
      const height = (neck + (FIGURE.crown - neck) * look.headScale[1]) * look.scale[1];
      return { heads: height / headTall, height };
    };
    const adult = tall('adult');
    const child = tall('child');
    const elder = tall('elder');
    expect(adult.heads).toBeGreaterThan(6.2);
    expect(adult.heads).toBeLessThan(6.8);
    expect(child.heads).toBeGreaterThan(4.8);
    expect(child.heads).toBeLessThan(5.5);
    expect(child.height / adult.height).toBeGreaterThan(0.68);
    expect(child.height / adult.height).toBeLessThan(0.78);
    expect(elder.height / adult.height).toBeCloseTo(0.96, 1);
  });
});

describe('the wardrobe on the new body', () => {
  const HELD: readonly ExtraKind[] = ['bouquet', 'lantern', 'pole', 'staff'];

  it('sits everything worn on the body: nothing wider than a cloak, nothing under the feet', () => {
    for (const kind of EXTRA_KINDS) {
      if (HELD.includes(kind)) continue;
      for (const level of ['full', 'near', 'simple'] as const) {
        const b = box(extraGeometry(kind, level));
        const label = `${kind} ${level}`;
        expect(Math.max(-b.min[0]!, b.max[0]!), label).toBeLessThan(0.072);
        expect(Math.max(-b.min[2]!, b.max[2]!), label).toBeLessThan(0.075);
        expect(b.min[1]!, label).toBeGreaterThan(0.035);
        expect(b.max[1]!, label).toBeLessThan(0.32);
      }
    }
  });

  it('P11B: cuts nothing worn on the trunk inside the body at rest, by more than a hair', () => {
    // Every vertex of what rides the trunk (not the head, not a hand), from the fork to the neck, lies
    // on or outside the trunk's own surface: a shell cut on the figure, not moved onto it.
    for (const kind of EXTRA_KINDS) {
      if (HELD.includes(kind) || ridesHead(kind)) continue;
      for (const level of ['full', 'near'] as const) {
        const g = extraGeometry(kind, level);
        const pos = g.getAttribute('position');
        const rg = g.getAttribute('rig');
        let worst = Infinity;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          // Up to where the shoulder starts to turn over: above it the trunk is a flat top, where a
          // horizontal lift means nothing (the inside of a rope's bend over it reads as deep), and the
          // straps that cross it have their own test above.
          if (y < FIGURE.fork || y > 0.212) continue;
          const group = rigGroup(rg.getX(i));
          if (group !== RIG.none && group !== RIG.tail) continue;
          worst = Math.min(worst, trunkLift([pos.getX(i), y, pos.getZ(i)]));
        }
        expect(worst, `${kind} ${level}`).toBeGreaterThan(-0.0004);
      }
    }
  });

  it('P11B: keeps each piece of clothing within the near cap, and the far ones lighter', () => {
    // The cycle's cap: clothes near at most 1,400 a piece. Measured: the coat 894 near (the most), the
    // sling 888, a skirt 680, the felt hat 800; at full the most is the coat at 270.
    for (const kind of EXTRA_KINDS) {
      const near = tris(extraGeometry(kind, 'near'));
      const full = tris(extraGeometry(kind, 'full'));
      const simple = tris(extraGeometry(kind, 'simple'));
      expect(near, kind).toBeLessThanOrEqual(1400);
      expect(full, kind).toBeLessThanOrEqual(300);
      expect(simple, kind).toBeLessThanOrEqual(full);
    }
  });

  it('seats every hat on the head: on its brow, over its crown, and turning with it', () => {
    for (const hat of HAT_KINDS) {
      const kind: ExtraKind = `hat:${hat}`;
      expect(ridesHead(kind)).toBe(true);
      for (const level of ['full', 'near', 'simple'] as const) {
        const b = box(extraGeometry(kind, level));
        const label = `${kind} ${level}`;
        // Its band is at the seat (the top of the brow): no hat comes down over the eyes or floats.
        expect(b.min[1]!, label).toBeGreaterThan(HAT_SEAT[1] - 0.014);
        expect(b.min[1]!, label).toBeLessThan(HAT_SEAT[1] + 0.002);
        // It covers the crown (0.2685) and no hat is taller than a top hat.
        expect(b.max[1]!, label).toBeGreaterThan(0.27);
        expect(b.max[1]!, label).toBeLessThan(0.31);
        // Centered on the head, as wide as it is with its hair (0.031 across at its widest; a cap
        // measures 0.0316) and no wider than a wide brim.
        expect(Math.abs(b.min[0]! + b.max[0]!), label).toBeLessThan(0.03);
        expect(b.max[0]! - b.min[0]!, label).toBeGreaterThan(0.031);
        expect(b.max[0]! - b.min[0]!, label).toBeLessThan(0.115);
      }
    }
    for (const kind of ['bow', 'crown', 'goggles', 'hood'] as const) expect(ridesHead(kind)).toBe(true);
    // Every part of it: a brim left on the trunk stays behind when its wearer leans back or nods.
    for (const kind of EXTRA_KINDS.filter(ridesHead))
      for (const level of ['near', 'full', 'simple'] as const) {
        const rig = extraGeometry(kind, level).getAttribute('rig');
        for (let i = 0; i < rig.count; i++) expect(rigGroup(rig.getX(i)), `${kind} ${level}`).toBe(RIG.head);
      }
    for (const kind of ['apron', 'kerchief', 'scarf', 'sling', 'satchel', 'coat'] as const)
      expect(ridesHead(kind)).toBe(false);
  });

  it('keeps the hair inside the hat, whatever hat on whatever hair', () => {
    // Hair under a hat lies flat (`underHat`, told by the head's instance color). From the head's middle out, every
    // hair above the hat's band ends before the hat does: along the way to it the hat is crossed further on.
    const [hx, hy, hz] = HAT_SEAT;
    const through: string[] = [];
    for (const style of HAIR_STYLES) {
      const room = residentLook({ species: 'fox', look: 1 });
      room.headScale = [1, 1, 1];
      room.hatScale = HAT_ROOM[style];
      const fit = hatMatrix(room);
      for (const level of ['full', 'near'] as const) {
        const head = headGeometry(style, level);
        const pos = head.getAttribute('position');
        const paint = head.getAttribute('paint');
        const hairs = new Map<string, Vector3>();
        for (let i = 0; i < pos.count; i++) {
          if (paint.getX(i) !== PAINT.furLight && paint.getX(i) !== PAINT.crown) continue;
          const q = underHat([pos.getX(i), pos.getY(i), pos.getZ(i)]);
          // (A little above the band: what comes out under it is hair as hair is.)
          if (q[1] > 0.2595) hairs.set(q.map((v) => v.toFixed(4)).join(), new Vector3(...q));
        }
        expect(hairs.size, style).toBeGreaterThan(20);
        for (const hat of HAT_KINDS) {
          // (A beret slouches off its band to one side, where hair shows between the two.)
          if (hat === 'beret') continue;
          const g = extraGeometry(`hat:${hat}`, 'full').clone().applyMatrix4(fit);
          const at = g.getAttribute('position');
          const mid = new Vector3(hx, hy - 0.006, hz);
          const tri = [new Vector3(), new Vector3(), new Vector3()] as const;
          const hit = new Vector3();
          for (const hair of hairs.values()) {
            const ray = new Ray(mid, hair.clone().sub(mid).normalize());
            let far = 0;
            for (let t = 0; t < at.count; t += 3) {
              tri.forEach((v, k) => v.fromBufferAttribute(at, t + k));
              if (ray.intersectTriangle(tri[0], tri[1], tri[2], false, hit))
                far = Math.max(far, hit.distanceTo(mid));
            }
            const own = hair.distanceTo(mid);
            if (far < own - 0.0002)
              through.push(`${style} ${level} ${hat}: ${((own - far) * 1000).toFixed(2)}`);
          }
        }
      }
    }
    expect(through).toEqual([]);
  });

  it('hangs hems and scarf ends on the group that sways them, and nothing else there', () => {
    for (const kind of ['apron', 'cloak', 'coat', 'skirt'] as const) {
      const g = extraGeometry(kind);
      const hem = box(g, RIG.tail);
      expect(hem.n, kind).toBeGreaterThan(0);
      // The hem hangs below the hips (`HEM_Y`); what is above them stays with the body.
      expect(hem.max[1]!, kind).toBeLessThan(HEM_Y);
      const still = box(g, RIG.none);
      expect(still.n, kind).toBeGreaterThan(0);
      expect(still.min[1]!, kind).toBeGreaterThanOrEqual(HEM_Y - 1e-6);
    }
    for (const kind of ['scarf', 'longscarf'] as const) {
      const g = extraGeometry(kind);
      expect(box(g, RIG.tail).n, kind).toBeGreaterThan(0);
      expect(box(g, RIG.none).n, kind).toBeGreaterThan(0);
    }
    // Nothing else is on the tail's group, and no piece is on the old ears' group.
    for (const kind of EXTRA_KINDS) {
      const groups = set(extraGeometry(kind), 'rig');
      expect(groups.has(RIG.ears), kind).toBe(false);
      if (!['apron', 'cloak', 'coat', 'skirt', 'scarf', 'longscarf'].includes(kind))
        expect(groups.has(RIG.tail), kind).toBe(false);
    }
  });

  it('puts what is held in a hand at the hand', () => {
    // The right hand at rest, and held up (an umbrella, a lantern on its pole).
    // The palm of the hanging right arm: a little outside the shoulder, between the wrist and the fingertips.
    expect(HAND_R[0]).toBeCloseTo(-FIGURE.palmX, 5);
    expect(-HAND_R[0]).toBeGreaterThan(-RIG_PIVOTS[RIG.armR][0]);
    expect(HAND_R[1]).toBeGreaterThan(FIGURE.fingertips);
    expect(HAND_R[1]).toBeLessThan(FIGURE.wrist);
    const near = (
      g: BufferGeometry,
      p: readonly number[],
      rig: number,
      reach: number,
      label: string,
    ): void => {
      const b = box(g, rig);
      expect(b.n, label).toBeGreaterThan(0);
      for (let c = 0; c < 3; c++) {
        expect(b.min[c]!, `${label} axis ${c}`).toBeLessThan(p[c]! + reach);
        expect(b.max[c]!, `${label} axis ${c}`).toBeGreaterThan(p[c]! - reach);
      }
    };
    for (const kind of ['bouquet', 'lantern'] as const)
      near(extraGeometry(kind), HAND_R, RIG.forearmR, 0.012, kind);
    const left = [-HAND_R[0], HAND_R[1], HAND_R[2]];
    near(extraGeometry('staff'), left, RIG.forearmL, 0.012, 'staff');
    for (const kind of ['broom', 'can', 'hammer', 'pipe'] as const)
      near(propGeometry(kind), HAND_R, RIG.forearmR, 0.012, kind);
    for (const kind of ['umbrella', 'lantern'] as const)
      near(propGeometry(kind), HAND_UP, RIG.none, 0.012, kind);
    // What a figure holds stays within its reach (a ball, a rope, a washing line, a snowman, chalk
    // on the ground and a plank across two hands are their own things).
    const held = [
      'basket',
      'broom',
      'can',
      'hammer',
      'lantern',
      'lute',
      'paper',
      'pipe',
      'recorder',
      'reedpipe',
    ];
    for (const kind of held) expect(PROP_KINDS, kind).toContain(kind);
    for (const kind of PROP_KINDS) {
      if (!held.includes(kind) && kind !== 'umbrella') continue;
      const b = box(propGeometry(kind));
      expect(Math.max(-b.min[0]!, b.max[0]!), kind).toBeLessThan(0.16);
      expect(b.max[1]!, kind).toBeLessThan(0.42);
    }
  });

  it('carries the baby in the sling in the carrier own skin, under the chin', () => {
    const sling = extraGeometry('sling');
    expect(set(sling, 'paint').has(PAINT.fur)).toBe(true);
    // Its band lies over the shoulder, under the chin; its pouch is in front of the chest.
    const b = box(sling);
    expect(b.max[1]!).toBeLessThan(FIGURE.chin);
    // The chest is 0.018 deep in front now; the pouch stands out to 0.032.
    expect(b.max[2]!).toBeGreaterThan(0.03);
  });
});

describe('what a close look found (the notes on the near level)', () => {
  /** A triangle's corners and its unit normal's height. */
  function faces(g: BufferGeometry): { ys: number[]; ny: number; rig: number }[] {
    const pos = g.getAttribute('position');
    const rg = g.getAttribute('rig');
    const out: { ys: number[]; ny: number; rig: number }[] = [];
    for (let t = 0; t < pos.count; t += 3) {
      const p = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, t + k));
      const n = p[1]!.clone().sub(p[0]!).cross(p[2]!.clone().sub(p[0]!)).normalize();
      out.push({ ys: p.map((v) => v.y), ny: n.y, rig: rigGroup(rg.getX(t)) });
    }
    return out;
  }

  it('joins the sole of a shoe to its upper and closes it underneath: no band floats below a foot', () => {
    // A shoe turns at the ankle on a group of its own.
    for (const shoe of [RIG.shoeL, RIG.shoeR]) {
      const foot = faces(bodyGeometry('near')).filter((f) => f.rig === shoe);
      // A welt facing up between the sole's edge and the upper (the upper spreads to it over the
      // toe), and a flat underside for a lifted foot to show.
      const welt = foot.filter((f) => Math.min(...f.ys) > 0.002 && Math.max(...f.ys) < 0.009 && f.ny > 0.3);
      const under = foot.filter((f) => Math.max(...f.ys) < 0.001 && f.ny < -0.9);
      expect(welt.length).toBeGreaterThan(0);
      expect(under.length).toBeGreaterThan(0);
    }
  });

  /** How far outside the trunk at its height a point lies (0 on it, negative inside). */
  const lift = (x: number, y: number, z: number): number => trunkLift([x, y, z]);

  it('lays the straps of an apron and of overalls on the chest, under where a neckerchief lies', () => {
    // The neckerchief's band is a shell 0.0033 off the collar and more: a strap that stays on the
    // body and below that never pokes through it (the apron's loop was once a tube through the chest).
    // Overalls' straps go over the shoulders beside the neckerchief; up the chest and down the back
    // they lie on the body too (they were once tubes through the chest and the shoulder blade).
    for (const [kind, top, most] of [
      // Cut on the figure, the straps lie 0.0017 to 0.0018 off the body (measured along the line
      // from the trunk's middle, which on the shoulder's slope reads a little more).
      ['apron', 1, 0.0034],
      ['overalls', 0.2135, 0.0034],
    ] as const)
      for (const level of ['full', 'near'] as const) {
        const pos = extraGeometry(kind, level).getAttribute('position');
        let n = 0;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          // From the bib's top (0.2035 to 0.2045) up the chest.
          if (y < 0.2047 || y > top) continue;
          n++;
          const off = lift(pos.getX(i), y, pos.getZ(i));
          expect(off, `${kind} ${level} at height ${y}`).toBeGreaterThan(-0.0008);
          expect(off, `${kind} ${level} at height ${y}`).toBeLessThan(most);
        }
        expect(n, `${kind} ${level}`).toBeGreaterThan(0);
      }
    // Over the shoulders the straps lie flat on the slope: a round strap stood up off it like a
    // horn either side of the neck (its top was at 0.2056).
    for (const level of ['full', 'near'] as const)
      expect(box(extraGeometry('overalls', level)).max[1]!, level).toBeLessThan(0.2205);
  });

  it('slants a hairline from one slice of the head to the next instead of stepping', () => {
    const ink: Channel = { hex: 0x333333, paint: PAINT.fixed };
    const strip = (slant: 0 | 1 | 2, fine: number): BufferGeometry => {
      const b = new RigBuilder();
      b.fine = fine;
      b.lathe({
        rows: [0.2, 0.1, 0].map((y) => ({ y, rx: 0.1, rz: 0.1 })),
        seg: 4,
        face: (_i, j) => (j === 0 ? ink : null),
        slant: (i, j) => (i === 1 && j === 0 ? slant : 0),
      });
      return b.build(0.3);
    };
    // One slice of two faces: whole, it is four triangles; its lower face cut corner to corner, three.
    expect(tris(strip(0, 1))).toBe(4);
    expect(tris(strip(1, 1))).toBe(3);
    expect(tris(strip(2, 1))).toBe(3);
    // The half kept hangs from the top edge, by the slice before (the slice's own first edge, at
    // +z) or by the slice after (its second edge, at +x).
    const low = (g: BufferGeometry): number[] => {
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++)
        if (pos.getY(i) < 0.001) return [pos.getX(i), pos.getZ(i)].map((v) => Math.round(v * 100) / 100);
      return [];
    };
    expect(low(strip(1, 1))).toEqual([0, 0.1]);
    expect(low(strip(2, 1))).toEqual([0.1, 0]);
    // At the finer make the cut face is four: one whole above the slant, two halved on it, one gone.
    expect(tris(strip(0, 2))).toBe(16);
    expect(tris(strip(1, 2))).toBe(8 + 4);
    expect(tris(strip(2, 2))).toBe(8 + 4);
  });
});
