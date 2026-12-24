// Feet, and then a hand. Out along the deck the left and right arrows are one's left and right foot, a step
// each; the space bar or a press takes whichever comes next. On the crown any of them, held, pulls one's own
// loop of the bow out, and let go leaves it. Seen here at once; the relay hears of it after.
import { BRIDGE } from '@qoti/content';
import { BRIDGE_AT, BRIDGE_NOW, BRIDGE_WORD } from '@qoti/sim';
import { audio } from '../../audio/api';
import { footOf, forgetBridge, loopOf, mayStep, mayTie, mine, stepsOf } from '../../render/duets/bridge/mine';
import { BridgeScene } from '../../render/duets/bridge/scene';
import { toWorld } from '../../render/duets/ground';
import { anyKey, type HandsMaker } from './types';

/** The steps out are the first of a scale, both walkers' a step up it together; the bow is the last of it. */
const CLIMB = [-12, -10, -8, -5, -3, 0, 2, 4] as const;

const LEFT = new Set(['ArrowLeft', 'a', 'A']);
const RIGHT = new Set(['ArrowRight', 'd', 'D']);

export const bridgeHands: HandsMaker = (host) => {
  forgetBridge();
  let held = false;

  const scene = (): BridgeScene | null => {
    const s = host.scene();
    return s instanceof BridgeScene ? s : null;
  };

  function foot(word: number): void {
    const d = host.duet();
    if (!d) return;
    const count = host.count();
    if (!mayStep(d, host.hand, count)) return;
    const n = stepsOf(d, host.hand, host.hand);
    // The other foot is the one that is down already.
    if (word !== footOf(n)) return;
    mine.steps = n + 1;
    mine.stepAt = count;
    land(host.hand, n + 1);
    host.send(word, count);
  }

  function land(hand: 0 | 1, n: number): void {
    const s = scene();
    if (!s) return;
    const [x, z] = toWorld(s.ground, s.spot(hand).x, 0);
    audio().cueAt?.('duet-tread', x, z);
    // Both of them down is a step up the scale.
    if (Math.min(s.walkers[0].steps, s.walkers[1].steps) >= n - 1.2)
      audio().cue('duet-heave', CLIMB[n - 1] ?? 0);
  }

  function pull(on: boolean): void {
    const d = host.duet();
    if (!d) return;
    const count = host.count();
    if (on) {
      if (held || !mayTie(d, count)) return;
      held = true;
      mine.loop = { from: loopOf(d, host.hand, host.hand, count), at: count, pulls: true };
      const s = scene();
      if (s) audio().cueAt?.('duet-rustle', s.ground.x, s.ground.z);
      host.send(BRIDGE_WORD.pull, count);
      return;
    }
    if (!held) return;
    held = false;
    mine.loop = { from: loopOf(d, host.hand, host.hand, count), at: count, pulls: false };
    host.send(BRIDGE_WORD.leave, count);
  }

  const tying = (): boolean => host.duet()?.data[BRIDGE_AT.now] === BRIDGE_NOW.tie;

  return {
    key(e, down) {
      if (tying()) {
        if (anyKey(e)) pull(down);
        return;
      }
      if (!down) return;
      if (LEFT.has(e.key)) foot(BRIDGE_WORD.left);
      else if (RIGHT.has(e.key)) foot(BRIDGE_WORD.right);
      else if (e.key === ' ' || e.key === 'Enter') either();
    },
    pointer(what) {
      if (what === 'move') return;
      if (tying()) pull(what === 'down');
      else if (what === 'down') either();
    },
    press(n) {
      if (tying()) pull(n > 0);
      else if (n > 0) either();
    },
    step() {
      const d = host.duet();
      if (!d) return;
      mayStep(d, host.hand, host.count());
      // It has come undone, and there is nothing in the hand to be holding.
      if (held && !mayTie(d, host.count())) {
        held = false;
        mine.loop = null;
      }
      // Once the sim has a loop as it was left, it is the sim's to say.
      if (
        !held &&
        mine.loop &&
        !d.data[BRIDGE_AT.pulls + host.hand] &&
        host.count() - mine.loop.at > BRIDGE.still + 8
      )
        mine.loop = null;
    },
    hear({ what, hand, n }) {
      const s = scene();
      if (!s) return;
      const { ground: g } = s;
      switch (what) {
        case 'step':
          land(hand ?? 0, n ?? 1);
          break;
        case 'crown':
          audio().cueAt?.('duet-ho', g.x, g.z);
          break;
        case 'slip':
          audio().cueAt?.('duet-rustle', g.x, g.z);
          break;
        case 'up':
          audio().cue('duet-heave', 12);
          audio().cueAt?.('festival-cheer', g.x, g.z, 0.3);
          break;
      }
    },
    dispose: forgetBridge,
  };

  /** Whichever foot comes next. */
  function either(): void {
    const d = host.duet();
    if (d) foot(footOf(stepsOf(d, host.hand, host.hand)));
  }
};
