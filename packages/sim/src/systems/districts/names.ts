// District names (docs/spec/13-ledger.md, Districts): a district is named from what stands in it, as
// a street is from what stands along it: the first notable building or trade in the street names'
// own order, else the family with the most homes there, else a plain word. The words are the street
// names' (content `STREET_NAMES`), the last word the districts' own.
import { content, STREET_NAMES as N } from '@qoti/content';
import type { WorldState } from '../../contracts';

/** A name for district `id` that no other district carries. */
export function nameFor(state: WorldState, id: number): string {
  const layer = state.map.district;
  const occupant = state.map.occupant;
  const seen = new Set<number>();
  for (let i = 0; i < layer.length; i++) {
    if (layer[i] === id && occupant[i]! > 0) seen.add(occupant[i]!);
  }
  const defs = new Set<string>();
  const trades = new Set<string>();
  const families = new Map<number, string>();
  if (seen.size > 0) for (const h of state.households) families.set(h.homeId, h.family);
  const homes = new Map<string, number>();
  for (const b of state.buildings) {
    if (!seen.has(b.id)) continue;
    defs.add(b.def);
    if (b.trade) trades.add(b.trade);
    const family = families.get(b.id);
    if (family !== undefined && N.homeDefs.includes(b.def)) homes.set(family, (homes.get(family) ?? 0) + 1);
  }
  let word = '';
  for (const [def, w] of N.buildingWords)
    if (defs.has(def)) {
      word = w;
      break;
    }
  if (!word)
    for (const [trade, w] of N.tradeWords)
      if (trades.has(trade)) {
        word = w;
        break;
      }
  if (!word) {
    let best = '';
    let bestN = 0;
    for (const [family, n] of homes) {
      if (n > bestN || (n === bestN && family < best)) {
        best = family;
        bestN = n;
      }
    }
    if (bestN >= N.homeMin) word = best;
  }
  return unusedName(state, id, word);
}

/** The first candidate no other district carries: the word, then prefixed, then the plain words. */
function unusedName(state: WorldState, id: number, word: string): string {
  const suffix = content.districts.nameSuffix ?? 'Quarter';
  const taken = new Set<string>();
  for (const d of state.districts.list) if (d.id !== id) taken.add(d.name.toLowerCase());
  const ok = (n: string): boolean => !taken.has(n.toLowerCase());
  const fall = N.fallbackWords;
  const words = word ? [word] : [];
  for (let k = 0; k < fall.length; k++) words.push(fall[(id + k) % fall.length]!);
  for (const w of words) {
    const n = `${w} ${suffix}`;
    if (ok(n)) return n;
    if (w !== word) continue;
    for (const p of N.prefixes) {
      const prefixed = `${p} ${w} ${suffix}`;
      if (ok(prefixed)) return prefixed;
    }
  }
  return `${suffix} ${id}`;
}
