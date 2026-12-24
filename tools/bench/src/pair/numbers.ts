// Turning a number of the content's for one run, to see what it does before anybody turns it for good:
// `PAIR_SET=KEEPSAKES.draw=0,WALK.days=4` sets what each path names in @qoti/content before the first
// morning. Tuning only: nothing of the game's reads it.
import * as content from '@qoti/content';

type Node = Record<string, unknown>;

/** Sets each number of a spec. Throws on a path that names nothing, so a typo is not a finding. */
export function setNumbers(spec: string): string[] {
  const set: string[] = [];
  // A comma may also stand in a value (`FOO.hours=[17,22]`): only one before the next path parts two of them.
  for (const part of spec.split(/,(?=[A-Za-z]\w*\.)/).map((s) => s.trim())) {
    if (!part) continue;
    const [path = '', value = ''] = part.split('=');
    const keys = path.split('.');
    const last = keys.pop()!;
    let at = content as unknown as Node;
    for (const k of keys) {
      const list: unknown = at[k];
      // A row of a list by its id: `undertakings.ghost.target`.
      const next: unknown = Array.isArray(at) ? at.find((x: { id?: string }) => x.id === k) : list;
      if (typeof next !== 'object' || next === null) throw new Error(`no ${k} on the way to ${path}`);
      at = next as Node;
    }
    if (!(last in at)) throw new Error(`no ${last} in ${path}`);
    set.push(`${path}: ${JSON.stringify(at[last])} to ${value}`);
    at[last] = JSON.parse(value);
  }
  return set;
}
