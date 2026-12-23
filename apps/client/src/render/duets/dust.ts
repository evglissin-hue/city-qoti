// Dust, where something heavy came down or up: a handful of soft puffs that swell, drift and thin out. One
// instanced draw, gone when the last has settled.
import {
  DynamicDrawUsage,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { hash2 } from '../coords';

const MOST = 36;
const LASTS = 1.5;

interface Puff {
  at: Vector3;
  v: Vector3;
  size: number;
  age: number;
  lasts: number;
}

const m = new Matrix4();
const q = new Quaternion();
const s = new Vector3();

export class Dust {
  private readonly puffs: Puff[] = [];
  private readonly mesh: InstancedMesh;
  private n = 0;

  constructor(parent: Object3D, hex = 0xe4d2ae) {
    const material = new MeshLambertMaterial({
      color: hex,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.mesh = new InstancedMesh(new IcosahedronGeometry(1, 1), material, MOST);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.userData.noCast = true;
    parent.add(this.mesh);
  }

  /** A burst of `count` round (x, y, z), `force` how hard it came down (1 a good thump). */
  burst(x: number, y: number, z: number, count: number, force: number, wide = 0.12): void {
    for (let i = 0; i < count && this.puffs.length < MOST; i++) {
      const k = this.n++;
      const a = hash2(k, 3) * Math.PI * 2;
      const r = 0.25 + hash2(k, 5) * 0.75;
      this.puffs.push({
        at: new Vector3(x + Math.cos(a) * wide * r, y + 0.02, z + Math.sin(a) * wide * r),
        v: new Vector3(
          Math.cos(a) * 0.42 * r * force,
          0.1 + hash2(k, 7) * 0.2 * force,
          Math.sin(a) * 0.42 * r * force,
        ),
        size: (0.045 + hash2(k, 11) * 0.06) * (0.7 + 0.5 * force),
        age: 0,
        lasts: LASTS * (0.6 + hash2(k, 13) * 0.6),
      });
    }
  }

  /** True while any of it hangs in the air. */
  step(dt: number): boolean {
    if (this.puffs.length === 0) {
      if (this.mesh.count) this.mesh.count = 0;
      return false;
    }
    let n = 0;
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dt;
      if (p.age >= p.lasts) {
        this.puffs.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-dt * 2.6);
      p.v.multiplyScalar(drag);
      p.at.addScaledVector(p.v, dt);
      const u = p.age / p.lasts;
      // Swells fast, then thins to nothing: the material's one opacity is shared, so it shrinks away.
      const size = p.size * (0.4 + 1.5 * Math.sqrt(u)) * (1 - u * u);
      m.compose(p.at, q, s.setScalar(Math.max(0.0001, size)));
      this.mesh.setMatrixAt(n++, m);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    return true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
    this.mesh.dispose();
  }
}
