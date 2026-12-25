// What grows and lies in a wood besides its trees: cheap enough to scatter, whole from every side, standing
// on the ground, and each part of it in its own season.
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { seeded, type V3 } from './geometry';
import { kitById } from './kits';
import { GROWS, PLACE } from './kits/trees';

/** Kits by where they stand, with the most triangles each may take near and, where it has one, far. */
const FLOOR = ['bluebells', 'bracken', 'litter', 'wood-fern', 'wood-moss'];
const THICKET = [
  'bramble',
  'foxglove',
  'hawthorn',
  'hazel',
  'mossy-log',
  'root-boulder',
  'wood-fungi',
  'wood-stump',
];
/** The ones seen from far off, which have a level for it. */
const SEEN_FAR = [
  'bramble',
  'foxglove',
  'hawthorn',
  'hazel',
  'laid-hedge',
  'mossy-log',
  'old-apple',
  'root-boulder',
  'snag',
  'wood-stump',
];
const ALL = [...new Set([...FLOOR, ...THICKET, ...SEEN_FAR])];
const SEEDS = [51, 64, 77, 90, 103, 116];

const build = (id: string, seed: number, lod: 'high' | 'low' = 'high'): BufferGeometry =>
  kitById.get(id)!.build({ seed, lod });
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

/** Reach from the middle and height, cards and lines at their full size. */
function outline(g: BufferGeometry): { reach: number; top: number } {
  const [pos, card] = [g.getAttribute('position'), g.getAttribute('card')];
  let reach = 0;
  let top = 0;
  for (let i = 0; i < pos.count; i++) {
    const place = Math.abs(card.getZ(i));
    const w = place > 0.5 ? Math.abs(card.getX(i)) : place > 0.25 ? Math.abs(card.getW(i)) : 0;
    const flat = place === PLACE.flat || place === PLACE.moss;
    reach = Math.max(reach, Math.hypot(pos.getX(i), pos.getZ(i)) + w);
    top = Math.max(top, pos.getY(i) + (place > 0.5 && !flat ? Math.abs(card.getY(i)) : 0));
  }
  return { reach, top };
}

/** The `GROWS` a build has any of. */
function grows(g: BufferGeometry): Set<number> {
  const dab = g.getAttribute('dab');
  const out = new Set<number>();
  for (let i = 0; i < dab.count; i++) out.add(Math.floor(dab.getX(i) + 0.001));
  return out;
}

describe('the wood edge and floor', () => {
  it('are the same every time, stand on the ground and hold nothing broken', () => {
    for (const id of ALL)
      for (const lod of ['high', 'low'] as const) {
        const g = build(id, 64, lod);
        for (const name of ['position', 'normal', 'color', 'dab', 'card', 'lobe']) {
          const a = Array.from(g.getAttribute(name).array);
          expect(a, `${id} ${name}`).toEqual(Array.from(build(id, 64, lod).getAttribute(name).array));
          expect(
            a.every((v) => Number.isFinite(v)),
            `${id} ${name}`,
          ).toBe(true);
        }
        expect(g.boundingBox!.min.y, id).toBeGreaterThanOrEqual(-0.001);
        expect(outline(g).top, id).toBeGreaterThan(0);
      }
  });

  it('a floor thing is a few cards, a shrub under 180 triangles, its far level under 48', () => {
    for (const seed of SEEDS) {
      for (const id of FLOOR) expect(tris(build(id, seed)), id).toBeLessThanOrEqual(12);
      for (const id of THICKET) expect(tris(build(id, seed)), id).toBeLessThanOrEqual(180);
      for (const id of SEEN_FAR) {
        expect(tris(build(id, seed, 'low')), `${id} far`).toBeLessThanOrEqual(48);
        const [near, far] = [outline(build(id, seed)), outline(build(id, seed, 'low'))];
        expect(far.reach, `${id} far reach`).toBeLessThanOrEqual(near.reach + 0.12);
        expect(far.top, `${id} far top`).toBeLessThanOrEqual(near.top + 0.12);
        expect(far.top, `${id} far top`).toBeGreaterThan(near.top * 0.55);
      }
    }
  });

  it('nothing solid has a hole in it: from above and all round, a face is seen before any back', () => {
    // What is solid, the middle of it, and how far round it (a share of a half turn either side of +x) one
    // can stand: a boulder has a tree at its back, with the ends of its roots inside.
    const solid: [string, V3[], number][] = [
      ['mossy-log', [-0.3, -0.1, 0.1, 0.3].map((x): V3 => [x, 0.07, 0]), 1],
      ['wood-stump', [[0, 0.04, 0] as V3, [0, 0.1, 0] as V3], 1],
      ['root-boulder', [[0.36, 0.08, 0] as V3, [0.42, 0.05, 0.06] as V3], 0.45],
      ['snag', [0.2, 0.5, 0.8].map((y): V3 => [0, y, 0]), 1],
    ];
    const rnd = seeded(5);
    for (const [id, middles, round] of solid)
      for (const seed of SEEDS.slice(0, 4)) {
        const g = build(id, seed);
        const [pos, card] = [g.getAttribute('position'), g.getAttribute('card')];
        const at = (i: number): V3 => [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const faces: [V3, V3, V3][] = [];
        // (Cards and lines are leaf and twig: only the solid faces are asked about.)
        for (let i = 0; i < pos.count; i += 3)
          if (Math.abs(card.getZ(i)) < 0.25) faces.push([at(i), at(i + 1), at(i + 2)]);
        for (let ray = 0; ray < 120; ray++) {
          const to = middles[ray % middles.length]!;
          const a = (rnd() * 2 - 1) * Math.PI * round;
          const up = 0.12 + rnd() * 1.2;
          const from: V3 = [
            to[0] + Math.cos(a) * Math.cos(up) * 4,
            to[1] + Math.sin(up) * 4,
            to[2] + Math.sin(a) * Math.cos(up) * 4,
          ];
          const hit = firstHit(faces, from, to);
          expect(hit, `${id} ${seed} from ${from.map((v) => v.toFixed(1)).join(',')}`).toBe('face');
        }
      }
  });

  it('each comes in its own days: bells in spring, foxgloves in summer, fungi in autumn, litter all year', () => {
    expect([...grows(build('bluebells', 57))]).toEqual([GROWS.spring]);
    expect(grows(build('foxglove', 56)).has(GROWS.summer)).toBe(true);
    expect([...grows(build('wood-fungi', 60))]).toEqual([GROWS.fungus]);
    expect([...grows(build('litter', 59))]).toEqual([GROWS.fallen]);
    expect([...grows(build('wood-moss', 58))]).toEqual([GROWS.guest]);
    // Haws and may blossom, catkins, blackberries on canes that keep some leaf, apples and windfalls.
    for (const id of ['hawthorn', 'old-apple', 'laid-hedge']) {
      const g = grows(build(id, 64));
      for (const k of ['leaf', 'petal', 'berry', 'twig', 'wood'] as const)
        expect(g.has(GROWS[k]), `${id} ${k}`).toBe(true);
    }
    expect(grows(build('hazel', 54)).has(GROWS.petal)).toBe(true);
    expect(grows(build('bramble', 51)).has(GROWS.guest)).toBe(true);
    expect(grows(build('bramble', 51)).has(GROWS.berry)).toBe(true);
    // A dead tree has nothing left to grow.
    expect([...grows(build('snag', 64))]).toEqual([GROWS.wood]);
  });

  it('fungi stand on a point of the ground they can draw back into', () => {
    const g = build('wood-fungi', 60);
    const lobe = g.getAttribute('lobe');
    for (let i = 0; i < lobe.count; i++) expect(lobe.getY(i)).toBe(0);
  });
});

/** What a ray meets first of some triangles: the face of one, its back, or nothing. */
function firstHit(faces: readonly [V3, V3, V3][], from: V3, to: V3): 'face' | 'back' | 'nothing' {
  const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: V3, b: V3): V3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const d = sub(to, from);
  let near = Infinity;
  let seen: 'face' | 'back' | 'nothing' = 'nothing';
  for (const [a, b, c] of faces) {
    const [e1, e2] = [sub(b, a), sub(c, a)];
    const p = cross(d, e2);
    const det = dot(e1, p);
    if (Math.abs(det) < 1e-9) continue;
    const s = sub(from, a);
    const u = dot(s, p) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1);
    const v = dot(d, q) / det;
    if (v < 0 || u + v > 1) continue;
    const t = dot(e2, q) / det;
    // (A thin thing has its two sides in one place, and the side turned to the eye is the one drawn.)
    if (t > 0 && t < near + (det > 0 ? 1e-6 : -1e-6)) {
      near = t;
      seen = det > 0 ? 'face' : 'back';
    }
  }
  return seen;
}
