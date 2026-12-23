// What the things that take two are done with (?scene=duets): the marks left lying at each spot, each
// frame on its bed with the sheer legs over it, and the plates. Params: `row` (marks, frames, plates),
// `lean` (degrees the frames lie back, 0 to 82).
import {
  bentBed,
  bentGeometry,
  bentOf,
  type BentKind,
  boughGeometry,
  kitById,
  PLAQUE_FACES,
  ropeCoil,
  ropePeg,
  shearsGeometry,
  taperCrock,
  taperGeometry,
} from '@qoti/art';
import { type BufferGeometry, Group, Mesh, type Material } from 'three';

const FRAMES: readonly BentKind[] = ['posts', 'truss', 'mast', 'barn'];

export function buildDuets(
  q: URLSearchParams,
  material: Material,
  seed: number,
): { group: Group; wide: number } {
  const group = new Group();
  const row = q.get('row') ?? 'marks';
  const put = (g: BufferGeometry, x: number, z = 0): Mesh => {
    const mesh = new Mesh(g, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, 0, z);
    group.add(mesh);
    return mesh;
  };
  if (row === 'frames') {
    const lean = (Number(q.get('lean') ?? 40) * Math.PI) / 180;
    let x = 0;
    for (const kind of FRAMES) {
      const { w, peak } = bentOf(kind);
      x += w / 2 + 0.4;
      const frame = put(bentGeometry(kind, seed), x);
      frame.rotation.x = -lean;
      put(bentBed(kind, seed), x);
      put(shearsGeometry(kind, seed), x);
      const bough = put(boughGeometry(seed), x);
      bough.position.set(x, peak[1] * Math.cos(lean), -peak[1] * Math.sin(lean));
      x += w / 2 + 0.4;
    }
    for (const c of group.children) c.position.x -= x / 2;
    return { group, wide: x };
  }
  const pieces =
    row === 'plates'
      ? Object.keys(PLAQUE_FACES).map((id) => kitById.get(id)!.build({ seed }))
      : [ropePeg(seed), ropeCoil(4, seed), taperCrock(seed), taperGeometry(0.15).translate(0, 0.05, 0)];
  pieces.forEach((g, i) => put(g, (i - (pieces.length - 1) / 2) * 0.6));
  return { group, wide: pieces.length * 0.6 };
}
