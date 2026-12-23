// The season's riddle as the client sees it (docs/spec/23-two-at-the-table.md, 4): the riddle once its
// question is up, what is asked in town, the page somebody told, and what there is of it on the ground. Both
// Mirrors hold all of it, the other seat's half too: hiding that is the board's part.
import { reasonOf, riddleById } from '@qoti/content';
import { stillRun } from '../systems/riddle/override';
import type { Riddle, RiddlePage, RiddleRecord, RiddleScene, RiddleView, WorldState } from '../contracts';
import { soloValley } from '../systems/guide/tasks';
import { fillWords, type Words } from '../systems/meeting/words';
import { alone, otherHand } from '../systems/table/standIn';
import { doorTile } from '../systems/movement/api';
import { residentName } from './hamlet';

/** A deep copy of plain JSON values, so a view never shares state. */
function copy<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

const townWords = (state: WorldState, words: Words | undefined): Words => [
  ...(words ?? []),
  ['town', state.settings.townName],
];

/** The page a riddle was told on, from its record or the riddle itself. */
export function pageOf(
  state: WorldState,
  r: Pick<RiddleRecord, 'id' | 'reason' | 'words'>,
): RiddlePage | undefined {
  const def = riddleById.get(r.id);
  const reason = reasonOf(def, r.reason);
  if (!def || !reason) return undefined;
  const words = townWords(state, r.words);
  return { title: def.title, paragraphs: reason.page.map((p) => fillWords(p, words)) };
}

export function riddleView(state: WorldState): RiddleView {
  const r = state.riddle;
  const now = r.now && r.now.opened >= 0 ? r.now : null;
  const view: RiddleView = { now: copy(now), past: copy(r.past) };
  const scene = sceneOf(state);
  if (scene) view.scene = scene;
  if (now) {
    const def = riddleById.get(now.id);
    const again = now.been.filter((b) => b.did >= 0).length > 1;
    if (def) view.question = fillWords(def.question[again ? 1 : 0], townWords(state, now.words));
    if (now.stage === 'named' || now.stage === 'settled') view.page = pageOf(state, now);
    const end = endOf(state, now);
    if (end) view.end = end;
    if (now.stage === 'named' && !soloValley(state) && alone(state)) {
      const helper = otherHand(state);
      if (helper) view.lender = { id: helper.id, name: residentName(helper) };
    }
  }
  return view;
}

/** How a riddle ended, in the words of its own reason, filled. */
export function endOf(
  state: WorldState,
  r: Pick<Riddle, 'id' | 'reason' | 'words' | 'stage' | 'answer'>,
): string {
  const def = riddleById.get(r.id);
  const reason = reasonOf(def, r.reason);
  if (!def || r.stage === 'open' || r.stage === 'named') return '';
  const line = r.stage === 'stopped' ? def.stopped : r.answer === 'tell' ? reason?.told : reason?.kept;
  return line ? fillWords(line, townWords(state, r.words)) : '';
}

/** What there is to see of the season's riddle, once it has been done at least once or is being done now. */
function sceneOf(state: WorldState): RiddleScene | undefined {
  const now = state.riddle.now;
  if (!now || now.stage === 'stopped') return undefined;
  const def = riddleById.get(now.id);
  const did = now.been.filter((b) => b.did >= 0).map((b) => b.did);
  if (!def || (did.length === 0 && !now.out)) return undefined;
  const last = now.been[now.been.length - 1];
  const e = now.out;
  const who = state.residents.find((r) => r.id === now.culprit);
  const home = who ? (state.households.find((h) => h.id === who.householdId)?.homeId ?? 0) : 0;
  const out = e ? e.start : last && last.out >= 0 ? last.out : -1;
  const scene: RiddleScene = {
    riddle: now.id,
    deed: def.deed,
    tile: now.tile,
    thing: now.thing,
    did,
    nights: stillRun(now) ? now.nights.filter((n) => !now.been.some((b) => b.night === n && b.did >= 0)) : [],
    home,
    out,
    back: e ? -1 : (last?.home ?? -1),
    who: e && e.leg >= 0 ? now.culprit : 0,
    there: !!e && e.leg === e.at && e.since >= 0,
  };
  if (def.deed === 'loaf' && now.other) {
    const step = state.residents.find((r) => r.id === now.other);
    const h = step && state.households.find((x) => x.id === step.householdId);
    const b = h && state.buildings.find((x) => x.id === h.homeId);
    if (b) scene.to = doorTile(b);
    const left = now.been.flatMap((n) => (n.left === undefined ? [] : [n.left])).pop();
    if (left !== undefined) scene.left = left;
  }
  // The flowers are in hand from the bed they were picked in to the spot; a loaf from the shelf to the step.
  if (e && e.leg >= 0 && e.leg < e.legs.length) {
    const tonight = did[did.length - 1] ?? -1;
    if (def.deed === 'posy' ? e.leg === e.at && tonight < e.start : def.deed === 'loaf' && e.leg > e.at)
      scene.has = true;
  }
  if (now.stage === 'settled' && now.answer === 'tell') scene.told = true;
  return scene;
}
