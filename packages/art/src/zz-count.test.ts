import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { kitById } from './kits';
import { lampFlameGeometry } from './kits/lamplight';
it('counts', () => {
  const n = (id: string, o: object) => kitById.get(id)!.build(o as never).getAttribute('position').count / 3;
  const ids = (process.env.KITS ?? 'lantern,hanging-lantern,lamp-post,gas-lamp,old-town-lantern,street-lamp,candle-stand').split(',');
  writeFileSync('/home/claude/scratch/props/counts.txt', ids.map((id) => `${id} near ${n(id, {})} off ${n(id, { params: { flame: 'off' } })} far ${n(id, { lod: 'low' })} far off ${n(id, { lod: 'low', params: { flame: 'off' } })}`).join('\n') + `\nflame ${lampFlameGeometry().getAttribute('position').count / 3}`);
});
