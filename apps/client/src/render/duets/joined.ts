// Several of the art package's shapes in one, for a mark that is made of a few things and stands still.
import type { V3 } from '@qoti/art';
import { BufferGeometry, Float32BufferAttribute, Uint8BufferAttribute } from 'three';

/** Several shapes in one, each moved to its place; the shapes themselves are done with. */
export function joined(parts: readonly [BufferGeometry, V3][]): BufferGeometry {
  const n = parts.reduce((sum, [g]) => sum + g.attributes.position!.count, 0);
  const out = {
    position: new Float32Array(n * 3),
    normal: new Float32Array(n * 3),
    color: new Float32Array(n * 3),
    glow: new Float32Array(n),
    surface: new Uint8Array(n),
  };
  let at = 0;
  for (const [g, [x, y, z]] of parts) {
    g.translate(x, y, z);
    for (const k of ['position', 'normal', 'color'] as const) out[k].set(g.attributes[k]!.array, at * 3);
    for (const k of ['glow', 'surface'] as const) out[k].set(g.attributes[k]!.array, at);
    at += g.attributes.position!.count;
    g.dispose();
  }
  const g = new BufferGeometry();
  for (const k of ['position', 'normal', 'color'] as const)
    g.setAttribute(k, new Float32BufferAttribute(out[k], 3));
  g.setAttribute('glow', new Float32BufferAttribute(out.glow, 1));
  g.setAttribute('surface', new Uint8BufferAttribute(out.surface, 1));
  return g;
}
