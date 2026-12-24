import { kitById, lightStake, mergeFlat } from '@qoti/art';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from 'three';
import { WATER_Y } from '../river';
import { groundY } from '../surface';
import { Flat } from '../wildsMarks';
import { signsOf, type Sign, type Signs } from '../wildsSigns';
import type { LayerContext, RenderLayer } from './types';

/**
 * What the river, the wood and the hill have marked out for midwinter (docs/spec/23-two-at-the-table.md, 7),
 * on the ground where it will happen: `wildsSigns.ts` says where each mark is, `wildsMarks.ts` draws what lies
 * flat, and this stands the rest on it. Static: one mesh of light and shade for all three and one of what
 * grows, built again when what they mean to do changes and drawn into the still frame, so an autumn full of
 * signs costs a resting town nothing. What stands in the river is a layer of its own beside it: the water is
 * drawn after the still frame, and would lie over it.
 */

/** The kit of each thing that stands, and what it is built with (autumn, by the bank's own calendar). */
const KITS: Readonly<
  Record<Exclude<Sign['kind'], 'stake'>, readonly [kit: string, params?: Record<string, number>]>
> = {
  chips: ['stone-chips'],
  fern: ['bank-fern', { season: 2 }],
  fungus: ['honey-fungus'],
  rush: ['bank-grass', { season: 2 }],
  seedling: ['seedling'],
  shoot: ['bramble-shoot'],
};

const UP = new Vector3(0, 1, 0);

export function wildsLayer(): RenderLayer {
  return { ...marks(false), id: 'wilds', shadowless: true };
}

/** The marks that float. It moves nothing and asks for no frame; it is only drawn when the water is. */
export function wildsAfloatLayer(): RenderLayer {
  return { ...marks(true), id: 'wilds-afloat', motion: 'moving' };
}

function marks(afloat: boolean): Omit<RenderLayer, 'id'> {
  let ctx: LayerContext | null = null;
  let seen: unknown;
  let key = '';
  let shown: Mesh[] = [];
  const lightMat = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const at = new Vector3();
  const size = new Vector3();

  function clear(): void {
    for (const mesh of shown) {
      ctx?.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    shown = [];
  }

  /** Every light on the ground, and every shade, in one geometry. */
  function lights(
    signs: readonly Signs[],
    y: (x: number, z: number) => number,
    across: number,
  ): BufferGeometry | null {
    const flat = new Flat(y);
    const shapes = new Map<number, BufferGeometry>();
    for (const s of signs) {
      flat.signs(s, across);
      for (const m of s.marks) {
        if (m.kind !== 'stake') continue;
        let g = shapes.get(m.seed);
        if (!g) shapes.set(m.seed, (g = lightStake(m.seed + 1)));
        const wide = 0.8 + m.scale * 0.3;
        matrix.compose(
          at.set(m.x, y(m.x, m.z) - 0.02, m.z),
          turn.setFromAxisAngle(UP, m.turn),
          size.set(wide, m.scale, wide),
        );
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          at.fromBufferAttribute(p, i).applyMatrix4(matrix);
          flat.pos.push(at.x, at.y, at.z);
        }
        flat.col.push(...(g.getAttribute('color').array as Float32Array));
      }
    }
    for (const g of shapes.values()) g.dispose();
    if (flat.pos.length === 0) return null;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(flat.pos, 3));
    g.setAttribute('color', new Float32BufferAttribute(flat.col, 4));
    return g;
  }

  /** Everything that grows there, or has been pushed up, in another. */
  function growing(signs: readonly Signs[], y: (x: number, z: number) => number): BufferGeometry | null {
    const shapes = new Map<string, BufferGeometry>();
    const parts: BufferGeometry[] = [];
    for (const s of signs)
      for (const m of s.marks) {
        if (m.kind === 'stake') continue;
        const [id, params] = KITS[m.kind];
        const k = `${id}:${m.seed}`;
        let g = shapes.get(k);
        if (!g) shapes.set(k, (g = kitById.get(id)!.build({ seed: 81 + m.seed * 7, params })));
        matrix.compose(
          at.set(m.x, y(m.x, m.z), m.z),
          turn.setFromAxisAngle(UP, m.turn),
          size.setScalar(m.scale),
        );
        parts.push(g.clone().applyMatrix4(matrix));
      }
    if (parts.length === 0) return null;
    const out = mergeFlat(parts);
    for (const g of [...shapes.values(), ...parts]) g.dispose();
    return out;
  }

  function show(g: BufferGeometry | null, material: Mesh['material'], order = 0): void {
    if (!g || !ctx) return;
    g.computeBoundingSphere();
    const mesh = new Mesh(g, material);
    mesh.castShadow = false;
    mesh.userData.qotiShadows = false;
    mesh.renderOrder = order;
    ctx.scene.add(mesh);
    shown.push(mesh);
  }

  function rebuild(force = false): void {
    if (!ctx) return;
    const { mirror } = ctx;
    const view = mirror.wilds.peek();
    if (view === seen && !force) return;
    seen = view;
    const moves = view?.moves ?? [];
    const k = moves.map((m) => `${m.turn}:${m.tile}:${m.standing}`).join('|');
    if (k === key && !force) return;
    key = k;
    clear();
    // (Over the river a light lies on the water, not on its bed.)
    const y = (x: number, z: number): number => {
      const g = groundY(mirror, x, z);
      return mirror.water(Math.floor(x), Math.floor(z)) ? Math.max(g, WATER_Y) : g;
    };
    const signs = moves.map((m) => signsOf(mirror, m)).filter((s) => !!s.afloat === afloat);
    show(growing(signs, y), ctx.material);
    show(lights(signs, y, mirror.size), lightMat, 3);
    ctx.invalidate();
  }

  return {
    init(c) {
      ctx = c;
      rebuild(true);
    },
    update(change) {
      rebuild(change.full);
    },
    dispose() {
      clear();
      lightMat.dispose();
    },
  };
}
