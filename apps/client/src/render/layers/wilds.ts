import { lightStake } from '@qoti/art';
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
import type { Loop } from '../contour';
import { groundY } from '../surface';
import { signsOf, type Signs } from '../wildsSigns';
import type { LayerContext, RenderLayer } from './types';

/**
 * What the river, the wood and the hill have marked out for midwinter (docs/spec/23-two-at-the-table.md, 7),
 * on the ground where it will happen: `wildsSigns.ts` says where each mark stands, this draws them. Static:
 * one mesh of light for all three, built again when what they mean to do changes and drawn into the still
 * frame, so an autumn full of signs costs a resting town nothing.
 */

/** The half width of a line of light on the ground, and how far it lies over it. */
const LINE = 0.07;
const LIFT = 0.03;
/** How strong the line is, and the light over the ground that is to go. */
const LINE_LIGHT = 0.62;
const WASH_LIGHT = 0.13;
const PALE: readonly [number, number, number] = [0.8, 0.96, 1];

const UP = new Vector3(0, 1, 0);

type Ground = (x: number, z: number) => number;

/** A ribbon of light along a line on the ground, faded to nothing at its sides. */
function ribbon(line: Loop, y: Ground, pos: number[], col: number[]): void {
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i]!;
    const [bx, bz] = line[i + 1]!;
    const len = Math.hypot(bx - ax, bz - az) || 1;
    const nx = (-(bz - az) / len) * LINE;
    const nz = ((bx - ax) / len) * LINE;
    for (const side of [-1, 1]) {
      const a: [number, number][] = [
        [ax, az],
        [bx, bz],
        [bx + nx * side, bz + nz * side],
        [ax, az],
        [bx + nx * side, bz + nz * side],
        [ax + nx * side, az + nz * side],
      ];
      a.forEach(([x, z], k) => {
        pos.push(x, y(x, z) + LIFT, z);
        col.push(...PALE, k === 2 || k === 4 || k === 5 ? 0 : LINE_LIGHT);
      });
    }
  }
}

/** A breath of light over the tiles themselves, draped in quarters. */
function wash(tiles: readonly number[], size: number, y: Ground, pos: number[], col: number[]): void {
  for (const t of tiles) {
    const x0 = t % size;
    const z0 = Math.floor(t / size);
    for (let k = 0; k < 4; k++) {
      const x = x0 + (k & 1) * 0.5;
      const z = z0 + (k >> 1) * 0.5;
      for (const [u, v] of [
        [0, 0],
        [0, 0.5],
        [0.5, 0.5],
        [0, 0],
        [0.5, 0.5],
        [0.5, 0],
      ] as const) {
        pos.push(x + u, y(x + u, z + v) + LIFT * 0.8, z + v);
        col.push(...PALE, WASH_LIGHT);
      }
    }
  }
}

function lit(pos: number[], col: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  return g;
}

export function wildsLayer(): RenderLayer {
  let ctx: LayerContext | null = null;
  let seen: unknown;
  let key = '';
  let light: Mesh | null = null;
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
    if (!light) return;
    ctx?.scene.remove(light);
    light.geometry.dispose();
    light = null;
  }

  /** Every light on the ground in one geometry. */
  function lights(signs: readonly Signs[], y: Ground, tilesAcross: number): BufferGeometry | null {
    const pos: number[] = [];
    const col: number[] = [];
    const shapes = new Map<number, BufferGeometry>();
    for (const s of signs) {
      if (s.lines.length > 0) wash(s.tiles, tilesAcross, y, pos, col);
      for (const line of s.lines) ribbon(line, y, pos, col);
      for (const m of s.marks) {
        let g = shapes.get(m.seed);
        if (!g) shapes.set(m.seed, (g = lightStake(m.seed + 1)));
        turn.setFromAxisAngle(UP, m.seed * 1.3 + m.x);
        const wide = 0.8 + m.scale * 0.3;
        matrix.compose(at.set(m.x, y(m.x, m.z) - 0.02, m.z), turn, size.set(wide, m.scale, wide));
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          at.fromBufferAttribute(p, i).applyMatrix4(matrix);
          pos.push(at.x, at.y, at.z);
        }
        col.push(...(g.getAttribute('color').array as Float32Array));
      }
    }
    for (const g of shapes.values()) g.dispose();
    return pos.length > 0 ? lit(pos, col) : null;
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
    const y: Ground = (x, z) => groundY(mirror, x, z);
    const g = lights(
      moves.map((m) => signsOf(mirror, m)),
      y,
      mirror.size,
    );
    if (g) {
      g.computeBoundingSphere();
      light = new Mesh(g, lightMat);
      light.castShadow = false;
      light.userData.qotiShadows = false;
      light.renderOrder = 3;
      ctx.scene.add(light);
    }
    ctx.invalidate();
  }

  return {
    id: 'wilds',
    shadowless: true,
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
