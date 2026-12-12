// P9E: what the agents layer dresses a person in for the weather and the night's work (`dressFor`),
// for every folk, stage, tier and trade, and the packed tints a pool takes for a person's parts.
import {
  bodyGeometry,
  createResidentMaterial,
  EXTRA_KINDS,
  FUR_ATTRIBUTE,
  FUR_SIZE,
  packFur,
  packFurPair,
  packScale,
  residentLook,
  SPECIES_IDS,
  type ExtraKind,
  type ResidentLook,
} from '@qoti/art';
import { AgentFlags, ResidentFlags, type ResidentView } from '@qoti/sim';
import { Color, Matrix4, Scene, type InstancedBufferAttribute } from 'three';
import { describe, expect, it } from 'vitest';
import { lookInput, type LookSource } from '../lookInput';
import { dressFor, figureLookInput, Pool } from './agents';

const JOBS = [
  undefined,
  'bakery',
  'builders-yard',
  'farmhouse',
  'fishers-hut',
  'market-stall',
  'quarry',
  'storehouse',
  'windmill',
  'woodcutter',
];
const TIERS = ['settler', 'craftsfolk', 'merchant', 'patron'];
const STAGES = ['child', 'young', 'adult', 'elder'];
const FAMILIES = ['Thistlewood', 'Bramble', 'Quill', 'Fenwick', 'Reed'];
const WORK = [0, AgentFlags.watch, AgentFlags.raider, AgentFlags.cold];

/** A few hundred different people, some of them story characters. */
function people(): { id: number; look: () => ResidentLook }[] {
  const out: { id: number; look: () => ResidentLook }[] = [];
  let id = 1;
  for (const species of SPECIES_IDS)
    for (const stage of STAGES)
      for (const tier of TIERS)
        for (let n = 0; n < 4; n++) {
          const mine = id++;
          const job = JOBS[(mine * 7 + n) % JOBS.length];
          out.push({
            id: mine,
            look: () =>
              residentLook({
                species,
                look: mine * 131 + 7,
                stage,
                tier,
                id: mine,
                family: FAMILIES[mine % FAMILIES.length]!,
                ...(job ? { job } : {}),
                ...(n === 3 && stage === 'adult' ? { story: true } : {}),
              }),
          });
        }
  return out;
}

const onHead = (k: ExtraKind): boolean => k.startsWith('hat:') || k === 'hood' || k === 'crown';
const kinds = (look: ResidentLook): ExtraKind[] => look.extras.map((e) => e.kind);

describe('dressing for the weather and the night (P9E)', () => {
  it('puts one thing at most on a head, and no bow under it, in any weather at any work', () => {
    for (const p of people())
      for (const flags of WORK)
        for (const winter of [false, true])
          for (const raining of [false, true]) {
            const look = p.look();
            dressFor(look, p.id, flags, winter, raining);
            const worn = kinds(look);
            const where = `${p.id} flags ${flags} winter ${winter} rain ${raining}: ${worn.join(' ')}`;
            expect(worn.filter(onHead).length, where).toBeLessThanOrEqual(1);
            if (worn.some(onHead)) expect(worn, where).not.toContain('bow');
            for (const k of worn) expect(EXTRA_KINDS, where).toContain(k);
            expect(new Set(worn).size, where).toBe(worn.length);
          }
  });

  it('wraps everyone up in winter: a coat, something on the head, a scarf for the neckerchief', () => {
    for (const p of people()) {
      const look = p.look();
      const before = kinds(look);
      dressFor(look, p.id, 0, true, false);
      const worn = kinds(look);
      const where = `${p.id}: ${worn.join(' ')}`;
      expect(
        worn.some((k) => k === 'coat' || k === 'cloak' || k === 'shawl'),
        where,
      ).toBe(true);
      expect(worn.some(onHead), where).toBe(true);
      expect(worn, where).not.toContain('kerchief');
      if (before.includes('kerchief')) {
        const scarf = look.extras.find((e) => e.kind === 'scarf');
        expect(scarf?.color, where).toBe(look.folk);
      }
      // The coat is the body: its color, sleeves to the wrist.
      const coat = look.extras.find((e) => e.kind === 'coat');
      if (coat) {
        expect(look.cloth, where).toBe(coat.color);
        expect(look.sleeves, where).toBe(true);
      }
    }
  });

  it('leaves a fair day alone', () => {
    for (const p of people()) {
      const look = p.look();
      const before = JSON.stringify(look);
      dressFor(look, p.id, 0, false, false);
      expect(JSON.stringify(look)).toBe(before);
    }
  });

  it('cloaks a raider, body and all, and gives the Watch a lantern and a staff', () => {
    for (const p of people().slice(0, 60)) {
      const raider = p.look();
      dressFor(raider, p.id, AgentFlags.raider, false, false);
      expect(kinds(raider)).toEqual(['cloak', 'hood', 'sack']);
      expect(raider.cloth).toBe(raider.extras[0]!.color);
      const watch = p.look();
      dressFor(watch, p.id, AgentFlags.watch, false, true);
      expect(kinds(watch)).toContain('lantern');
      expect(kinds(watch)).toContain('staff');
      expect(kinds(watch).some((k) => k.startsWith('hat:'))).toBe(true);
    }
  });

  it('pulls up a hood in the rain only on a bare head', () => {
    let hoods = 0;
    for (const p of people()) {
      const dry = p.look();
      const wet = p.look();
      dressFor(wet, p.id, 0, false, true);
      if (!kinds(wet).includes('hood')) continue;
      hoods++;
      expect(kinds(dry).some((k) => k.startsWith('hat:'))).toBe(false);
    }
    expect(hoods).toBeGreaterThan(10);
  });
});

describe('who a figure is drawn as (P9E, P9K)', () => {
  const resident = (over: Partial<ResidentView> = {}): ResidentView => ({
    id: 12,
    given: 'Clover',
    family: 'Burrows-Quill',
    species: 'rabbit',
    stage: 'adult',
    traits: [],
    householdId: 3,
    homeId: 4,
    jobId: 9,
    tier: 'craftsfolk',
    wishId: 0,
    moodBand: 3,
    bond: 0,
    look: 77,
    flags: 0,
    ...over,
  });
  const source: LookSource = {
    buildings: new Map([[9, { def: 'bakery' }]]),
    stories: new Map([['clockmaker', { arc: 'clockmaker', residentId: 40 }]]),
  };

  it("makes a resident's figure from the same input as their portrait", () => {
    const cast = [
      resident(),
      resident({ id: 13, stage: 'child', jobId: 0, family: 'Thistledown' }),
      resident({ id: 14, stage: 'elder', tier: 'patron' }),
      resident({ id: 40, species: 'mouse', flags: ResidentFlags.story }),
    ];
    for (const r of cast)
      for (const flags of [0, AgentFlags.child, AgentFlags.watch])
        expect(figureLookInput(source, r, r.id, flags)).toEqual(lookInput(source, r));
    // So the two are one person: the same skin, hair, build, hat and neckerchief.
    for (const r of cast)
      expect(residentLook(figureLookInput(source, r, r.id, 0))).toEqual(residentLook(lookInput(source, r)));
    // The family a face runs in is the first half of a double name (lookInput's rule, not the layer's).
    expect(figureLookInput(source, cast[0], 12, 0).family).toBe('Burrows');
  });

  it('gives a figure with no resident (a visitor passing through) a look from its id', () => {
    const a = figureLookInput(source, undefined, 501, 0);
    expect(a).toEqual({
      species: SPECIES_IDS[501 % SPECIES_IDS.length],
      look: 501 * 7 + 3,
      stage: 'adult',
      id: 501,
    });
    expect(figureLookInput(source, undefined, 501, AgentFlags.child).stage).toBe('child');
    expect(figureLookInput(undefined, resident(), 12, 0).family).toBeUndefined();
    // The same visitor is the same person every frame.
    expect(residentLook(a)).toEqual(residentLook(figureLookInput(source, undefined, 501, 0)));
  });
});

describe('the pools of a person (P9E)', () => {
  it('takes packed tints as they are: the body its switches, the far figure its pair', () => {
    const scene = new Scene();
    const pool = new Pool(scene, bodyGeometry('full'), createResidentMaterial(), 1);
    const skin = new Color(0xe8b98f);
    const legs = new Color(0x4a4f5c);
    const hair = new Color(0x3a2a20);
    const m = new Matrix4();
    pool.pushTints(m, new Color(0x7fa7c4), packFur(skin, true), packFur(legs, true), 1, 0.5, 3);
    // The second push outgrows the one-instance mesh: the first instance's tints carry over.
    pool.pushTints(m, new Color(0x7fa7c4), packFur(skin), packFurPair(hair, legs), 0, 0, 0);
    pool.push(m, hair, skin, hair, 0, 0, 0);
    // P11A: a head and a hat carry the scales of their matrices for the rig's spine (`packScale`).
    const headPack = packScale([1.3, 1.3, 1.3]);
    const hatPack = packScale([1.0625, 1.03125, 1.0625]);
    pool.pushTints(m, hair, packFur(skin), packFur(hair), 0, 0, 0, 0, undefined, headPack, hatPack);
    pool.finish();
    const f = pool.mesh.geometry.getAttribute(FUR_ATTRIBUTE) as InstancedBufferAttribute;
    expect(pool.mesh.count).toBe(4);
    expect(f.itemSize).toBe(FUR_SIZE);
    // Two tints an instance, then the two scales (0 for a body: none).
    expect(Array.from(f.array.slice(0, 16))).toEqual([
      packFur(skin, true),
      packFur(legs, true),
      0,
      0,
      packFur(skin),
      packFurPair(hair, legs),
      0,
      0,
      packFur(skin),
      packFur(hair),
      0,
      0,
      packFur(skin),
      packFur(hair),
      headPack,
      hatPack,
    ]);
    expect(Math.fround(headPack)).toBe(headPack);
    // A switched tint is told from a plain one by its sign.
    expect(packFur(skin, true)).toBeLessThan(0);
    expect(packFur(skin)).toBeGreaterThanOrEqual(0);
    pool.dispose();
  });
});
