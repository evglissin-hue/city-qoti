// A flame on the end of a taper, and the glow round one: two small drops of light, one in the other, bent by
// how the air goes past them, and a soft disc turned to whoever is looking. Light only: they cast nothing.
import type { V3 } from '@qoti/art';
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  type Camera,
  type Object3D,
  Vector2,
  Vector3,
} from 'three';

/** A drop, a tile high and standing on its own wick, for a lathe. */
const DROP: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.13, 0.04],
  [0.21, 0.16],
  [0.22, 0.29],
  [0.17, 0.47],
  [0.1, 0.67],
  [0.04, 0.86],
  [0, 1],
];

const m = new Matrix4();
const up = new Vector3();
const side = new Vector3();
const out = new Vector3();

let glowMap: CanvasTexture | null = null;

/** A soft round light on black, for adding to whatever is behind it. One for the page. */
export function glowTexture(): CanvasTexture {
  if (glowMap) return glowMap;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (g) {
    const r = g.createRadialGradient(64, 64, 1, 64, 64, 63);
    r.addColorStop(0, 'rgba(255,255,255,0.95)');
    r.addColorStop(0.1, 'rgba(255,236,196,0.55)');
    r.addColorStop(0.32, 'rgba(255,196,112,0.17)');
    r.addColorStop(1, 'rgba(255,160,70,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }
  glowMap = new CanvasTexture(c);
  return glowMap;
}

/** A disc of glow that always faces the camera. */
export class Glow {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;

  constructor(parent: Object3D, hex = 0xffd9a0) {
    const material = new MeshBasicMaterial({
      map: glowTexture(),
      color: hex,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new Mesh(new PlaneGeometry(1, 1), material);
    this.mesh.renderOrder = 4;
    this.mesh.userData.noCast = true;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  /** `size` tiles across, `bright` of its light. */
  show(camera: Camera, at: V3, size: number, bright: number): void {
    this.mesh.visible = size > 0.004 && bright > 0.004;
    if (!this.mesh.visible) return;
    this.mesh.position.set(...at);
    this.mesh.quaternion.copy(camera.quaternion);
    this.mesh.scale.setScalar(size);
    this.mesh.material.opacity = Math.min(1, bright);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export class Flame {
  private readonly root = new Group();
  private readonly outer: Mesh;
  private readonly inner: Mesh;
  private readonly glow: Glow;
  private clock = 0;

  constructor(
    parent: Object3D,
    private readonly seed: number,
  ) {
    const drop = (scale: number): LatheGeometry =>
      new LatheGeometry(
        DROP.map(([r, y]) => new Vector2(r * scale, y * scale)),
        9,
      );
    const lit = (hex: number, k: number, opacity: number): MeshBasicMaterial =>
      new MeshBasicMaterial({
        color: new Color(hex).multiplyScalar(k),
        transparent: true,
        opacity,
        depthWrite: false,
        fog: false,
      });
    this.outer = new Mesh(drop(1), lit(0xff9f3d, 1.35, 0.82));
    this.inner = new Mesh(drop(0.62), lit(0xfff0bf, 1.9, 1));
    this.outer.renderOrder = 5;
    this.inner.renderOrder = 6;
    for (const x of [this.outer, this.inner]) {
      x.userData.noCast = true;
      x.matrixAutoUpdate = false;
      x.frustumCulled = false;
      this.root.add(x);
    }
    this.glow = new Glow(parent);
    parent.add(this.root);
  }

  /** At `at` (the wick), `size` of a whole flame, leaning by `lean`, in the dark or not (`night`). */
  show(camera: Camera, at: V3, lean: V3, size: number, flare: number, night: number, dt: number): void {
    this.clock += dt;
    const t = this.clock + this.seed;
    const flick = 1 + Math.sin(t * 23) * 0.05 + Math.sin(t * 41 + 1.3) * 0.045 + Math.sin(t * 9.1) * 0.04;
    const tall = 0.082 * size * flick * (1 + flare * 0.9);
    const wide = 0.082 * Math.sqrt(size) * (1 + flare * 0.4);
    this.root.visible = size > 0.03;
    if (this.root.visible) {
      up.set(lean[0] + Math.sin(t * 13) * 0.05, 1, lean[2] + Math.cos(t * 11) * 0.05).normalize();
      side.set(1, 0, 0).addScaledVector(up, -up.x).normalize();
      out.crossVectors(side, up);
      m.makeBasis(
        side.clone().multiplyScalar(wide),
        up.clone().multiplyScalar(tall * (1 + 0.35 * Math.hypot(lean[0], lean[2]))),
        out.clone().multiplyScalar(wide),
      );
      m.setPosition(at[0], at[1] - 0.004, at[2]);
      this.outer.matrix.copy(m);
      this.inner.matrix.copy(m);
    }
    const middle: V3 = [at[0] + lean[0] * tall * 0.4, at[1] + tall * 0.42, at[2] + lean[2] * tall * 0.4];
    this.glow.show(
      camera,
      middle,
      (0.36 + 0.34 * night) * Math.sqrt(size) * flick * (1 + flare),
      size * (0.34 + 0.52 * night) + flare * 0.4,
    );
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const x of [this.outer, this.inner]) {
      x.geometry.dispose();
      (x.material as MeshBasicMaterial).dispose();
    }
    this.glow.dispose();
  }
}
