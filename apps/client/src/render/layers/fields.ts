import { stookGeometry, stubbleTileGeometry, wheatTileGeometry } from '@qoti/art';
import { MAP_SIZE, Terrain } from '@qoti/sim';
import { Matrix4, MeshStandardMaterial, PerspectiveCamera, type BufferGeometry } from 'three';
import type { Mirror } from '../../state/mirror';
import { hash2 } from '../coords';
import { createWorldEnv, type WorldEnv } from '../env';
import { fieldRowsAlongX } from '../ground';
import { InstanceSets } from '../instances';
import { groundY } from '../surface';
import { WIND_GLSL, windUniforms } from '../wind';
import type { LayerContext, RenderLayer } from './types';

/**
 * Wheat fields (C3D): every tile a farmhouse tends (`fieldOwner`) grows wheat by its `crop` value,
 * from sprouts to golden ears. One instanced mesh per growth stage.
 *
 * P5C: the crop has body. The tiles are blades and ears (`kits/fields.ts`) turned to stand on the
 * ridges the ground paints (`fieldRowsAlongX`), on a material of their own that bends them with the
 * one wind (`render/wind.ts`), so a gust rolls over the wheat as it does over the meadow. Between
 * the harvest and the plough (a bare tile in autumn and winter) a tile shows stubble, and about one
 * tile in six a stook. The clock is `env.staticTime`, which holds still at rest, so the layer stays
 * static: a resting view draws no wheat frames.
 */

/** A bare tile is stubble from autumn until the spring plough. */
export function isStubbleSeason(season: number): boolean {
  return season >= 2;
}

/** One stubble tile in this many carries a stook. */
export const STOOK_EVERY = 6;

export type FieldKey = 'wheat:0' | 'wheat:1' | 'wheat:2' | 'wheat:3' | 'stubble' | 'stook';

export interface FieldInstance {
  key: FieldKey;
  x: number;
  z: number;
  /** Rows along x (as built) or turned a quarter to run along z. */
  alongX: boolean;
}

/**
 * What stands on the tended tiles: pure, from the map and the shown season (the same on both seats).
 * Nothing stands on a tile that is not a field any more (a road or a building took it).
 */
export function fieldInstances(layers: Mirror['layers'], season: number): FieldInstance[] {
  const out: FieldInstance[] = [];
  const owner = layers.fieldOwner;
  const crop = layers.crop;
  if (!owner || !crop) return out;
  const stubble = isStubbleSeason(season);
  for (let i = 0; i < owner.length; i++) {
    if (!owner[i] || layers.road[i] || layers.occupant[i] || layers.water[i]) continue;
    const x = i % MAP_SIZE;
    const z = Math.floor(i / MAP_SIZE);
    const alongX = layers.terrain[i] === Terrain.field ? fieldRowsAlongX(layers.terrain, x, z) : true;
    const stage = Math.min(3, Math.floor((crop[i] ?? 0) / 64));
    if (stage === 0 && (crop[i] ?? 0) === 0 && stubble) {
      out.push({ key: 'stubble', x, z, alongX });
      if (hash2(x, z, 610) < 1 / STOOK_EVERY) out.push({ key: 'stook', x, z, alongX });
    } else {
      out.push({ key: `wheat:${stage}` as FieldKey, x, z, alongX });
    }
  }
  return out;
}

/**
 * The crop's material: vertex colors, matte, and a bend with the one wind by a blade's own height
 * (nothing moves at the foot). A little snow sits on what stands in winter.
 */
export function createCropMaterial(env: WorldEnv): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.94, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: env.staticTime,
      uSnow: env.snow,
      uStorm: env.storm,
      ...windUniforms(env),
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        [
          '#include <common>',
          'uniform float uTime;',
          'uniform float uStorm;',
          'varying float vQTall;',
          WIND_GLSL,
        ].join('\n'),
      )
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '#ifdef USE_INSTANCING',
          'mat4 qModel = modelMatrix * instanceMatrix;',
          '#else',
          'mat4 qModel = modelMatrix;',
          '#endif',
          '{',
          '  float qTall = clamp(position.y / 0.34, 0.0, 1.0);',
          '  vQTall = qTall;',
          '  float qw = qTall * qTall;',
          '  vec2 qAt = (qModel * vec4(position, 1.0)).xz;',
          '  float qBlow = 1.0 + uStorm * 1.4;',
          // The crop leans downwind as a gust passes and stands again in the lull, with a small
          // rustle across the wind under it.
          // (qGust is 0 in a lull and on a still day, so the crop stands straight then.)
          '  float qLean = qGust(qAt, uTime) * 0.1 * qw * qBlow;',
          '  float qRustle = sin(uTime * 2.1 + qAt.x * 3.1 + qAt.y * 2.3) * 0.012 * qw * qBlow;',
          '  vec2 qPush = uWindDir * qLean + vec2(-uWindDir.y, uWindDir.x) * qRustle;',
          // World push into the tile's own frame (a turn and a move, so the transpose undoes it).
          '  transformed += transpose(mat3(qModel)) * vec3(qPush.x, -0.35 * abs(qLean), qPush.y);',
          '}',
        ].join('\n'),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        ['#include <common>', 'uniform float uSnow;', 'varying float vQTall;'].join('\n'),
      )
      .replace(
        '#include <color_fragment>',
        [
          '#include <color_fragment>',
          'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), clamp(uSnow * 0.75 * smoothstep(0.05, 0.3, vQTall), 0.0, 0.8));',
        ].join('\n'),
      );
  };
  m.customProgramCacheKey = () => 'qoti-crop-p5c';
  return m;
}

const turn = new Matrix4();
const move = new Matrix4();

export function fieldsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let env: WorldEnv | null = null;
  let sets: InstanceSets | null = null;
  let material: MeshStandardMaterial | null = null;
  let season = -1;
  const geometries = new Map<string, BufferGeometry>();

  /** The Low preset (no meadow carpet) takes the cheap tiles. */
  let cheap = false;

  function geometry(key: string): BufferGeometry {
    const id = `${key}${cheap ? ':low' : ''}`;
    let g = geometries.get(id);
    if (!g) {
      g =
        key === 'stubble'
          ? stubbleTileGeometry()
          : key === 'stook'
            ? stookGeometry()
            : wheatTileGeometry(Number(key.slice(6)), cheap ? 'low' : 'high');
      geometries.set(id, g);
    }
    return g;
  }

  function rebuild(): void {
    if (!ctx || !sets || !env) return;
    const m = ctx.mirror;
    season = env.shown.season;
    const groups = new Map<string, Matrix4[]>();
    for (const f of fieldInstances(m.layers, season)) {
      const list = groups.get(f.key) ?? [];
      const y = groundY(m, f.x + 0.5, f.z + 0.5);
      const mat = new Matrix4();
      if (f.key === 'stook') {
        const sx = f.x + 0.3 + hash2(f.x, f.z, 611) * 0.4;
        const sz = f.z + 0.3 + hash2(f.x, f.z, 612) * 0.4;
        mat.makeRotationY(hash2(f.x, f.z, 613) * Math.PI * 2).setPosition(sx, groundY(m, sx, sz), sz);
      } else if (f.alongX) {
        mat.makeTranslation(f.x, y, f.z);
      } else {
        // A quarter turn about the tile's corner, then back into the tile: rows along z.
        mat.multiplyMatrices(move.makeTranslation(f.x, y, f.z + 1), turn.makeRotationY(Math.PI / 2));
      }
      list.push(mat);
      groups.set(f.key, list);
    }
    sets.set(groups);
    for (const o of ctx.scene.children) o.receiveShadow = true;
    ctx.invalidate();
  }

  return {
    id: 'fields',
    init(c) {
      ctx = c;
      env = c.env ?? createWorldEnv(new PerspectiveCamera());
      material = createCropMaterial(env);
      cheap = env.meadowCarpet === 0;
      sets = new InstanceSets(c.scene, material, geometry);
      rebuild();
    },
    update(change) {
      if (
        change.full ||
        change.rects.has('fieldOwner') ||
        change.rects.has('crop') ||
        change.rects.has('height') ||
        change.rects.has('terrain') ||
        change.rects.has('road') ||
        change.rects.has('occupant')
      ) {
        rebuild();
      }
    },
    frame() {
      // The stubble follows the shown season (a debug pin too): a rebuild when it turns.
      if (!env || !ctx || !material) return false;
      if (cheap !== (env.meadowCarpet === 0)) {
        // A quality change swaps the tiles: fresh meshes on the other geometry.
        cheap = env.meadowCarpet === 0;
        sets?.dispose();
        sets = new InstanceSets(ctx.scene, material, geometry);
        rebuild();
      } else if (isStubbleSeason(env.shown.season) !== isStubbleSeason(season)) rebuild();
      return false;
    },
    dispose() {
      sets?.dispose();
      material?.dispose();
      for (const g of geometries.values()) g.dispose();
    },
  };
}
