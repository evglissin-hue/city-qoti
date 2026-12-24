// A taper for the lamps: the pointer is the flame. It goes where the pointer goes, as far as an arm does; held
// to a wick for half a second it takes; and with the pointer pressed there is a hand round it, which is what
// the wind wants. One key does either, whichever the moment is for. What the hand does is done here and now
// by the sim's own rules (render/duets/lamps/mine.ts) and then sent.
import { LAMPS } from '@qoti/content';
import { LAMP_DOES, LAMP_WORD, LAMPS_AT, ownLamps, type Duet } from '@qoti/sim';
import { Vector3 } from 'three';
import { audio } from '../../audio/api';
import { forgetTaper, mine, say, type TaperWord } from '../../render/duets/lamps/mine';
import { LampsScene } from '../../render/duets/lamps/scene';
import type { HandsMaker } from './types';

/** How near the pointer has to come to a lamp's glass, in pixels of a window 640 high, and how far it may stray. */
const NEAR = 44;
const STRAY = 1.7;

/** The notes the lamps are, in semitones, the last of them home; a short row starts further up. */
const CLIMB = [-17, -12, -10, -7, -5, 0, 2, 5, 7, 7, 12] as const;

const SENDS: Readonly<Record<TaperWord, number>> = {
  wick: LAMP_WORD.toWick,
  away: LAMP_WORD.away,
  shelter: LAMP_WORD.shelter,
  open: LAMP_WORD.open,
  back: LAMP_WORD.back,
};

/** A gust is on this hand: near enough to be heard, and not seen out yet. */
export function windNear(d: Duet, count: number): boolean {
  const gust = d.data[LAMPS_AT.gust]!;
  return (
    gust >= 0 && mine.past !== gust && count >= gust - LAMPS.gust.warned && count < gust + LAMPS.gust.lasts
  );
}

const ray = new Vector3();

export const lampsHands: HandsMaker = (host) => {
  forgetTaper();
  /** Where the pointer is, while there is one; whether the key holds the flame up, or a hand round it. */
  let at: { x: number; y: number } | null = null;
  let reach = false;
  let keyShelter = false;

  const scene = (): LampsScene | null => {
    const s = host.scene();
    return s instanceof LampsScene ? s : null;
  };

  function tell(word: TaperWord): void {
    const d = host.duet();
    const count = host.count();
    if (d && count >= 0 && say(d, word, count)) host.send(SENDS[word], count);
  }

  /** The point under the pointer, on the upright plane through `through` that faces the camera. */
  function under(through: readonly [number, number, number]): [number, number, number] | null {
    const camera = host.session.renderer?.camera;
    if (!at || !camera) return null;
    const o = camera.position;
    ray.set((at.x / innerWidth) * 2 - 1, 1 - (at.y / innerHeight) * 2, 0.5).unproject(camera);
    ray.sub(o);
    const nx = o.x - through[0];
    const nz = o.z - through[2];
    const across = ray.x * nx + ray.z * nz;
    if (Math.abs(across) < 1e-6) return null;
    const t = ((through[0] - o.x) * nx + (through[2] - o.z) * nz) / across;
    return t > 0 ? [o.x + ray.x * t, o.y + ray.y * t, o.z + ray.z * t] : null;
  }

  return {
    key(_e, down) {
      const d = host.duet();
      if (!down) {
        reach = false;
        if (keyShelter) tell('open');
        keyShelter = false;
        return;
      }
      if (!d) return;
      if (windNear(d, host.count())) {
        keyShelter = true;
        tell('shelter');
      } else reach = true;
    },
    pointer(what, x, y, touch) {
      at = touch && what === 'up' ? null : { x, y };
      // A finger is the flame itself; the hand round it has a button of its own (`press`).
      if (touch || what === 'move') return;
      tell(what === 'down' ? 'shelter' : 'open');
    },
    press(n) {
      tell(n > 0 ? 'shelter' : 'open');
    },
    step() {
      const d = host.duet();
      const s = scene();
      const t = mine.taper;
      if (!d || !s || !t) {
        mine.aim = null;
        return;
      }
      const want = s.wants(host.hand);
      if (!want) {
        mine.aim = at && t.burns ? under(s.lampFor(host.hand).glass) : null;
        if (t.does === LAMP_DOES.wick) tell('away');
        return;
      }
      const p = host.session.renderer?.project(...want);
      const r = (NEAR * Math.min(innerWidth, innerHeight)) / 640;
      const off = at && p ? Math.hypot(at.x - p.x, at.y - p.y) / r : Infinity;
      mine.aim = reach || off < 1 ? want : under(want);
      const near = reach || off < (t.does === LAMP_DOES.wick ? STRAY : 1);
      if (t.does === LAMP_DOES.nothing && near) tell(t.burns ? 'wick' : 'back');
      else if (t.does === LAMP_DOES.wick && !near) tell('away');
    },
    hear({ what, hand }) {
      const s = scene();
      const d = host.duet() ?? host.session.mirror.duets.value?.over;
      if (!s || !d) return;
      const sound = audio();
      const h = s.holders[hand ?? s.eyes];
      const own = hand === host.hand;
      switch (what) {
        case 'lit': {
          sound.cueAt?.('duet-flame', h.x, h.z);
          const n = d.beats;
          const lit = Math.min(n, s.lit);
          sound.cue('duet-lamp', CLIMB[CLIMB.length - n + lit - 1] ?? 0);
          break;
        }
        case 'last':
          sound.cueAt?.('duet-flame', s.ground.x, s.ground.z);
          sound.cue('duet-lamp', CLIMB[CLIMB.length - 1]);
          sound.cueAt?.('festival-cheer', s.ground.x, s.ground.z, 0.5);
          break;
        case 'wind':
          sound.cueAt?.('duet-wind', h.x, h.z);
          break;
        case 'out':
          // This screen has seen its own flame go: the other should not have to wait for the relay to work it out.
          if (own) host.send(LAMP_WORD.out);
          sound.cueAt?.('duet-out', h.x, h.z);
          break;
        case 'again':
          sound.cueAt?.('duet-flame', h.x, h.z);
          break;
      }
    },
    dispose: forgetTaper,
  };
};

/** What this seat's hand is for just now, for the plate beside it. */
export function lampHint(d: Duet, hand: 0 | 1, count: number): 'wick' | 'shelter' | 'back' | null {
  const t = mine.taper;
  if (!t) return null;
  if (!t.burns) return 'back';
  if (windNear(d, count)) return 'shelter';
  return t.lit <= ownLamps(d.beats) && hand >= 0 ? 'wick' : null;
}
