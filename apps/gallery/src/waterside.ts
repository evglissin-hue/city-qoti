// What grows and lies at the water (packages/art kits/waterside.ts), a row a piece: three seeds near and
// one far, at the size they stand in the valley. `?scene=waterside&kits=reedmace,flag-iris&s=2` picks the
// pieces and the season (0 spring to 3 winter); `kind=1` the second sort of a piece that has two. They
// are drawn with the game's own material, on a mat of the river's deep green where they float.
import { kitById } from '@qoti/art';
import { Group, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry } from 'three';
import { applySeasonBlend, createWorldEnv } from '../../client/src/render/env';
import { seasonBlendAt } from '../../client/src/render/seasons';
import { createWatersideMaterial, watersideGeometry } from '../../client/src/render/watersideMaterial';

export const WATERSIDE_KITS = [
  'reed-stand',
  'reedmace',
  'flag-iris',
  'bank-spires',
  'meadowsweet',
  'edge-flowers',
  'bank-grass',
  'bank-turf',
  'bank-fern',
  'lily-raft',
  'water-crowfoot',
  'cress-raft',
  'river-stone',
  'shingle',
  'drift-log',
  'mooring-piles',
  'turf-lip',
] as const;

const THIN = [1, 1, 0.6, 0] as const;

export function buildWaterside(
  kits: readonly string[],
  season: number,
  kind: number,
): { group: Group; size: [number, number]; info: string } {
  const group = new Group();
  const env = createWorldEnv(new PerspectiveCamera());
  applySeasonBlend(env, seasonBlendAt(season, 4, 12));
  const material = createWatersideMaterial(env);
  const cellW = 0.72;
  const cellD = 0.62;
  const cols = Math.min(2, kits.length);
  const rows = Math.ceil(kits.length / cols);
  const counts: string[] = [];
  kits.forEach((id, i) => {
    const kit = kitById.get(id);
    if (!kit) return;
    const x0 = ((i % cols) - (cols - 1) / 2) * cellW * 4.6;
    const z = (Math.floor(i / cols) - (rows - 1) / 2) * cellD * (id === 'drift-log' ? 1.2 : 1);
    const tris: number[] = [];
    for (let k = 0; k < 4; k++) {
      const g = watersideGeometry(
        id,
        kit.build({
          seed: 101 + (k % 3) * 13,
          lod: k === 3 ? 'low' : 'high',
          params: { thin: THIN[season]!, season, kind },
        }),
      );
      tris.push(g.getAttribute('position').count / 3);
      const mesh = new Mesh(g, material);
      mesh.position.set(x0 + (k - 1.5) * cellW, 0, z);
      if (id === 'river-stone') mesh.scale.setScalar(0.24);
      if (id === 'drift-log') mesh.scale.setScalar(0.6);
      group.add(mesh);
    }
    counts.push(`${id} ${tris.slice(0, 3).join(' ')} / ${tris[3]}`);
  });
  const mat = new Mesh(new PlaneGeometry(cellW * 9.4, 0.5), new MeshLambertMaterial({ color: 0x2f5a50 }));
  mat.rotation.x = -Math.PI / 2;
  const floats = kits.findIndex((k) => k === 'lily-raft' || k === 'water-crowfoot' || k === 'cress-raft');
  if (floats >= 0) {
    mat.position.set(0, 0.0012, (Math.floor(floats / cols) - (rows - 1) / 2) * cellD);
    group.add(mat);
  }
  return { group, size: [cellW * 4.6 * cols, rows * cellD], info: counts.join(', ') };
}
