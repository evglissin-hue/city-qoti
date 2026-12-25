import { SURFACE } from '@qoti/art';
import type { BuildingView } from '@qoti/sim';
import {
  Matrix4,
  PerspectiveCamera,
  ShaderLib,
  UniformsUtils,
  Vector3,
  type MeshLambertMaterial,
} from 'three';
import { describe, expect, it } from 'vitest';
import type { BlankWall } from './blankWalls';
import { createWorldEnv } from './env';
import {
  inksFor,
  pagesOf,
  SIGN_ASPECT,
  signGeometry,
  signsOn,
  WALL_SIGNS,
  WallSigns,
  wallsLent,
  type WallOffer,
} from './wallSigns';

const building = (id: number, def: string, more: Partial<BuildingView> = {}): BuildingView =>
  ({ id, def, x: 0, z: 0, rot: 0, stage: 'built', ...more }) as BuildingView;
const wall = (nx: number, nz: number, width = 1.9, height = 0.7): BlankWall => ({
  nx,
  nz,
  x: nx,
  y: 0.5,
  z: nz,
  width,
  height,
  surface: SURFACE.brick,
  color: [0.4, 0.15, 0.1],
});
const offer = (walls: BlankWall[], most = 1, x = 10): WallOffer => ({
  walls,
  most,
  matrix: new Matrix4().makeTranslation(x, 0.7, 10),
});
const wide = (): number => 6;

describe('the order book', () => {
  it('says each thing once, briefly, with no dash too long', () => {
    expect(new Set(WALL_SIGNS.map((s) => s.big)).size).toBe(WALL_SIGNS.length);
    for (const s of WALL_SIGNS) {
      expect(s.big).toBe(s.big.toUpperCase());
      expect(s.big.length, s.big).toBeLessThanOrEqual(16);
      expect(s.small.length, s.small).toBeLessThanOrEqual(24);
      expect(`${s.big} ${s.small}`).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('gives the next page to whoever builds next, and moves nobody already on one', () => {
    const town = [building(7, 'corner-shop'), building(3, 'tavern'), building(5, 'cottage')];
    const pages = pagesOf(town);
    expect(pages).toEqual(
      new Map([
        [3, 0],
        [7, 1],
      ]),
    );
    const grown = pagesOf([...town, building(12, 'tavern'), building(15, 'corner-shop')]);
    expect(grown.get(3)).toBe(0);
    expect(grown.get(7)).toBe(1);
    // (The shop has two walls to lend, so two pages.)
    expect(grown.get(12)).toBe(3);
    expect(grown.get(15)).toBe(4);
  });

  it('asks no cottage, nothing half built, and nobody who has chosen a color', () => {
    expect(wallsLent(building(1, 'cottage'))).toBe(0);
    expect(wallsLent(building(1, 'corner-shop'))).toBe(2);
    expect(wallsLent(building(1, 'corner-shop', { stage: 'construction' } as never))).toBe(0);
    expect(wallsLent(building(1, 'corner-shop', { custom: { wall: 'cream' } }))).toBe(0);
    expect(wallsLent(building(1, 'corner-shop', { custom: { sign: 'Ours' } }))).toBe(2);
    const homes = Array.from({ length: 200 }, (_, i) => wallsLent(building(i + 1, 'townhouse')));
    const lent = homes.filter((n) => n > 0).length;
    expect(lent).toBeGreaterThan(25);
    expect(lent).toBeLessThan(80);
  });
});

describe('the signs on the walls', () => {
  it('go where one can stand back to read them', () => {
    const offers = new Map([[4, offer([wall(1, 0), wall(-1, 0), wall(0, -1)])]]);
    const pages = new Map([[4, 2]]);
    // To the east a neighbor's wall, close by; to the west a street; behind, the green.
    const room = (_: number, __: Vector3, out: Vector3): number => (out.x > 0.5 ? 1 : out.x < -0.5 ? 2.5 : 6);
    const [sign, ...rest] = signsOn(offers, pages, room);
    expect(rest).toEqual([]);
    expect(sign!.normal.z).toBeCloseTo(-1);
    expect(sign!.sign).toBe(2);
    expect(signsOn(offers, pages, () => 1)).toEqual([]);
  });

  it('fit the wall with bare wall all round, and are drawn out no more than a little', () => {
    for (const [w, h] of [
      [1.9, 0.7],
      [1.14, 0.54],
      [3, 2.4],
      [1.2, 1.8],
    ] as const) {
      const [s] = signsOn(new Map([[1, offer([wall(0, -1, w, h)])]]), new Map([[1, 0]]), wide);
      expect(s!.width).toBeLessThan(w);
      expect(s!.height).toBeLessThan(h);
      expect(s!.width / s!.height).toBeGreaterThanOrEqual(SIGN_ASPECT - 1e-6);
      expect(s!.width / s!.height).toBeLessThanOrEqual(SIGN_ASPECT * 1.25);
    }
  });

  it('are never the same twice while there are pages left', () => {
    const offers = new Map<number, WallOffer>();
    const town: BuildingView[] = [];
    for (let i = 1; i <= WALL_SIGNS.length / 2; i++) {
      town.push(building(i, 'corner-shop'));
      offers.set(i, offer([wall(1, 0), wall(-1, 0), wall(0, -1)], 2, i * 5));
    }
    const signs = signsOn(offers, pagesOf(town), wide);
    expect(signs).toHaveLength(WALL_SIGNS.length);
    expect(new Set(signs.map((s) => s.sign)).size).toBe(WALL_SIGNS.length);
  });

  it('are light on a dark wall and dark on a light one', () => {
    const plain = WALL_SIGNS.find((s) => !s.panel)!;
    const panel = WALL_SIGNS.find((s) => s.panel)!;
    const brick: [number, number, number] = [0.4, 0.15, 0.1];
    const plaster: [number, number, number] = [0.8, 0.76, 0.62];
    for (let id = 1; id < 40; id++) {
      expect(inksFor(id, plain, brick)).not.toBe(inksFor(id, plain, plaster));
      expect(inksFor(id, panel, brick)).toBe(inksFor(id, panel, plaster));
    }
  });

  it('are quads a hair off the wall, facing out, with the wall under the paint', () => {
    const signs = signsOn(new Map([[1, offer([wall(0, -1)])]]), new Map([[1, 4]]), wide);
    const g = signGeometry(signs);
    const p = g.getAttribute('position');
    expect(p.count).toBe(4);
    expect(g.index!.count).toBe(6);
    for (let i = 0; i < 4; i++) {
      expect(p.getZ(i)).toBeLessThan(9);
      expect(p.getZ(i)).toBeGreaterThan(8.98);
      expect(g.getAttribute('surface').getX(i)).toBe(SURFACE.brick);
      // The height over the wall's own foot, for the damp and the lamps.
      expect(g.getAttribute('aSignAt').getZ(i)).toBeCloseTo(p.getY(i) - 0.7, 5);
      for (const u of [g.getAttribute('aSign').getX(i), g.getAttribute('aSign').getY(i)]) {
        expect(u).toBeGreaterThanOrEqual(0);
        expect(u).toBeLessThanOrEqual(1);
      }
    }
    // Seen from in front it runs counterclockwise.
    const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, g.index!.getX(k)));
    const out = b!.clone().sub(a!).cross(c!.clone().sub(a!)).normalize();
    expect(out.z).toBeCloseTo(-1, 4);
  });

  it('are painted on the material of the walls themselves', () => {
    const signs = new WallSigns(createWorldEnv(new PerspectiveCamera()), () => {});
    const m = signs.mesh.material as MeshLambertMaterial;
    const shader = {
      uniforms: UniformsUtils.clone(ShaderLib.lambert.uniforms),
      vertexShader: ShaderLib.lambert.vertexShader,
      fragmentShader: ShaderLib.lambert.fragmentShader,
    };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain('vQUp = aSignAt.z;');
    expect(shader.vertexShader).not.toContain('vQUp = transformed.y;');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = qKitSurface(qWallSign(diffuseColor.rgb));');
    expect(shader.fragmentShader.indexOf('vec3 qWallSign(')).toBeLessThan(
      shader.fragmentShader.indexOf('vec3 qKitSurface('),
    );
    expect(signs.mesh.visible).toBe(false);
    signs.town([building(1, 'corner-shop')]);
    signs.set(1, [wall(0, -1)], 2, new Matrix4());
    expect(signs.flush(wide)).toBe(true);
    expect(signs.mesh.visible).toBe(true);
    // Nothing changed: nothing is drawn again.
    expect(signs.flush(wide)).toBe(false);
    signs.town([building(1, 'corner-shop')]);
    expect(signs.flush(wide)).toBe(false);
    signs.delete(1);
    expect(signs.flush(wide)).toBe(true);
    expect(signs.mesh.visible).toBe(false);
    signs.dispose();
  });
});
