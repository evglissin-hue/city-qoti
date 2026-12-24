// Turning a number of the content's for one run, to see what it does before anybody turns it for good:
// `PAIR_SET=KEEPSAKES.draw=0,WALK.days=4` sets what each path names in @qoti/content before the first
// morning. Tuning only: nothing of the game's reads it.
import * as content from '@qoti/content';

type Node = Record<string, unknown>;

/** A value as JSON has it, or a bare word or a list of them (`[both]`): a shell drops the quotes. */
function read(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    const list = /^\[(.*)\]$/.exec(value);
    return list ? list[1]!.split(',').map((s) => s.trim()) : value;
  }
}

const kind = (v: unknown): string => (Array.isArray(v) ? 'list' : typeof v);

/** Sets each number of a spec. Throws on a path that names nothing and a value of another kind, so a typo is not a finding. */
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
    const to = read(value);
    if (kind(to) !== kind(at[last])) throw new Error(`${path} is a ${kind(at[last])}, not ${value}`);
    set.push(`${path}: ${JSON.stringify(at[last])} to ${JSON.stringify(to)}`);
    at[last] = to;
  }
  return set;
}
