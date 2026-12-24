import { describe, expect, it } from 'vitest';
import * as everything from './index';
import { content } from './index';

// Owner, 2026-12-09: the villagers are people, seven kinds of folk. This is the class check
// for the whole of the content: no player-facing string (bios, given names, wishes, letters,
// stories, lives, the Chronicle's templates, the Town Book, the guide, festivals, ...) may call a
// villager an animal. It walks every string reachable from the package's exports and looks for the old
// species words and the animal body words. Wildlife stays wildlife: the Field Guide's own rows are
// skipped whole, and every other exception is listed below with its reason.

/** The seven old species words, and the words that only fit a furry villager. */
const ANIMAL =
  /\b(rabbits?|badgers?|otters?|fox|foxes|mouse|mice|hedgehogs?|squirrels?|paws?|tails?|fur|furry|whiskers?|snouts?|muzzles?|burrows?|setts?|warrens?|dreys?|holts?|dens?|quills?|spines?|hop|hops|hopped|hopping|scurr\w*|nibbl\w*|woodland folk|critters?|creatures?)\b/i;

/** Content collections that are the wildlife itself (the Field Guide's pages), skipped whole. */
const WILDLIFE_KEYS = new Set(['wildlife', 'wildlifeById']);

/** Ids and keys ("carved-hedgehog", "badger"): lowercase words joined by hyphens, never read. */
const ID = /^[a-z0-9]+(?:[-_.][a-z0-9]+)*$/;

/** Allowed hits: a phrase in the string, and why it is not a villager described as an animal. */
const ALLOW: readonly { has: string; why: string }[] = [
  { has: 'Burrows', why: 'a family name in names.ts, an old English surname' },
  { has: 'Quill', why: "Pippa Quill's family name (and the Quills of the mock town)" },
  { has: 'Carved hedgehog', why: 'a decor piece: a wooden carving of a wild hedgehog' },
  { has: 'A carved hedgehog, for the Speaker', why: "the same carving, left by the children's parliament" },
  { has: 'corridor for wrens, hedgehogs', why: 'the hedge pattern speaks of wild hedgehogs' },
  { has: 'The hedgehogs are holding out on us', why: "the show's naturalist judging wildlife" },
  { has: 'More creatures than I could draw', why: "the show's naturalist judging wildlife" },
  { has: 'as all sensible creatures would', why: 'the beekeeper on bees resting in winter' },
];

function* strings(v: unknown, path: string, seen: Set<object>): Generator<[string, string]> {
  if (typeof v === 'string') {
    yield [path, v];
    return;
  }
  if (v === null || typeof v !== 'object' || seen.has(v) || v instanceof Map) return;
  seen.add(v);
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) yield* strings(v[i], `${path}[${i}]`, seen);
    return;
  }
  for (const [k, child] of Object.entries(v)) {
    if (WILDLIFE_KEYS.has(k)) continue;
    yield* strings(child, `${path}.${k}`, seen);
  }
}

describe('the villagers are folk (P9F)', () => {
  it('no player-facing string in the content calls a villager an animal', () => {
    const hits: string[] = [];
    let scanned = 0;
    for (const [path, text] of strings(everything, 'content', new Set())) {
      if (ID.test(text)) continue;
      scanned++;
      if (!ANIMAL.test(text)) continue;
      if (ALLOW.some((a) => text.includes(a.has))) continue;
      hits.push(`${path}: ${text}`);
    }
    // The walk reaches the text: thousands of strings, not a handful.
    expect(scanned).toBeGreaterThan(2500);
    expect(hits).toEqual([]);
  });

  it('every allowlist entry still matches something, so the list cannot rot', () => {
    const all = [...strings(everything, 'content', new Set())].map(([, t]) => t);
    for (const a of ALLOW)
      expect(
        all.some((t) => t.includes(a.has) && ANIMAL.test(t)),
        a.has,
      ).toBe(true);
  });

  it('names the seven folk by what they like near home, one word for one or many', () => {
    expect(content.species.map((s) => [s.id, s.name])).toEqual([
      ['badger', 'Hillfolk'],
      ['fox', 'Marketfolk'],
      ['hedgehog', 'Hedgefolk'],
      ['mouse', 'Lanefolk'],
      ['otter', 'Riverfolk'],
      ['rabbit', 'Meadowfolk'],
      ['squirrel', 'Woodfolk'],
    ]);
    for (const s of content.species) {
      expect(s.plural, s.id).toBe(s.name);
      // Counts the sim indexes by: saved valleys and the inspector depend on them.
      expect(s.bios?.length, s.id).toBe(7);
      for (const b of s.bios ?? []) expect(b.startsWith('{name} '), b).toBe(true);
    }
    expect(content.species.map((s) => s.givenNames.length)).toEqual([57, 57, 56, 57, 58, 58, 57]);
  });
});
