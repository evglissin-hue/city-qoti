// The ropes of three bells: 1, 2 and 3 on the keys, or the rope or the bell itself under the pointer, whichever
// is nearest. A stroke is rung here the instant it is made, whatever the relay has to say about it later; what
// the other end rings is rung by the scene, in the time it was rung in there.
import { audio } from '../../audio/api';
import { BELL_NOTES } from '../../render/duets/bells/notes';
import { BellsScene } from '../../render/duets/bells/scene';
import { forgetRung, hasRopes, mayRing, ring } from '../../render/duets/bells/turn';
import type { MomentReads } from '../../render/moments';
import { townHall } from '../../render/proclamation';
import type { HandsMaker } from './types';

/** How far from everything a press may land and still be meant for the nearest of them, in shares of the window's height. */
const NEAR = 0.42;

export const bellsHands: HandsMaker = (host) => {
  forgetRung();

  const scene = (): BellsScene | null => {
    const s = host.scene();
    return s instanceof BellsScene ? s : null;
  };

  /** A bell from where it hangs, at its own height in the scale. */
  function sound(bell: number): void {
    const s = scene();
    if (!s) return;
    const [x, z] = s.bellAt(bell);
    audio().cueAt?.('duet-bell', x, z, 0, BELL_NOTES[bell - 1]);
  }

  function pull(bell: number): void {
    const d = host.duet();
    const s = scene();
    if (!d || !s || bell < 1 || bell > 3) return;
    const count = host.count();
    if (!mayRing(d, host.hand, Math.round(count))) {
      // Not one's turn: a hand on the rope, and no more than that.
      if (!hasRopes(d, host.hand)) s.reach(host.hand, bell);
      return;
    }
    ring(d, bell, Math.round(count));
    s.strike(host.hand, bell);
    sound(bell);
    host.session.renderer?.rig.jolt(0.004);
    host.send(bell, count);
  }

  return {
    key(e, down) {
      if (!down) return;
      const n = '123'.indexOf(e.key) + 1;
      if (n > 0) return pull(n);
      const arrow = ['ArrowLeft', 'ArrowDown', 'ArrowRight'].indexOf(e.key) + 1;
      if (arrow > 0) pull(arrow);
    },
    pointer(what, x, y) {
      if (what !== 'down') return;
      const s = scene();
      const { renderer } = host.session;
      if (!s || !renderer) return;
      let best = 0;
      let least = innerHeight * NEAR;
      for (const [bell, at] of s.handles(host.hand)) {
        const p = renderer.project(...at);
        const off = p ? Math.hypot(p.x - x, p.y - y) : Infinity;
        if (off < least) {
          least = off;
          best = bell;
        }
      }
      if (best) pull(best);
    },
    press: pull,
    hear({ what, n }) {
      const s = scene();
      if (!s) return;
      const { ground: g } = s;
      switch (what) {
        case 'ring':
          sound(n ?? 1);
          break;
        case 'right':
          audio().cueAt?.('duet-ho', g.x, g.z, 0.25);
          break;
        case 'up': {
          audio().cueAt?.('festival-cheer', g.x, g.z, 0.5);
          // The hall's own bell, from across the town, has something to say to that.
          const hall = townHall(host.session.mirror as unknown as MomentReads);
          if (hall) for (const at of [1.7, 3.9]) audio().cueAt?.('bell', hall.x + 1, hall.z + 1, at);
          break;
        }
      }
    },
    dispose: forgetRung,
  };
};
