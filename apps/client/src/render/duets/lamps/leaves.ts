// The wind down a street, as anybody sees it: what it is carrying. A couple of leaves first, so that there is
// time to put a hand round something, and then the rest of them. One instanced draw, gone when they have.
import {
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three';
import { hash2 } from '../../coords';

const MOST = 40;
/** What is lying about to be blown, by season: petals, green leaves, all of the autumn, and a few dry ones. */
const COLORS: readonly (readonly number[])[] = [
  [0xf3c4cf, 0xf8dfe2, 0x9dbb62],
  [0x86a94f, 0x9dbb62, 0xc9b45c],
  [0xc9772e, 0xb0502a, 0xd9a441, 0x8d5a2f],
  [0x9c7c55, 0xb39a76, 0xe9eef2],
];

interface Leaf {
  at: Vector3;
  v: Vector3;
  spin: Vector3;
  turn: Vector3;
  size: number;
  age: number;
  lasts: number;
}

/** A leaf folded a little along its middle, a tile long. */
function leafGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  const p = [0, 0, -0.5, 0.26, 0.09, -0.08, 0.2, 0.07, 0.24, 0, 0, 0.5, -0.2, 0.07, 0.24, -0.26, 0.09, -0.08];
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 5, 3, 4, 5]);
  g.computeVertexNormals();
  return g;
}

const m = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const s = new Vector3();

export class Leaves {
  private readonly leaves: Leaf[] = [];
  private readonly mesh: InstancedMesh;
  private n = 0;

  constructor(parent: Object3D, season: number) {
    this.mesh = new InstancedMesh(leafGeometry(), new MeshLambertMaterial({ side: DoubleSide }), MOST);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    const list = COLORS[season] ?? COLORS[1]!;
    const c = new Color();
    for (let i = 0; i < MOST; i++) this.mesh.setColorAt(i, c.setHex(list[i % list.length]!));
    this.mesh.userData.noCast = true;
    parent.add(this.mesh);
  }

  /** `count` of them let go upwind of (x, z), over `wide` tiles across a wind that goes (dx, dz). */
  send(x: number, y: number, z: number, dx: number, dz: number, count: number, wide = 1.5): void {
    for (let i = 0; i < count && this.leaves.length < MOST; i++) {
      const k = this.n++;
      const r = (j: number): number => hash2(k, j, 83);
      const back = 1.4 + r(3) * 3.4;
      const side = (r(5) - 0.5) * 2 * wide;
      const speed = 3.1 + r(7) * 2.6;
      this.leaves.push({
        at: new Vector3(
          x - dx * back + dz * side,
          y + 0.03 + r(11) * r(11) * 1.05,
          z - dz * back - dx * side,
        ),
        v: new Vector3(dx * speed, 0.25 + r(13) * 0.7, dz * speed),
        spin: new Vector3((r(17) - 0.5) * 16, (r(19) - 0.5) * 9, (r(23) - 0.5) * 16),
        turn: new Vector3(r(29) * 6, r(31) * 6, r(37) * 6),
        size: 0.045 + r(41) * 0.035,
        age: -r(43) * 0.45,
        lasts: 1.3 + r(47) * 0.9,
      });
    }
  }

  step(dt: number, floor: number): void {
    let n = 0;
    for (let i = this.leaves.length - 1; i >= 0; i--) {
      const l = this.leaves[i]!;
      l.age += dt;
      if (l.age < 0) continue;
      if (l.age > l.lasts) {
        this.leaves.splice(i, 1);
        continue;
      }
      l.v.y -= 1.5 * dt;
      l.v.multiplyScalar(Math.exp(-dt * 0.55));
      l.at.addScaledVector(l.v, dt);
      if (l.at.y < floor + 0.015) {
        // Along the ground, tumbling.
        l.at.y = floor + 0.015;
        l.v.y = 0.35 * Math.abs(Math.sin(l.age * 21));
      }
      l.turn.addScaledVector(l.spin, dt);
      const u = l.age / l.lasts;
      const size = l.size * Math.min(1, l.age * 9) * (1 - Math.max(0, u - 0.75) * 4);
      m.compose(l.at, q.setFromEuler(e.set(l.turn.x, l.turn.y, l.turn.z)), s.setScalar(Math.max(1e-4, size)));
      this.mesh.setMatrixAt(n++, m);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshLambertMaterial).dispose();
    this.mesh.dispose();
  }
}
