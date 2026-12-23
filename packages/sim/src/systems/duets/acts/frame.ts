// Raise the frame (docs/spec/23-two-at-the-table.md, 8): the timber of a Village project is on the ground,
// pegged into the shape it means to be, with two ropes on it. A foreman calls, both haul on the word, and it
// comes up a notch; a word missed lets it down one. Eight of those and it stands, and the stage of the
// project is done by it: nobody has to turn out for a frame that is up already.
import { DUETS, FRAME, FRAME_RAISING, frameCalls } from '@qoti/content';
import type { Building, Duet, Rot4, WorldState } from '../../../contracts';
import { roll, rollOrder } from '../../../rng/roll';
import { facing, footprintSize } from '../../../rules/footprint';
import { findById } from '../../../state/entities';
import { residentName } from '../../../view/hamlet';
import { dayIndex, hourOf } from '../../economy/time';
import { defOf } from '../../logistics/stores';
import { doorTile } from '../../movement/api';
import { activeSite, materialsIn } from '../../projects/api';
import { advanceStage, pieceName } from '../../projects';
import type { DuetAct } from '../act';
import { closeCall, judge, landed, residentsHand } from '../beat';
import { closing, HANDS, seatsOn } from '../hands';
import { foremanOf } from '../people';

/** What `data` holds: which call it is, how many there have been, the count the next begins, what was said of the last. */
export const FRAME_AT = { call: 0, made: 1, next: 2, says: 3 } as const;

/** The day's hours for it: it is a morning's work, or an afternoon's. */
const HOURS = [7, 20] as const;

/** The count a call's beat falls on after its first word. */
export function callLength(call: number): number {
  const { say } = frameCalls[call]!;
  return say[say.length - 1]![1];
}

function raisingSite(state: WorldState): Building | null {
  const p = state.projects.active;
  if (!p || !FRAME_RAISING.some(([def, stage]) => def === p.def && stage === p.stage)) return null;
  const site = activeSite(state);
  return site && site.stage === 'construction' && materialsIn(site) ? site : null;
}

/** The next call: the first is the plain one and the last is kept for the last heave. */
function nextCall(state: WorldState, d: Duet): number {
  const made = d.data[FRAME_AT.made]!;
  if (made === 0) return 0;
  if (d.beat === d.beats - 1) return frameCalls.length - 1;
  const middle = Array.from({ length: frameCalls.length - 2 }, (_, i) => i + 1);
  return rollOrder(state, 'duet-calls', middle, dayIndex(state.tick))[(made - 1) % middle.length]!;
}

export const frame: DuetAct = {
  id: 'frame',
  passing: true,

  moment(state) {
    const site = raisingSite(state);
    return site && { tile: doorTile(site), subject: site.id };
  },

  open(state) {
    const h = hourOf(state.tick);
    return h >= HOURS[0] && h < HOURS[1];
  },

  thing(state) {
    const p = state.projects.active;
    return p ? pieceName(p.def) : 'the frame';
  },

  begin(state, d) {
    d.beats = FRAME.heaves;
    d.data = [0, 0, d.count + DUETS.settle, 0];
    d.things = [foremanOf(state, d)?.id ?? 0];
  },

  may(_state, d, hand, n) {
    return n === 1 && d.call >= 0 && !closing(d) && d.said[hand] === null;
  },

  does(_state, _ctx, d, hand, n, at) {
    d.said[hand] = [at, n];
  },

  tick(state, _ctx, d) {
    const { data } = d;
    if (d.call < 0) {
      if (d.count < data[FRAME_AT.next]!) return false;
      const call = nextCall(state, d);
      data[FRAME_AT.call] = call;
      data[FRAME_AT.made]!++;
      d.call = d.count + callLength(call);
      return true;
    }
    let news = false;
    for (const i of HANDS) {
      if (d.hands[i] !== -1 || d.said[i] !== null) continue;
      const at = d.call + residentsHand(state, d);
      if (d.count < at) continue;
      d.said[i] = [at, 1];
      news = true;
    }
    const s = judge(d);
    if (!s) return news;
    closeCall(d, s);
    data[FRAME_AT.says] = roll(state, 'duet-says', 97, data[FRAME_AT.made]!, dayIndex(state.tick));
    if (landed(s)) d.beat++;
    else if (s.why !== 'none') {
      d.missed++;
      d.beat = Math.max(0, d.beat - 1);
    }
    data[FRAME_AT.next] = d.count + (landed(s) ? FRAME.rest : FRAME.restSlipped);
    return true;
  },

  stands(state, d) {
    return raisingSite(state)?.id === d.subject;
  },

  finish(state, ctx, d) {
    const site = findById(state.buildings, d.subject)!;
    const p = state.projects.active!;
    const thing = pieceName(p.def);
    const def = defOf(site)!;
    const [w, dep] = footprintSize(def, site.rot);
    const [dx, dz] = facing(site.rot as Rot4);
    // Whoever turned out today has nothing left to lift: the day's work is done.
    p.workDay = -1;
    p.calledBy = -1;
    p.volunteers = [];
    advanceStage(state, ctx, site, seatsOn(d)[0] ?? p.startedBy);
    const foreman = findById(state.residents, d.things[0]!);
    const cx = site.x + w / 2;
    const cz = site.z + dep / 2;
    return {
      thing,
      // At the front corner, facing whoever comes up to it.
      plaque: {
        x: cx + (dx * (w + 0.7)) / 2 + (dz * (w - 0.6)) / 2,
        z: cz + (dz * (dep + 0.7)) / 2 + (dx * (dep - 0.6)) / 2,
        rot: site.rot * 16,
      },
      picture: { focus: [cx, cz], radius: Math.max(w, dep) / 2 + 2.2 },
      words: [
        ['foreman', foreman ? residentName(foreman) : 'the foreman'],
        ['n', String(d.beat + d.missed)],
      ],
      refs: foreman ? [foreman.id] : [],
    };
  },
};
