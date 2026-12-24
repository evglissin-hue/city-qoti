// What the things that take two are done with (?scene=duets): the marks left lying at each spot, each
// frame on its bed with the sheer legs over it, the bells in their frame, the oak and its hole, and the
// plates. Params: `row` (marks, frames, bells, oak, plates), `lean` (degrees the frames lie back, 0 to 82, and
// the oak to one side).
import {
  BELL_PIVOT,
  BELL_ROPES,
  bellFrame,
  bellGeometry,
  BELLS3,
  bentBed,
  bentGeometry,
  bentOf,
  type BentKind,
  boughGeometry,
  chalkRing,
  clapperGeometry,
  kitById,
  OAK_HEAP,
  oakFill,
  oakHeap,
  oakHole,
  oakRail,
  oakRoots,
  oakSapling,
  oakSpade,
  oakSpadeful,
  oakStake,
  PLAQUE_FACES,
  ropeCoil,
  ropePeg,
  sallyGeometry,
  shearsGeometry,
  SPADE_LONG,
  taperCrock,
  taperGeometry,
} from '@qoti/art';
import { type BufferGeometry, Group, Mesh, type Material, PerspectiveCamera } from 'three';
import { createWorldEnv } from '../../client/src/render/env';
import { createCrownDepthMaterial, createCrownMaterial } from '../../client/src/render/treeMaterial';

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
  if (row === 'bells') {
    put(bellFrame(seed), 0);
    for (const i of [0, 1, 2] as const) {
      const { x } = BELLS3[i]!;
      const turn = (i - 1) * 0.5;
      for (const g of [bellGeometry(i), clapperGeometry(i)]) {
        const m = put(g, x);
        m.position.y = BELL_PIVOT;
        m.rotation.x = turn;
      }
      for (const end of [-1, 1])
        put(sallyGeometry(i), end * BELL_ROPES.x, BELL_ROPES.z[i]!).position.y = 0.56;
    }
    return { group, wide: 3.4 };
  }
  if (row === 'oak') {
    const lean = (Number(q.get('lean') ?? 0) * Math.PI) / 180;
    put(oakHole(), 0);
    put(oakFill(), 0).scale.set(1, 0.4, 1);
    put(oakHeap(), OAK_HEAP[0], OAK_HEAP[2]);
    put(oakStake(), 0, -0.13);
    put(oakRoots(), 0).rotation.z = -lean;
    // The young tree in the hole, and one and two seasons on, as the woods' own material draws them.
    const env = createWorldEnv(new PerspectiveCamera());
    for (const [age, x, z] of [
      [0, 0, -lean],
      [1, 1.6, 0],
      [2, 3, 0],
    ] as const) {
      const crown = put(oakSapling(age), x);
      crown.material = createCrownMaterial(env);
      crown.customDepthMaterial = createCrownDepthMaterial(env, { leafFall: true });
      crown.rotation.z = z;
    }
    const spade = put(oakSpade(), OAK_HEAP[0] + 0.03, OAK_HEAP[2] + 0.02);
    spade.position.y = 0.14 + SPADE_LONG;
    spade.rotation.z = 0.12;
    const full = put(oakSpadeful(), 0.6);
    full.position.y = SPADE_LONG + 0.03;
    put(oakSpade(), 0.6).position.y = SPADE_LONG + 0.03;
    put(chalkRing(1.3), 0);
    put(oakRail(), 1.6);
    put(kitById.get('plaque-oak')!.build({ seed }), 1.6, 0.62);
    return { group, wide: 5 };
  }
  const pieces =
    row === 'plates'
      ? Object.keys(PLAQUE_FACES).map((id) => kitById.get(id)!.build({ seed }))
      : [ropePeg(seed), ropeCoil(4, seed), taperCrock(seed), taperGeometry(0.15).translate(0, 0.05, 0)];
  pieces.forEach((g, i) => put(g, (i - (pieces.length - 1) / 2) * 0.6));
  return { group, wide: pieces.length * 0.6 };
}
