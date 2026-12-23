// Shafts of light in a wood's clearings, while the air has them to give (the golden hour and a little at
// dawn, `AIR`): each a long soft card from the ground up along the way to the sun, turned about that line to
// face the eye, laid over the picture as light. The nearest few dozen, in one draw, and none past the
// trees' near half. They stand still, like everything in a wood, so the still frame holds.
import {
  AdditiveBlending,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  type PerspectiveCamera,
  type Scene,
} from 'three';
import type { WorldEnv } from './env';
import { AIR } from './lighting';

/** Shafts drawn at most, and how far from the eye the last of them has faded (tiles, at Medium). */
export const SHAFTS_MAX = 40;
export const SHAFT_REACH = 46;
/** Numbers a shaft is kept as: the ground it falls on, and a lot of its own (0 to 1). */
export const SHAFT_FLOATS = 4;

/** The nearest `SHAFTS_MAX` of some shafts within `reach` of a point, nearest first, into `out`; their count. */
export function nearestShafts(
  chunks: Iterable<readonly number[]>,
  x: number,
  y: number,
  z: number,
  reach: number,
  out: Float32Array,
): number {
  const near: { d: number; at: readonly number[]; o: number }[] = [];
  for (const at of chunks)
    for (let o = 0; o < at.length; o += SHAFT_FLOATS) {
      const d = Math.hypot(at[o]! - x, at[o + 1]! - y, at[o + 2]! - z);
      if (d < reach) near.push({ d, at, o });
    }
  near.sort((a, b) => a.d - b.d);
  const n = Math.min(SHAFTS_MAX, near.length);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < SHAFT_FLOATS; k++) out[i * SHAFT_FLOATS + k] = near[i]!.at[near[i]!.o + k]!;
  return n;
}

export class WoodShafts {
  private readonly geometry = new InstancedBufferGeometry();
  private readonly material: ShaderMaterial;
  private readonly mesh: Mesh;
  private readonly at = new InstancedBufferAttribute(
    new Float32Array(SHAFTS_MAX * SHAFT_FLOATS),
    SHAFT_FLOATS,
  );
  private readonly chunks = new Map<number, readonly number[]>();
  private stale = true;
  private last = [Infinity, 0, 0];

  constructor(
    private readonly scene: Scene,
    private readonly env: WorldEnv,
  ) {
    // Across (-1 to 1) and up the shaft (0 to 1).
    const quad = [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0];
    this.geometry.setAttribute('position', new Float32BufferAttribute(quad, 3));
    this.geometry.setAttribute('aAt', this.at);
    this.geometry.instanceCount = 0;
    this.material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: {
        uAir: AIR,
        uSunWay: env.sunDir,
        uSunColor: env.sunColor,
        uReach: { value: SHAFT_REACH },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aAt;
        uniform vec3 uSunWay;
        uniform float uReach;
        varying vec2 vQAt;
        varying float vQLot;
        varying float vQNear;
        void main() {
          vec3 sun = normalize(uSunWay);
          // From the floor to the wood's roof, however low the sun; the lower it is the longer the shaft.
          vec3 p = aAt.xyz + sun * position.y * 2.6 / max(sun.y, 0.32);
          vec3 across = cross(sun, normalize(cameraPosition - p));
          p += across / max(length(across), 0.001) * position.x * (0.13 + 0.2 * aAt.w);
          vQAt = position.xy;
          vQLot = aAt.w;
          vQNear = 1.0 - smoothstep(uReach * 0.6, uReach, distance(cameraPosition, aAt.xyz));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec4 uAir;
        uniform vec3 uSunColor;
        varying vec2 vQAt;
        varying float vQLot;
        varying float vQNear;
        void main() {
          float edge = 1.0 - vQAt.x * vQAt.x;
          // Soft at both ends, brightest low down, and streaked by the leaves it came through.
          float along = smoothstep(0.0, 0.16, vQAt.y) * (1.0 - smoothstep(0.3, 1.0, vQAt.y));
          float streak = 0.72 + 0.28 * sin(vQAt.x * (5.0 + 4.0 * vQLot) + vQLot * 40.0);
          float k = edge * edge * along * streak * vQNear * uAir.y;
          gl_FragColor = vec4(uSunColor * k * 0.075, 1.0);
        }`,
    });
    this.mesh = new Mesh(this.geometry, this.material);
    this.mesh.name = 'wood-shafts';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.userData.qotiShadows = false;
    scene.add(this.mesh);
  }

  /** The shafts of one chunk of the map (`SHAFT_FLOATS` numbers each). */
  setChunk(index: number, at: readonly number[]): void {
    if (at.length) this.chunks.set(index, at);
    else if (!this.chunks.delete(index)) return;
    this.stale = true;
  }

  /** Follows the eye; true when what is drawn has changed. */
  update(camera: PerspectiveCamera): boolean {
    const reach = SHAFT_REACH * (this.env.detailDistance / 80);
    const was = this.mesh.visible;
    if (AIR.value.y <= 0 || this.chunks.size === 0) {
      this.mesh.visible = false;
      this.stale = true;
      return was;
    }
    const { x, y, z } = camera.position;
    const moved = Math.hypot(x - this.last[0]!, y - this.last[1]!, z - this.last[2]!) > 1.5;
    if (!this.stale && !moved) return false;
    this.stale = false;
    this.last = [x, y, z];
    this.material.uniforms.uReach!.value = reach;
    const n = nearestShafts(this.chunks.values(), x, y, z, reach, this.at.array as Float32Array);
    this.at.needsUpdate = true;
    this.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
    return was || n > 0;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
