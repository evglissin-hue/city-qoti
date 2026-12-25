// Every sentence a riddle can say, filled from a grown town, reads as one: nothing left in braces, no word
// twice where a blank brought its own, and a capital to begin with. For each of the eight and every reason
// it has, the clues, what somebody asked says, the page, and both ends.
import { reasonOf, riddleClueById, riddles, riddleWords, TABLE, TRAIT_TRACES } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import type { Riddle, WorldState } from '../../src/contracts';
import { nameThem, pick } from '../../src/systems/riddle/course';
import { type Case, clueKinds, traceTrait } from '../../src/systems/riddle/clues';
import { caseOf, usableKinds } from '../../src/systems/riddle/generate';
import { readFolk, stepsFrom } from '../../src/systems/riddle/people';
import { fillWords } from '../../src/systems/meeting/words';
import { createTickCtx } from '../../src/turn';
import { pickEvening, riddleOn, stock, tickOf, town, TOWN_NAMES } from './kit';

/** What is wrong with a filled sentence, or null. */
function amiss(text: string): string | null {
  if (/[{}]/.test(text)) return 'a blank left';
  if (/\b(\w+) \1\b/i.test(text)) return 'a word twice';
  if (/ {2}|\s[.,]|undefined|NaN/.test(text)) return 'a gap';
  if (/^[a-z]|[.?!] [a-z]/.test(text)) return 'a small letter at the head of a sentence';
  return null;
}

/** The case as it stands, its first night done. */
function caseFor(s: WorldState, r: Riddle): Case {
  const def = riddles.find((d) => d.id === r.id)!;
  const word = (name: string): string => r.words.find(([k]) => k === name)![1];
  const folk = readFolk(s, stepsFrom(s, r.tile, 60));
  const site = { tile: r.tile, thing: r.thing, spot: word('spot'), step: word('step') };
  return {
    ...caseOf(s, folk, def, r.culprit, site, r.been[0]!.night)!,
    been: r.been[0]!,
  };
}

/** Everything `r` could say in this town. */
function sentences(s: WorldState, r: Riddle): string[] {
  const c = caseFor(s, r);
  const words = [...r.words, ['town', s.settings.townName] as const];
  const out: string[] = [];
  for (const u of usableKinds(c)) {
    const row = riddleClueById.get(u.kind)!;
    const says = u.kind === 'trait' ? TRAIT_TRACES[traceTrait(c.s)!]! : row.says;
    for (const line of [...says, ...row.aside])
      out.push(fillWords(line, clueKinds.get(u.kind)!.fills(c), [...words, ['thing', c.def.thing]]));
  }
  const reason = reasonOf(c.def, r.reason)!;
  for (const line of [...c.def.question, c.def.stopped, ...reason.page, reason.told, reason.kept])
    out.push(fillWords(line, words));
  return out;
}

describe('what a riddle says', () => {
  for (const name of TOWN_NAMES)
    it(`reads as it should, for every reason somebody has in ${name}`, () => {
      let read = 0;
      for (const def of riddles) {
        const s = town(name);
        stock(s);
        const day = pickEvening(s);
        s.tick = tickOf(day, 21);
        if (!pick(s, day, def.id)) continue;
        s.riddle.now = null;
        const r = riddleOn(s, def.id);
        for (const text of sentences(s, r)) {
          expect(amiss(text), text).toBeNull();
          read += 1;
        }
      }
      expect(read).toBeGreaterThan(100);
    });

  it('reads as it should for every reason there is, whoever it turns out to be', () => {
    const named = [
      ['who', 'Wren'],
      ['whole', 'Wren Hawthorne'],
      ['other', 'Fable'],
      ['otherWhole', 'Fable Birchwood'],
      ['theirStreet', 'Old Oak Lane'],
      ['spot', 'the storehouse'],
      ['step', 'the hall door'],
      ['arrived', 'the summer of year 3'],
      ['street', 'Hall Lane'],
      ['work', 'the bakery'],
      ['size', 'five'],
      ['steps', 'eleven'],
      ['where', 'on Hall Lane'],
      ['flower', 'roses'],
      ['town', 'Qoti'],
    ] as const;
    for (const def of riddles) {
      const lines = [
        ...def.question,
        def.stopped,
        ...def.reasons.flatMap((q) => [...q.page, q.told, q.kept]),
      ];
      for (const line of lines) {
        const text = fillWords(line, named);
        expect(amiss(text), text).toBeNull();
      }
    }
  });

  it('fits the card, whichever it is and whoever it was', () => {
    const { find, name, choose } = riddleWords.ask;
    for (const { about } of riddles)
      for (const { text, closes, ...by } of [find, name, choose]) {
        const names = [
          ['about', about],
          ['who', 'Bartholomew'],
        ] as const;
        const said = (line: string): number => fillWords(line, names).length;
        for (const line of text) expect(said(line), `${about}: ${line}`).toBeLessThanOrEqual(TABLE.most);
        for (const line of [...closes, ...('solo' in by ? by.solo : [])])
          expect(said(line), line).toBeLessThanOrEqual(TABLE.mostCloses);
      }
  });

  it('has nobody say what somebody else has said already', () => {
    const s = town();
    const r = riddleOn(s);
    const heads: string[] = [];
    for (const who of r.suspects.filter((id) => id !== r.culprit)) {
      nameThem(s, createTickCtx(s), 0, who);
      heads.push(r.asked[r.asked.length - 1]!.says.slice(0, 40));
      expect(amiss(r.asked[r.asked.length - 1]!.says)).toBeNull();
    }
    expect(new Set(heads).size).toBe(5);
    expect(riddleWords.butI.every((x) => amiss(x) === null)).toBe(true);
  });
});
