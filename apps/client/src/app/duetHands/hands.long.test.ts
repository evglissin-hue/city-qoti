// Every act played through by the hands a founder really has: keys go down, the scene answers at once, the words
// go over a wire that is not even and now and then loses one, and the thing gets done all the same. What one of
// these catches is a hand that waits for ever on something the relay never had.
import {
  applyTurn,
  BELL_NOW,
  BELLS_AT,
  BRIDGE_AT,
  BRIDGE_NOW,
  createTickCtx,
  leanAt,
  LAMPS_AT,
  OAK_AT,
  OAK_NOW,
  OAK_WORD,
  phraseOf,
  type Duet,
  type WorldState,
} from '@qoti/sim';
import { BRIDGE, LAMPS, OAK } from '@qoti/content';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ACTS } from '../../render/duets/acts';
import { loopOf } from '../../render/duets/bridge/mine';
import { hash2 } from '../../render/coords';
import { playOnScreens, village } from '../../render/duets/kit';
import { forget, mine } from '../../render/duets/mine';
import type { Scene } from '../../render/duets/scene';
import type { Mirror } from '../../state/mirror';
import { HANDS } from './index';
import type { Hands, HandsHost } from './types';

type Press = (key: string, down?: boolean) => void;
/** What somebody at the keys does, asked every drawn frame. */
type Pilot = (d: Duet, count: number, press: Press) => void;

/** Presses a key and lets it up again. */
const tap = (press: Press, key: string): void => {
  press(key);
  press(key, false);
};

/** Does a thing once for each `key`, `after` counts from when the key was first seen. */
function once(): (key: string, count: number, after: number) => boolean {
  let was = '';
  let from = 0;
  let done = false;
  return (key, count, after) => {
    if (key !== was) {
      was = key;
      from = count;
      done = false;
    }
    if (done || count < from + after) return false;
    done = true;
    return true;
  };
}

const PILOTS: Readonly<Record<string, () => Pilot>> = {
  bells: () => {
    let last = -99;
    let turn = '';
    let k = 0;
    return (d, count, press) => {
      const { data } = d;
      const now = data[BELLS_AT.now];
      const key = `${now}.${data[BELLS_AT.round]}.${data[BELLS_AT.tries]}`;
      if (key !== turn) {
        turn = key;
        k = 0;
        last = count + 6;
      }
      // Whoever is not sure that they were heard rings it again.
      if (count > last + 40) k = data[BELLS_AT.got]!;
      if (count < last + 4) return;
      const lead = data[BELLS_AT.lead] === 0;
      const want = data[BELLS_AT.want]!;
      if (now === BELL_NOW.peal) tap(press, String(1 + (Math.floor(count / 5) % 3)));
      else if (now === BELL_NOW.lead && lead && k < want) tap(press, String(1 + (k++ % 3)));
      else if (now === BELL_NOW.answer && !lead && k < want) tap(press, String(phraseOf(d)[k++]![0]));
      else return;
      last = count;
    };
  },
  bridge: () => {
    let held = false;
    return (d, count, press) => {
      const { data } = d;
      if (data[BRIDGE_AT.now] === BRIDGE_NOW.walk) {
        if (Math.floor(count) % 3 === 0) tap(press, ' ');
        return;
      }
      if (count < data[BRIDGE_AT.next]!) {
        held = false;
        return;
      }
      const own = loopOf(d, 0, 0, count);
      const theirs = loopOf(d, 1, 0, count);
      const goal = Math.max(BRIDGE.least + 10, data[BRIDGE_AT.pulls + 1] ? 0 : theirs);
      if (!held && own < goal - 6) {
        held = true;
        press(' ');
      } else if (held && own >= goal) {
        held = false;
        press(' ', false);
      }
    };
  },
  frame: () => {
    const first = once();
    return (d, count, press) => {
      if (d.call >= 0 && count >= d.call && first(`${d.data[1]}`, count, 0)) tap(press, ' ');
    };
  },
  lamps: () => {
    let down = false;
    let since = 0;
    return (d, count, press) => {
      const gust = d.data[LAMPS_AT.gust]!;
      const wind = gust >= 0 && count > gust - 3 && count < gust + LAMPS.gust.lasts + 1;
      const calm = gust < 0 || gust - count > LAMPS.takes + 14 || count > gust + LAMPS.gust.lasts;
      const wants = wind || calm;
      if (wants === down || count < since + 3) return;
      down = wants;
      since = count;
      press(' ', down);
    };
  },
  oak: () => {
    let said = -99;
    const heard = once();
    return (d, count, press) => {
      const { data } = d;
      if (data[OAK_AT.now] === OAK_NOW.tread) {
        if (Math.floor(count) % 4 === 0) tap(press, ' ');
        return;
      }
      if (data[OAK_AT.now] !== OAK_NOW.fill) return;
      if (data[OAK_AT.holds] === 0) {
        if (data[OAK_AT.call] && heard(`${data[OAK_AT.called]}`, count, 3))
          tap(press, data[OAK_AT.call] === OAK_WORD.off ? 'ArrowUp' : 'ArrowDown');
        return;
      }
      const lean = leanAt(d, count);
      if (count >= data[OAK_AT.next]! && Math.abs(lean) < OAK.holds - 5) tap(press, ' ');
      else if (count > said + 9 && Math.abs(lean) >= OAK.holds - 5) {
        said = count;
        tap(press, lean > 0 ? 'ArrowLeft' : 'ArrowRight');
      }
    };
  },
};

function begun(act: string): WorldState {
  const state = village(act);
  const ctx = createTickCtx(state);
  const cmd = { t: 'duet.begin' as const, act, helper: true };
  applyTurn(state, { t: state.lastTurn + 1, cmds: [{ seat: 0, seq: 1, cmd }] }, ctx);
  if (!state.duets.now) throw new Error(JSON.stringify(ctx.events.filter((e) => e.e === 'command.rejected')));
  return state;
}

/** Plays it on one screen `wire` ms from the relay, which loses one word in `loses` (0: none). */
function play(act: string, wire: number, loses: number): { state: WorldState; sent: number; lost: number } {
  const state = begun(act);
  const words: number[] = [];
  let scene: Scene | null = null;
  let hands: Hands | null = null;
  let now: { d: Duet; count: number; mirror: Mirror } | null = null;
  let sent = 0;
  let lost = 0;
  const pilot = PILOTS[act]!();
  const press: Press = (key, down = true) =>
    hands?.key?.({ key, repeat: false } as unknown as KeyboardEvent, down);
  playOnScreens(
    state,
    [
      {
        seat: 0,
        wire,
        hand(d, count, mirror) {
          now = { d, count, mirror };
          scene ??= ACTS[act]!.open(mirror, d, null);
          hands ??= HANDS[act]!({
            session: { mirror } as unknown as HandsHost['session'],
            hand: 0,
            duet: () => (now!.d.beat < now!.d.beats ? now!.d : null),
            scene: () => scene,
            count: () => now!.count,
            send: (n) => void words.push(n),
          });
          for (const news of scene!.step(d, count, 0.02)) hands.hear(news);
          hands.step?.(0.02);
          pilot(d, count, press);
          const n = words.shift();
          if (n === undefined) return null;
          sent++;
          if (loses && hash2(sent, 7, 13) < 1 / loses) {
            lost++;
            return null;
          }
          return n;
        },
      },
    ],
    180_000,
  );
  (hands as Hands | null)?.dispose?.();
  return { state, sent, lost };
}

beforeEach(() => {
  forget();
  mine.hand = 0;
  // The size of the window, which is all of it that a hand asks after.
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 640);
});
afterEach(() => {
  forget();
  vi.unstubAllGlobals();
});

describe.each(Object.keys(HANDS))('%s, by the keys', (act) => {
  it('is done over a wire a tenth of a second long', () => {
    const { state, sent } = play(act, 100, 0);
    expect(state.duets.done.map((d) => d.act)).toEqual([act]);
    expect(sent).toBeGreaterThan(0);
  }, 90_000);

  it('is done over a long wire that loses a word in eight', () => {
    const { state, lost } = play(act, 250, 8);
    expect(state.duets.done.map((d) => d.act)).toEqual([act]);
    if (act !== 'frame') expect(lost).toBeGreaterThan(0);
  }, 90_000);
});
