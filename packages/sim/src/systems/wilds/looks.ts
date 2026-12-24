// How things stand when a month turns: what is not done on a day but goes on (sheep on a slope, too many
// hands at the nets, old trees left among the houses, people walking up the hill of an evening). Each look
// answers a count, or 0 for nothing worth a word; what a count is worth is the deed's row in content.
import { WILD_POWERS, wildDeeds } from '@qoti/content';
import { MAP_SIZE } from '../../constants';
import type { WorldState } from '../../contracts';
import { Road, Terrain, TREE_MATURE, treeStage } from '../../map/layers';
import { hasTag, methodOf } from '../../state/zones';
import { deedRow, UPHILL } from './deeds';
import { homeDistance, isRiver } from './land';

const S = MAP_SIZE;

/** Hands at the nets the river does not mind. */
const FAIR_NETS = 4;
/** Bridges it takes for granted. */
const FAIR_BRIDGES = 2;
/** Tiles from a door that are still among the houses, and that are the town's stretch of river. */
const AMONG = 4;
const BY_TOWN = 12;
/** Old trees among the houses that are a point, two and three. */
const OLD_TREES = [10, 28, 60] as const;
/** Footfalls of an evening on high ground that are a point, two and three. */
const WALKED = [6, 30, 90] as const;

/** How many of the marks a count has passed. */
function steps(n: number, marks: readonly number[]): number {
  let k = 0;
  while (k < marks.length && n >= marks[k]!) k++;
  return k;
}

/** The town, and the tiles from each of the map's to its nearest door. */
interface Seen {
  state: WorldState;
  home: Uint8Array;
}

type Look = (seen: Seen) => number;

/** Runs of road over water, counted once each. */
function bridges(state: WorldState): number {
  const m = state.map;
  const seen = new Uint8Array(S * S);
  let n = 0;
  for (let i = 0; i < S * S; i++) {
    if (!m.road[i] || !isRiver(m.water[i]!) || seen[i]) continue;
    n++;
    const queue = [i];
    seen[i] = 1;
    for (let h = 0; h < queue.length; h++) {
      const t = queue[h]!;
      for (const j of [t - 1, t + 1, t - S, t + S]) {
        if (j < 0 || j >= S * S || seen[j] || !m.road[j] || !isRiver(m.water[j]!)) continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  return n;
}

// prettier-ignore
const LOOKS: ReadonlyMap<string, Look> = new Map<string, Look>([
  ['bank-soft', ({ state, home }) => {
    const m = state.map;
    let soft = 0;
    let hard = 0;
    for (let i = S; i < S * (S - 1); i++) {
      if (m.water[i] || home[i]! > BY_TOWN) continue;
      if (!isRiver(m.water[i - 1]!) && !isRiver(m.water[i + 1]!) && !isRiver(m.water[i - S]!) && !isRiver(m.water[i + S]!)) continue;
      if (m.occupant[i] || m.road[i]! >= Road.lane) hard++;
      else soft++;
    }
    return soft >= 12 && soft >= hard * 5 ? 1 : 0;
  }],
  ['bridges', ({ state }) => Math.max(0, bridges(state) - FAIR_BRIDGES)],
  ['hives', ({ state }) => state.buildings.filter((b) => b.stage === 'built' && (hasTag(b, 'hives') || b.def === 'apiary')).length],
  ['nets', ({ state }) => {
    let hands = 0;
    for (const b of state.buildings) {
      if (b.stage !== 'built' || !b.rt) continue;
      if (methodOf(b)?.outputs.some(([g]) => g === 'fish')) hands += state.residents.filter((r) => r.jobId === b.id).length;
    }
    return Math.max(0, hands - FAIR_NETS);
  }],
  ['old-trees', ({ state, home }) => {
    const tree = state.map.tree;
    let n = 0;
    for (let i = 0; i < S * S; i++) if (tree[i] && home[i]! <= AMONG && treeStage(tree[i]!) >= TREE_MATURE) n++;
    return steps(n, OLD_TREES);
  }],
  ['quarries', ({ state }) => state.buildings.filter((b) => b.stage === 'built' && b.def === 'quarry').length],
  ['sheep', ({ state }) => state.buildings.filter((b) => b.stage === 'built' && hasTag(b, 'sheep-run')).length],
  ['walked', ({ state }) => {
    const m = state.map;
    let n = 0;
    for (let i = 0; i < S * S; i++)
      if (m.footfallEve[i] && m.height[i]! >= UPHILL && m.terrain[i] !== Terrain.mountain) n += m.footfallEve[i]!;
    return steps(n, WALKED);
  }],
]);

/** Looks at everything there is to look at, and puts down what it comes to beside the month's deeds. */
export function lookRound(state: WorldState): void {
  const seen: Seen = { state, home: homeDistance(state) };
  for (const def of wildDeeds) {
    if (!def.look) continue;
    const n = LOOKS.get(def.id)?.(seen) ?? 0;
    if (n <= 0) continue;
    const row = deedRow(state, def.id);
    row.n = n;
    const most = def.points < 0 ? -def.most : def.most;
    const now = row.points + n * def.points;
    const held = def.points < 0 ? Math.max(most, now) : Math.min(most, now);
    state.wilds.pending[WILD_POWERS.indexOf(def.power)]! += held - row.points;
    row.points = held;
  }
}

/** Every deed that is looked at has something that looks at it (a test asks). */
export function looksMissing(): string[] {
  return wildDeeds.filter((d) => d.look && !LOOKS.has(d.id)).map((d) => d.id);
}
