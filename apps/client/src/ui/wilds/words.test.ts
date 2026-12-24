// What the page and the hazel twig say, by the time of year and by how things stand.
import { describe, expect, it } from 'vitest';
import type { WildsView } from '@qoti/sim';
import { answerCount, answerHead, lead, moveHead, named, type Turn, whenNight } from './words';

const DAY = 4800;
/** Noon of a day index (the calendar starts at six). */
const noon = (day: number): number => day * DAY + 6 * 200;

const move = (over: Partial<Turn> = {}): Turn => ({
  power: 'river',
  turn: 'bank',
  tiles: [100],
  parts: [0],
  tile: 100,
  told: 37,
  due: 45,
  standing: 'foretold',
  gift: false,
  answered: false,
  count: [2, 4, 5],
  text: 'It means to.',
  answer: 'Roots.',
  ...over,
});
const view = (moves: Turn[], past: WildsView['past'] = []): WildsView => ({
  powers: [],
  moves,
  past,
  bed: [],
  laidBy: [],
});

describe('the valley’s turn, in words', () => {
  it('counts the nights to it, and says tonight when it is tonight', () => {
    expect(whenNight(45, 37)).toBe('in seven nights');
    expect(whenNight(45, 43)).toBe('tomorrow night');
    expect(whenNight(45, 44)).toBe('tonight');
    expect(moveHead(move(), noon(37))).toBe('Midwinter, in seven nights');
  });

  it('counts the answer from the day it was foretold, and never past what is wanted', () => {
    expect(answerCount(move())).toEqual({ have: 2, want: 5 });
    expect(answerCount(move({ count: [2, 30, 5] }))).toEqual({ have: 5, want: 5 });
    expect(answerCount(move({ count: [2, 0, 5] }))).toEqual({ have: 0, want: 5 });
  });

  it('asks a take what would change its mind, and a gift what would please it', () => {
    expect(answerHead(move())).toBe('What would change its mind');
    expect(answerHead(move({ gift: true }))).toBe('What would please it');
    expect(answerHead(move({ answered: true }))).toBe('As it stands');
  });

  it('heads a move that was made with the name of the place, and one that was not with what it did', () => {
    expect(moveHead(move({ standing: 'made', name: 'Eleven Stumps' }), noon(45))).toBe('Eleven Stumps');
    expect(moveHead(move({ standing: 'stayed' }), noon(45))).toBe('It stayed at home');
  });

  it('leads with the time of year', () => {
    expect(lead(view([]))).toMatch(/second of autumn, and move at midwinter/);
    expect(lead(view([move()]))).toMatch(/marked on the ground/);
    expect(lead(view([move({ standing: 'made' })]))).toMatch(/long night/);
    expect(named('hill')).toBe('The hill');
  });
});
