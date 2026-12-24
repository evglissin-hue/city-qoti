// The card's words (content's `askWords`): each a sentence, each short enough for the card with real names
// in, none that raises its voice, and none that speaks to two people in a valley of one.
import { askWords, cardLetter, clearTable, content, duets, TABLE } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { MAX_PLACE_NAME_CHARS } from '../../src/constants';
import { pieceName } from '../../src/systems/projects';
import { countWord, daysWord, fillAsk, placeWord, say } from '../../src/systems/table/words';
import { morning } from './harness';

/** Names as long as the game makes them, and numbers in the middle of their range. */
const LONG: readonly [string, string | number][] = [
  ['a', 'a'],
  ['are', 'are'],
  ['ask', 'timber for the Stonecross scaffolds'],
  ['building', "forester's lodge"],
  ['charter', 'Village Charter'],
  ['coins', '1284 coins'],
  ['day', 'in two days'],
  ['days', 'two and a half days'],
  ['family', 'Mistlethwaite'],
  ['festival', 'Midsummer Lantern Night'],
  ['folk', 'nobody'],
  ['from', 'Stonecross'],
  ['good', 'furniture'],
  ['have', 'none'],
  ['hint', 'A long walk right beside the river, with places to sit and lights to see by.'],
  ['home', "Bartholomew's door"],
  ['left', 'eight days'],
  ['mark', 'eight days'],
  ['more', 3],
  ['mouths', 117],
  ['n', 17],
  ['name', 'Bartholomew'],
  ['neighbor', 'Stonecross'],
  ['neighbors', 'neighbors'],
  ['owed', '350 coins'],
  ['percent', '90'],
  ['piece', 'fruit tree'],
  ['pieces', 'lengths of hedge'],
  ['place', 'the second Promenade by the Water'],
  ['project', 'the village sign'],
  ['s', 's'],
  ['es', 'es'],
  ['share', 'about three quarters'],
  ['shop', "the Bellflower forester's lodge"],
  ['side', 'the north'],
  ['spare', 'none'],
  ['stand', 'stand'],
  ['stars', 'three'],
  ['steps', 12],
  ['store', 'storehouse'],
  ['street', 'Upper Storehouse Lane'],
  ['target', 120],
  ['them', 'them'],
  ['thing', 'the market stall'],
  ['tiles', '14 steps'],
  ['town', 'Thistlecombe'],
  ['trade', 'baker'],
  ['value', 'none'],
  ['want', 'Two more benches in its shade, within two steps of the trunk'],
  ['when', 'in two days'],
  ['work', "the forester's lodge"],
  ['zone', 'Workshops'],
];
const named = new Set(LONG.map(([k]) => k));

const all = [...askWords].flatMap(([id, w]) => [
  ...w.text.map((s) => [id, 'text', s] as const),
  ...w.closes.map((s) => [id, 'closes', s] as const),
  ...(w.solo?.text ?? []).map((s) => [id, 'solo text', s] as const),
  ...(w.solo?.closes ?? []).map((s) => [id, 'solo closes', s] as const),
]);

describe("the card's words", () => {
  it.each(all)('%s, %s: %s', (_id, _part, said) => {
    expect(said).not.toMatch(/[\u2013\u2014!]/);
    // Every name in it is one a source fills.
    for (const [, k] of said.matchAll(/\{(\w+)\}/g))
      expect(named.has(k![0]!.toLowerCase() + k!.slice(1)), `{${k}}`).toBe(true);
    // One sentence, unless it hands over to a sentence of somebody else's.
    if (!/^\{\w+\}\.?$/.test(said)) expect(said.match(/[.?](\s|$)/g)).toHaveLength(1);
  });

  it('fit the card, in one of their ways at least, with the longest names the town has', () => {
    const over: string[] = [];
    for (const [id, w] of askWords)
      for (const [list, most] of [
        [w.text, TABLE.most],
        [w.solo?.text ?? [], TABLE.most],
        [w.closes, TABLE.mostCloses],
        [w.solo?.closes ?? [], TABLE.mostCloses],
      ] as const) {
        if (list.length === 0) continue;
        const best = Math.min(...list.map((s) => fillAsk(s, LONG).length));
        if (best > most) over.push(`${id}: ${best}`);
      }
    expect(over).toEqual([]);
  });

  it('fit it too where something that takes two is asked for, whoever lends a hand', () => {
    // A street by the longest name anybody may give it, and the longest of what a frame is raised for.
    const street = 'The Long Way Round Past the Old Cider Barn'.slice(0, MAX_PLACE_NAME_CHARS);
    const raised = content.projects
      .map((p) => pieceName(p.id))
      .reduce((a, b) => (b.length > a.length ? b : a));
    for (const d of duets) {
      const thing = d.id === 'lamps' ? street : raised;
      const names = [
        ...LONG.filter(([k]) => k !== 'thing'),
        ['thing', thing],
        ['helper', 'Bartholomew Mistlethwaite'],
      ] as const;
      for (const s of d.ask) expect(fillAsk(s, names).length, s).toBeLessThanOrEqual(TABLE.most);
      for (const s of [...d.closes.pair, ...d.closes.solo])
        expect(fillAsk(s, names).length, s).toBeLessThanOrEqual(TABLE.mostCloses);
      for (const s of d.closes.solo) expect(s).not.toMatch(/both of you|two of you|one of you|between you/);
    }
  });

  it('leave the landmark off a long name, and say the whole of it only where it is the point', () => {
    expect(placeWord('the Well Gathering Place by the Crabtree cottage')).toBe('the Well Gathering Place');
    expect(placeWord('the second Promenade by the Water by the Reed townhouse')).toBe(
      'the second Promenade by the Water',
    );
    expect(placeWord('The Tree Place on Upper Well Walk (the second)')).toBe('The Tree Place');
    expect(placeWord('the bench by the Reed cottage')).toBe('the bench by the Reed cottage');
    expect(placeWord('the pond on Mill Lane (the third)')).toBe('the pond on Mill Lane (the third)');
    expect(placeWord('Where We Sat That Night In The Rain')).toBe('Where We Sat That Night In The Rain');
    const whole = [['place', 'the second Well Gathering Place by the Mistlethwaite townhouse']] as const;
    const said = askWords.get('name-place')!.text.map((t) => fillAsk(t, [...whole, ['n', 12]]).length);
    expect(Math.min(...said)).toBeLessThanOrEqual(TABLE.most);
  });

  it('are kept in order, so two branches that add to them do not meet', () => {
    const ids = [...askWords.keys()];
    const families = [...new Set(ids.map((id) => id.split('-')[0]!))];
    for (const f of families) {
      const own = ids.filter((id) => id.split('-')[0] === f);
      expect(ids.slice(ids.indexOf(own[0]!), ids.indexOf(own[0]!) + own.length)).toEqual(own);
    }
  });

  it('never speak to two people in a valley of one', () => {
    const two = /both of you|two of you|one of you|between you|together, on|the other\b/;
    for (const [id, w] of askWords) {
      if (w.text.some((s) => two.test(s))) expect(w.solo?.text, `${id} text`).toBeDefined();
      if (w.closes.some((s) => two.test(s))) expect(w.solo?.closes, `${id} closes`).toBeDefined();
      for (const s of [...(w.solo?.text ?? []), ...(w.solo?.closes ?? [])]) expect(s, id).not.toMatch(two);
    }
    for (const s of [cardLetter.solo, ...clearTable]) expect(s).not.toMatch(/both|two of you|the other\b/);
  });

  it("say the pair's in a valley of two and the founder's own in a valley of one", () => {
    const w = morning();
    expect(say(w, 'evenings', 'evenings:x', []).closes).toMatch(/one of you/);
    w.seats.pop();
    expect(say(w, 'evenings', 'evenings:x', []).closes).not.toMatch(/one of you/);
  });

  it('stay as they were dealt while the line lies, and change with the days', () => {
    const w = morning();
    const once = say(w, 'festival-days', 'festival:0.0', [
      ['festival', 'Blossom Fair'],
      ['when', 'in two days'],
    ]);
    expect(
      say(w, 'festival-days', 'festival:0.0', [
        ['festival', 'Blossom Fair'],
        ['when', 'in two days'],
      ]),
    ).toEqual(once);
    const said = new Set<string>();
    for (let d = 0; d < 40; d++) {
      w.tick = d * 4800;
      said.add(
        say(w, 'festival-days', 'festival:0.0', [
          ['festival', 'Blossom Fair'],
          ['when', 'in two days'],
        ]).text,
      );
    }
    expect(said.size).toBe(askWords.get('festival-days')!.text.length);
  });
});

describe('numbers and names in a sentence', () => {
  it('writes a count in words up to twenty, and at the head of a sentence however far it can', () => {
    expect(fillAsk('There are {n} of them.', [['n', 14]])).toBe('There are fourteen of them.');
    expect(fillAsk('There are {n} of them.', [['n', 41]])).toBe('There are 41 of them.');
    expect(fillAsk('{n} of them.', [['n', 41]])).toBe('Forty-one of them.');
    expect(fillAsk('{n} of them.', [['n', 30]])).toBe('Thirty of them.');
    expect(fillAsk('{N} of them.', [['n', 117]])).toBe('117 of them.');
    expect(countWord(0)).toBe('no');
  });

  it('gives a name that opens a sentence its capital, and leaves it alone elsewhere', () => {
    expect(fillAsk('{place} is full.', [['place', 'the well']])).toBe('The well is full.');
    expect(fillAsk('It is full at {place}.', [['place', 'the well']])).toBe('It is full at the well.');
    expect(fillAsk('There is an ask: {ask}.', [['ask', 'cider']])).toBe('There is an ask: cider.');
  });

  it('counts days as folk do', () => {
    expect([20, 100, 160, 200, 250, 799].map(daysWord)).toEqual([
      'hardly a day',
      'a day',
      'a day and a half',
      'two days',
      'two and a half days',
      'seven and a half days',
    ]);
  });
});
