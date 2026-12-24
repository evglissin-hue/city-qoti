// A hand on a young oak, or on the spade. To whoever holds it, the arrows (or a pull of the pointer) push it off
// or bring it back; to whoever fills, the same arrows say which way it should go, and the space bar (or a press
// by the hole) is a spadeful. At the end it is one's feet. All of it is seen here at once and judged by the sim.
import { OAK_AT, OAK_NOW, OAK_WORD } from '@qoti/sim';
import { audio } from '../../audio/api';
import { did, forgetOak, holds, mayDo } from '../../render/duets/oak/mine';
import { OakScene } from '../../render/duets/oak/scene';
import { toWorld } from '../../render/duets/ground';
import type { HandsMaker } from './types';

/** Pixels of a window 640 high the pointer goes for one push of the stem. */
const DRAG = 30;

const OFF = new Set(['ArrowLeft', 'ArrowUp', 'a', 'A', 'w', 'W']);
const ON = new Set(['ArrowRight', 'ArrowDown', 'd', 'D', 's', 'S']);

export const oakHands: HandsMaker = (host) => {
  forgetOak();
  /** Where the pointer took hold of the stem, while it has it. */
  let from: { x: number; y: number } | null = null;

  const scene = (): OakScene | null => {
    const s = host.scene();
    return s instanceof OakScene ? s : null;
  };

  function say(word: number): void {
    const d = host.duet();
    const s = scene();
    if (!d || !s) return;
    const count = Math.round(host.count());
    if (count < 0 || !mayDo(d, host.hand, word, count)) return;
    did(d, host.hand, word, count);
    const { ground: g } = s;
    const sound = audio();
    if (word === OAK_WORD.spade) {
      s.throws();
      sound.cueAt?.('duet-spade', g.x, g.z);
    } else if (word === OAK_WORD.tread) {
      s.steps(host.hand);
      sound.cueAt?.('duet-tread', g.x, g.z);
      host.session.renderer?.rig.jolt(0.008);
    } else if (holds(d, host.hand)) {
      s.pushes(word === OAK_WORD.on ? 1 : -1);
      sound.cueAt?.('duet-rustle', g.x, g.z);
    }
    host.send(word, count);
  }

  const treading = (): boolean => host.duet()?.data[OAK_AT.now] === OAK_NOW.tread;

  return {
    key(e, down) {
      if (!down) return;
      if (treading()) return say(OAK_WORD.tread);
      if (OFF.has(e.key)) say(OAK_WORD.off);
      else if (ON.has(e.key)) say(OAK_WORD.on);
      else if (e.key === ' ' || e.key === 'Enter') say(OAK_WORD.spade);
    },
    pointer(what, x, y) {
      const d = host.duet();
      const s = scene();
      if (!d || !s || what === 'up') {
        from = null;
        return;
      }
      if (what === 'down') {
        if (treading()) return say(OAK_WORD.tread);
        if (holds(d, host.hand)) from = { x, y };
        else say(OAK_WORD.spade);
        return;
      }
      if (!from || !holds(d, host.hand)) return;
      // Up the window is away from whoever holds it, and down is to them.
      const step = (DRAG * Math.min(innerWidth, innerHeight)) / 640;
      const gone = y - from.y;
      if (Math.abs(gone) < step) return;
      from = { x, y: from.y + Math.sign(gone) * step };
      say(gone > 0 ? OAK_WORD.on : OAK_WORD.off);
    },
    press: say,
    hear({ what }) {
      const s = scene();
      if (!s) return;
      const { ground: g } = s;
      const sound = audio();
      switch (what) {
        case 'spade':
          sound.cueAt?.('duet-spade', g.x, g.z);
          break;
        case 'stays':
          sound.cueAt?.('duet-rustle', g.x, g.z, 0.3);
          break;
        case 'crooked':
          sound.cueAt?.('duet-rustle', g.x, g.z, 0.3);
          sound.cueAt?.('duet-spade', g.x, g.z, 0.95);
          break;
        case 'push':
          sound.cueAt?.('duet-rustle', g.x, g.z);
          break;
        case 'tread':
          sound.cueAt?.('duet-tread', g.x, g.z);
          break;
        case 'up': {
          const [x, z] = toWorld(g, 0, -1.4);
          sound.cueAt?.('festival-cheer', x, z, 0.35);
          break;
        }
      }
    },
    dispose: forgetOak,
  };
};
