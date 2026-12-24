// The supplied pieces' resting looks and lamplight in the kits (docs/spec/19-evenings.md,
// Supplies). Every rest a piece can take is built at both levels and checked as P3C's stand-in check
// checks a kit (every attribute, on its anchor, no large pale face without a surface), and reads as
// its rest: nothing glows on a cold fire or an unlit lamp, and the parts a rest leaves alone keep
// their colors, so a piece never changes tint when it rests.
import { content } from '@qoti/content';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { artKitId, kitById } from './kits';
import {
  clothOf,
  faded,
  lampFlameGeometry,
  GLASS_TAPER,
  LAMP_LIT_GLOW,
  lampGlassGlow,
  LIGHT_GLOW,
  lightOf,
  readLampGlow,
  restOf,
  type PieceRest,
} from './kits/lamplight';
import { extraGeometry, POLE_CARRY, POLE_REACH, POLE_TIP } from './kits/residents';
import type { KitBuildOptions } from './kits/types';

/** Every supplied decor def with its kit's params and its rest. */
const SUPPLIED = content.decor
  .filter((d) => d.supply)
  .map((d) => ({
    id: d.id,
    kit: kitById.get(artKitId(d.art))!,
    params: d.art.params ?? {},
    rest: d.supply!.rests,
  }));

const build = (s: (typeof SUPPLIED)[number], extra: Record<string, string>, lod?: 'low'): BufferGeometry =>
  s.kit.build({ params: { ...s.params, ...extra }, ...(lod ? { lod } : {}) } as KitBuildOptions);

const glowMax = (g: BufferGeometry): number => {
  const a = g.getAttribute('glow');
  let m = 0;
  for (let i = 0; i < a.count; i++) m = Math.max(m, a.getX(i));
  return m;
};

/** P3C's stand-in check in short: attributes, unit normals, no pale plain face over 0.1, base at 0. */
function standIn(g: BufferGeometry, far: boolean): string[] {
  const out: string[] = [];
  const pos = g.getAttribute('position');
  for (const name of ['normal', 'color', 'glow', 'surface']) {
    const a = g.getAttribute(name);
    if (!a || a.count !== pos.count) out.push(`no ${name}`);
  }
  if (out.length) return out;
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const surf = g.getAttribute('surface');
  let minY = Infinity;
  for (let v = 0; v < pos.count; v++) {
    minY = Math.min(minY, pos.getY(v));
    const n = Math.hypot(nor.getX(v), nor.getY(v), nor.getZ(v));
    if (!(Math.abs(n - 1) < 0.05)) out.push(`normal ${v}`);
  }
  for (let t = 0; t + 2 < pos.count; t += 3) {
    if (surf.getX(t) !== 0) continue;
    const luma = 0.2126 * col.getX(t) + 0.7152 * col.getY(t) + 0.0722 * col.getZ(t);
    if (luma <= 0.45) continue;
    const ax = pos.getX(t + 1) - pos.getX(t);
    const ay = pos.getY(t + 1) - pos.getY(t);
    const az = pos.getZ(t + 1) - pos.getZ(t);
    const bx = pos.getX(t + 2) - pos.getX(t);
    const by = pos.getY(t + 2) - pos.getY(t);
    const bz = pos.getZ(t + 2) - pos.getZ(t);
    const area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
    if (!far && area > 0.1) out.push(`pale plain face ${area.toFixed(2)}`);
  }
  if (!far && minY < -0.001) out.push(`sunk ${minY.toFixed(3)}`);
  if (!far && minY > 0.03) out.push(`floats ${minY.toFixed(3)}`);
  return out;
}

describe('resting pieces (R3F)', () => {
  it('covers every supplied piece in content, each with a kit', () => {
    expect(SUPPLIED.map((s) => s.id).sort()).toEqual(
      [
        'birdbath',
        'bonfire',
        'brazier',
        'bunting',
        'cafe-table',
        // The chandler's candle stand rests unlit as the lantern does.
        'candle-stand',
        'festival-stage',
        'festival-table',
        'flower-arch',
        'fountain',
        // The Town's gas lamp and Old Town's lantern burn candles as the lamp post and hanging lantern do.
        'gas-lamp',
        'hanging-lantern',
        'lamp-post',
        'lantern',
        'maypole',
        'old-town-lantern',
      ].sort(),
    );
    for (const s of SUPPLIED) expect(s.kit, s.id).toBeDefined();
    // The brazier is drawn by a kit of its own now, not the lantern's.
    expect(SUPPLIED.find((s) => s.id === 'brazier')!.kit.id).toBe('brazier');
  });

  it('builds every rest at both levels as a sound piece (the stand-in check)', () => {
    const bad: string[] = [];
    for (const s of SUPPLIED)
      for (const extra of [{}, { rest: s.rest }, ...(s.rest === 'unlit' ? [{ flame: 'off' }] : [])] as Record<
        string,
        string
      >[])
        for (const lod of [undefined, 'low'] as const)
          for (const f of standIn(build(s, extra, lod), lod === 'low'))
            bad.push(`${s.id} ${JSON.stringify(extra)} ${lod ?? 'high'}: ${f}`);
    expect(bad).toEqual([]);
  });

  it('changes how each piece looks when it rests', () => {
    for (const s of SUPPLIED) {
      const a = build(s, {});
      const b = build(s, { rest: s.rest });
      const same =
        a.getAttribute('position').count === b.getAttribute('position').count &&
        (a.getAttribute('color').array as Float32Array).every(
          (v, i) => v === (b.getAttribute('color').array as Float32Array)[i],
        );
      expect(same, s.id).toBe(false);
    }
  });

  it('lets nothing glow on a cold fire or an unlit lamp, and a lamp the client lights glows none of its own', () => {
    for (const s of SUPPLIED) {
      if (s.rest === 'cold' || s.rest === 'unlit') {
        // A flame lit every night: 2, with its light after the point (a gas lamp's is 2.2).
        expect(Math.floor(glowMax(build(s, {}))), s.id).toBe(2);
        expect(glowMax(build(s, { rest: s.rest })), s.id).toBe(0);
        expect(glowMax(build(s, { rest: s.rest }, 'low')), s.id).toBe(0);
      }
      if (s.rest === 'unlit') expect(glowMax(build(s, { flame: 'off' })), s.id).toBe(0);
    }
  });

  it('keeps the colors of what a rest leaves alone (no tint change when a fountain runs dry)', () => {
    const fountain = SUPPLIED.find((s) => s.id === 'fountain')!;
    const wet = build(fountain, {}).getAttribute('color').array as Float32Array;
    const dry = build(fountain, { rest: 'dry' }).getAttribute('color').array as Float32Array;
    // The basin's wall is drawn first, in both.
    expect([...dry.slice(0, 60)]).toEqual([...wet.slice(0, 60)]);
  });

  it('reads its rest only from params, and washes faded cloth toward the paper', () => {
    expect(restOf({ params: { rest: 'faded' } })).toBe('faded');
    expect(restOf({ params: { rest: 'gone' } })).toBeNull();
    expect(restOf()).toBeNull();
    const red = 0xe9707a;
    const lum = (h: number) => ((h >> 16) & 255) * 0.3 + ((h >> 8) & 255) * 0.55 + (h & 255) * 0.15;
    const sat = (h: number) =>
      Math.max((h >> 16) & 255, (h >> 8) & 255, h & 255) - Math.min((h >> 16) & 255, (h >> 8) & 255, h & 255);
    expect(sat(faded(red))).toBeLessThan(sat(red) * 0.5);
    expect(lum(faded(red))).toBeGreaterThan(lum(red));
    expect(clothOf(red, { params: { rest: 'faded' } })).toBe(faded(red));
    expect(clothOf(red)).toBe(red);
    const rests: PieceRest[] = ['bare', 'cold', 'dry', 'unlit'];
    for (const rest of rests) expect(clothOf(red, { params: { rest } })).toBe(red);
  });
});

describe('lamplight (R3F)', () => {
  it('gives each town lamp its glass as flame boxes, matching the glass it draws', () => {
    for (const id of [
      'lantern',
      'hanging-lantern',
      'lamp-post',
      'candle-stand',
      'gas-lamp',
      'old-town-lantern',
    ]) {
      const s = SUPPLIED.find((p) => p.id === id)!;
      const flames = s.kit.anchors?.({ params: s.params }).flames ?? [];
      expect(flames.length, id).toBe(id === 'lamp-post' ? 2 : 1);
      // Every glowing vertex of today's build lies in one of the boxes.
      const g = build(s, {});
      const pos = g.getAttribute('position');
      const glow = g.getAttribute('glow');
      for (let v = 0; v < pos.count; v++) {
        if (glow.getX(v) < 1.5) continue;
        const inside = flames.some((f) =>
          [0, 1, 2].every(
            (k) => Math.abs([pos.getX(v), pos.getY(v), pos.getZ(v)][k]! - f.center[k]!) <= f.half[k]! + 1e-4,
          ),
        );
        expect(inside, id).toBe(true);
      }
    }
  });

  /** The share of a lamp's four panes something stands in front of, looked at square on from outside. */
  const paned = (g: BufferGeometry, f: { center: number[]; half: number[] }): number => {
    const pos = g.getAttribute('position');
    let covered = 0;
    let all = 0;
    const [cx, cy, cz] = f.center as [number, number, number];
    const [hx, hy, hz] = f.half as [number, number, number];
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        // A ray along -z at the front pane, met by a face that lies in the pane and looks out of it.
        const x = cx + (i / 4) * hx * GLASS_TAPER;
        const y = cy + (j / 4) * hy;
        all++;
        for (let t = 0; t < pos.count; t += 3) {
          const p = [0, 1, 2].map((k) => [pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k)] as const);
          if (p.some((q) => q[2] < cz + hz * GLASS_TAPER * 0.8 || q[2] > cz + hz * 1.02)) continue;
          const side = (a: readonly number[], b: readonly number[]): number =>
            (b[0]! - a[0]!) * (y - a[1]!) - (b[1]! - a[1]!) * (x - a[0]!);
          const s = [side(p[0]!, p[1]!), side(p[1]!, p[2]!), side(p[2]!, p[0]!)];
          if (s.every((v) => v > 0)) {
            covered++;
            break;
          }
        }
      }
    return covered / all;
  };

  it('is one you can see through while it waits, and sooty with no candle in it', () => {
    for (const id of ['lantern', 'hanging-lantern', 'lamp-post', 'gas-lamp', 'old-town-lantern']) {
      const s = SUPPLIED.find((p) => p.id === id)!;
      const [f] = s.kit.anchors!({ params: s.params }).flames!;
      const waiting = paned(build(s, { flame: 'off' }), f!);
      // The strokes of the sky on it, and no more.
      expect(waiting, id).toBeGreaterThan(0);
      expect(waiting, id).toBeLessThan(0.35);
      expect(paned(build(s, { rest: 'unlit' }), f!), id).toBeGreaterThan(0.9);
    }
  });

  it('lights a lamp with a flame inside a unit box of glow 3, brightest at the flame', () => {
    const g = lampFlameGeometry();
    g.computeBoundingBox();
    const [lo, hi] = [g.boundingBox!.min.toArray(), g.boundingBox!.max.toArray()];
    for (let k = 0; k < 3; k++) {
      expect(lo[k]).toBeGreaterThanOrEqual(-0.5 - 1e-6);
      expect(hi[k]).toBeLessThanOrEqual(0.5 + 1e-6);
      expect(hi[k]! - lo[k]!).toBeGreaterThan(0.94);
    }
    const glow = g.getAttribute('glow');
    const pos = g.getAttribute('position');
    const dims: { r: number; dim: number }[] = [];
    for (let i = 0; i < glow.count; i++) {
      const l = readLampGlow(glow.getX(i))!;
      expect(l.base).toBe(LAMP_LIT_GLOW);
      // The shell, for when the lamp is far off, is the glass from outside and nothing else.
      if (l.shell) {
        expect(Math.max(Math.abs(pos.getX(i)), Math.abs(pos.getZ(i))) > 0.39 || pos.getY(i) > 0.49).toBe(
          true,
        );
        continue;
      }
      expect(l.dim).not.toBeNull();
      dims.push({ r: Math.hypot(pos.getX(i), pos.getZ(i)), dim: l.dim! });
    }
    // The flame itself stands clear of the glass and burns whole; nothing on the glass does.
    expect(dims.some((d) => d.r < 0.2 && d.dim < 0.02)).toBe(true);
    expect(dims.filter((d) => d.r > 0.3).every((d) => d.dim > 0.3)).toBe(true);
    // A pane is brightest behind the flame and all but dark in its corners.
    const corner = dims.filter((d) => d.r > 0.52).map((d) => d.dim);
    const middle = dims.filter((d) => d.r > 0.36 && d.r < 0.45).map((d) => d.dim);
    expect(Math.min(...corner)).toBeGreaterThan(0.55);
    expect(Math.min(...middle)).toBeLessThan(0.7);
  });

  it("writes a flame's light after the point of its glow: a candle 0, gas 0.2, electric 0.4", () => {
    expect(LIGHT_GLOW).toEqual({ old: 0, steam: 0.2, bright: 0.4 });
    expect(lampGlassGlow()).toBe(2);
    expect(lampGlassGlow({ params: { light: 'steam' } })).toBeCloseTo(2.2);
    expect(lampGlassGlow({ params: { light: 'bright' } })).toBeCloseTo(2.4);
    // A kit's own light (a gas lamp's) holds unless the build asks for another.
    expect(lampGlassGlow(undefined, 'steam')).toBeCloseTo(2.2);
    expect(lampGlassGlow({ params: { light: 'old' } }, 'steam')).toBe(2);
    expect(lightOf({ params: { light: 'neon' } })).toBe('old');
    // An unlit lamp, or one the client lights, carries no glow whatever its light.
    expect(lampGlassGlow({ params: { light: 'steam', flame: 'off' } })).toBe(0);
    expect(lampGlassGlow({ params: { light: 'steam', rest: 'unlit' } })).toBe(0);
    for (const light of ['old', 'steam', 'bright'] as const) {
      const glow = lampFlameGeometry(light).getAttribute('glow');
      for (let i = 0; i < glow.count; i++) {
        expect(readLampGlow(glow.getX(i))).toMatchObject({ base: LAMP_LIT_GLOW, light });
        // What the kit material reads back: the light's index, whole, from a 32-bit float.
        expect(Math.floor((glow.getX(i) % 1) * 5 + 0.5)).toBe(['old', 'steam', 'bright'].indexOf(light));
      }
    }
  });

  it("lights the street's lamp posts in the light they are built for", () => {
    for (const id of ['lamp-post', 'lantern', 'hanging-lantern', 'street-lamp']) {
      const kit = kitById.get(id);
      if (!kit) continue;
      const flames = (light?: string): number[] => {
        const glow = kit.build(light ? { params: { light } } : {}).getAttribute('glow');
        const out = new Set<number>();
        for (let i = 0; i < glow.count; i++) {
          const l = readLampGlow(glow.getX(i));
          if (l) out.add(l.base + LIGHT_GLOW[l.light]);
        }
        return [...out];
      };
      expect(flames(), id).toEqual([2]);
      expect(flames('steam'), id).toEqual([2.2]);
    }
  });

  it('gives the lamplighter a pole whose light rises toward upright as he reaches', () => {
    const g = extraGeometry('pole');
    expect(g.getAttribute('position').count).toBeGreaterThan(0);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeGreaterThan(POLE_TIP[1]);
    expect(POLE_REACH).toBeLessThan(POLE_CARRY);
  });
});
