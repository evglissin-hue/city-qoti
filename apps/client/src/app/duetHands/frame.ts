// A rope of the raising: the whole window and any key is the haul. What it is worth is heard: the rope comes
// tight on its own side, the timber groans, and each heave that lands is a step up a scale.
import { FRAME_AT } from '@qoti/sim';
import { audio } from '../../audio/api';
import { mine } from '../../render/duets/mine';
import { callFrom, FrameScene } from '../../render/duets/frame/scene';
import { toWorld } from '../../render/duets/ground';
import { anyKey, type HandsMaker } from './types';

/**
 * The scale the frame goes up by, in semitones, a step a heave: none of it is a third, so it suits a major
 * tune and a minor one, and the last of it is home.
 */
const CLIMB = [-7, -5, 0, 2, 5, 7, 7, 12] as const;

export const frameHands: HandsMaker = (host) => {
  function pull(): void {
    const d = host.duet();
    if (!d || d.call < 0) return;
    const made = d.data[FRAME_AT.made]!;
    const count = host.count();
    // One pull a call, and none before there is one to answer.
    if (mine.did?.call === made || d.said[host.hand] || count < callFrom(d) + 1) return;
    mine.did = { call: made, at: count, value: 1 };
    host.send(1, count);
  }

  return {
    key(e, down) {
      if (down && anyKey(e)) pull();
    },
    pointer(what) {
      if (what === 'down') pull();
    },
    press: pull,
    hear({ what, hand }) {
      const scene = host.scene();
      if (!(scene instanceof FrameScene)) return;
      const { ground: l, motion: m } = scene;
      const sound = audio();
      const rig = host.session.renderer?.rig;
      switch (what) {
        case 'pull': {
          const [x, z] = toWorld(l, ...l.haul[hand ?? 0]);
          sound.cueAt?.('duet-rope', x, z);
          break;
        }
        case 'rise':
        case 'true':
          sound.cueAt?.('duet-timber', l.x, l.z);
          sound.cue('duet-heave', CLIMB[Math.max(0, m.beat - 1)] ?? 0);
          // Dead on it, both of you: whoever is watching says the word along with you.
          if (what === 'true') sound.cueAt?.('duet-ho', l.x, l.z);
          rig?.jolt(what === 'true' ? 0.014 : 0.009);
          break;
        case 'slip':
          sound.cueAt?.('duet-slip', l.x, l.z);
          rig?.jolt(0.03);
          break;
        case 'up':
          sound.cueAt?.('duet-pegs', l.x, l.z, 0.75);
          sound.cueAt?.('festival-cheer', l.x, l.z, 0.35);
          rig?.jolt(0.045);
          break;
      }
    },
  };
};
