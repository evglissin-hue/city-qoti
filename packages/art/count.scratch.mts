import { kitById, artKitId } from './src/kits/index.ts';
import { content } from '@qoti/content';
const ids = process.argv.slice(2);
for (const id of ids) {
  const kit = kitById.get(id)!;
  const def = content.buildings.find((b) => b.id === id && artKitId(b.art) === id) ?? content.buildings.find((b) => artKitId(b.art) === id);
  const size = def?.size ?? kit.footprint?.size ?? [2, 2];
  const entrance = def?.entrance ?? kit.footprint?.entrance ?? [1, 1];
  const out: string[] = [];
  for (const level of def?.levels ? [1, 2, 3] : [0]) {
    let hi = 0, lo = 0, y = 0;
    let x0 = 9, x1 = -9, z0 = 9, z1 = -9, lx0 = 9, lx1 = -9, ly = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const params = { ...(def?.art.params ?? {}), ...(level ? { level } : {}) } as any;
      const a = kit.build({ size, entrance, seed, params } as any);
      const b = kit.build({ size, entrance, seed, params, lod: 'low' } as any);
      hi = Math.max(hi, a.getAttribute('position').count / 3);
      lo = Math.max(lo, b.getAttribute('position').count / 3);
      const bb = a.boundingBox!, bl = b.boundingBox!;
      y = Math.max(y, bb.max.y); ly = Math.max(ly, bl.max.y);
      x0 = Math.min(x0, bb.min.x); x1 = Math.max(x1, bb.max.x); z0 = Math.min(z0, bb.min.z); z1 = Math.max(z1, bb.max.z);
      lx0 = Math.min(lx0, bl.min.x); lx1 = Math.max(lx1, bl.max.x);
      if (bl.max.y > bb.max.y + 0.08 || bl.min.x < bb.min.x - 0.02 || bl.max.x > bb.max.x + 0.02) out.push(`!! seed ${seed} L${level} far pokes out (y ${bl.max.y.toFixed(2)}/${bb.max.y.toFixed(2)} x ${bl.min.x.toFixed(2)}/${bb.min.x.toFixed(2)} ${bl.max.x.toFixed(2)}/${bb.max.x.toFixed(2)})`);
    }
    out.push(`L${level} ${hi}/${lo} h ${y.toFixed(2)} x ${x0.toFixed(2)}..${x1.toFixed(2)} z ${z0.toFixed(2)}..${z1.toFixed(2)}`);
  }
  console.log(`${id} [${size}] ${out.join(' | ')}`);
}
