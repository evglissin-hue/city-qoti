import { meetingWords, petitionById, petitions } from '@qoti/content';
import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON } from '../../src/constants';
import type { Ask, WorldState } from '../../src/contracts';
import { meetingAsks } from '../../src/systems/table/asks/meeting';
import { lay, meetingVillage, PAIR, pass, passTo, SOLO } from './kit';

const FIRST = DAYS_PER_SEASON;
/** The most a line of the card holds. */
const LINE = 95;

const ask = (state: WorldState): Ask | undefined => meetingAsks.asks(state)[0];

function posted(seats = PAIR): WorldState {
  const state = meetingVillage(seats);
  pass(state);
  return state;
}

describe("the card's line about the meeting", () => {
  it('is there on the days it can be settled, from the morning of the first, heavier while the hall is open and on its last day', () => {
    const state = posted();
    expect(ask(state)).toBeUndefined();
    passTo(state, FIRST + 1, 12);
    expect(ask(state)).toBeUndefined();
    const weights: number[] = [];
    for (const [day, hour] of [
      [2, 6],
      [2, 14],
      [3, 9],
      [4, 9],
    ] as const) {
      passTo(state, FIRST + day, hour);
      const a = ask(state)!;
      expect(a, `day ${day}, ${hour}:00`).toBeDefined();
      expect(a.lane).toBe('both');
      expect(a.ref).toEqual({ kind: 'panel', panel: 'meeting' });
      weights.push(a.weight);
    }
    expect(weights[0]).toBeLessThan(weights[1]!);
    expect(weights[1]).toBe(weights[2]);
    expect(weights[2]).toBeLessThan(weights[3]!);
    passTo(state, FIRST + 5, 6);
    expect(ask(state)).toBeUndefined();
  });

  it('is stamped by the seal, by whoever sealed it, and is gone when the papers are taken in', () => {
    const settled = posted();
    passTo(settled, FIRST + 2, 15);
    const { key } = ask(settled)!;
    expect(meetingAsks.look(settled, key)).toEqual({ standing: 'open' });
    lay(settled, 0, 1);
    lay(settled, 1, 1);
    expect(meetingAsks.look(settled, key)).toEqual({ standing: 'done', by: [0, 1] });
    expect(ask(settled)).toBeUndefined();

    const left = posted();
    passTo(left, FIRST + 5, 6);
    expect(meetingAsks.look(left, key)).toEqual({ standing: 'gone' });
  });

  it("steps back when all that is left to do is the other seat's, and they are away", () => {
    const state = posted();
    passTo(state, FIRST + 2, 15);
    state.time.connected = [0];
    // Somebody here can still lay a hand and leave it.
    expect(ask(state)).toBeDefined();
    lay(state, 0, 0);
    expect(ask(state)).toBeUndefined();
    expect(meetingAsks.look(state, `meeting:${state.meeting.now!.petition}`).standing).toBe('gone');
    state.time.connected = [0, 1];
    expect(ask(state)).toBeDefined();
  });

  it('never tells a seat alone of a partner', () => {
    const state = posted(SOLO);
    passTo(state, FIRST + 2, 15);
    expect(meetingWords.ask.solo).toContain(ask(state)!.closes);
    expect(ask(state)!.closes).not.toMatch(/both|partner|two of you/i);
  });

  it("fits the card with every petition's title in it", () => {
    for (const p of petitions) {
      const title = petitionById.get(p.id)!.title.replace(/\{(\w+)\}/g, 'chestnut');
      for (const list of [meetingWords.ask.today, meetingWords.ask.open, meetingWords.ask.last])
        for (const line of list) {
          const text = line.replace(/\{[tT]itle\}/, title);
          expect(text.length, text).toBeLessThanOrEqual(LINE);
        }
    }
    for (const line of [...meetingWords.ask.pair, ...meetingWords.ask.solo])
      expect(line.length, line).toBeLessThanOrEqual(LINE);
  });
});
