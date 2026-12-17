// P7H: how the letter card reads a letter's ending (letterEnding), over every story arc in content.
import { content } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { givenName, letterEnding } from './letters';

describe('givenName', () => {
  it('is the name a player gave, and nothing for a seat nobody named', () => {
    expect(givenName('Kat')).toBe('Kat');
    expect(givenName(' Kat ')).toBe('Kat');
    expect(givenName('Player 1')).toBeNull();
    expect(givenName('Player 2')).toBeNull();
    expect(givenName('')).toBeNull();
    expect(givenName(undefined)).toBeNull();
    // A name that merely starts like the default is a name.
    expect(givenName('Player One')).toBe('Player One');
  });
});

describe('letterEnding', () => {
  it('takes a closing off the end and leaves the card no "Yours," to add', () => {
    expect(letterEnding(['One.', 'Two.', 'Punctually,'], 'Ansel Pendle')).toEqual({
      body: ['One.', 'Two.'],
      closing: 'Punctually,',
    });
  });

  it('leaves a letter with no closing whole', () => {
    expect(letterEnding(['One.', 'Two.'], 'Ansel Pendle')).toEqual({ body: ['One.', 'Two.'], closing: null });
    // A long last line that happens to end in a comma is prose, not a closing.
    const long = `${'word '.repeat(20)}and so,`;
    expect(letterEnding(['One.', long], 'Ansel Pendle').closing).toBeNull();
    // A one-line letter is never all closing.
    expect(letterEnding(['Listen,'], 'Ansel Pendle')).toEqual({ body: ['Listen,'], closing: null });
  });

  it("takes the writer's own name line off: in full, the given name, or with an initial", () => {
    for (const name of ['Barnaby Ashcombe', 'Barnaby', 'B. Ashcombe', 'Barnaby A.'])
      expect(letterEnding(['Right.', 'Leave a gate.', name], 'Barnaby Ashcombe'), name).toEqual({
        body: ['Right.', 'Leave a gate.'],
        closing: null,
      });
    expect(letterEnding(['Dear both,', 'Hungrily,', 'Pippa'], 'Pippa Quill')).toEqual({
      body: ['Dear both,'],
      closing: 'Hungrily,',
    });
    // Somebody else's name is a line of the letter.
    expect(letterEnding(['One.', 'Odette'], 'Pippa Quill').body).toEqual(['One.', 'Odette']);
  });

  it('never leaves the writer signed twice in any letter of any arc', () => {
    for (const arc of content.stories) {
      const from = `${arc.character.given} ${arc.character.family}`;
      for (const text of [arc.hello, ...arc.steps.map((s) => s.letter), arc.finale.letter]) {
        const { body, closing } = letterEnding(text.split('\n'), from);
        const last = body[body.length - 1]!;
        expect(last === from || last === arc.character.given, `${arc.id}: ${last}`).toBe(false);
        expect(body.length).toBeGreaterThan(0);
        if (closing) expect(closing.endsWith(',')).toBe(true);
      }
    }
  });

  it('the two P7H arcs write no name line: the card signs them', () => {
    for (const id of ['beekeeper', 'clockmaker']) {
      const arc = content.storyById.get(id)!;
      for (const text of [arc.hello, ...arc.steps.map((s) => s.letter), arc.finale.letter]) {
        const last = text.split('\n').at(-1)!;
        expect(last).not.toContain(arc.character.family);
        expect(last).not.toBe(arc.character.given);
      }
      // Their hello and finale close in their own words.
      const from = `${arc.character.given} ${arc.character.family}`;
      expect(letterEnding(arc.hello.split('\n'), from).closing).not.toBeNull();
      expect(letterEnding(arc.finale.letter.split('\n'), from).closing).not.toBeNull();
    }
  });
});
