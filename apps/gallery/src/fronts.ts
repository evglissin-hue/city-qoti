// House fronts from the lane (?scene=fronts): kits shoulder to shoulder with their street face to the
// eye, which stands at the height of a shoulder, two tiles off, as the evening walk has it. This is where
// windows, doors and shop fronts are judged.
//   &kits=cottage,townhouse,shop   the row, left to right; `shop:baker` gives a business its trade
//   &seeds=1,2,3                   a seed each (counts up from the first when there are fewer)
//   &style=brick&era=steam         passed to every kit
//   &level=close|high|low          the level of detail
//   &dist=2&eye=0.4&x=0&ty=0.55    the eye: how far from the fronts, how high, how far along, where it looks
//   &yaw=0.5                       how far round to the side it stands (radians)
import { artKitId, kitById, type KitBuildOptions } from '@qoti/art';
import { content } from '@qoti/content';
import { Group, Mesh, type Material } from 'three';

export interface FrontsScene {
  group: Group;
  /** The row's width, tiles. */
  width: number;
  text: string;
}

function footprint(id: string): { size: [number, number]; entrance: [number, number] } {
  const def = content.buildings.find((b) => artKitId(b.art) === id);
  if (def) return { size: def.size, entrance: def.entrance };
  const fp = kitById.get(id)?.footprint;
  return fp ? { size: fp.size, entrance: fp.entrance } : { size: [2, 2], entrance: [0, 1] };
}

export function buildFronts(q: URLSearchParams, material: Material, seed: number): FrontsScene {
  const group = new Group();
  const list = (q.get('kits') ?? 'cottage,house,townhouse').split(',');
  const seeds = (q.get('seeds') ?? '').split(',').filter(Boolean).map(Number);
  const gap = Number(q.get('gap') ?? 0.4);
  // The close level is the near one for an eye at the doorstep, and gives each house its number.
  const level = q.get('level') ?? 'close';
  const lod = level === 'low' ? 'low' : 'high';
  const cells = list.map((spec) => {
    const [id = '', trade] = spec.split(':');
    return { id, trade, ...footprint(id) };
  });
  const width = cells.reduce((s, c) => s + c.size[0] + gap, -gap);
  let x = -width / 2;
  const counts: string[] = [];
  cells.forEach((c, i) => {
    const kit = kitById.get(c.id);
    if (!kit) return;
    const params: NonNullable<KitBuildOptions['params']> = {};
    for (const pair of (q.get('params') ?? '').split(';').filter(Boolean)) {
      const [k = '', v = ''] = pair.split(':');
      params[k] = /^-?\d+$/.test(v) ? Number(v) : v;
    }
    if (q.get('style')) params.style = q.get('style')!;
    if (q.get('era')) params.era = q.get('era')!;
    if (c.trade) params.trade = c.trade;
    const g = kit.build({
      size: c.size,
      entrance: c.entrance,
      seed: seeds[i] ?? (seeds[0] ?? seed) + i,
      params: level === 'close' ? { ...params, no: 11 + i * 2 } : params,
      lod,
      ...(level === 'close' ? { close: true } : {}),
    });
    counts.push(`${c.id} ${g.getAttribute('position').count / 3}`);
    const mesh = new Mesh(g, material);
    mesh.position.set(x, 0, -c.size[1]);
    group.add(mesh);
    x += c.size[0] + gap;
  });
  return { group, width, text: `fronts, triangles: ${counts.join(', ')}` };
}
