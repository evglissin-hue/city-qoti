// Dice that are not a stream: a whole number fixed by the valley's seed, a name and a few numbers (a
// day, an id). A system that rolls this way never moves another system's stream, needs nothing saved,
// and answers the same on every screen whenever it is asked. For whims that must be drawn once and
// remembered, keep what was drawn; for the streams themselves, `ctx.rng`.
import type { WorldState } from '../contracts';
import { cyrb128 } from './cyrb128';

const salts = new Map<string, number>();
/** The last one asked for: dice are rolled for everybody in town in one go, by one name. */
let last: { seed: string; name: string; salt: number } | null = null;

function saltOf(seed: string, name: string): number {
  if (last && last.name === name && last.seed === seed) return last.salt;
  const key = `${seed}:${name}`;
  let salt = salts.get(key);
  if (salt === undefined) {
    // A page or a test meets a handful of seeds; a long bench run many. Keep the map small.
    if (salts.size > 512) salts.clear();
    salt = cyrb128(key)[0] >>> 0;
    salts.set(key, salt);
  }
  last = { seed, name, salt };
  return salt;
}

/** A 32-bit whole number, from the seed, `name` and up to three numbers. */
export function rollBits(state: Pick<WorldState, 'seed'>, name: string, a = 0, b = 0, c = 0): number {
  let h = saltOf(state.seed, name);
  h = Math.imul(h ^ (a + 0x7f4a7c15), 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h ^ (b + 0x165667b1), 0x85ebca77);
  h ^= h >>> 13;
  h = Math.imul(h ^ (c + 0x27d4eb2f), 0xc2b2ae3d);
  h ^= h >>> 16;
  return h >>> 0;
}

/** A whole number from 0 to `n` - 1, from the seed, `name` and up to three numbers. */
export function roll(state: Pick<WorldState, 'seed'>, name: string, n: number, a = 0, b = 0, c = 0): number {
  return n <= 1 ? 0 : rollBits(state, name, a, b, c) % n;
}

/** The list in a rolled order (a copy; every order as likely as another), the same for the same numbers. */
export function rollOrder<T>(
  state: Pick<WorldState, 'seed'>,
  name: string,
  list: readonly T[],
  a = 0,
  b = 0,
): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = roll(state, name, i + 1, a, b, i);
    const t = out[i]!;
    out[i] = out[j]!;
    out[j] = t;
  }
  return out;
}
